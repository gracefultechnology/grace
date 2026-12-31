const root = document.getElementById("instacart-root");

const FILTERS = [
  { id: "allStores", label: "All" },
  { id: "acceptsEbt", label: "EBT" },
  { id: "fastest", label: "Fastest" },
  { id: "offers", label: "Offers" },
  { id: "lowPrices", label: "Low prices" },
  { id: "grocery", label: "Grocery" },
  { id: "alcohol", label: "Alcohol" },
  { id: "pickup", label: "Pickup" },
  { id: "priceParity", label: "No markups" },
  { id: "convenience", label: "Convenience" },
  { id: "wholesale", label: "Wholesale" },
  { id: "retail", label: "Retail" },
];

const ui = {
  state: null,
  stores: [],
  products: [],
  deliveryWindows: [],
  promoDismissed: false,
  selectedFilter: "allStores",
  selectedAisle: "All",
  searchText: "",
  searchOpen: false,
  drawer: null,
  modal: null,
  authMode: "login",
  authError: "",
  checkoutError: "",
};

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function money(cents) {
  return `$${((Number(cents) || 0) / 100).toFixed(2)}`;
}

function carrotLogoSvg() {
  return `<svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <path d="M14 25C10 21 7 16 7 12.5C7 9.5 10 8 14 8C18 8 21 9.5 21 12.5C21 16 18 21 14 25Z" fill="#FF7009"/>
    <path d="M14 9C14 5.5 11.5 3.2 8.5 3C9 6 11 8.5 14 9Z" fill="#0AAD0A"/>
    <path d="M14 9C14 5.5 16.5 3.2 19.5 3C19 6 17 8.5 14 9Z" fill="#0AAD0A"/>
    <path d="M14 9V2.5" stroke="#0AAD0A" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`;
}

function productArtSvg(kind) {
  const palette = {
    milk: { bg: "#E8F5E9", accent: "#108910", shape: '<rect x="26" y="16" width="28" height="48" rx="4" fill="#FFFFFF" stroke="#108910" stroke-width="2.5"/><path d="M26 24L40 12L54 24" fill="#108910"/><circle cx="40" cy="42" r="7" fill="#FFDC23"/>' },
    eggs: { bg: "#FFF8E1", accent: "#D97706", shape: '<rect x="14" y="28" width="52" height="30" rx="8" fill="#E5D5B5" stroke="#9C7A4C" stroke-width="2"/><ellipse cx="27" cy="41" rx="6" ry="8" fill="#FFFDF7"/><ellipse cx="40" cy="41" rx="6" ry="8" fill="#FFFDF7"/><ellipse cx="53" cy="41" rx="6" ry="8" fill="#FFFDF7"/>' },
    banana: { bg: "#FFFDE7", accent: "#EAB308", shape: '<path d="M20 52C26 30 46 20 60 24C56 42 40 58 20 52Z" fill="#FACC15" stroke="#A16207" stroke-width="2"/>' },
    berry: { bg: "#EEF2FF", accent: "#3730A3", shape: '<circle cx="32" cy="44" r="9" fill="#3B82F6"/><circle cx="46" cy="46" r="9" fill="#2563EB"/><circle cx="39" cy="33" r="9" fill="#1D4ED8"/>' },
    bread: { bg: "#FEF3C7", accent: "#B45309", shape: '<rect x="16" y="26" width="48" height="34" rx="14" fill="#D97706" stroke="#92400E" stroke-width="2"/><rect x="22" y="34" width="36" height="20" rx="8" fill="#FDE68A"/>' },
    tea: { bg: "#ECFDF5", accent: "#059669", shape: '<rect x="20" y="22" width="40" height="38" rx="6" fill="#059669"/><rect x="27" y="30" width="26" height="16" rx="3" fill="#FFFFFF"/>' },
    juice: { bg: "#FFF7ED", accent: "#EA580C", shape: '<rect x="26" y="18" width="28" height="46" rx="6" fill="#FB923C" stroke="#C2410C" stroke-width="2"/><circle cx="40" cy="42" r="8" fill="#FDE047"/>' },
    leaf: { bg: "#F0FDF4", accent: "#15803D", shape: '<path d="M22 54C22 30 42 18 58 22C58 42 42 58 22 54Z" fill="#22C55E" stroke="#15803D" stroke-width="2"/>' },
    apple: { bg: "#FEF2F2", accent: "#DC2626", shape: '<circle cx="40" cy="43" r="17" fill="#EF4444"/><path d="M40 26C40 20 45 17 50 18" stroke="#15803D" stroke-width="3" fill="none" stroke-linecap="round"/>' },
    frozen: { bg: "#EFF6FF", accent: "#2563EB", shape: '<rect x="22" y="24" width="36" height="36" rx="8" fill="#BFDBFE" stroke="#2563EB" stroke-width="2"/><circle cx="40" cy="42" r="9" fill="#FFFFFF"/>' },
    pantry: { bg: "#F5F5F4", accent: "#57534E", shape: '<rect x="24" y="18" width="32" height="46" rx="5" fill="#D6D3D1" stroke="#57534E" stroke-width="2"/><rect x="28" y="30" width="24" height="14" rx="2" fill="#FFFFFF"/>' },
  };
  const cfg = palette[kind] || palette.pantry;
  return `<svg width="80" height="80" viewBox="0 0 80 80" fill="none" aria-hidden="true"><rect width="80" height="80" rx="12" fill="${cfg.bg}"/>${cfg.shape}</svg>`;
}

async function apiGet(url) {
  const res = await fetch(url, { credentials: "same-origin" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

async function apiPost(url, payload = {}) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status });
  return data;
}

function currentRoute() {
  const p = window.location.pathname;
  if (p === "/store/checkout") return { kind: "checkout" };
  if (p === "/store/s") return { kind: "search", q: new URLSearchParams(window.location.search).get("k") || "" };
  const product = p.match(/^\/products\/([a-z0-9-]+)\/?$/);
  if (product) return { kind: "product", id: product[1] };
  const sf = p.match(/^\/store\/([a-z0-9-]+)\/storefront$/);
  if (sf) return { kind: "storefront", slug: sf[1] };
  const ord = p.match(/^\/store\/orders\/([A-Za-z0-9-]+)$/);
  if (ord) return { kind: "order", id: ord[1] };
  return { kind: "home" };
}

function navigate(url, state = {}) {
  window.history.pushState(state, "", url);
  ui.searchOpen = false;
  render();
}

function restoreRoute() {
  const route = currentRoute();
  const saved = window.history.state;
  ui.searchText = route.kind === "search" ? route.q : saved?.searchText || "";
  ui.selectedAisle = saved?.aisle || "All";
  ui.searchOpen = false;
  ui.drawer = null;
  ui.modal = null;
  render();
  if (saved?.returnProduct) root.querySelector(`[data-product="${CSS.escape(saved.returnProduct)}"]`)?.focus();
}

function getCartQty(productId) {
  const hit = (ui.state?.cart || []).find((c) => c.productId === productId);
  return hit ? hit.qty : 0;
}

function isCatalogSearch(route) {
  return route.kind === "home" || route.kind === "search" || route.kind === "product";
}

