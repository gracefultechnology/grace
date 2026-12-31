const root = document.getElementById("taskrabbit-root");

const TASKRABBIT_LOGO_SVG = `<svg width="196" height="26" viewBox="0 0 301 40" role="img" fill="currentColor" xmlns="http://www.w3.org/2000/svg"><title>Taskrabbit Home</title><path clip-rule="evenodd" fill-rule="evenodd" d="M214.683 14.9044C216.913 11.8121 220.432 10.1954 224.679 10.1954C231.661 10.1955 238.257 15.3704 238.257 25.0978C238.257 34.8249 231.661 40.0001 224.679 40.0001C220.432 39.9843 216.913 38.3312 214.683 35.2599V39.1945H208.965V3.65441H214.683V14.9044ZM247.453 14.9044C249.688 11.8122 253.207 10.1955 257.454 10.1954C264.435 10.1954 271.027 15.3703 271.027 25.0978C271.027 34.825 264.435 40.0001 257.454 40.0001C253.207 39.9842 249.688 38.3312 247.453 35.2599V39.1945H241.735V3.65441H247.453V14.9044ZM24.9626 0.000115058C28.6865 0.00414973 30.9065 0.292839 33.363 1.76183C35.5434 3.06581 37.321 4.97861 38.8678 8.1173C39.0611 8.50938 39.868 8.78474 40.3024 8.73644C47.4261 7.94353 56.003 11.7977 58.5788 19.0538C58.8651 19.8604 58.7759 20.7569 58.3415 21.4943C52.208 31.9004 40.6008 26.0431 40.4967 36.9737C40.5003 37.6908 40.5087 39.0824 40.5124 39.84C40.5124 39.8975 40.5125 39.931 40.5114 39.9435C40.5105 39.9503 40.5085 39.9523 40.5016 39.9532C40.3595 39.954 38.0049 39.9546 36.7809 39.9542C36.3769 39.9541 36.0487 39.6278 36.0475 39.2237C36.0456 38.4769 36.0573 37.5301 36.0505 37.3751C35.9082 34.7393 36.9703 30.6216 39.2663 28.1573C43.8496 23.5979 48.8416 26.305 53.4948 20.2482C53.6393 20.0598 53.6925 19.8133 53.6237 19.5861C52.5695 16.105 47.3623 12.4261 40.2624 13.3849C39.9376 13.4287 39.68 13.681 39.6305 14.005C39.0731 17.6624 37.0672 21.2145 33.4753 22.254C28.8083 23.8434 27.2544 19.9352 23.8639 17.5636C20.0461 14.9724 14.1693 14.4541 9.90593 16.9239C9.8846 16.9375 9.86281 16.9514 9.84148 16.965C-6.07977 27.9931 17.5383 46.1281 24.113 28.2179C24.2378 27.8779 24.5885 27.6764 24.944 27.7452C25.7365 27.899 27.061 28.1571 27.9958 28.338C28.4014 28.4165 28.6668 28.815 28.5749 29.2179C24.8046 45.7438 -0.931468 42.4304 0.0260479 25.0255C0.883322 10.4643 19.9337 6.47731 28.6843 15.7081C30.1869 17.2932 30.4403 17.6804 31.6442 17.6515C33.6478 17.6684 34.2788 15.4345 34.2741 15.4337C34.3946 14.8281 34.0334 14.4134 33.4499 14.2814C30.173 13.5401 28.2851 12.8092 26.4303 11.2765C24.5994 9.7634 23.2064 7.84564 22.0065 3.62219C21.4728 1.74333 22.3768 -0.00267857 24.9626 0.000115058ZM127.695 10.1798C133.111 10.1798 137.25 13.3196 137.863 18.2745H131.942C131.329 16.3072 129.863 15.2403 127.695 15.2403C125.527 15.2404 123.62 16.4805 123.62 18.6153C123.62 25.0251 138.476 19.4001 138.476 31.0997C138.476 36.2169 134.011 39.995 128.2 39.9952C122.388 39.9952 118.031 36.762 117.418 31.378H123.339C124.009 33.8005 125.741 34.92 128.2 34.92C130.767 34.9199 132.555 33.5749 132.555 31.3253C132.555 24.7426 117.699 30.4251 117.699 18.8976C117.699 13.6651 122.279 10.1799 127.695 10.1798ZM194.685 10.1739C201.277 10.174 205.185 13.7741 205.185 19.2267V39.1886H199.467V36.1544C197.456 38.9115 194.103 39.9786 191.197 39.9786C186.248 39.9837 182.448 37.2266 182.448 31.7745C182.448 27.1591 185.131 24.6312 190.548 23.1661L199.488 20.8068V19.2364C199.488 17.1437 197.757 15.5744 194.685 15.5743C192.169 15.5743 189.767 16.5262 188.966 19.7911H182.839C183.847 13.3763 188.557 10.1739 194.685 10.1739ZM98.2575 10.1798C102.447 10.1799 106.023 11.8128 108.201 14.9571V10.965H113.92V39.1954H108.201V35.1925C106.023 38.3317 102.447 39.9746 98.2575 39.9747C91.2297 39.9854 84.6842 34.8098 84.6842 25.0821C84.6844 15.3552 91.2191 10.1798 98.2575 10.1798ZM147.958 24.1739L157.434 10.9806H163.635L154.31 23.7482L164.707 39.2101H158.052L147.958 24.2335V39.1945H142.24V3.65441H147.958V24.1739ZM181.679 16.1388C176.205 15.1816 172.125 17.7716 172.125 23.507V39.2042H166.407L166.423 10.964H172.14V15.1495C173.209 13.6031 174.636 12.3418 176.299 11.4757C177.961 10.6096 179.808 10.1642 181.679 10.1788V16.1388ZM280.108 39.1954H274.39V10.965H280.108V39.1954ZM77.0905 10.964H84.1852V16.1388H77.069V31.0997C77.0691 33.0095 77.9066 34.0245 79.7516 34.0245H83.9098V39.1945H79.7516C74.8916 39.1945 71.3719 36.0443 71.3717 31.0997V16.1388H66.402V10.964H71.3717V3.71203H77.0905V10.964ZM293.904 10.964H301.001V16.1388H293.904V31.0997C293.904 33.0094 294.741 34.0244 296.587 34.0245H300.746V39.1945H296.587C291.706 39.1943 288.186 36.0442 288.186 31.0997V16.1388H283.212V10.964H288.186V3.71203H293.904V10.964ZM191.779 27.6085C189.206 28.3412 188.203 29.4667 188.203 31.3761C188.203 33.9088 190.101 35.0343 192.45 35.0343C195.855 35.0342 199.488 32.8414 199.488 28.5665V25.5841L191.779 27.6085ZM99.4323 15.5802C94.4627 15.5802 90.5946 19.0074 90.5944 25.0821C90.5944 31.1575 94.4056 34.5851 99.4323 34.5851C104.402 34.585 108.201 31.1519 108.201 25.0821C108.201 19.0127 104.401 15.5803 99.4323 15.5802ZM223.52 15.5802C218.546 15.5802 214.683 19.0072 214.683 25.0821C214.683 31.1571 218.478 34.5841 223.505 34.5841H223.52C228.495 34.584 232.295 31.1519 232.295 25.0821C232.295 19.0124 228.495 15.5803 223.52 15.5802ZM256.29 15.5802C251.32 15.5803 247.453 19.0073 247.453 25.0821C247.453 31.1571 251.253 34.5841 256.28 34.5841H256.29C261.259 34.5841 265.059 31.152 265.059 25.0821C265.059 19.0123 261.259 15.5802 256.29 15.5802ZM27.0495 3.72375C26.4264 3.66868 26.2708 4.01181 26.4089 4.44054C28.5184 10.9931 34.1973 10.3952 34.5007 10.3644C34.9374 10.3197 35.2628 9.93999 35.111 9.50109C33.3003 4.26697 27.7969 3.7898 27.0495 3.72375ZM277.239 0.00206818C277.958 0.00206818 278.662 0.217661 279.26 0.620232C279.859 1.02282 280.325 1.5948 280.6 2.26379C280.876 2.9332 280.948 3.66942 280.807 4.38C280.667 5.09053 280.321 5.74375 279.812 6.25597C279.303 6.76818 278.655 7.11661 277.949 7.25793C277.243 7.3992 276.511 7.32695 275.846 7.04992C275.181 6.77242 274.613 6.30242 274.214 5.70031C273.814 5.09782 273.6 4.38956 273.6 3.66515C273.583 3.17991 273.667 2.69586 273.843 2.24426C274.02 1.7923 274.287 1.38175 274.629 1.0382C274.97 0.694614 275.378 0.425324 275.827 0.247185C276.276 0.069057 276.757 -0.0145421 277.239 0.00206818Z"/></svg>`;

