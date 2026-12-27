const root = document.getElementById("uber-root");

const RIDER_OPTIONS = ["For me", "For a family member", "For a guest"];

const ui = {
  state: null,
  places: [],
  pickupQuery: "",
  dropoffQuery: "",
  activeInput: null,
  profileMenuOpen: false,
  riderMenuOpen: false,
  lastRoute: null,
  modal: null,
  loginStep: "email",
  loginEmail: "",
  loginError: "",
  errorMsg: "",
  canceledBanner: false,
  mapZoom: 1,
};

function esc(v) {
  return String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function money(cents) {
  return `$${((Number(cents) || 0) / 100).toFixed(2)}`;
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
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function currentRoute() {
  const p = window.location.pathname;
  if (p === "/login") return "login";
  if (p === "/go/pickup") return "pickup";
  if (p === "/go/drop") return "drop";
  if (p === "/go/product-selection") return "products";
  if (p === "/go/dispatching") return "dispatching";
  if (p === "/go/select-time") return "select-time";
  return "home";
}

function navigate(path) {
  window.history.pushState({}, "", path);
  ui.profileMenuOpen = false;
  ui.riderMenuOpen = false;
  ui.activeInput = null;
  render();
}

function carSvg(kind) {
  const body = kind === "black" ? "#111111" : kind === "xl" ? "#374151" : "#E5E7EB";
  const stroke = kind === "black" ? "#000000" : "#111111";
  return `<svg width="64" height="36" viewBox="0 0 64 36" fill="none" aria-hidden="true">
    <path d="M10 22L16 12H44L54 22H10Z" fill="${body}" stroke="${stroke}" stroke-width="1.8"/>
    <rect x="6" y="21" width="52" height="8" rx="3" fill="${body}" stroke="${stroke}" stroke-width="1.8"/>
    <circle cx="18" cy="29" r="4.5" fill="#111111"/>
    <circle cx="46" cy="29" r="4.5" fill="#111111"/>
  </svg>`;
}

function pickupText(ride, soon) {
  return ride.pickupTime === "Pickup now" ? soon : `Pickup ${ride.pickupTime}`;
}

function renderMap() {
  const st = ui.state;
  const p = st.pickup;
  const d = st.dropoff;
  return `
    <div class="ub-map-box" role="region" aria-label="Map">
      <svg width="100%" height="100%" viewBox="0 0 700 620" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="transform:scale(${ui.mapZoom});transform-origin:center;">
        <rect width="700" height="620" fill="#EFF3F7"/>
        <path d="M0 0 H155 V620 H0 Z" fill="#C4DCF6"/>
        <path d="M460 0 C490 220 475 410 520 620 H700 V0 Z" fill="#C4DCF6"/>
        <rect x="295" y="75" width="120" height="150" rx="8" fill="#CBEBC7"/>
        <rect x="195" y="455" width="95" height="90" rx="8" fill="#CBEBC7"/>
        <g stroke="#FFFFFF" stroke-width="5">
          <line x1="155" y1="140" x2="475" y2="140"/>
          <line x1="155" y1="230" x2="475" y2="230"/>
          <line x1="155" y1="315" x2="475" y2="315"/>
          <line x1="155" y1="400" x2="480" y2="400"/>
          <line x1="155" y1="490" x2="495" y2="490"/>
          <line x1="220" y1="0" x2="220" y2="620"/>
          <line x1="290" y1="0" x2="290" y2="620"/>
          <line x1="365" y1="0" x2="365" y2="620"/>
          <line x1="435" y1="0" x2="435" y2="620"/>
        </g>
        <text x="315" y="155" fill="#2E6B3E" font-size="13" font-weight="700">CENTRAL PARK</text>
        <text x="235" y="340" fill="#525252" font-size="12" font-weight="600">MIDTOWN</text>
        <text x="210" y="510" fill="#525252" font-size="12" font-weight="600">BROOKLYN</text>
        ${
          p && d
            ? `<path d="M ${p.x} ${p.y} Q ${(p.x + d.x) / 2 - 40} ${(p.y + d.y) / 2} ${d.x} ${d.y}" fill="none" stroke="#000000" stroke-width="4" stroke-linecap="round"/>`
            : ""
        }
        ${
          p
            ? `<g>
                <circle cx="${p.x}" cy="${p.y}" r="8" fill="#000000"/>
                <circle cx="${p.x}" cy="${p.y}" r="3" fill="#FFFFFF"/>
                <rect x="${p.x + 12}" y="${p.y - 16}" width="170" height="28" rx="6" fill="#FFFFFF" stroke="#E2E2E2"/>
                <text x="${p.x + 22}" y="${p.y + 3}" fill="#000000" font-size="12" font-weight="600">From ${esc(p.addressLine1.slice(0, 18))}</text>
              </g>`
            : ""
        }
        ${
          d
            ? `<g>
                <rect x="${d.x - 7}" y="${d.y - 7}" width="14" height="14" fill="#000000"/>
                <rect x="${d.x - 2.5}" y="${d.y - 2.5}" width="5" height="5" fill="#FFFFFF"/>
                <rect x="${d.x + 12}" y="${d.y - 16}" width="170" height="28" rx="6" fill="#FFFFFF" stroke="#E2E2E2"/>
                <text x="${d.x + 22}" y="${d.y + 3}" fill="#000000" font-size="12" font-weight="600">To ${esc(d.addressLine1.slice(0, 18))}</text>
              </g>`
            : ""
        }
      </svg>
      <div class="ub-map-controls">
        <button type="button" id="ub-zoom-in" aria-label="Zoom in">+</button>
        <button type="button" id="ub-zoom-out" aria-label="Zoom out">−</button>
      </div>
    </div>
  `;
}

function renderHeader(route) {
  const st = ui.state;
  return `
    <header class="ub-header" role="banner">
      <div class="ub-header-left">
        <a class="ub-wordmark" href="/go/home" aria-label="Uber" data-nav="/go/home">Uber</a>
        <nav class="ub-tabs" aria-label="Primary">
          <a class="ub-tab" href="/go/home" aria-label="Ride" aria-current="${route !== "login" ? "page" : "false"}" data-nav="/go/home">Ride</a>
          <a class="ub-tab" href="/stub/rent" aria-label="Rent">Rent</a>
        </nav>
      </div>
      <div class="ub-header-right">
        <button type="button" class="ub-pill-btn" id="ub-activity-btn">${st.activeRide ? esc(pickupText(st.activeRide, `Pickup in ${st.activeRide.etaMin} min`)) : "Activity"}</button>
        ${
          st.signedIn
            ? `<button type="button" class="ub-pill-btn" id="ub-profile-btn" aria-label="Account menu" aria-expanded="${ui.profileMenuOpen}">
                <span>${esc(st.user.displayName.split(" ")[0])}</span>
                <span>▾</span>
              </button>
              ${
                ui.profileMenuOpen
                  ? `<div class="ub-profile-menu" data-testid="user-profile-menu-container" role="menu">
                      <h3>${esc(st.user.displayName)}</h3>
                      <p>★ ${esc(st.user.rating)} · ${esc(st.user.email)}</p>
                      <a class="ub-menu-item" role="menuitem" href="/stub/wallet">Wallet (${esc(st.paymentMethod)})</a>
                      <a class="ub-menu-item" role="menuitem" href="/stub/help">Help</a>
                      <button type="button" class="ub-menu-item danger" role="menuitem" id="ub-signout-trigger" data-tracking-name="LOG_OUT">Sign out</button>
                    </div>`
                  : ""
              }`
            : `<a class="ub-link-btn" href="/login" aria-label="Login" data-nav="/login">Login</a>
               <a class="ub-pill-btn black" href="/login" aria-label="Sign up" data-nav="/login">Sign up</a>`
        }
      </div>
    </header>
  `;
}

function filterPlaces(query) {
  const q = String(query || "").trim().toLowerCase();
  return ui.places.filter(
    (p) => !q || p.addressLine1.toLowerCase().includes(q) || p.addressLine2.toLowerCase().includes(q),
  );
}

function renderHomePanel() {
  const st = ui.state;
  const pickupSuggestions = ui.activeInput === "pickup" ? filterPlaces(ui.pickupQuery) : [];
  const dropoffSuggestions = ui.activeInput === "dropoff" ? filterPlaces(ui.dropoffQuery) : [];
  const canSearch = Boolean(ui.pickupQuery.trim() && ui.dropoffQuery.trim());

  return `
    <section class="ub-panel" aria-label="Get a ride">
      <h1>Get a ride</h1>
      ${ui.canceledBanner ? `<div class="ub-alert" role="status" style="background:#F3F3F3;color:#111111;border-color:#111111;">Your ride has been canceled.</div>` : ""}
      ${ui.errorMsg ? `<div class="ub-alert" role="alert">${esc(ui.errorMsg)}</div>` : ""}

      <div class="ub-pudo-field" data-testid="enhancer-container-pickup">
        <div class="ub-pudo-box" data-testid="pudo-select-v2">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="#000000" data-testid="pickup-icon" role="none"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5" fill="#FFFFFF"/></svg>
          <input
            id="ub-pickup-input"
            class="ub-pudo-input"
            type="search"
            role="combobox"
            autocomplete="off"
            aria-label="${st.pickup ? `Selected ${esc(st.pickup.addressLine1)}. Search for a location` : "Search for a location"}"
            aria-expanded="${pickupSuggestions.length > 0}"
            placeholder="Pickup location"
          >
          ${ui.pickupQuery ? `<button type="button" class="ub-clear-btn" id="ub-clear-pickup" aria-label="Clear value">×</button>` : ""}
        </div>
        ${
          pickupSuggestions.length > 0
            ? `<ul class="ub-suggestions" role="listbox" aria-label="Pickup suggestions">
                ${pickupSuggestions
                  .map(
                    (p) => `<li class="ub-suggestion-item" role="option" tabindex="0" data-testid="pudo-result" data-pick-place="pickup" data-place-id="${esc(p.id)}">
                      <div>
                        <div class="ub-suggestion-title">${esc(p.addressLine1)}</div>
                        <div class="ub-suggestion-sub">${esc(p.addressLine2)}</div>
                      </div>
                    </li>`,
                  )
                  .join("")}
              </ul>`
            : ""
        }
      </div>

      <div class="ub-pudo-field" data-testid="enhancer-container-drop0">
        <div class="ub-pudo-box" data-testid="pudo-select-v2">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="#000000" data-testid="drop-icon" role="none"><rect x="6" y="6" width="12" height="12"/><rect x="10" y="10" width="4" height="4" fill="#FFFFFF"/></svg>
          <input
            id="ub-dropoff-input"
            class="ub-pudo-input"
            type="search"
            role="combobox"
            autocomplete="off"
            aria-label="${st.dropoff ? `Selected ${esc(st.dropoff.addressLine1)}. Search for a location` : "Search for a location"}"
            aria-expanded="${dropoffSuggestions.length > 0}"
            placeholder="Dropoff location"
          >
          ${ui.dropoffQuery ? `<button type="button" class="ub-clear-btn" id="ub-clear-dropoff" aria-label="Clear value">×</button>` : ""}
        </div>
        ${
          dropoffSuggestions.length > 0
            ? `<ul class="ub-suggestions" role="listbox" aria-label="Dropoff suggestions">
                ${dropoffSuggestions
                  .map(
                    (p) => `<li class="ub-suggestion-item" role="option" tabindex="0" data-testid="pudo-result" data-pick-place="dropoff" data-place-id="${esc(p.id)}">
                      <div>
                        <div class="ub-suggestion-title">${esc(p.addressLine1)}</div>
                        <div class="ub-suggestion-sub">${esc(p.addressLine2)}</div>
                      </div>
                    </li>`,
                  )
                  .join("")}
              </ul>`
            : ""
        }
      </div>

      <button type="button" class="ub-row-select" id="ub-time-btn" aria-label="Change pickup time, currently ${esc(st.pickupTime.toLowerCase())}">
        <span>🕒 ${esc(st.pickupTime)}</span>
        <span>▾</span>
      </button>

      <div style="position:relative;">
        <button type="button" class="ub-chip-btn" id="ub-rider-btn" aria-haspopup="menu" aria-expanded="${ui.riderMenuOpen}">👤 ${esc(st.riderFor)} ▾</button>
        ${
          ui.riderMenuOpen
            ? `<div class="ub-profile-menu" data-testid="rider-switcher-menu" role="menu" aria-label="Switch rider" style="left:0;right:auto;top:40px;min-width:220px;">
                ${RIDER_OPTIONS.map(
                  (opt) => `<button type="button" class="ub-menu-item" role="menuitemradio" aria-checked="${st.riderFor === opt}" data-set-rider="${esc(opt)}">${st.riderFor === opt ? "✓ " : ""}${esc(opt)}</button>`,
                ).join("")}
              </div>`
            : ""
        }
      </div>

      <button type="button" class="ub-cta-btn" id="ub-search-btn" aria-label="Search" ${canSearch ? "" : "disabled"}>Search</button>
    </section>
  `;
}

function renderSelectTimePanel() {
  const st = ui.state;
  const options = ["Pickup now", "Today · 2:30 PM", "Today · 4:00 PM", "Tomorrow · 9:00 AM"];
  return `
    <section class="ub-panel" aria-label="Choose pickup time">
      <button type="button" class="ub-link-btn" data-nav="/go/home" style="margin-bottom:8px;">← Back</button>
      <h2>When do you want to be picked up?</h2>
      <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:16px;">
        ${options
          .map(
            (opt) => `<button type="button" class="ub-row-select" data-set-time="${esc(opt)}" style="${st.pickupTime === opt ? "border:2px solid #000000;background:#FFFFFF;" : ""}">${esc(opt)}</button>`,
          )
          .join("")}
      </div>
      <button type="button" class="ub-cta-btn" data-nav="/go/home">Next</button>
    </section>
  `;
}

function renderProductsPanel() {
  const st = ui.state;
  const quotes = st.quotes || [];
  const selected = quotes.find((q) => q.id === st.selectedProductId) || quotes[0];
  if (!st.pickup || !st.dropoff || quotes.length === 0) {
    return `
      <section class="ub-panel">
        <h2>Choose a ride</h2>
        <p>Enter a pickup and dropoff location first to see prices.</p>
        <button type="button" class="ub-cta-btn" data-nav="/go/home">Enter locations</button>
      </section>
    `;
  }

  return `
    <section class="ub-panel" aria-label="Choose a ride">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
        <h1 style="margin:0;">Choose a ride</h1>
        <button type="button" class="ub-link-btn" data-nav="/go/home">Edit</button>
      </div>
      <div class="ub-route-chip" data-testid="bottom-sheet-heading">
        <strong>${esc(st.pickup.addressLine1)} → ${esc(st.dropoff.addressLine1)}</strong>
        <div style="font-size:12px;color:#525252;margin-top:2px;">${esc(st.pickupTime)} · ${selected.miles} mi</div>
      </div>
      ${ui.errorMsg ? `<div class="ub-alert" role="alert">${esc(ui.errorMsg)}</div>` : ""}
      <ul class="ub-ride-list" role="listbox" aria-label="Ride options">
        ${quotes
          .map(
            (q) => `<li class="ub-ride-item" role="option" tabindex="0" data-testid="product_selector.list_item" data-itemid="${esc(q.id)}" aria-selected="${q.id === selected.id}">
              <div style="display:flex;align-items:center;gap:12px;">
                ${carSvg(q.kind)}
                <div>
                  <div class="ub-ride-title">${esc(q.name)} <span class="ub-ride-cap">👤 ${q.capacity}</span></div>
                  <div class="ub-ride-sub">${esc(q.etaText)} · ${esc(q.subtitle)}</div>
                </div>
              </div>
              <div class="ub-ride-fare">${money(q.fareCents)}</div>
            </li>`,
          )
          .join("")}
      </ul>
      <div class="ub-payment-bar" data-testid="payment-selection.payment-bar">
        <span>💳 ${esc(st.paymentMethod)}</span>
        <span style="color:#525252;font-size:12px;">Upfront fare</span>
      </div>
      ${
        st.signedIn
          ? `<button type="button" id="ub-request-btn" data-testid="request_trip_button" class="ub-cta-btn">Request ${esc(selected.name)}</button>`
          : `<button type="button" id="ub-login-to-request" data-testid="unauth-modal-continue-button" class="ub-cta-btn">Log in to request ${esc(selected.name)}</button>`
      }
    </section>
  `;
}

function renderDispatchingPanel() {
  const ride = ui.state.activeRide;
  if (!ride) {
    return `
      <section class="ub-panel">
        <h2>No active ride</h2>
        <p>${ui.canceledBanner ? "Your ride has been canceled." : "Plan a trip to request a ride."}</p>
        <button type="button" class="ub-cta-btn" data-nav="/go/home">Request a new ride</button>
      </section>
    `;
  }

  return `
    <section class="ub-panel" data-testid="trip-request-confirming-card" role="status" aria-live="polite">
      ${ui.errorMsg ? `<div class="ub-alert" role="alert">${esc(ui.errorMsg)}</div>` : ""}
      <span class="ub-status-pill">${esc(ride.productName)} · Confirmed</span>
      <h1 style="margin:0 0 6px;">${esc(pickupText(ride, `Your driver arrives in ${ride.etaMin} min`))}</h1>
      <p style="margin:0 0 16px;color:#525252;font-size:14px;">Trip ${esc(ride.id)} · ${money(ride.fareCents)} (${esc(ride.paymentMethod)})</p>
      <div class="ub-driver-card">
        <div style="font-size:18px;font-weight:700;">${esc(ride.driver.name)} · ★ ${esc(ride.driver.rating)}</div>
        <div style="font-size:14px;color:#525252;margin-top:4px;">${esc(ride.driver.vehicle)} · Plate <strong>${esc(ride.driver.plate)}</strong></div>
        <div style="font-size:13px;color:#111111;margin-top:10px;padding-top:10px;border-top:1px solid #E2E2E2;">
          <div><strong>Pickup:</strong> ${esc(ride.pickup.addressLine1)}</div>
          <div style="margin-top:4px;"><strong>Dropoff:</strong> ${esc(ride.dropoff.addressLine1)}</div>
        </div>
      </div>
      <button type="button" id="ub-cancel-ride-trigger" class="ub-cta-btn danger" data-tracking-name="cancel_ride">Cancel ride</button>
    </section>
  `;
}

function renderLoginPage() {
  return `
    <div class="ub-auth-topbar" data-testid="header-main">
      <a href="/go/home" aria-label="Uber logo" data-nav="/go/home">Uber</a>
    </div>
    <main class="ub-auth-card">
      <h1>${ui.loginStep === "email" ? "What's your phone number or email?" : "Enter your password"}</h1>
      ${ui.loginError ? `<div class="ub-alert" role="alert">${esc(ui.loginError)}</div>` : ""}
      ${
        ui.loginStep === "email"
          ? `<form id="ub-login-email-form">
              <input
                id="PHONE_NUMBER_or_EMAIL_ADDRESS"
                name="email"
                type="text"
                class="ub-auth-input"
                aria-label="Enter phone number or email"
                placeholder="Enter phone number or email"
                autocomplete="username"
                required
              >
              <button id="forward-button" data-testid="forward-button" type="submit" class="ub-cta-btn">
                <span data-testid="next-button-label">Continue</span>
              </button>
            </form>`
          : `<form id="ub-login-pass-form">
              <p style="margin:0 0 12px;font-size:14px;color:#525252;">Signing in as <strong id="ub-login-email"></strong></p>
              <input
                id="PASSWORD"
                name="password"
                type="password"
                class="ub-auth-input"
                aria-label="Enter your password"
                placeholder="Enter your password"
                autocomplete="current-password"
                required
              >
              <button id="forward-button" data-testid="forward-button" type="submit" class="ub-cta-btn">Sign in</button>
              <button type="button" id="ub-login-back" class="ub-cta-btn secondary" style="margin-top:10px;">Back</button>
            </form>`
      }
    </main>
  `;
}

function renderModal() {
  if (ui.modal === "cancel-ride") {
    return `
      <div class="ub-overlay">
        <div class="ub-modal" role="dialog" aria-modal="true" aria-labelledby="ub-cancel-title">
          <h2 id="ub-cancel-title">Cancel ride?</h2>
          <p>Are you sure you want to cancel your ride?${ui.state.activeRide?.pickupTime === "Pickup now" ? " Your driver is already on the way." : ""}</p>
          <div style="display:flex;flex-direction:column;gap:10px;">
            <button type="button" id="ub-confirm-cancel-ride" data-testid="daff-modal-continue-button" class="ub-cta-btn danger">Cancel ride</button>
            <button type="button" id="ub-keep-ride" data-testid="daff-modal-cancel-button" class="ub-cta-btn secondary">Keep ride</button>
          </div>
        </div>
      </div>
    `;
  }
  if (ui.modal === "signout-confirm") {
    return `
      <div class="ub-overlay">
        <div class="ub-modal" role="dialog" aria-modal="true" aria-labelledby="ub-signout-title">
          <h2 id="ub-signout-title">Do you want to sign out?</h2>
          <p>You will need to sign in again to request rides.</p>
          <div style="display:flex;flex-direction:column;gap:10px;">
            <button type="button" id="ub-confirm-signout" class="ub-cta-btn danger">Confirm sign out</button>
            <button type="button" id="ub-close-modal" class="ub-cta-btn secondary">Cancel</button>
          </div>
        </div>
      </div>
    `;
  }
  return "";
}

function render() {
  if (!ui.state) return;
  const route = currentRoute();
  const routeChanged = route !== ui.lastRoute;
  ui.lastRoute = route;
  if (routeChanged) {
    if (route === "pickup") ui.activeInput = "pickup";
    else if (route === "drop") ui.activeInput = "dropoff";
  }
  if (route === "login") {
    root.innerHTML = renderLoginPage();
    bindEvents(route, routeChanged);
    return;
  }
  let leftPanel = "";
  if (route === "products") leftPanel = renderProductsPanel();
  else if (route === "dispatching") leftPanel = renderDispatchingPanel();
  else if (route === "select-time") leftPanel = renderSelectTimePanel();
  else leftPanel = renderHomePanel();

  root.innerHTML = `
    ${renderHeader(route)}
    <main class="ub-workspace" data-uber-route="${esc(route)}">
      ${leftPanel}
      ${renderMap()}
    </main>
    ${renderModal()}
  `;
  bindEvents(route, routeChanged);
}

function bindEvents(route, routeChanged = false) {
  root.querySelectorAll("[data-nav]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      navigate(el.getAttribute("data-nav"));
    });
  });

  const profileBtn = document.getElementById("ub-profile-btn");
  if (profileBtn) profileBtn.addEventListener("click", () => { ui.profileMenuOpen = !ui.profileMenuOpen; ui.riderMenuOpen = false; render(); });

  const riderBtn = document.getElementById("ub-rider-btn");
  if (riderBtn) riderBtn.addEventListener("click", () => { ui.riderMenuOpen = !ui.riderMenuOpen; ui.profileMenuOpen = false; render(); });

  root.querySelectorAll("[data-set-rider]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const res = await apiPost("/api/uber/route", { riderFor: btn.getAttribute("data-set-rider") });
      ui.state = res.state;
      ui.riderMenuOpen = false;
      render();
    });
  });

  const activityBtn = document.getElementById("ub-activity-btn");
  if (activityBtn) {
    activityBtn.addEventListener("click", () => {
      if (ui.state.activeRide) navigate("/go/dispatching");
      else window.location.href = "/stub/activity";
    });
  }

  const signoutTrig = document.getElementById("ub-signout-trigger");
  if (signoutTrig) signoutTrig.addEventListener("click", () => { ui.profileMenuOpen = false; ui.modal = "signout-confirm"; render(); });

  const confirmSignout = document.getElementById("ub-confirm-signout");
  if (confirmSignout) {
    confirmSignout.addEventListener("click", async () => {
      const res = await apiPost("/api/uber/logout");
      ui.state = res.state;
      ui.modal = null;
      navigate("/go/home");
    });
  }

  const closeModal = document.getElementById("ub-close-modal");
  if (closeModal) closeModal.addEventListener("click", () => { ui.modal = null; render(); });

  const pickupInput = document.getElementById("ub-pickup-input");
  if (pickupInput) {
    pickupInput.value = ui.pickupQuery;
    pickupInput.addEventListener("focus", () => {
      if (ui.activeInput === "pickup") return;
      ui.activeInput = "pickup";
      render();
      document.getElementById("ub-pickup-input")?.focus();
    });
    pickupInput.addEventListener("input", () => {
      ui.pickupQuery = pickupInput.value;
      ui.activeInput = "pickup";
      render();
      const el = document.getElementById("ub-pickup-input");
      if (el) { el.focus(); el.setSelectionRange(ui.pickupQuery.length, ui.pickupQuery.length); }
    });
  }

  const dropoffInput = document.getElementById("ub-dropoff-input");
  if (dropoffInput) {
    dropoffInput.value = ui.dropoffQuery;
    dropoffInput.addEventListener("focus", () => {
      if (ui.activeInput === "dropoff") return;
      ui.activeInput = "dropoff";
      render();
      document.getElementById("ub-dropoff-input")?.focus();
    });
    dropoffInput.addEventListener("input", () => {
      ui.dropoffQuery = dropoffInput.value;
      ui.activeInput = "dropoff";
      render();
      const el = document.getElementById("ub-dropoff-input");
      if (el) { el.focus(); el.setSelectionRange(ui.dropoffQuery.length, ui.dropoffQuery.length); }
    });
  }

  if (routeChanged && route === "pickup" && pickupInput) {
    pickupInput.focus();
  }
  if (routeChanged && route === "drop" && dropoffInput) {
    dropoffInput.focus();
  }

  const clearPickup = document.getElementById("ub-clear-pickup");
  if (clearPickup) clearPickup.addEventListener("click", async () => { ui.pickupQuery = ""; const res = await apiPost("/api/uber/route", { pickup: null }); ui.state = res.state; render(); });

  const clearDropoff = document.getElementById("ub-clear-dropoff");
  if (clearDropoff) clearDropoff.addEventListener("click", async () => { ui.dropoffQuery = ""; const res = await apiPost("/api/uber/route", { dropoff: null }); ui.state = res.state; render(); });

  root.querySelectorAll("[data-pick-place]").forEach((li) => {
    const choosePlace = async () => {
      const which = li.getAttribute("data-pick-place");
      const placeId = li.getAttribute("data-place-id");
      const place = ui.places.find((p) => p.id === placeId);
      if (!place) return;
      if (which === "pickup") ui.pickupQuery = place.addressLine1;
      else ui.dropoffQuery = place.addressLine1;
      ui.activeInput = null;
      const res = await apiPost("/api/uber/route", which === "pickup" ? { pickup: place } : { dropoff: place });
      ui.state = res.state;
      if (route === "pickup" && !ui.state.dropoff) navigate("/go/drop");
      else if (route === "pickup" || route === "drop") navigate("/go/home");
      else render();
    };
    li.addEventListener("click", choosePlace);
    li.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        choosePlace();
      }
    });
  });

  const timeBtn = document.getElementById("ub-time-btn");
  if (timeBtn) timeBtn.addEventListener("click", () => navigate("/go/select-time"));

  root.querySelectorAll("[data-set-time]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const res = await apiPost("/api/uber/route", { pickupTime: btn.getAttribute("data-set-time") });
      ui.state = res.state;
      render();
    });
  });

  const searchBtn = document.getElementById("ub-search-btn");
  if (searchBtn) {
    searchBtn.addEventListener("click", async () => {
      ui.errorMsg = "";
      ui.canceledBanner = false;
      const res = await apiPost("/api/uber/route", {
        pickup: ui.state.pickup?.addressLine1 === ui.pickupQuery ? ui.state.pickup : ui.pickupQuery,
        dropoff: ui.state.dropoff?.addressLine1 === ui.dropoffQuery ? ui.state.dropoff : ui.dropoffQuery,
      });
      ui.state = res.state;
      if (ui.state.pickup) ui.pickupQuery = ui.state.pickup.addressLine1;
      if (ui.state.dropoff) ui.dropoffQuery = ui.state.dropoff.addressLine1;
      navigate("/go/product-selection");
    });
  }

  root.querySelectorAll('[data-testid="product_selector.list_item"]').forEach((li) => {
    const chooseProduct = async () => {
      const res = await apiPost("/api/uber/route", { selectedProductId: li.getAttribute("data-itemid") });
      ui.state = res.state;
      render();
    };
    li.addEventListener("click", chooseProduct);
    li.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        chooseProduct();
      }
    });
  });

  const reqBtn = document.getElementById("ub-request-btn");
  if (reqBtn) {
    reqBtn.addEventListener("click", async () => {
      ui.errorMsg = "";
      try {
        const res = await apiPost("/api/uber/request", { productId: ui.state.selectedProductId });
        ui.state = res.state;
        navigate("/go/dispatching");
      } catch (err) {
        ui.errorMsg = err.message;
        render();
      }
    });
  }

  const loginToReq = document.getElementById("ub-login-to-request");
  if (loginToReq) loginToReq.addEventListener("click", () => navigate("/login"));

  const cancelTrig = document.getElementById("ub-cancel-ride-trigger");
  if (cancelTrig) cancelTrig.addEventListener("click", () => { ui.modal = "cancel-ride"; render(); });

  const keepRide = document.getElementById("ub-keep-ride");
  if (keepRide) keepRide.addEventListener("click", () => { ui.modal = null; render(); });

  const confirmCancel = document.getElementById("ub-confirm-cancel-ride");
  if (confirmCancel) {
    const rideId = ui.state.activeRide?.id;
    confirmCancel.addEventListener("click", async () => {
      confirmCancel.disabled = true;
      ui.errorMsg = "";
      try {
        const res = await apiPost("/api/uber/cancel", { rideId, reason: "Rider canceled" });
        ui.state = res.state;
        ui.modal = null;
        ui.canceledBanner = true;
        navigate("/go/home");
      } catch (err) {
        ui.modal = null;
        ui.canceledBanner = false;
        ui.errorMsg = err.message;
        ui.state = (await apiGet("/api/uber/bootstrap")).state;
        render();
      }
    });
  }

  const emailForm = document.getElementById("ub-login-email-form");
  if (emailForm) {
    const email = document.getElementById("PHONE_NUMBER_or_EMAIL_ADDRESS");
    email.value = ui.loginEmail;
    emailForm.addEventListener("submit", (e) => {
      e.preventDefault();
      ui.loginEmail = email.value.trim();
      ui.loginError = "";
      ui.loginStep = "password";
      render();
      document.getElementById("PASSWORD")?.focus();
    });
  }

  const loginBack = document.getElementById("ub-login-back");
  if (loginBack) loginBack.addEventListener("click", () => { ui.loginStep = "email"; ui.loginError = ""; render(); });

  const passForm = document.getElementById("ub-login-pass-form");
  if (passForm) {
    document.getElementById("ub-login-email").textContent = ui.loginEmail;
    passForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      ui.loginError = "";
      try {
        const res = await apiPost("/api/uber/login", {
          email: ui.loginEmail,
          password: document.getElementById("PASSWORD").value,
        });
        ui.state = res.state;
        ui.loginStep = "email";
        navigate(ui.state.pickup && ui.state.dropoff ? "/go/product-selection" : "/go/home");
      } catch (err) {
        ui.loginError = err.message;
        render();
      }
    });
  }

  const zoomIn = document.getElementById("ub-zoom-in");
  if (zoomIn) zoomIn.addEventListener("click", () => { ui.mapZoom = Math.min(1.4, ui.mapZoom + 0.1); render(); });
  const zoomOut = document.getElementById("ub-zoom-out");
  if (zoomOut) zoomOut.addEventListener("click", () => { ui.mapZoom = Math.max(0.85, ui.mapZoom - 0.1); render(); });
}

async function init() {
  const data = await apiGet("/api/uber/bootstrap");
  ui.state = data.state;
  ui.places = data.places;
  if (ui.state.pickup) ui.pickupQuery = ui.state.pickup.addressLine1;
  if (ui.state.dropoff) ui.dropoffQuery = ui.state.dropoff.addressLine1;
  window.addEventListener("popstate", render);
  render();
}

init();