function renderHeader(route) {
  const st = ui.state;
  const activeStore = route.kind === "storefront" ? ui.stores.find((s) => s.slug === route.slug) : null;
  const catalogSearch = isCatalogSearch(route);
  const placeholder = activeStore ? `Search ${activeStore.name}...` : "Search products, stores, and recipes";

  const cartAria =
    st.cartItemCount > 0
      ? `View Cart. Items in cart: ${st.cartItemCount}${st.savingsCents > 0 ? `, Saving ${money(st.savingsCents)}` : ""}`
      : "View Cart. 0 unique items in your cart";

  const query = ui.searchText.trim();
  const needle = query.toLowerCase();
  const matches = ui.searchOpen && query
    ? ui.products.filter((p) => {
        if (activeStore && p.storeSlug !== activeStore.slug) return false;
        return p.name.toLowerCase().includes(needle);
      })
    : [];
  let suggestions = matches.slice(0, 6);
  if (catalogSearch && matches.length) {
    const names = new Set([query]);
    for (const { name } of matches) {
      if (name.toLowerCase() !== needle) names.add(name);
      if (names.size === 10) break;
    }
    suggestions = Array.from(names, (name) => ({ name }));
  }
  const expanded = suggestions.length > 0;

  return `
    ${
      !ui.promoDismissed && !st.signedIn
        ? `<div class="ic-promo-strip" role="region" aria-label="Limited time offer">
            <strong>$0 delivery fees on your first 3 orders</strong>
            <span>Service and other fees apply. 3 orders in 14 days. Excludes restaurants.</span>
            <button type="button" class="ic-promo-dismiss" id="ic-dismiss-promo" aria-label="Dismiss offer banner">×</button>
          </div>`
        : ""
    }
    <header class="ic-header" role="banner">
      <button type="button" class="ic-icon-btn" id="ic-menu-btn" data-testid="hamburger-button" aria-label="Open main menu" aria-expanded="${ui.drawer === "menu"}">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 6h18v2H3V6zm0 5h18v2H3v-2zm0 5h18v2H3v-2z"/></svg>
      </button>

      <a class="ic-logo" href="/" data-testid="logo" aria-label="Instacart" data-nav="/">
        ${carrotLogoSvg()}
        <span>instacart</span>
      </a>

      <div class="ic-search-wrap">
        <form class="ic-search-form" id="ic-search-form" role="search">
          <button type="submit" class="ic-search-btn" aria-label="Search">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
          </button>
          <input
            id="search-bar-input"
            class="ic-search-input"
            type="text"
            ${catalogSearch ? 'aria-autocomplete="both" aria-haspopup="listbox"' : 'role="combobox"'}
            autocomplete="off"
            aria-label="Search"
            aria-expanded="${expanded}"
            ${expanded ? 'aria-controls="ic-suggestions"' : ""}
            placeholder="${esc(placeholder)}"
          >
          ${
            ui.searchText
              ? `<button type="button" class="ic-clear-btn" id="ic-clear-search" data-testid="clear-icon-test-id" aria-label="Clear search bar">×</button>`
              : ""
          }
        </form>
        ${
          expanded
            ? `<div id="ic-suggestions" class="ic-search-dropdown" data-testid="autocomplete-dropdown" role="listbox">
                ${suggestions
                  .map(
                    (p, index) => catalogSearch
                      ? `<div id="ic-option-${index}" class="ic-search-entry" role="option" aria-selected="false" data-pick-search="${esc(p.name)}">
                          <a tabindex="-1" data-testid="autocomplete-entry-link" href="/store/s?k=${encodeURIComponent(p.name)}">
                            <span data-testid="autocomplete-entry-text">${esc(p.name)}</span>
                          </a>
                        </div>`
                      : `<button type="button" class="ic-search-entry" role="option" data-testid="autocomplete-entry-link" data-pick-search="${esc(p.name)}" data-store-slug="${esc(p.storeSlug)}">
                      <span data-testid="autocomplete-entry-text">${esc(p.name)}</span>
                      <span style="color:#72767E;font-size:12px;">${money(p.priceCents)}</span>
                    </button>`,
                  )
                  .join("")}
              </div>`
            : ""
        }
      </div>

      ${
        activeStore
          ? `<div class="ic-service-toggle" role="group" aria-label="service type">
              <button type="button" data-service-type="delivery" aria-pressed="${st.serviceType === "delivery"}">Delivery</button>
              <button type="button" data-service-type="pickup" aria-pressed="${st.serviceType === "pickup"}">Pickup</button>
            </div>`
          : ""
      }

      <button type="button" class="ic-addr-btn" id="ic-addr-btn" data-testid="address-button" aria-haspopup="dialog" aria-label="current address: ${esc(st.address.zip)}. Or select a new address.">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>
        <span>${esc(st.address.zip)}</span>
      </button>

      <div class="ic-header-actions">
        ${
          st.signedIn
            ? `<button type="button" class="ic-btn-secondary" id="ic-account-btn" aria-label="Account menu">${esc(st.user.displayName.split(" ")[0])}</button>`
            : `<button type="button" class="ic-btn-secondary" id="ic-login-open" data-testid="auth-buttons-login">Log in</button>
               <button type="button" class="ic-btn-primary" id="ic-signup-open" data-testid="auth-buttons-signup">Sign up</button>`
        }
        <button
          type="button"
          id="floating-cart-button"
          data-testid="floating-cart-button"
          aria-controls="cart_dialog"
          aria-haspopup="dialog"
          aria-label="${esc(cartAria)}"
          class="ic-cart-pill ${st.cartItemCount === 0 ? "empty" : ""}"
        >
          ${st.savingsCents > 0 ? `<span>Saving ${money(st.savingsCents)}</span>` : `<span>View cart</span>`}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm10 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM6.2 6l.9 4.5h10.8l1.6-4.5H6.2zM2 3h3l2.4 12h11.8l2.5-9.5A1 1 0 0 0 20.8 4H5.8L5.3 2H2v1z"/></svg>
          <span id="ic-cart-count">${st.cartItemCount}</span>
        </button>
      </div>
    </header>
  `;
}