const SIZES = ["Small - Est. 1 hr", "Medium - Est. 2-3 hrs", "Large - Est. 4+ hrs"];
const CANCEL_REASONS = [
  "I no longer need this task",
  "My schedule changed",
  "I found another Tasker",
  "Other",
];

const ui = {
  state: null,
  categories: [],
  taskers: [],
  dates: [],
  times: [],
  searchText: "",
  searchOpen: false,
  searchNoResults: false,
  servicesOpen: false,
  accountOpen: false,
  detailsSubStep: 1,
  dateFilter: "Within A Week",
  timeFilters: new Set(),
  eliteOnly: false,
  maxRate: 120,
  sortBy: "recommended",
  showPassword: false,
  loginUsername: "",
  loginError: "",
  confirmError: "",
  cancelError: "",
  postLoginRedirect: null,
  justBooked: false,
  justCanceled: false,
  cancelModalBookingId: null,
  cancelReason: CANCEL_REASONS[0],
  openTaskMenuId: null,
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
  if (p === "/dashboard") return { kind: ui.state.signedIn ? "home" : "login" };
  if (p === "/login") return { kind: "login" };
  if (p === "/services") return { kind: "services" };
  if (p === "/tasks") return { kind: "tasks" };
  const m = p.match(/^\/book\/([a-z0-9-]+)\/(details|recommendations|schedule|confirm)$/);
  if (m) return { kind: `book-${m[2]}`, skillId: m[1] };
  return { kind: "home" };
}

function navigate(url) {
  window.history.pushState({}, "", url);
  ui.servicesOpen = false;
  ui.accountOpen = false;
  ui.searchOpen = false;
  ui.searchNoResults = false;
  ui.confirmError = "";
  ui.cancelError = "";
  render();
}

function findCategory(skillId) {
  return ui.categories.find((c) => c.id === String(skillId) || c.slug === String(skillId)) || ui.categories[0];
}

function findTasker(id) {
  return ui.taskers.find((t) => t.id === id);
}

function renderTopHeader() {
  const st = ui.state;
  return `
    <header class="tr-header" role="banner">
      <a class="tr-logo" href="/" aria-label="Taskrabbit Home" data-nav="/">${TASKRABBIT_LOGO_SVG}</a>
      <nav class="tr-nav" aria-label="Main navigation">
        <button type="button" class="tr-nav-link" id="tr-services-btn" aria-haspopup="menu" aria-expanded="${ui.servicesOpen}">Services ▾</button>
        ${
          ui.servicesOpen
            ? `<div class="tr-dropdown" role="menu" style="left:0;right:auto;">
                ${ui.categories.map((c) => `<a href="/book/${esc(c.id)}/details" data-start-skill="${esc(c.id)}">${esc(c.name)}</a>`).join("")}
                <a href="/services" data-nav="/services">All Services</a>
              </div>`
            : ""
        }
        ${
          st.signedIn
            ? `<a class="tr-nav-link" href="/dashboard" data-nav="/dashboard">Book a Task</a>
               <a class="tr-nav-link" href="/tasks" data-nav="/tasks" aria-label="My Tasks">My Tasks (${st.bookings.filter((b) => b.status === "confirmed").length})</a>
               ${currentRoute().kind === "home"
                 ? `<a class="tr-nav-link" href="#tr-account-menu" id="tr-account-btn" aria-label="Account" aria-haspopup="menu" aria-expanded="${ui.accountOpen}">Account ▾</a>`
                 : `<button type="button" class="tr-nav-link" id="tr-account-btn" aria-haspopup="menu" aria-expanded="${ui.accountOpen}">Account ▾</button>`}
               ${
                 ui.accountOpen
                   ? `<div class="tr-dropdown" id="tr-account-menu" role="menu">
                       <div style="padding:8px 12px;font-size:13px;color:#5C6662;border-bottom:1px solid #E1E5E3;">${esc(st.user.displayName)}</div>
                       <a href="/tasks" data-nav="/tasks">My Tasks</a>
                       <a href="/stub/billing-info">Billing Info</a>
                       <button type="button" id="tr-logout-btn" style="color:#C53030;">Log out</button>
                     </div>`
                   : ""
               }`
            : `<a class="tr-nav-link" href="/login" data-nav="/login">Sign up / Log in</a>
               <a class="tr-btn-outline" href="/stub/become-a-tasker">Become a Tasker</a>`
        }
      </nav>
    </header>
  `;
}

function renderStepperHeader(stepNum, caption, bannerText, skillId) {
  const steps = [
    { n: 1, label: "Describe your task", path: `/book/${skillId}/details` },
    { n: 2, label: "Browse Taskers & prices", path: `/book/${skillId}/recommendations` },
    { n: 3, label: "Choose date & time", path: `/book/${skillId}/schedule` },
    { n: 4, label: "Confirm details", path: `/book/${skillId}/confirm` },
  ];
  return `
    <header class="tr-stepper-header" role="banner">
      <a class="tr-logo" href="/" aria-label="Taskrabbit Home" data-nav="/">${TASKRABBIT_LOGO_SVG}</a>
      <div class="tr-stepper-track">
        <span class="tr-sr-only" role="progressbar" data-testid="progress-bar" aria-valuenow="${stepNum * 25}" aria-valuemin="0" aria-valuemax="100"></span>
        <div class="tr-stepper-nodes" role="group" data-testid="stepper">
          ${steps
            .map(
              (s) => `<div data-testid="stepper-step">
                <button type="button" class="tr-step-dot ${s.n < stepNum ? "done" : s.n === stepNum ? "active" : ""}" aria-label="${esc(s.label)}" ${stepNum > 1 && s.n <= stepNum ? `data-nav="${esc(s.path)}"` : "disabled"}></button>
              </div>`,
            )
            .join("")}
        </div>
        <div class="tr-step-caption">${stepNum}: ${esc(caption)}</div>
      </div>
      ${ui.state.signedIn ? `<a class="tr-nav-link" href="/tasks" data-nav="/tasks">My Tasks</a>` : `<a class="tr-nav-link" href="/login" data-nav="/login">Log in</a>`}
    </header>
    <div class="tr-sub-banner" data-testid="banner">${esc(bannerText)}</div>
  `;
}

function renderHome() {
  const matches = ui.categories.filter(
    (c) => !ui.searchText.trim() || c.name.toLowerCase().includes(ui.searchText.trim().toLowerCase()) || c.fullTitle.toLowerCase().includes(ui.searchText.trim().toLowerCase()),
  );
  return `
    ${renderTopHeader()}
    <section class="tr-hero" data-testid="hero">
      <h1>Book trusted help for home tasks</h1>
      <div class="tr-search-wrap" data-testid="search-bar">
        <form class="tr-search-form" id="tr-home-search-form" role="search">
          <input
            id="home-search-bar"
            name="search"
            type="text"
            role="combobox"
            autocomplete="off"
            aria-expanded="${ui.searchOpen && matches.length > 0}"
            aria-autocomplete="list"
            placeholder="What do you need help with?"
            class="tr-search-input"
          >
          <button type="submit" data-testid="searchButton" aria-label="Search" class="tr-search-submit">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
          </button>
        </form>
        ${
          ui.searchOpen && matches.length > 0
            ? `<ul class="tr-search-results" data-testid="search-bar-results" role="listbox">
                ${matches
                  .map(
                    (c) => `<li role="option" data-testid="results-item" data-start-skill="${esc(c.id)}">
                      <span>${esc(c.name)}</span>
                      <span style="color:#0D7A5F;font-size:13px;">Avg ${money(c.avgHourlyCents)}/hr</span>
                    </li>`,
                  )
                  .join("")}
              </ul>`
            : (ui.searchOpen || ui.searchNoResults) && ui.searchText.trim() && matches.length === 0
              ? `<div class="tr-search-results" data-testid="search-empty-state" role="${ui.searchNoResults ? "alert" : "status"}" style="padding:14px 16px;color:#5C6662;font-size:14px;">${ui.searchNoResults ? "No services match" : "No matching services found for"} &ldquo;<span id="tr-search-missed"></span>&rdquo;. Try Plumbing, Cleaning, or browse <a href="/services" data-nav="/services" style="color:#0D7A5F;font-weight:700;">All Services</a>.</div>`
              : ""
        }
      </div>
      <div class="tr-chip-row" data-testid="category-button-row">
        ${ui.categories
          .map(
            (c) => ui.state.signedIn
              ? `<button type="button" class="tr-hero-chip" data-start-skill="${esc(c.id)}">${esc(c.name)}</button>`
              : `<a class="tr-hero-chip" href="/book/${esc(c.id)}/details" data-start-skill="${esc(c.id)}">${esc(c.name)}</a>`,
          )
          .join("")}
      </div>
    </section>
    <main class="tr-container">
      <h2 style="margin:0 0 18px;font-size:26px;font-weight:800;color:#0A2B14;">Popular Projects</h2>
      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;">
        ${ui.categories
          .map(
            (c) => `<a href="/book/${esc(c.id)}/details" data-start-skill="${esc(c.id)}" class="tr-card" style="text-decoration:none;color:inherit;margin:0;">
              <div style="font-size:12px;font-weight:700;color:#0D7A5F;text-transform:uppercase;margin-bottom:6px;">${esc(c.group)}</div>
              <h3 style="margin:0 0 6px;">${esc(c.name)}</h3>
              <p style="margin:0;font-size:14px;color:#5C6662;">Projects starting at ${money(c.avgHourlyCents)}/hr</p>
            </a>`,
          )
          .join("")}
      </div>
    </main>
  `;
}

function renderServicesPage() {
  const groups = [...new Set(ui.categories.map((c) => c.group))];
  return `
    ${renderTopHeader()}
    <main class="tr-container" data-testid="services-page">
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:20px;">
        <div>
          <h1 style="margin:0 0 6px;font-size:28px;font-weight:800;color:#0A2B14;">All Services</h1>
          <p style="margin:0;color:#5C6662;font-size:15px;">Browse available home service categories and book a vetted Tasker.</p>
        </div>
        <a class="tr-btn-outline" href="/" data-nav="/">Back to Home</a>
      </div>
      ${groups
        .map((group) => {
          const items = ui.categories.filter((c) => c.group === group);
          return `<section style="margin-bottom:24px;">
            <h2 style="margin:0 0 12px;font-size:18px;font-weight:800;color:#0D7A5F;">${esc(group)}</h2>
            <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;">
              ${items
                .map(
                  (c) => `<a href="/book/${esc(c.id)}/details" data-start-skill="${esc(c.id)}" data-testid="service-card-${esc(c.slug)}" class="tr-card" style="text-decoration:none;color:inherit;margin:0;">
                    <h3 style="margin:0 0 6px;">${esc(c.name)}</h3>
                    <p style="margin:0 0 8px;font-size:14px;color:#5C6662;">${esc(c.fullTitle)}</p>
                    <div style="font-size:13px;font-weight:700;color:#0D7A5F;">Avg ${money(c.avgHourlyCents)}/hr</div>
                  </a>`,
                )
                .join("")}
            </div>
          </section>`;
        })
        .join("")}
    </main>
  `;
}