function renderProductCard(product) {
  const qty = getCartQty(product.id);
  return `
    <div class="ic-item-card" data-item-card="true" role="group" aria-label="${esc(product.name)}">
      <div class="ic-item-art">
        ${productArtSvg(product.icon)}
        <div class="ic-add-wrap">
          ${
            qty === 0
              ? `<button type="button" class="ic-add-btn" data-testid="addItemButtonExpandingAdd" data-add-item="${esc(product.id)}" aria-label="Add 1 ct ${esc(product.name)}">+ Add</button>`
              : `<div class="ic-stepper" data-testid="addItemButtonExpanding">
                  <button type="button" data-dec-item="${esc(product.id)}" aria-label="${qty === 1 ? `Remove ${esc(product.name)}` : `Decrement quantity of ${esc(product.name)}`}">${qty === 1 ? "×" : "−"}</button>
                  <span class="ic-stepper-qty" data-testid="cartStepper" aria-live="polite">${qty} ct</span>
                  <button type="button" data-inc-item="${esc(product.id)}" aria-label="Increment quantity of ${esc(product.name)}">+</button>
                </div>`
          }
        </div>
      </div>
      <div class="ic-price-row">
        <span class="ic-price-badge">${money(product.priceCents)}</span>
        ${product.origCents > product.priceCents ? `<span class="ic-price-orig">${money(product.origCents)}</span>` : ""}
      </div>
      ${product.badge ? `<div><span class="ic-tag yellow">${esc(product.badge)}</span></div>` : ""}
      ${ui.state.signedIn
        ? `<button type="button" class="ic-item-name ic-product-link" data-product="${esc(product.id)}"
            aria-label="${esc(product.name)} Current price: ${money(product.priceCents)} ${esc(product.name)} ${esc(product.size)}">${esc(product.name)}</button>`
        : `<div class="ic-item-name">${esc(product.name)}</div>`}
      <div class="ic-item-rating" role="img" aria-label="Average rating: ${product.rating} out of 5 stars, based on ${product.reviews} reviews">★ ${product.rating} (${product.reviews})</div>
      <div class="ic-item-size">${esc(product.size)}</div>
    </div>
  `;
}

function renderProduct(product) {
  if (!product || !ui.state.signedIn) {
    return `<main class="ic-container"><h1>${product ? "Log in to view this item" : "Item unavailable"}</h1>
      <a href="/" data-nav="/">Back to stores</a></main>`;
  }
  const store = ui.stores.find((entry) => entry.slug === product.storeSlug);
  return `<main id="main-content" class="ic-container">
    <button type="button" class="ic-btn-secondary" id="ic-product-back">Back</button>
    <section class="ic-product-detail" aria-label="item details">
    <div class="ic-product-info">
      <div class="ic-item-art">${productArtSvg(product.icon)}</div>
      <div>
        <p>${esc(store.name)} · ${esc(product.aisle)}</p>
        <h1>${esc(product.name)}</h1>
        <p>${esc(product.size)}</p>
        <strong class="ic-price-badge">${money(product.priceCents)}</strong>
      </div>
    </div>
    <button type="button" class="ic-nutrition" aria-label="All nutrition info Nutrition" aria-expanded="false" aria-controls="ic-nutrition">Nutrition</button>
    <div id="ic-nutrition" hidden>
      ${product.icon === "milk"
        ? "<p><strong>Sample nutrition for practice only</strong></p><p>1 cup · 150 calories · 8 g protein</p>"
        : "<p>No sample nutrition available.</p>"}
    </div>
    <form class="ic-product-actions">
      <label>Quantity
        <select name="quantity">
          ${Array.from({ length: 9 }, (_, i) => `<option>${i + 1}</option>`).join("")}
          <option value="custom">Custom Amount</option>
        </select>
      </label>
      <label hidden>Custom Amount
        <input name="amount" type="number" min="1" max="10" step="1" required disabled>
      </label>
      <strong aria-live="polite">${money(product.priceCents)}</strong>
      <button type="submit" class="ic-btn-primary">Add to cart</button>
    </form>
    <div role="alert"></div>
    </section>
  </main>`;
}

function bindProduct(product) {
  const section = root.querySelector(".ic-product-detail");
  if (!section) return;
  function back() {
    if (window.history.state?.fromCatalog) window.history.back();
    else {
      window.history.replaceState({ returnProduct: product.id }, "", `/store/s?k=${encodeURIComponent(product.name)}`);
      restoreRoute();
    }
  }
  document.getElementById("ic-product-back").addEventListener("click", back);
  const details = section.querySelector("#ic-nutrition");
  section.querySelector(".ic-nutrition").addEventListener("click", (event) => {
    details.hidden = !details.hidden;
    event.currentTarget.setAttribute("aria-expanded", String(!details.hidden));
  });
  const form = section.querySelector("form");
  const { quantity, amount } = form.elements;
  const add = form.querySelector("button");
  const count = () => amount.disabled ? Number(quantity.value) : amount.valueAsNumber;
  const updatePrice = () => {
    const delta = count();
    add.disabled = !Number.isInteger(delta) || delta < 1 || delta > 10;
    form.querySelector("strong").textContent = add.disabled ? "" : money(product.priceCents * delta);
  };
  quantity.addEventListener("change", () => {
    amount.disabled = quantity.value !== "custom";
    amount.closest("label").hidden = amount.disabled;
    if (!amount.disabled) amount.focus();
    updatePrice();
  });
  amount.addEventListener("input", updatePrice);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (add.disabled) return;
    const delta = count();
    add.disabled = quantity.disabled = amount.disabled = true;
    try {
      const result = await apiPost("/api/instacart/cart/add", { productId: product.id, delta });
      ui.state = result.state;
      if (section.isConnected) back();
      else render();
    } catch (error) {
      section.querySelector('[role="alert"]').textContent = error.message;
      add.disabled = quantity.disabled = false;
      amount.disabled = quantity.value !== "custom";
    }
  });
}

function renderHome() {
  const filteredStores = ui.stores.filter((s) => ui.selectedFilter === "allStores" || s.filters.includes(ui.selectedFilter));
  return `
    <section class="ic-hero" data-testid="AffordabilityHero">
      <div class="ic-hero-inner">
        <h1>Order groceries for delivery or pickup today</h1>
        <div class="ic-hero-cta">
          <button type="button" class="ic-btn-primary" id="ic-hero-cta">${ui.state.signedIn ? "Shop Wegmans now" : "Sign up to get $0 delivery fee*"}</button>
          <p>*Service and other fees apply. 3 orders in 14 days. Excludes restaurants.</p>
        </div>
      </div>
    </section>
    <main id="main-content" class="ic-container">
      <h2 class="ic-section-title" data-testid="stores-area-heading">All stores in <span class="green">${esc(ui.state.address.zip || ui.state.address.cityStateZip || "your area")}</span></h2>
      <section aria-label="Retailer filters">
        <ul class="ic-filter-row">
          ${FILTERS.map(
            (f, idx) => `<li aria-label="filter ${idx + 1} of ${FILTERS.length}">
              <button type="button" class="ic-filter-pill" data-testid="list-filter-button-${esc(f.id)}" data-filter-id="${esc(f.id)}" aria-pressed="${ui.selectedFilter === f.id}">${esc(f.label)}</button>
            </li>`,
          ).join("")}
        </ul>
      </section>
      <div class="ic-store-grid">
        ${filteredStores
          .map(
            (store) => `<a class="ic-store-card" href="/store/${esc(store.slug)}/storefront" data-nav="/store/${esc(store.slug)}/storefront" data-store-card="${esc(store.slug)}">
              <div class="ic-store-badge" style="background:${store.accent};color:${store.color};">${esc(store.name.slice(0, 6))}</div>
              <div class="ic-store-meta">
                <h3>${esc(store.name)}</h3>
                <div class="ic-store-eta">⚡ ${esc(store.eta)} <span class="ic-store-dist">· ${esc(store.distance)}</span></div>
                ${store.pickupEta ? `<div class="ic-store-dist" style="font-size:12px;margin-top:2px;">${esc(store.pickupEta)}</div>` : ""}
                <div class="ic-tag-row">
                  ${store.promo ? `<span class="ic-tag yellow">${esc(store.promo)}</span>` : ""}
                  ${store.tags.map((t) => `<span class="ic-tag ${t === "No markups" ? "yellow" : ""}">${esc(t)}</span>`).join("")}
                </div>
              </div>
            </a>`,
          )
          .join("")}
      </div>
    </main>
  `;
}

function renderStorefront(slug) {
  const store = ui.stores.find((s) => s.slug === slug) || ui.stores[0];
  const q = ui.searchText.trim().toLowerCase();
  const storeProducts = ui.products.filter((p) => {
    if (p.storeSlug !== store.slug) return false;
    if (ui.selectedAisle !== "All" && p.aisle !== ui.selectedAisle) return false;
    if (q && !p.name.toLowerCase().includes(q) && !p.aisle.toLowerCase().includes(q)) return false;
    return true;
  });

  return `
    <div class="ic-storefront-layout">
      <aside class="ic-sidebar" aria-label="Store navigation">
        <div class="ic-sidebar-store">
          <div class="ic-store-badge" style="margin:0 auto;background:${store.accent};color:${store.color};">${esc(store.name.slice(0, 6))}</div>
          <h2>${esc(store.name)}</h2>
          <p>${esc(store.pricingNote)}</p>
        </div>
        <nav class="ic-sidebar-nav">
          <button type="button" class="${ui.selectedAisle === "All" ? "active" : ""}" data-aisle="All">Shop</button>
          <a href="/stub/flyers">Flyers</a>
          <a href="/stub/meals">Meals</a>
        </nav>
        <div class="ic-sidebar-heading">Browse aisles</div>
        <nav class="ic-sidebar-nav" aria-label="Browse aisles">
          ${store.aisles
            .map(
              (aisle) => `<button type="button" class="${ui.selectedAisle === aisle ? "active" : ""}" data-aisle="${esc(aisle)}">${esc(aisle)}</button>`,
            )
            .join("")}
        </nav>
      </aside>
      <main id="main-content" class="ic-main-content">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px;gap:12px;">
          <div>
            <h1 style="margin:0;font-size:24px;font-weight:800;">${esc(store.name)} — <span id="ic-aisle-name"></span></h1>
            <p style="margin:4px 0 0;font-size:13px;color:#108910;font-weight:700;">⚡ ${esc(ui.state.serviceType === "pickup" ? store.pickupEta || "Pickup" : `${store.eta} · Deliver to ${ui.state.address.zip}`)}</p>
          </div>
          <a class="ic-btn-secondary" href="/" data-nav="/">All stores</a>
        </div>
        ${
          storeProducts.length === 0
            ? `<div class="ic-card"><p>No matching items found in ${esc(store.name)}. Clear your search or try another aisle.</p></div>`
            : `<div class="ic-product-grid">${storeProducts.map(renderProductCard).join("")}</div>`
        }
      </main>
    </div>
  `;
}

function renderSearch(query) {
  const q = query.trim().toLowerCase();
  const byStore = ui.stores
    .map((store) => ({
      store,
      items: ui.products.filter(
        (p) =>
          p.storeSlug === store.slug &&
          (!q || p.name.toLowerCase().includes(q) || p.aisle.toLowerCase().includes(q) || store.name.toLowerCase().includes(q)),
      ),
    }))
    .filter((group) => group.items.length > 0);

  return `
    <main id="main-content" class="ic-container">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;">
        <h1 class="ic-section-title" style="margin:0;">Results for "<span data-search-query></span>"</h1>
        <a class="ic-btn-secondary" href="/" data-nav="/">Back to stores</a>
      </div>
      ${
        byStore.length === 0
          ? `<div class="ic-card"><p>No items matched "<span data-search-query></span>". Try searching for "milk", "eggs", "bananas", or "bread".</p></div>`
          : byStore
              .map(
                ({ store, items }) => `<section style="margin-bottom:32px;" aria-label="${esc(store.name)}" data-testid="CrossRetailerResultRowWrapper">
                  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
                    <div style="display:flex;align-items:center;gap:12px;">
                      <div class="ic-store-badge" aria-hidden="true" style="width:44px;height:44px;background:${store.accent};color:${store.color};">${esc(store.name.split(" ").map((word) => word[0]).join("").slice(0, 2))}</div>
                      <div>
                        <a href="/store/${esc(store.slug)}/storefront" data-nav="/store/${esc(store.slug)}/storefront" style="font-size:18px;font-weight:800;color:#242529;text-decoration:none;">${esc(store.name)}</a>
                        <div class="ic-store-eta">⚡ ${esc(store.eta)} · ${esc(store.distance)}</div>
                      </div>
                    </div>
                    <a href="/store/${esc(store.slug)}/storefront" data-nav="/store/${esc(store.slug)}/storefront" style="color:#108910;font-weight:700;text-decoration:none;text-align:right;text-wrap:balance;">Shop ${esc(store.name)}&nbsp;›</a>
                  </div>
                  <div class="ic-product-grid">${items.slice(0, 4).map(renderProductCard).join("")}</div>
                </section>`,
              )
              .join("")
      }
    </main>
  `;
}