function renderStep1Details(skillId) {
  const cat = findCategory(skillId);
  const d = ui.state.draft;
  return `
    ${renderStepperHeader(1, "Describe your task", "Tell us about your task. We use these details to show Taskers in your area who fit your needs.", cat.id)}
    <main class="tr-container">
      <div class="tr-details-wrap">
        <h1 style="margin:0 0 18px;font-size:26px;font-weight:800;">${esc(cat.fullTitle)}</h1>

        <section class="tr-card">
          <h2>Your task location</h2>
          ${
            ui.detailsSubStep > 1 && d.streetAddress
              ? `<div style="display:flex;justify-content:space-between;align-items:center;">
                  <span>📍 ${esc(d.streetAddress)}${d.unit ? `, ${esc(d.unit)}` : ""}</span>
                  <span style="color:#0D7A5F;font-weight:600;">Good news! Taskrabbit is available in your area ✓</span>
                </div>`
              : `<form id="tr-loc-form">
                  <input id="location" data-testid="input-text-location-street-address" class="tr-pill-input" aria-label="Street address" placeholder="Street address" value="${esc(d.streetAddress)}" list="tr-streets" aria-errormessage="tr-location-error" pattern=".*\\S.*" required>
                  <datalist id="tr-streets"><option value="350 5th Ave, New York, NY 10118"></option></datalist>
                  <div id="tr-location-error" class="tr-alert" role="alert" hidden>Location is required</div>
                  <input id="location_unit" data-testid="input-text-location-unit" class="tr-pill-input" aria-label="Unit or apt #" placeholder="Unit or apt #" value="${esc(d.unit)}">
                  <div style="text-align:center;">
                    <button type="submit" data-testid="btn-submit" class="tr-btn-primary">Continue</button>
                  </div>
                </form>`
          }
        </section>

        <section class="tr-card">
          <h2>${cat.slug === "furniture-assembly" ? "Your Items" : "Task options"}</h2>
          ${
            ui.detailsSubStep < 2
              ? `<p style="margin:0;color:#5C6662;font-size:14px;">Complete your location above to choose task size.</p>`
              : ui.detailsSubStep > 2
                ? `<div><strong>${esc(d.taskSize)}</strong> ✓</div>`
                : `<form id="tr-size-form">
                    <p style="margin:0 0 10px;font-weight:700;">How big is your task?</p>
                    <div data-testid="input-radio-job-size" role="radiogroup" aria-label="How big is your task?">
                      ${SIZES.map(
                        (sz) => `<label class="tr-radio-row">
                          <input type="radio" name="taskSize" value="${esc(sz)}" ${d.taskSize === sz ? "checked" : ""}>
                          <span>${esc(sz)}</span>
                        </label>`,
                      ).join("")}
                    </div>
                    <div style="text-align:center;margin-top:14px;">
                      <button type="submit" data-testid="btn-submit" class="tr-btn-primary">Continue</button>
                    </div>
                  </form>`
          }
        </section>

        <section class="tr-card">
          <h2>Tell us the details of your task</h2>
          ${
            ui.detailsSubStep < 3
              ? `<p style="margin:0;color:#5C6662;font-size:14px;">Select task options above to describe what you need done.</p>`
              : `<form id="tr-desc-form">
                  <p style="margin:0 0 12px;font-size:14px;color:#5C6662;">Start the conversation and tell your Tasker what you need done. Don't worry, you can edit this later.</p>
                  <textarea
                    id="tr-description"
                    data-testid="textarea-description"
                    class="tr-textarea"
                    placeholder="Provide a summary of what you need done for your Tasker. Be sure to include details like the size of your space, any equipment/tools needed, and how to get in."
                  >${esc(d.description)}</textarea>
                  <div style="text-align:center;">
                    <button type="submit" data-testid="btn-submit" class="tr-btn-primary">See Taskers &amp; Prices</button>
                  </div>
                </form>`
          }
        </section>
      </div>
    </main>
  `;
}

function renderStep2Recommendations(skillId, showScheduleModal = false) {
  const cat = findCategory(skillId);
  let list = ui.taskers.filter((t) => t.skills.includes(cat.id) || ui.taskers.length > 0);
  const skillMatched = ui.taskers.filter((t) => t.skills.includes(cat.id));
  if (skillMatched.length > 0) list = skillMatched;
  list = list.filter((t) => {
    if (ui.dateFilter !== "Choose Dates" && !t.availability.includes(ui.dateFilter)) return false;
    if (ui.eliteOnly && !t.elite) return false;
    if (t.hourlyRateCents / 100 > ui.maxRate) return false;
    if (ui.timeFilters.size > 0 && ![...ui.timeFilters].some((tf) => t.timesOfDay.includes(tf))) return false;
    return true;
  });
  if (ui.sortBy === "price-asc") list = [...list].sort((a, b) => a.hourlyRateCents - b.hourlyRateCents);
  else if (ui.sortBy === "price-desc") list = [...list].sort((a, b) => b.hourlyRateCents - a.hourlyRateCents);
  else if (ui.sortBy === "reviews") list = [...list].sort((a, b) => b.reviews - a.reviews);

  const chosenTasker = findTasker(ui.state.draft.taskerId);

  return `
    ${renderStepperHeader(
      showScheduleModal ? 3 : 2,
      showScheduleModal ? "Choose date & time" : "Browse Taskers & prices",
      "Filter and sort to find your Tasker. Then view their availability to request your date and time.",
      cat.id,
    )}
    <main class="tr-container">
      <div style="display:flex;justify-content:flex-end;align-items:center;gap:10px;margin-bottom:16px;">
        <label for="tr-sort-select" style="font-weight:700;">Sorted by:</label>
        <select id="tr-sort-select" class="tr-pill-input" style="width:240px;margin:0;height:40px;">
          <option value="recommended" ${ui.sortBy === "recommended" ? "selected" : ""}>Recommended</option>
          <option value="price-asc" ${ui.sortBy === "price-asc" ? "selected" : ""}>Price (lowest to highest)</option>
          <option value="price-desc" ${ui.sortBy === "price-desc" ? "selected" : ""}>Price (highest to lowest)</option>
          <option value="reviews" ${ui.sortBy === "reviews" ? "selected" : ""}>Positive Reviews</option>
        </select>
      </div>
      <div class="tr-browse-grid">
        <aside class="tr-card" data-testid="recommendations-sidebar">
          <h3>Date</h3>
          <div class="tr-date-grid" role="radiogroup" aria-label="Date">
            ${["Today", "Within 3 Days", "Within A Week", "Choose Dates"]
              .map(
                (df) => `<button type="button" class="tr-date-pill" role="radio" aria-checked="${ui.dateFilter === df}" data-date-filter="${esc(df)}">${esc(df)}</button>`,
              )
              .join("")}
          </div>
          <h3>Time of day</h3>
          ${["Morning", "Afternoon", "Evening"]
            .map(
              (tf) => `<label class="tr-radio-row" style="font-size:14px;">
                <input type="checkbox" data-time-filter="${esc(tf)}" ${ui.timeFilters.has(tf) ? "checked" : ""}>
                <span>${esc(tf)}</span>
              </label>`,
            )
            .join("")}
          <h3 style="margin-top:16px;">Price (up to $${ui.maxRate}/hr)</h3>
          <input type="range" id="tr-price-slider" data-testid="price-slider" min="50" max="120" value="${ui.maxRate}" style="width:100%;">
          <label class="tr-radio-row" style="font-size:14px;margin-top:10px;">
            <input type="checkbox" id="tr-elite-filter" ${ui.eliteOnly ? "checked" : ""}>
            <span>Elite Tasker only</span>
          </label>
        </aside>

        <div>
          ${
            list.length === 0
              ? `<div class="tr-card"><p>No Taskers match those filters. Broaden Date or Price to see available Taskers.</p></div>`
              : list
                  .map(
                    (t) => `<article class="tr-tasker-card" data-tasker-card="${esc(t.id)}">
                      <div style="text-align:center;">
                        <div class="tr-avatar" style="background:${t.avatarBg};">${esc(t.initials)}</div>
                        <button type="button" class="tr-btn-primary" style="width:100%;" data-select-tasker="${esc(t.id)}">Select &amp; Continue</button>
                        <p style="font-size:12px;color:#5C6662;margin:10px 0 0;">You can chat with your Tasker, adjust task details, or change task time after booking.</p>
                      </div>
                      <div>
                        <div style="display:flex;justify-content:space-between;align-items:baseline;">
                          <h2 style="margin:0;font-size:22px;">${esc(t.name)} ${t.elite ? `<span style="font-size:12px;background:#D7ECE5;color:#0A2B14;padding:3px 8px;border-radius:999px;vertical-align:middle;">Elite</span>` : ""}</h2>
                          <strong style="font-size:22px;">${money(t.hourlyRateCents)}/hr</strong>
                        </div>
                        <div style="color:#1D5E96;font-size:14px;font-weight:600;margin:6px 0;">💬 ${esc(t.responseText)}</div>
                        <div style="font-size:14px;margin-bottom:4px;">★ <strong>${t.rating.toFixed(1)}</strong> (${t.reviews} reviews)</div>
                        <div style="font-size:14px;color:#5C6662;">✓ ${t.completedInSkill} ${esc(cat.fullTitle)} tasks · ${t.completedOverall} tasks overall</div>
                        <div class="tr-bio-box">
                          <strong>How I can help:</strong>
                          <p style="margin:6px 0 0;">${esc(t.bio)}</p>
                        </div>
                      </div>
                    </article>`,
                  )
                  .join("")
          }
        </div>
      </div>
    </main>
    ${
      showScheduleModal
        ? `<div class="tr-overlay">
            <div class="tr-modal" role="dialog" aria-modal="true" aria-labelledby="tr-schedule-title">
              <button type="button" class="tr-modal-close" id="tr-close-schedule" aria-label="Close">×</button>
              <h2 id="tr-schedule-title" style="margin:0;font-size:24px;text-align:center;">Choose your task date and start time:</h2>
              <div class="tr-schedule-grid">
                <div>
                  <div style="font-weight:700;margin-bottom:8px;">${esc(chosenTasker.name)}'s Availability — December 2026</div>
                  <div class="tr-cal-grid">
                    ${ui.dates.map(
                      (dt) => `<button type="button" class="tr-cal-day ${ui.state.draft.dateLabel === dt ? "selected" : ""}" data-pick-date="${esc(dt)}">${esc(dt.replace("Dec ", ""))}</button>`,
                    ).join("")}
                  </div>
                  <label for="tr-time-select" style="display:block;font-size:13px;font-weight:700;margin-bottom:6px;">Start time</label>
                  <select id="tr-time-select" class="tr-pill-input" style="height:44px;margin:0;">
                    ${ui.times.map((tm) => `<option value="${esc(tm)}" ${ui.state.draft.timeLabel === tm ? "selected" : ""}>${esc(tm)}</option>`).join("")}
                  </select>
                </div>
                <div style="border-left:1px solid #E1E5E3;padding-left:20px;display:flex;flex-direction:column;justify-content:center;gap:14px;">
                  <div>
                    <div style="font-size:13px;color:#5C6662;">Request for:</div>
                    <div style="font-size:18px;font-weight:800;">${esc(ui.state.draft.dateLabel)}, ${esc(ui.state.draft.timeLabel)}</div>
                  </div>
                  <button type="button" id="tr-schedule-continue" class="tr-btn-primary">Select &amp; Continue</button>
                  <p style="font-size:13px;color:#5C6662;margin:0;">Next, confirm your details to get connected with your Tasker.</p>
                </div>
              </div>
            </div>
          </div>`
        : ""
    }
  `;
}