function renderCheckout() {
  const st = ui.state;
  const pickup = st.serviceType === "pickup";
  const service = pickup ? "Pickup" : "Delivery";
  const tips = [
    { label: "$2", cents: 200 },
    { label: "$4", cents: 400 },
    { label: "$6", cents: 600 },
    { label: "$8", cents: 800 },
    { label: "No tip", cents: 0 },
  ];

  if (st.cartItemCount === 0) {
    return `
      <main id="main-content" class="ic-container">
        <div class="ic-card" style="max-width:540px;margin:24px auto;text-align:center;">
          <h2>Your cart is empty</h2>
          <p>Add items from a local store before checking out.</p>
          <a class="ic-btn-primary" href="/store/wegmans/storefront" data-nav="/store/wegmans/storefront">Shop Wegmans</a>
        </div>
      </main>
    `;
  }

  return `
    <main id="main-content" class="ic-container">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px;">
        <h1 class="ic-section-title" style="margin:0;">Checkout</h1>
        <a class="ic-btn-secondary" href="/store/${esc(st.activeStoreSlug)}/storefront" data-nav="/store/${esc(st.activeStoreSlug)}/storefront">Back to store</a>
      </div>
      ${ui.checkoutError ? `<div class="ic-alert" role="alert">${esc(ui.checkoutError)}</div>` : ""}
      ${
        !st.signedIn
          ? `<div class="ic-alert" role="alert">Please log in before placing your order. <button type="button" class="ic-btn-primary" id="ic-checkout-login-btn" style="height:34px;margin-left:10px;">Log in</button></div>`
          : ""
      }
      <div class="ic-checkout-grid">
        <div>
          ${pickup ? `<section class="ic-card" aria-label="Pickup location">
            <h3>1. Pickup location</h3>
            <p>Pickup at ${esc(st.cartStoreNames)}</p>
          </section>` : `<section class="ic-card" aria-label="Delivery address">
            <h3>1. Delivery address</h3>
            <p style="margin:0 0 8px;font-weight:700;">${esc(st.address.street)}</p>
            <p style="margin:0 0 12px;color:#56595E;">${esc(st.address.cityStateZip)}</p>
            <div class="ic-field" style="margin-bottom:0;">
              <label for="ic-delivery-instructions">Delivery instructions</label>
              <input id="ic-delivery-instructions" class="ic-input" aria-label="Delivery Instructions" value="${esc(st.address.instructions)}">
            </div>
          </section>`}

          <section class="ic-card" aria-label="${service} time">
            <h3>2. ${service} time</h3>
            <div class="ic-radio-list" role="radiogroup" aria-label="${service} window">
              ${ui.deliveryWindows
                .map(
                  (w) => `<label class="ic-radio-option ${st.deliveryWindow === w.id ? "selected" : ""}">
                    <span>
                      <input type="radio" name="deliveryWindow" value="${esc(w.id)}" ${st.deliveryWindow === w.id ? "checked" : ""}>
                      <strong>${esc(w.label)}</strong> · ${esc(w.subtitle)}
                    </span>
                    <strong>${pickup || w.feeCents === 0 || (w.id === "standard" && st.subtotalCents >= 3500) ? "Free" : money(w.feeCents)}</strong>
                  </label>`,
                )
                .join("")}
            </div>
          </section>

          <section class="ic-card" aria-label="Payment method">
            <h3>3. Payment method</h3>
            <p style="margin:0;font-weight:700;">${esc(st.paymentMethod)}</p>
            <button type="button" id="ic-change-card" class="ic-tip-pill">Use Visa ending in ${st.paymentMethod.endsWith("4242") ? "0002" : "4242"}</button>
            <p style="margin:4px 0 0;font-size:13px;color:#56595E;">Your selected payment method covers the order total, including fees.</p>
          </section>

          <section class="ic-card" aria-label="Shopper tip">
            <h3>4. Shopper tip</h3>
            <div class="ic-tip-pills">
              ${tips
                .map(
                  (t) => `<button type="button" class="ic-tip-pill" data-tip-cents="${t.cents}" aria-pressed="${st.tipCents === t.cents}">${esc(t.label)}</button>`,
                )
                .join("")}
            </div>
            <p style="margin:0;font-size:12px;color:#56595E;">Shoppers can see the tip amount before they accept a batch.</p>
          </section>
        </div>

        <aside class="ic-card" aria-label="Order summary" style="position:sticky;top:96px;">
          <h3>Order summary (${st.cartItemCount} ${st.cartItemCount === 1 ? "item" : "items"})</h3>
          <div style="margin-bottom:12px;">
            ${st.cart
              .map(
                (item) => `<div class="ic-summary-row"><span>${item.qty} × ${esc(item.name)}</span><span>${money(item.lineCents)}</span></div>`,
              )
              .join("")}
          </div>
          <div class="ic-summary-row"><span>Subtotal</span><span>${money(st.subtotalCents)}</span></div>
          <div class="ic-summary-row"><span>${service} Fee</span><span>${st.deliveryFeeCents === 0 ? "Free" : money(st.deliveryFeeCents)}</span></div>
          <div class="ic-summary-row"><span>Service Fee</span><span>${money(st.serviceFeeCents)}</span></div>
          <div class="ic-summary-row"><span>Estimated tax</span><span>${money(st.taxCents)}</span></div>
          <div class="ic-summary-row"><span>Shopper tip</span><span>${money(st.tipCents)}</span></div>
          <div class="ic-summary-row total"><span>Total</span><span>${money(st.totalCents)}</span></div>
          <button
            type="button"
            id="ic-place-order-btn"
            data-testid="place-order-button"
            class="ic-btn-primary"
            style="width:100%;height:50px;margin-top:16px;font-size:16px;"
          >Place order · Pay ${money(st.totalCents)}</button>
        </aside>
      </div>
    </main>
  `;
}

function renderOrderConfirmation(orderId) {
  const order = ui.state.orders.find((o) => o.id === orderId);
  if (!order) {
    return `<main id="main-content" class="ic-container"><div class="ic-confirm-card"><h1>Order not found</h1><a class="ic-btn-primary" href="/" data-nav="/">Continue shopping</a></div></main>`;
  }
  return `
    <main id="main-content" class="ic-container">
      <div class="ic-confirm-card" role="status" aria-live="polite">
        <div class="ic-confirm-badge" aria-label="Order confirmed">✓ Order confirmed</div>
        <h1 style="margin:0 0 6px;font-size:28px;font-weight:800;">Thanks for your order!</h1>
        <p style="margin:0 0 18px;color:#56595E;">Order <strong>${esc(order.id)}</strong> from <strong>${esc(order.storeName)}</strong> · ${esc(order.deliveryWindow)} (${esc(order.deliveryWindowTime)})</p>
        <div class="ic-card">
          <h3>Items (${order.items.reduce((n, i) => n + i.qty, 0)})</h3>
          ${order.items.map((i) => `<div class="ic-summary-row"><span>${i.qty} × ${esc(i.name)}</span><span>${money(i.lineCents)}</span></div>`).join("")}
          <div class="ic-summary-row total"><span>Total charged (${esc(order.paymentMethod)})</span><span>${money(order.totalCents)}</span></div>
        </div>
        <p style="font-size:13px;color:#56595E;">${order.serviceType === "pickup"
          ? `Pickup at ${esc(order.storeName)}.`
          : `Delivering to ${esc(order.address.street)}, ${esc(order.address.cityStateZip)} (${esc(order.address.instructions)}).`}</p>
        <a class="ic-btn-primary" href="/" data-nav="/">Continue shopping</a>
      </div>
    </main>
  `;
}

function renderOverlays() {
  const st = ui.state;
  const parts = [];

  if (ui.drawer === "menu") {
    parts.push(`
      <div class="ic-overlay drawer-left" id="ic-overlay-backdrop">
        <div class="ic-drawer left" role="dialog" aria-modal="true" aria-label="Main menu">
          <div class="ic-drawer-header">
            <span class="ic-logo">${carrotLogoSvg()}<span>instacart</span></span>
            <button type="button" class="ic-icon-btn" id="ic-close-drawer" data-testid="close-button" aria-label="Close main menu">×</button>
          </div>
          <div class="ic-drawer-body">
            ${
              st.signedIn
                ? `<div style="padding:8px 12px 16px;border-bottom:1px solid #E8E9EB;margin-bottom:12px;">
                    <div style="font-weight:800;font-size:16px;">${esc(st.user.displayName)}</div>
                    <div style="font-size:13px;color:#56595E;">${esc(st.user.email)}</div>
                  </div>`
                : ""
            }
            <nav class="ic-sidebar-nav">
              <a href="/" data-nav="/">Stores</a>
              <a href="/store/wegmans/storefront" data-nav="/store/wegmans/storefront">Wegmans</a>
              <a href="/store/food-bazaar/storefront" data-nav="/store/food-bazaar/storefront">Food Bazaar</a>
              <a href="/stub/instacart-plus">Your Instacart+</a>
              <a href="/stub/help-center">Help Center</a>
              ${
                st.signedIn
                  ? `<button type="button" id="ic-logout-trigger" style="color:#DE3534;">Log out</button>`
                  : `<button type="button" id="ic-drawer-login">Log in</button>`
              }
            </nav>
          </div>
        </div>
      </div>
    `);
  }

  if (ui.drawer === "cart") {
    parts.push(`
      <div class="ic-overlay drawer-right" id="ic-overlay-backdrop">
        <div id="cart_dialog" class="ic-drawer" role="dialog" aria-modal="true" aria-labelledby="cart_dialog_title">
          <div class="ic-drawer-header">
            <div>
              <h2 id="cart_dialog_title">Personal Cart</h2>
              <div style="font-size:12px;color:#56595E;">${st.serviceType === "pickup" ? "Pickup" : "Delivery"} · ${esc(st.address.zip)}</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              ${st.cartItemCount > 0 ? `<button type="button" class="ic-remove-link" id="ic-open-clear-cart" data-testid="delete-cart-button">Empty cart</button>` : ""}
              <button type="button" class="ic-icon-btn" id="ic-close-drawer" aria-label="Close Cart">×</button>
            </div>
          </div>
          <div class="ic-drawer-body">
            ${
              st.cartItemCount === 0
                ? `<div style="text-align:center;padding:48px 16px;">
                    <p style="font-size:16px;font-weight:700;margin:0 0 8px;">Your cart is empty</p>
                    <p style="font-size:14px;color:#56595E;margin:0 0 18px;">Add items from a store to get started.</p>
                    <button type="button" class="ic-btn-primary" id="ic-close-empty-cart">Start shopping</button>
                  </div>`
                : st.cart
                    .map(
                      (item) => `<div class="ic-cart-row" data-cart-item="${esc(item.productId)}">
                        <div class="ic-cart-row-info">
                          <div class="ic-cart-row-name">${esc(item.name)}</div>
                          <div class="ic-cart-row-meta">${esc(item.size)} · ${money(item.priceCents)} each</div>
                          <button type="button" class="ic-remove-link" data-remove-item="${esc(item.productId)}" aria-label="Remove ${esc(item.name)}">Remove</button>
                        </div>
                        <div class="ic-stepper">
                          <button type="button" data-dec-item="${esc(item.productId)}" aria-label="Decrement quantity of ${esc(item.name)}">−</button>
                          <span class="ic-stepper-qty">${item.qty}</span>
                          <button type="button" data-inc-item="${esc(item.productId)}" aria-label="Increment quantity of ${esc(item.name)}">+</button>
                        </div>
                        <strong style="min-width:56px;text-align:right;">${money(item.lineCents)}</strong>
                      </div>`,
                    )
                    .join("")
            }
          </div>
          ${
            st.cartItemCount > 0
              ? `<div class="ic-drawer-footer">
                  <div class="ic-summary-row"><span>Subtotal</span><strong>${money(st.subtotalCents)}</strong></div>
                  <div class="ic-summary-row"><span>${st.serviceType === "pickup" ? "Pickup" : "Delivery"} Fee</span><span>${st.deliveryFeeCents === 0 ? "Free" : money(st.deliveryFeeCents)}</span></div>
                  <button type="button" id="ic-go-checkout" data-testid="go-to-checkout" class="ic-btn-primary" style="width:100%;height:48px;margin-top:12px;">
                    Go to checkout · ${money(st.subtotalCents)}
                  </button>
                </div>`
              : ""
          }
        </div>
      </div>
    `);
  }

  if (ui.modal === "auth") {
    parts.push(`
      <div class="ic-overlay" id="ic-overlay-backdrop">
        <div id="auth_modal_wrapper" data-testid="authModalWrapper" class="ic-modal" role="dialog" aria-modal="true" aria-labelledby="ic-auth-title">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;">
            <button type="button" class="ic-icon-btn" id="ic-close-modal" aria-label="Close">×</button>
            <button type="button" class="ic-btn-secondary" style="height:34px;font-size:13px;" id="ic-toggle-auth-mode" data-testid="${ui.authMode === "login" ? "auth-toggle-signup" : "auth-toggle-login"}">${ui.authMode === "login" ? "Sign up" : "Log in"}</button>
          </div>
          <h2 id="ic-auth-title" style="text-align:center;">${ui.authMode === "login" ? "Log in" : "Sign up"}</h2>
          ${ui.authError ? `<div class="ic-alert" role="alert">${esc(ui.authError)}</div>` : ""}
          <form id="ic-auth-form">
            <div class="ic-field">
              <label for="ic-email">Email address</label>
              <input id="ic-email" name="email" type="email" class="ic-input" placeholder="Enter your email address" autocomplete="username" required>
            </div>
            <div class="ic-field">
              <label for="ic-password">Password</label>
              <input id="ic-password" name="password" type="password" class="ic-input" placeholder="Enter your password" autocomplete="current-password" required>
            </div>
            <button type="submit" class="ic-btn-primary" style="width:100%;height:48px;">${ui.authMode === "login" ? "Log in" : "Continue"}</button>
          </form>
        </div>
      </div>
    `);
  }

  if (ui.modal === "address") {
    parts.push(`
      <div class="ic-overlay" id="ic-overlay-backdrop">
        <div class="ic-modal" role="dialog" aria-modal="true" aria-labelledby="ic-addr-title">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
            <button type="button" class="ic-icon-btn" id="ic-close-modal" aria-label="Close">×</button>
            <h2 id="ic-addr-title" style="margin:0;">Addresses</h2>
            <span style="width:40px;"></span>
          </div>
          <form id="ic-address-form">
            <div class="ic-field">
              <label for="ic-addr-street">Street address</label>
              <input id="ic-addr-street" data-testid="address-search-test-id" class="ic-input" placeholder="Search for a new address" value="${esc(st.address.street)}" required>
            </div>
            <div class="ic-field">
              <label for="ic-addr-city">City, state and ZIP</label>
              <input id="ic-addr-city" class="ic-input" value="${esc(st.address.cityStateZip)}" pattern=".*\\d{5}\\s*" title="End with a 5-digit ZIP code" required>
            </div>
            <button type="submit" class="ic-btn-primary" style="width:100%;">Save address</button>
          </form>
        </div>
      </div>
    `);
  }

  if (ui.modal === "clear-cart") {
    parts.push(`
      <div class="ic-overlay" id="ic-overlay-backdrop">
        <div class="ic-modal" role="dialog" aria-modal="true" aria-labelledby="ic-clear-title">
          <h2 id="ic-clear-title">Empty your cart?</h2>
          <p style="margin:0 0 20px;color:#56595E;">All ${st.cartItemCount} items will be removed from your cart.</p>
          <div style="display:flex;justify-content:flex-end;gap:10px;">
            <button type="button" class="ic-btn-secondary" id="ic-cancel-clear-cart" data-testid="cancel-delete-cart-button">Cancel</button>
            <button type="button" class="ic-btn-danger" id="ic-confirm-clear-cart" data-testid="delete-cart-button">Empty cart</button>
          </div>
        </div>
      </div>
    `);
  }

  if (ui.modal === "logout-confirm") {
    parts.push(`
      <div class="ic-overlay" id="ic-overlay-backdrop">
        <div class="ic-modal" role="dialog" aria-modal="true" aria-labelledby="ic-logout-title">
          <h2 id="ic-logout-title">Log out</h2>
          <p style="margin:0 0 20px;color:#56595E;">Are you sure you want to log out?</p>
          <div style="display:flex;justify-content:flex-end;gap:10px;">
            <button type="button" class="ic-btn-secondary" id="ic-close-modal">Cancel</button>
            <button type="button" class="ic-btn-danger" id="ic-confirm-logout">Log out</button>
          </div>
        </div>
      </div>
    `);
  }

  return parts.join("");
}