function renderStep4Confirm(skillId) {
  const cat = findCategory(skillId);
  const d = ui.state.draft;
  const tasker = findTasker(d.taskerId);
  const feeCents = Math.round(tasker.hourlyRateCents * 0.2);
  const totalRateCents = tasker.hourlyRateCents + feeCents;

  return `
    ${renderStepperHeader(4, "Confirm details", "You're almost done! We just need a few more details to connect you with your Tasker.", cat.id)}
    <main class="tr-container">
      ${ui.confirmError ? `<div class="tr-alert" role="alert">${esc(ui.confirmError)}</div>` : ""}
      <div class="tr-confirm-grid">
        <section class="tr-card">
          <h2>Payment method</h2>
          <p style="margin:0 0 8px;font-weight:700;">Pay with card · ${esc(d.paymentMethod)}</p>
          <p style="margin:0 0 20px;font-size:14px;color:#5C6662;">You may see a temporary hold on your payment method in the amount of your Tasker's hourly rate. Don't worry — you're only billed when your task is complete!</p>
          ${
            ui.state.signedIn
              ? `<button type="button" id="tr-confirm-book-btn" data-testid="confirm-and-book-btn" class="tr-btn-primary" style="width:100%;height:50px;">Confirm and book</button>
                 <p style="text-align:center;font-size:12px;color:#5C6662;margin:8px 0 0;">Confirm and chat with ${esc(tasker.name)} right after booking.</p>`
              : `<button type="button" id="tr-confirm-login-btn" class="tr-btn-primary" style="width:100%;height:50px;">Log in to confirm and book</button>`
          }
        </section>

        <aside class="tr-card">
          <h2>${esc(cat.fullTitle)}</h2>
          <div style="font-weight:700;margin-bottom:8px;">Tasker: ${esc(tasker.name)}</div>
          <div style="font-size:14px;color:#5C6662;margin-bottom:6px;">📅 ${esc(d.dateLabel)} at ${esc(d.timeLabel)}</div>
          ${
            d.streetAddress && d.streetAddress.trim()
              ? `<div style="font-size:14px;color:#5C6662;margin-bottom:6px;">📍 ${esc(d.streetAddress)}${d.unit ? `, ${esc(d.unit)}` : ""}</div>`
              : `<div data-testid="missing-address-notice" role="alert" style="font-size:14px;color:#C53030;font-weight:600;margin-bottom:6px;">📍 Street address required — <a href="/book/${esc(cat.id)}/details" data-nav="/book/${esc(cat.id)}/details" style="color:#0D7A5F;font-weight:700;">enter your address</a> before booking</div>`
          }
          <div style="font-size:14px;color:#5C6662;margin-bottom:14px;">📏 ${esc(d.taskSize)}</div>
          <a class="tr-btn-outline" href="/book/${esc(cat.id)}/details" data-nav="/book/${esc(cat.id)}/details" style="height:36px;font-size:13px;margin-bottom:18px;">Edit Task</a>
          <h3 style="margin-top:0;">Price Details</h3>
          <div class="tr-price-row"><span>Hourly Rate</span><span>${money(tasker.hourlyRateCents)}/hr</span></div>
          <div class="tr-price-row"><span>Trust and Support Fee</span><span>${money(feeCents)}/hr</span></div>
          <div class="tr-price-row total"><span>Total Rate</span><span>${money(totalRateCents)}/hr</span></div>
          <p style="font-size:12px;color:#5C6662;margin:10px 0 0;">You won't be billed until your task is complete.</p>
        </aside>
      </div>
    </main>
  `;
}

function renderTasksPage() {
  const bookings = ui.state.bookings || [];
  return `
    ${renderTopHeader()}
    <main class="tr-container">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;">
        <h1 style="margin:0;font-size:28px;font-weight:800;">My Tasks</h1>
        <a class="tr-btn-primary" href="/" data-nav="/">Book a Task</a>
      </div>
      ${ui.justBooked ? `<div class="tr-snackbar" role="status">✓ Congratulations on booking your job!</div>` : ""}
      ${ui.justCanceled ? `<div class="tr-snackbar" role="status" style="background:#343538;">Your task has been cancelled.</div>` : ""}
      ${
        bookings.length === 0
          ? `<div class="tr-card"><p>You have no booked tasks yet. Search for a service to book a Tasker.</p></div>`
          : bookings
              .map(
                (b) => `<article class="tr-card" data-booking-id="${esc(b.id)}">
                  <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
                    <div>
                      <span style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:700;background:${b.status === "confirmed" ? "#D7ECE5" : "#FDECEC"};color:${b.status === "confirmed" ? "#0A2B14" : "#C53030"};margin-bottom:8px;">${b.status === "confirmed" ? "Confirmed" : "Canceled"}</span>
                      <h2 style="margin:0 0 6px;">${esc(b.categoryName)} — ${esc(b.taskerName)}</h2>
                      <div style="font-size:14px;color:#5C6662;">📅 ${esc(b.dateLabel)} at ${esc(b.timeLabel)} · 📍 ${esc(b.streetAddress)}</div>
                      <div style="font-size:14px;margin-top:6px;">Total Rate: <strong>${money(b.totalRateCents)}/hr</strong> (${esc(b.taskSize)})</div>
                    </div>
                    ${
                      b.status === "confirmed"
                        ? `<div style="position:relative;display:flex;gap:8px;align-items:center;">
                            <button type="button" class="tr-btn-outline" style="height:36px;font-size:13px;border-color:#C53030;color:#C53030;" data-open-cancel="${esc(b.id)}">Cancel task</button>
                            <button type="button" class="tr-btn-outline" style="width:36px;height:36px;padding:0;" aria-label="Task options" data-task-menu="${esc(b.id)}">⋮</button>
                            ${
                              ui.openTaskMenuId === b.id
                                ? `<div class="tr-dropdown" role="menu">
                                    <button type="button" data-open-cancel="${esc(b.id)}" style="color:#C53030;">Cancel task</button>
                                  </div>`
                                : ""
                            }
                          </div>`
                        : ""
                    }
                  </div>
                </article>`,
              )
              .join("")
      }
    </main>
    ${
      ui.cancelModalBookingId
        ? `<div class="tr-overlay">
            <div class="tr-modal" style="width:480px;" role="dialog" aria-modal="true" aria-labelledby="tr-cancel-title">
              <button type="button" class="tr-modal-close" id="tr-close-cancel" aria-label="Close">×</button>
              <h2 id="tr-cancel-title" style="margin:0 0 8px;">Are you sure you would like to cancel?</h2>
              ${ui.cancelError ? `<div class="tr-alert" role="alert">${esc(ui.cancelError)}</div>` : ""}
              <p style="margin:0 0 14px;font-size:14px;color:#5C6662;">Why do you want to cancel?</p>
              <div role="radiogroup" aria-label="Cancellation reason" style="margin-bottom:18px;">
                ${CANCEL_REASONS.map(
                  (r) => `<label class="tr-radio-row" style="font-size:14px;">
                    <input type="radio" name="cancelReason" value="${esc(r)}" ${ui.cancelReason === r ? "checked" : ""}>
                    <span>${esc(r)}</span>
                  </label>`,
                ).join("")}
              </div>
              <div style="display:flex;justify-content:flex-end;gap:10px;">
                <button type="button" id="tr-keep-task" class="tr-btn-outline">Keep task</button>
                <button type="button" id="tr-confirm-cancel-task" data-testid="confirm-cancel-task" class="tr-btn-danger">Cancel task</button>
              </div>
            </div>
          </div>`
        : ""
    }
  `;
}

function renderLoginPage() {
  return `
    <div class="tr-login-shell">
      <div class="tr-login-card">
        <div style="text-align:center;margin-bottom:18px;">
          <a class="tr-logo" href="/" aria-label="Taskrabbit Home" data-nav="/">${TASKRABBIT_LOGO_SVG}</a>
        </div>
        <h1 style="margin:0 0 16px;font-size:28px;font-weight:800;color:#0A2B14;">Welcome</h1>
        ${ui.loginError ? `<div class="tr-alert" role="alert">${esc(ui.loginError)}</div>` : ""}
        <form id="tr-login-form">
          <label for="tr-username" style="display:block;font-size:13px;font-weight:700;margin-bottom:6px;">Email Address*</label>
          <input id="tr-username" name="username" type="email" class="tr-pill-input" placeholder="Enter your email" autocomplete="username" required>
          <label for="tr-password" style="display:block;font-size:13px;font-weight:700;margin-bottom:6px;">Password*</label>
          <div style="position:relative;">
            <input id="tr-password" name="password" type="${ui.showPassword ? "text" : "password"}" class="tr-pill-input" placeholder="Enter a password" autocomplete="current-password" required>
            <button type="button" id="tr-toggle-pw" aria-label="Show password" aria-pressed="${ui.showPassword}" style="position:absolute;right:14px;top:11px;border:0;background:transparent;cursor:pointer;font-size:14px;">👁</button>
          </div>
          <button type="submit" class="tr-btn-primary" style="width:100%;margin-top:6px;">Log in</button>
        </form>
        <div style="text-align:center;margin-top:14px;">
          <a href="/stub/password-help" style="color:#0D7A5F;font-size:14px;font-weight:700;text-decoration:none;">Need help with your password?</a>
        </div>
      </div>
    </div>
  `;
}

function missingBookingStep(route) {
  if (route.kind !== "book-schedule" && route.kind !== "book-confirm") return "";
  const { skillId, streetAddress, taskerId } = ui.state.draft;
  if (skillId !== findCategory(route.skillId).id || (!streetAddress && !taskerId)) return "details";
  return taskerId ? "" : "recommendations";
}

function render() {
  if (!ui.state) return;
  const missing = missingBookingStep(currentRoute());
  if (missing) {
    ui.detailsSubStep = 1;
    window.history.replaceState({}, "", `/book/${currentRoute().skillId}/${missing}`);
  }
  const route = currentRoute();
  if (route.kind === "login") root.innerHTML = renderLoginPage();
  else if (route.kind === "services") root.innerHTML = renderServicesPage();
  else if (route.kind === "tasks") root.innerHTML = renderTasksPage();
  else if (route.kind === "book-details") root.innerHTML = renderStep1Details(route.skillId);
  else if (route.kind === "book-recommendations") root.innerHTML = renderStep2Recommendations(route.skillId, false);
  else if (route.kind === "book-schedule") root.innerHTML = renderStep2Recommendations(route.skillId, true);
  else if (route.kind === "book-confirm") root.innerHTML = renderStep4Confirm(route.skillId);
  else root.innerHTML = renderHome();
  bindEvents(route);
}