function renderFooter() {
  return `
    <footer class="ic-footer">
      <div class="ic-footer-inner">
        <div>
          <a href="/stub/instacart-business">Instacart Business</a>
          <a href="/stub/gift-cards">Gift cards</a>
          <a href="/stub/careers">Careers</a>
          <a href="/stub/help-center">Help Center</a>
        </div>
        <div>© 2026 Instacart</div>
      </div>
    </footer>
  `;
}

function render() {
  if (!ui.state) return;
  const route = currentRoute();
  let bodyHtml = "";
  if (route.kind === "home") bodyHtml = renderHome();
  else if (route.kind === "storefront") bodyHtml = renderStorefront(route.slug);
  else if (route.kind === "search") bodyHtml = renderSearch(route.q);
  else if (route.kind === "product") bodyHtml = renderProduct(ui.products.find((item) => item.id === route.id));
  else if (route.kind === "checkout") bodyHtml = renderCheckout();
  else if (route.kind === "order") bodyHtml = renderOrderConfirmation(route.id);

  root.innerHTML = `${renderHeader(route)}${bodyHtml}${renderFooter()}${renderOverlays()}`;
  if (route.kind === "search") {
    root.querySelectorAll("[data-search-query]").forEach((label) => {
      label.textContent = route.q || "all groceries";
    });
  }
  const aisle = document.getElementById("ic-aisle-name");
  if (aisle) aisle.textContent = ui.selectedAisle === "All" ? "Popular items" : ui.selectedAisle;
  bindEvents(route);
}