function bindEvents(route) {
  root.querySelectorAll("[data-nav]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      navigate(el.getAttribute("data-nav"));
    });
  });

  root.querySelectorAll("[data-start-skill]").forEach((el) => {
    el.addEventListener("click", async (e) => {
      e.preventDefault();
      const skillId = el.getAttribute("data-start-skill");
      const res = await apiPost("/api/taskrabbit/draft", { skillId });
      ui.state = res.state;
      ui.detailsSubStep = 1;
      navigate(`/book/${skillId}/details`);
    });
  });

  const srvBtn = document.getElementById("tr-services-btn");
  if (srvBtn) srvBtn.addEventListener("click", () => { ui.servicesOpen = !ui.servicesOpen; ui.accountOpen = false; render(); });

  const acctBtn = document.getElementById("tr-account-btn");
  if (acctBtn) acctBtn.addEventListener("click", (e) => {
    e.preventDefault();
    ui.accountOpen = !ui.accountOpen;
    ui.servicesOpen = false;
    render();
  });

  const logoutBtn = document.getElementById("tr-logout-btn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
      const res = await apiPost("/api/taskrabbit/logout");
      ui.state = res.state;
      ui.accountOpen = false;
      navigate("/");
    });
  }

  const missed = document.getElementById("tr-search-missed");
  if (missed) missed.textContent = ui.searchText.trim();

  const homeSearch = document.getElementById("home-search-bar");
  if (homeSearch) {
    homeSearch.value = ui.searchText;
    homeSearch.addEventListener("focus", () => {
      if (ui.searchOpen) return;
      ui.searchOpen = true;
      render();
      document.getElementById("home-search-bar")?.focus();
    });
    homeSearch.addEventListener("input", () => {
      ui.searchText = homeSearch.value;
      ui.searchOpen = true;
      ui.searchNoResults = false;
      render();
      const el = document.getElementById("home-search-bar");
      if (el) { el.focus(); el.setSelectionRange(ui.searchText.length, ui.searchText.length); }
    });
  }

  const homeSearchForm = document.getElementById("tr-home-search-form");
  if (homeSearchForm) {
    homeSearchForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const q = ui.searchText.trim().toLowerCase();
      if (!q) {
        navigate("/services");
        return;
      }
      const hit = ui.categories.find(
        (c) => c.name.toLowerCase().includes(q) || c.fullTitle.toLowerCase().includes(q) || c.group.toLowerCase().includes(q),
      );
      if (!hit) {
        ui.searchOpen = true;
        ui.searchNoResults = true;
        render();
        return;
      }
      ui.searchNoResults = false;
      const res = await apiPost("/api/taskrabbit/draft", { skillId: hit.id });
      ui.state = res.state;
      ui.detailsSubStep = 1;
      navigate(`/book/${hit.id}/details`);
    });
  }

  const locForm = document.getElementById("tr-loc-form");
  if (locForm) {
    const street = document.getElementById("location");
    const error = document.getElementById("tr-location-error");
    street.addEventListener("invalid", (e) => {
      e.preventDefault();
      street.setAttribute("aria-invalid", "true");
      error.hidden = false;
      street.focus();
    });
    street.addEventListener("input", () => {
      if (street.validity.valid) {
        street.removeAttribute("aria-invalid");
        error.hidden = true;
      }
    });
    locForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const res = await apiPost("/api/taskrabbit/draft", {
        skillId: route.skillId,
        streetAddress: street.value.trim(),
        unit: document.getElementById("location_unit").value,
      });
      ui.state = res.state;
      ui.detailsSubStep = 2;
      render();
    });
  }

  const sizeForm = document.getElementById("tr-size-form");
  if (sizeForm) {
    sizeForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const checked = sizeForm.querySelector('input[name="taskSize"]:checked');
      const res = await apiPost("/api/taskrabbit/draft", { taskSize: checked ? checked.value : SIZES[1] });
      ui.state = res.state;
      ui.detailsSubStep = 3;
      render();
    });
  }

  const descForm = document.getElementById("tr-desc-form");
  if (descForm) {
    descForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const res = await apiPost("/api/taskrabbit/draft", {
        description: document.getElementById("tr-description").value,
      });
      ui.state = res.state;
      navigate(`/book/${route.skillId}/recommendations`);
    });
  }

  const sortSelect = document.getElementById("tr-sort-select");
  if (sortSelect) sortSelect.addEventListener("change", () => { ui.sortBy = sortSelect.value; render(); });

  root.querySelectorAll("[data-date-filter]").forEach((btn) => {
    btn.addEventListener("click", () => { ui.dateFilter = btn.getAttribute("data-date-filter"); render(); });
  });

  root.querySelectorAll("[data-time-filter]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const val = cb.getAttribute("data-time-filter");
      if (cb.checked) ui.timeFilters.add(val);
      else ui.timeFilters.delete(val);
      render();
    });
  });

  const priceSlider = document.getElementById("tr-price-slider");
  if (priceSlider) priceSlider.addEventListener("input", () => { ui.maxRate = Number(priceSlider.value); render(); });

  const eliteFilter = document.getElementById("tr-elite-filter");
  if (eliteFilter) eliteFilter.addEventListener("change", () => { ui.eliteOnly = eliteFilter.checked; render(); });

  root.querySelectorAll("[data-select-tasker]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const res = await apiPost("/api/taskrabbit/draft", { taskerId: btn.getAttribute("data-select-tasker") });
      ui.state = res.state;
      navigate(`/book/${route.skillId}/schedule`);
    });
  });

  const closeSched = document.getElementById("tr-close-schedule");
  if (closeSched) closeSched.addEventListener("click", () => navigate(`/book/${route.skillId}/recommendations`));

  root.querySelectorAll("[data-pick-date]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const res = await apiPost("/api/taskrabbit/draft", { dateLabel: btn.getAttribute("data-pick-date") });
      ui.state = res.state;
      render();
    });
  });

  const timeSel = document.getElementById("tr-time-select");
  if (timeSel) {
    timeSel.addEventListener("change", async () => {
      const res = await apiPost("/api/taskrabbit/draft", { timeLabel: timeSel.value });
      ui.state = res.state;
      render();
    });
  }

  const schedCont = document.getElementById("tr-schedule-continue");
  if (schedCont) {
    schedCont.addEventListener("click", () => {
      if (!ui.state.signedIn) {
        ui.postLoginRedirect = `/book/${route.skillId}/confirm`;
        navigate("/login");
      } else {
        navigate(`/book/${route.skillId}/confirm`);
      }
    });
  }

  const confirmLogin = document.getElementById("tr-confirm-login-btn");
  if (confirmLogin) {
    confirmLogin.addEventListener("click", () => {
      ui.postLoginRedirect = `/book/${route.skillId}/confirm`;
      navigate("/login");
    });
  }

  const confirmBook = document.getElementById("tr-confirm-book-btn");
  if (confirmBook) {
    confirmBook.addEventListener("click", async () => {
      ui.confirmError = "";
      if (!ui.state.draft.streetAddress || !ui.state.draft.streetAddress.trim()) {
        ui.confirmError = "Enter a street address for your task before confirming.";
        render();
        return;
      }
      try {
        const res = await apiPost("/api/taskrabbit/confirm");
        ui.state = res.state;
        ui.justBooked = true;
        ui.justCanceled = false;
        navigate("/tasks");
      } catch (err) {
        ui.confirmError = err.message;
        render();
      }
    });
  }

  root.querySelectorAll("[data-task-menu]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-task-menu");
      ui.openTaskMenuId = ui.openTaskMenuId === id ? null : id;
      render();
    });
  });

  root.querySelectorAll("[data-open-cancel]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.cancelModalBookingId = btn.getAttribute("data-open-cancel");
      ui.openTaskMenuId = null;
      render();
    });
  });

  const closeCancel = document.getElementById("tr-close-cancel");
  if (closeCancel) closeCancel.addEventListener("click", () => { ui.cancelModalBookingId = null; render(); });
  const keepTask = document.getElementById("tr-keep-task");
  if (keepTask) keepTask.addEventListener("click", () => { ui.cancelModalBookingId = null; render(); });

  root.querySelectorAll('input[name="cancelReason"]').forEach((r) => {
    r.addEventListener("change", () => { ui.cancelReason = r.value; });
  });

  const confirmCancel = document.getElementById("tr-confirm-cancel-task");
  if (confirmCancel) {
    confirmCancel.addEventListener("click", async () => {
      ui.cancelError = "";
      try {
        const res = await apiPost("/api/taskrabbit/cancel", {
          bookingId: ui.cancelModalBookingId,
          reason: ui.cancelReason,
        });
        ui.state = res.state;
        ui.cancelModalBookingId = null;
        ui.justBooked = false;
        ui.justCanceled = true;
        render();
      } catch (err) {
        ui.cancelError = err.message;
        render();
      }
    });
  }

  const usernameInput = document.getElementById("tr-username");
  if (usernameInput) {
    usernameInput.value = ui.loginUsername;
    usernameInput.addEventListener("input", () => {
      ui.loginUsername = usernameInput.value;
    });
  }

  const togglePw = document.getElementById("tr-toggle-pw");
  if (togglePw) {
    togglePw.addEventListener("click", () => {
      ui.showPassword = !ui.showPassword;
      const pwInput = document.getElementById("tr-password");
      if (pwInput) pwInput.type = ui.showPassword ? "text" : "password";
      togglePw.setAttribute("aria-pressed", String(ui.showPassword));
    });
  }

  const loginForm = document.getElementById("tr-login-form");
  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      ui.loginError = "";
      const usernameVal = document.getElementById("tr-username").value;
      ui.loginUsername = usernameVal;
      try {
        const res = await apiPost("/api/taskrabbit/login", {
          username: usernameVal,
          password: document.getElementById("tr-password").value,
        });
        ui.state = res.state;
        ui.loginUsername = "";
        ui.showPassword = false;
        const dest = ui.postLoginRedirect || "/dashboard";
        ui.postLoginRedirect = null;
        navigate(dest);
      } catch (err) {
        ui.loginError = err.message;
        render();
      }
    });
  }
}

async function init() {
  const data = await apiGet("/api/taskrabbit/bootstrap");
  ui.state = data.state;
  ui.categories = data.categories;
  ui.taskers = data.taskers;
  ui.dates = data.dates;
  ui.times = data.times;
  window.addEventListener("popstate", () => {
    ui.confirmError = "";
    render();
  });
  render();
}

init();