function bindEvents(route) {
  root.querySelectorAll("[data-nav]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      ui.drawer = null;
      ui.modal = null;
      navigate(el.getAttribute("data-nav"));
    });
  });

  const dismissPromo = document.getElementById("ic-dismiss-promo");
  if (dismissPromo) dismissPromo.addEventListener("click", () => { ui.promoDismissed = true; render(); });

  const menuBtn = document.getElementById("ic-menu-btn");
  if (menuBtn) menuBtn.addEventListener("click", () => { ui.drawer = "menu"; render(); });

  const acctBtn = document.getElementById("ic-account-btn");
  if (acctBtn) acctBtn.addEventListener("click", () => { ui.drawer = "menu"; render(); });

  const loginOpen = document.getElementById("ic-login-open");
  if (loginOpen) loginOpen.addEventListener("click", () => { ui.authMode = "login"; ui.authError = ""; ui.modal = "auth"; render(); });

  const signupOpen = document.getElementById("ic-signup-open");
  if (signupOpen) signupOpen.addEventListener("click", () => { ui.authMode = "signup"; ui.authError = ""; ui.modal = "auth"; render(); });

  const drawerLogin = document.getElementById("ic-drawer-login");
  if (drawerLogin) drawerLogin.addEventListener("click", () => { ui.drawer = null; ui.authMode = "login"; ui.authError = ""; ui.modal = "auth"; render(); });

  const checkoutLoginBtn = document.getElementById("ic-checkout-login-btn");
  if (checkoutLoginBtn) checkoutLoginBtn.addEventListener("click", () => { ui.authMode = "login"; ui.authError = ""; ui.modal = "auth"; render(); });

  const heroCta = document.getElementById("ic-hero-cta");
  if (heroCta) {
    heroCta.addEventListener("click", () => {
      if (ui.state.signedIn) navigate("/store/wegmans/storefront");
      else { ui.authMode = "signup"; ui.authError = ""; ui.modal = "auth"; render(); }
    });
  }

  const cartBtn = document.getElementById("floating-cart-button");
  if (cartBtn) cartBtn.addEventListener("click", () => { ui.drawer = "cart"; render(); });

  const addrBtn = document.getElementById("ic-addr-btn");
  if (addrBtn) addrBtn.addEventListener("click", () => { ui.modal = "address"; render(); });

  const searchInput = document.getElementById("search-bar-input");
  function clearQuery() {
    ui.searchText = "";
    ui.searchOpen = false;
    render();
    document.getElementById("search-bar-input")?.focus();
  }
  if (searchInput) {
    searchInput.value = ui.searchText;
    searchInput.addEventListener("input", () => {
      ui.searchText = searchInput.value;
      ui.searchOpen = ui.searchText.trim().length > 0;
      render();
      const restored = document.getElementById("search-bar-input");
      if (restored) {
        restored.focus();
        restored.setSelectionRange(ui.searchText.length, ui.searchText.length);
      }
    });
    if (isCatalogSearch(route)) {
      const options = root.querySelectorAll("#ic-suggestions [role=option]");
      let active = -1;
      searchInput.addEventListener("keydown", (event) => {
        if (event.isComposing) return;
        if (event.key === "Escape") {
          event.preventDefault();
          clearQuery();
          return;
        }
        if (!options.length || !["ArrowDown", "ArrowUp"].includes(event.key)) return;
        event.preventDefault();
        options[active]?.setAttribute("aria-selected", "false");
        active = event.key === "ArrowDown"
          ? (active + 1) % options.length
          : active <= 0 ? options.length - 1 : active - 1;
        const option = options[active];
        option.setAttribute("aria-selected", "true");
        searchInput.setAttribute("aria-activedescendant", option.id);
        searchInput.value = option.dataset.pickSearch;
        option.scrollIntoView({ block: "nearest" });
      });
    }
  }

  const clearSearch = document.getElementById("ic-clear-search");
  if (clearSearch) clearSearch.addEventListener("click", clearQuery);

  const searchForm = document.getElementById("ic-search-form");
  if (searchForm) {
    searchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      ui.searchText = searchInput.value;
      ui.searchOpen = false;
      if (route.kind === "storefront") {
        render();
      } else {
        navigate(`/store/s?k=${encodeURIComponent(ui.searchText.trim())}`);
      }
    });
  }

  root.querySelectorAll("[data-pick-search]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.preventDefault();
      ui.searchText = btn.getAttribute("data-pick-search") || "";
      ui.searchOpen = false;
      const storeSlug = btn.getAttribute("data-store-slug");
      if (route.kind === "storefront") render();
      else if (storeSlug) navigate(`/store/${storeSlug}/storefront`);
      else navigate(`/store/s?k=${encodeURIComponent(ui.searchText)}`);
    });
  });

  root.querySelectorAll("[data-filter-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.selectedFilter = btn.getAttribute("data-filter-id") || "allStores";
      render();
    });
  });

  root.querySelectorAll("[data-aisle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.selectedAisle = btn.getAttribute("data-aisle") || "All";
      render();
    });
  });

  root.querySelectorAll("[data-service-type]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const res = await apiPost("/api/instacart/service-type", { serviceType: btn.getAttribute("data-service-type") });
      ui.state = res.state;
      render();
    });
  });

  if (route.kind === "product") bindProduct(ui.products.find((item) => item.id === route.id));
  root.querySelectorAll("[data-product]").forEach((btn) => {
    btn.addEventListener("click", () => {
      window.history.replaceState({ returnProduct: btn.dataset.product, searchText: ui.searchText, aisle: ui.selectedAisle }, "");
      navigate(`/products/${encodeURIComponent(btn.dataset.product)}`, { fromCatalog: true, searchText: ui.searchText });
      document.getElementById("ic-product-back")?.focus();
    });
  });

  root.querySelectorAll("[data-add-item]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const res = await apiPost("/api/instacart/cart/add", { productId: btn.getAttribute("data-add-item"), delta: 1 });
      ui.state = res.state;
      render();
    });
  });

  root.querySelectorAll("[data-inc-item]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const res = await apiPost("/api/instacart/cart/add", { productId: btn.getAttribute("data-inc-item"), delta: 1 });
      ui.state = res.state;
      render();
    });
  });

  root.querySelectorAll("[data-dec-item]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const res = await apiPost("/api/instacart/cart/add", { productId: btn.getAttribute("data-dec-item"), delta: -1 });
      ui.state = res.state;
      render();
    });
  });

  root.querySelectorAll("[data-remove-item]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const res = await apiPost("/api/instacart/cart/set", { productId: btn.getAttribute("data-remove-item"), qty: 0 });
      ui.state = res.state;
      render();
    });
  });

  const closeDrawer = document.getElementById("ic-close-drawer");
  if (closeDrawer) closeDrawer.addEventListener("click", () => { ui.drawer = null; render(); });

  const closeEmptyCart = document.getElementById("ic-close-empty-cart");
  if (closeEmptyCart) closeEmptyCart.addEventListener("click", () => { ui.drawer = null; navigate("/store/wegmans/storefront"); });

  const closeModal = document.getElementById("ic-close-modal");
  if (closeModal) closeModal.addEventListener("click", () => { ui.modal = null; render(); });

  const toggleAuth = document.getElementById("ic-toggle-auth-mode");
  if (toggleAuth) toggleAuth.addEventListener("click", () => { ui.authMode = ui.authMode === "login" ? "signup" : "login"; ui.authError = ""; render(); });

  const authForm = document.getElementById("ic-auth-form");
  if (authForm) {
    authForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      ui.authError = "";
      try {
        const res = await apiPost("/api/instacart/login", {
          email: document.getElementById("ic-email").value,
          password: document.getElementById("ic-password").value,
        });
        ui.state = res.state;
        ui.modal = null;
        ui.checkoutError = "";
        render();
      } catch (err) {
        ui.authError = err.message;
        render();
      }
    });
  }

  const addrForm = document.getElementById("ic-address-form");
  if (addrForm) {
    addrForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const cityStateZip = document.getElementById("ic-addr-city").value.trim();
      const res = await apiPost("/api/instacart/address", {
        street: document.getElementById("ic-addr-street").value,
        cityStateZip,
        zip: cityStateZip.slice(-5),
      });
      ui.state = res.state;
      ui.modal = null;
      render();
    });
  }

  const openClearCart = document.getElementById("ic-open-clear-cart");
  if (openClearCart) openClearCart.addEventListener("click", () => { ui.modal = "clear-cart"; render(); });

  const cancelClearCart = document.getElementById("ic-cancel-clear-cart");
  if (cancelClearCart) cancelClearCart.addEventListener("click", () => { ui.modal = null; render(); });

  const confirmClearCart = document.getElementById("ic-confirm-clear-cart");
  if (confirmClearCart) {
    confirmClearCart.addEventListener("click", async () => {
      const res = await apiPost("/api/instacart/cart/clear");
      ui.state = res.state;
      ui.modal = null;
      render();
    });
  }

  const logoutTrigger = document.getElementById("ic-logout-trigger");
  if (logoutTrigger) logoutTrigger.addEventListener("click", () => { ui.drawer = null; ui.modal = "logout-confirm"; render(); });

  const confirmLogout = document.getElementById("ic-confirm-logout");
  if (confirmLogout) {
    confirmLogout.addEventListener("click", async () => {
      const res = await apiPost("/api/instacart/logout");
      ui.state = res.state;
      ui.modal = null;
      render();
    });
  }

  const goCheckout = document.getElementById("ic-go-checkout");
  if (goCheckout) {
    goCheckout.addEventListener("click", () => {
      ui.drawer = null;
      navigate("/store/checkout");
    });
  }

  const placeOrderBtn = document.getElementById("ic-place-order-btn");
  const changeCard = document.getElementById("ic-change-card");
  const updateCheckout = async (changes) => {
    if (placeOrderBtn) placeOrderBtn.disabled = true;
    if (changeCard) changeCard.disabled = true;
    try {
      const res = await apiPost("/api/instacart/checkout/update", changes);
      ui.state = res.state;
      ui.checkoutError = "";
    } catch (err) {
      ui.checkoutError = err.message;
    }
    render();
  };

  root.querySelectorAll('input[name="deliveryWindow"]').forEach((radio) => {
    radio.addEventListener("change", () => updateCheckout({ deliveryWindow: radio.value }));
  });
  root.querySelectorAll("[data-tip-cents]").forEach((btn) => {
    btn.addEventListener("click", () => updateCheckout({ tipCents: Number(btn.getAttribute("data-tip-cents")) }));
  });

  const instrInput = document.getElementById("ic-delivery-instructions");
  if (instrInput) {
    instrInput.addEventListener("change", () => updateCheckout({ instructions: instrInput.value }));
  }

  if (changeCard) {
    changeCard.addEventListener("click", () => {
      const paymentMethod = ui.state.paymentMethod.endsWith("4242") ? "Visa •••• 0002" : "Visa •••• 4242";
      return updateCheckout({ paymentMethod });
    });
  }
  if (placeOrderBtn) {
    const { checkoutRevision } = ui.state;
    placeOrderBtn.addEventListener("click", async () => {
      placeOrderBtn.disabled = true;
      if (changeCard) changeCard.disabled = true;
      ui.checkoutError = "";
      try {
        const res = await apiPost("/api/instacart/checkout/place-order", { checkoutRevision });
        ui.state = res.state;
        navigate(`/store/orders/${encodeURIComponent(res.order.id)}`);
      } catch (err) {
        ui.checkoutError = err.message;
        if (err.status === 400 || err.status === 409) {
          ui.state = (await apiGet("/api/instacart/bootstrap")).state;
        }
        render();
      }
    });
  }
}

async function init() {
  const data = await apiGet("/api/instacart/bootstrap");
  ui.state = data.state;
  ui.stores = data.stores;
  ui.products = data.products;
  ui.deliveryWindows = data.deliveryWindows;
  window.addEventListener("popstate", restoreRoute);
  restoreRoute();
}

init();
