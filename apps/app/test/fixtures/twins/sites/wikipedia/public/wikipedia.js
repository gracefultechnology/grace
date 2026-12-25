const root = document.getElementById("wikipedia-root");

const WIKI_GLOBE_SVG = `<svg width="42" height="42" viewBox="0 0 48 48" fill="none" aria-hidden="true">
  <circle cx="24" cy="24" r="21" fill="#f8f9fa" stroke="#a2a9b1" stroke-width="2"/>
  <ellipse cx="24" cy="24" rx="11" ry="20" stroke="#c8ccd1" stroke-width="1.5"/>
  <line x1="4" y1="24" x2="44" y2="24" stroke="#c8ccd1" stroke-width="1.5"/>
  <text x="24" y="31" text-anchor="middle" fill="#202122" font-family="Georgia,serif" font-size="22" font-weight="700">W</text>
</svg>`;

const ui = {
  state: null,
  articles: [],
  menuOpen: false,
  searchInput: "",
  searchFocused: false,
  loginError: "",
  toast: "",
  toastTimer: null,
};

function esc(v) {
  return String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function apiGet(url) {
  const res = await fetch(url, { credentials: "same-origin" });
  return res.json();
}

async function apiPost(url, body = {}) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || "Request failed");
    err.status = res.status;
    throw err;
  }
  return data;
}

function applyAppearanceClasses() {
  const html = document.documentElement;
  html.classList.remove("wiki-size-small", "wiki-size-standard", "wiki-size-large");
  html.classList.add(`wiki-size-${ui.state?.textSize || "standard"}`);
  html.classList.remove("wiki-width-standard", "wiki-width-wide");
  html.classList.add(`wiki-width-${ui.state?.widthMode || "standard"}`);
  html.classList.remove("wiki-theme-day", "wiki-theme-night");
  html.classList.add(`wiki-theme-${ui.state?.theme || "day"}`);
}

function clearToast() {
  clearTimeout(ui.toastTimer);
  ui.toastTimer = null;
  ui.toast = "";
  root.querySelector(".wiki-toast")?.remove();
}

function showToast(msg) {
  clearTimeout(ui.toastTimer);
  ui.toast = msg;
  render();
  ui.toastTimer = setTimeout(clearToast, 3200);
}

function currentRoute() {
  const { pathname, searchParams } = new URL(location.href);
  if (pathname === "/w/index.php" && searchParams.get("title") === "Special:UserLogin") {
    return { kind: "login" };
  }
  if (pathname === "/wiki/Special:Watchlist") {
    return { kind: "watchlist" };
  }
  if (pathname === "/wiki/Special:Search") {
    return { kind: "search", q: searchParams.get("search") || "" };
  }
  if (pathname === "/" || pathname === "/wiki/Main_Page") {
    return { kind: "main" };
  }
  if (pathname.startsWith("/wiki/")) {
    const slug = decodeURIComponent(pathname.slice("/wiki/".length));
    const article = ui.articles.find((a) => a.slug.toLowerCase() === slug.toLowerCase());
    if (article) return { kind: "article", article };
  }
  return { kind: "main" };
}

async function navigate(href) {
  if (!href.startsWith("/wiki/") && !href.startsWith("/w/index.php?")) return;
  clearToast();
  history.pushState({}, "", href);
  ui.menuOpen = false;
  ui.searchFocused = false;
  ui.loginError = "";
  const r = currentRoute();
  if (r.kind === "article") {
    const res = await apiPost("/api/wikipedia/visit", { slug: r.article.slug });
    ui.state = res.state;
  }
  render();
}

function matchingArticles(q) {
  const lower = String(q || "").trim().toLowerCase();
  if (!lower) return [];
  return ui.articles.filter(
    (a) =>
      a.title.toLowerCase().includes(lower) ||
      a.shortDesc.toLowerCase().includes(lower) ||
      a.summary.toLowerCase().includes(lower) ||
      a.sections.some((sec) => sec.heading.toLowerCase().includes(lower) || sec.body.toLowerCase().includes(lower)),
  );
}

function renderHeader() {
  const st = ui.state;
  const suggestions = ui.searchFocused ? matchingArticles(ui.searchInput) : [];
  return `
    <div class="vector-header-container">
      <header class="vector-header" role="banner">
        <div class="vector-header-start">
          <button type="button" id="vector-main-menu-btn" class="wiki-icon-btn" aria-label="Main menu" aria-expanded="${ui.menuOpen}">☰</button>
          <a class="mw-logo" href="/wiki/Main_Page" data-nav="true" aria-label="Wikipedia">
            ${WIKI_GLOBE_SVG}
            <span>
              <span class="mw-logo-wordmark">WIKIPEDIA</span>
              <span class="mw-logo-tagline">The Free Encyclopedia</span>
            </span>
          </a>
        </div>

        <div id="p-search" class="vector-search-box" role="search">
          <form id="searchform" class="cdx-search-input">
            <input
              id="searchInput"
              name="search"
              type="search"
              role="combobox"
              autocomplete="off"
              aria-label="Search Wikipedia"
              aria-expanded="${suggestions.length > 0}"
              placeholder="Search Wikipedia"
            >
            <button type="submit" id="searchButton">Search</button>
          </form>
          ${
            suggestions.length > 0
              ? `<ul class="wiki-search-dropdown" role="listbox" aria-label="Search suggestions">
                  ${suggestions
                    .map(
                      (a) => `<li class="wiki-search-item" role="option" tabindex="0" data-open-article="${esc(a.slug)}">
                        <div class="wiki-search-title">${esc(a.title)}</div>
                        <div class="wiki-search-desc">${esc(a.shortDesc)}</div>
                      </li>`,
                    )
                    .join("")}
                </ul>`
              : ""
          }
        </div>

        <nav id="p-personal" class="vector-header-end wiki-personal-links" aria-label="Personal tools">
          <a href="/stub/donate">Donate</a>
          ${
            st.signedIn
              ? `<a id="pt-userpage-2" href="/wiki/Special:Watchlist">${esc(st.user.displayName)}</a>
                 <a id="pt-watchlist-2" href="/wiki/Special:Watchlist">Watchlist (${st.watchlist.length})</a>
                 <button type="button" id="pt-logout" class="wiki-link-btn">Log out</button>`
              : `<a id="pt-createaccount-2" href="/stub/create-account">Create account</a>
                 <a id="pt-login-2" href="/w/index.php?title=Special:UserLogin" data-nav="true">Log in</a>`
          }
        </nav>
      </header>
      ${
        ui.menuOpen
          ? `<nav class="wiki-main-menu-pop" aria-label="Main menu">
              <h3>Main menu</h3>
              <ul>
                <li><a href="/wiki/Main_Page" data-nav="true">Main page</a></li>
                <li><a href="/wiki/Special:Random" id="n-randompage">Random article</a></li>
                <li><a href="/wiki/Special:Watchlist">Watchlist</a></li>
                <li><a href="/stub/about">About Wikipedia</a></li>
                <li><a href="/stub/donate">Donate</a></li>
              </ul>
            </nav>`
          : ""
      }
    </div>
  `;
}

function renderAppearanceSidebar() {
  const st = ui.state;
  return `
    <aside id="vector-appearance" class="wiki-appearance-box" aria-label="Appearance">
      <h2>Appearance</h2>
      <div class="wiki-appearance-group" role="radiogroup" aria-label="Text">
        <div class="wiki-appearance-label">Text</div>
        ${[
          ["0", "small", "Small"],
          ["1", "standard", "Standard"],
          ["2", "large", "Large"],
        ]
          .map(
            ([idx, val, label]) => `<label class="wiki-radio-row">
              <input type="radio" id="skin-client-pref-vector-feature-custom-font-size-value-${idx}" name="skin-client-pref-vector-feature-custom-font-size-group" value="${val}" ${st.textSize === val ? "checked" : ""}>
              <span>${label}</span>
            </label>`,
          )
          .join("")}
      </div>
      <div class="wiki-appearance-group" role="radiogroup" aria-label="Width">
        <div class="wiki-appearance-label">Width</div>
        ${[
          ["1", "standard", "Standard"],
          ["0", "wide", "Wide"],
        ]
          .map(
            ([idx, val, label]) => `<label class="wiki-radio-row">
              <input type="radio" id="skin-client-pref-vector-feature-limited-width-value-${idx}" name="skin-client-pref-vector-feature-limited-width-group" value="${val}" ${st.widthMode === val ? "checked" : ""}>
              <span>${label}</span>
            </label>`,
          )
          .join("")}
      </div>
      <div class="wiki-appearance-group" role="radiogroup" aria-label="Color">
        <div class="wiki-appearance-label">Color</div>
        ${[
          ["day", "Light"],
          ["night", "Dark"],
        ]
          .map(
            ([val, label]) => `<label class="wiki-radio-row">
              <input type="radio" id="skin-client-pref-skin-theme-value-${val}" name="skin-client-pref-skin-theme-group" value="${val}" ${st.theme === val ? "checked" : ""}>
              <span>${label}</span>
            </label>`,
          )
          .join("")}
      </div>
    </aside>
  `;
}

function renderMainPage() {
  const featured = ui.articles[0];
  const others = ui.articles.slice(1);
  return `
    <div class="mw-page-container">
      <nav id="vector-toc" class="wiki-sidebar-toc" aria-label="Contents">
        <h2>Navigation</h2>
        <ul class="wiki-toc-list">
          <li><a href="/wiki/Main_Page" data-nav="true" class="active">Main page</a></li>
          <li><a href="/wiki/Special:Random">Random article</a></li>
          <li><a href="/wiki/Solar_System" data-nav="true">Solar System</a></li>
          <li><a href="/wiki/Marie_Curie" data-nav="true">Marie Curie</a></li>
          <li><a href="/wiki/Golden_Gate_Bridge" data-nav="true">Golden Gate Bridge</a></li>
          <li><a href="/wiki/Tea" data-nav="true">Tea</a></li>
          <li><a href="/wiki/Monarch_butterfly" data-nav="true">Monarch butterfly</a></li>
        </ul>
      </nav>

      <main id="content" role="main">
        <div class="wiki-main-banner">
          <h1>Welcome to <a href="/wiki/Main_Page" data-nav="true">Wikipedia</a>,</h1>
          <p>the free encyclopedia that anyone can edit. <strong>6,942,180</strong> articles in English</p>
        </div>

        <div class="wiki-mp-grid">
          <section class="wiki-mp-box">
            <h2>From today's featured article</h2>
            <img class="wiki-featured-thumb" src="${featured.image}" alt="${esc(featured.title)}">
            <p><strong><a href="/wiki/${esc(featured.slug)}" data-nav="true">${esc(featured.title)}</a></strong> — ${esc(featured.summary)}</p>
            <p><a href="/wiki/${esc(featured.slug)}" data-nav="true"><strong>Read full article →</strong></a></p>
          </section>

          <section class="wiki-mp-box blue">
            <h2>Explore featured articles</h2>
            <ul style="padding-left:18px;margin:8px 0;">
              ${others
                .map(
                  (a) => `<li style="margin-bottom:10px;">
                    <a href="/wiki/${esc(a.slug)}" data-nav="true"><strong>${esc(a.title)}</strong></a> — ${esc(a.shortDesc)}.
                  </li>`,
                )
                .join("")}
            </ul>
          </section>
        </div>

        <section class="wiki-mp-box purple">
          <h2>Today's featured picture</h2>
          <p>The <a href="/wiki/Golden_Gate_Bridge" data-nav="true">Golden Gate Bridge</a> spans the entrance to San Francisco Bay in International Orange. <a href="/wiki/Special:Random">Open a random article</a> to keep exploring.</p>
        </section>
      </main>

      ${renderAppearanceSidebar()}
    </div>
  `;
}

function renderArticle(article) {
  const st = ui.state;
  const watched = st.watchlist.includes(article.slug);
  return `
    <div class="mw-page-container">
      <nav id="vector-toc" class="wiki-sidebar-toc" aria-label="Contents">
        <h2>Contents</h2>
        <ul class="wiki-toc-list">
          <li><a href="#top" data-toc-jump="top" class="active">(Top)</a></li>
          ${article.sections
            .map(
              (sec) => `<li><a href="#${esc(sec.id)}" data-toc-jump="${esc(sec.id)}">${esc(sec.heading)}</a></li>`,
            )
            .join("")}
        </ul>
      </nav>

      <main id="content" role="main">
        <div class="wiki-article-header" id="top">
          <h1 id="firstHeading">${esc(article.title)}</h1>
        </div>
        <div class="wiki-article-tabs">
          <div class="wiki-tab-group">
            <strong>Article</strong>
            <a href="/stub/talk">Talk</a>
          </div>
          <div class="wiki-tab-group">
            <strong>Read</strong>
            <a href="/stub/history">View history</a>
            <button
              type="button"
              id="${watched ? "ca-unwatch" : "ca-watch"}"
              class="wiki-watch-btn ${watched ? "watched" : ""}"
              aria-label="${watched ? "Remove this page from your watchlist" : "Add this page to your watchlist"}"
              aria-pressed="${watched}"
              data-watch-slug="${esc(article.slug)}"
            >${watched ? "★ Watching" : "☆ Watch"}</button>
          </div>
        </div>

        <p style="font-size:13px;color:var(--color-subtle);margin-top:0;">From Wikipedia, the free encyclopedia</p>

        <aside class="wiki-infobox" aria-label="${esc(article.title)} quick facts">
          <div class="wiki-infobox-title">${esc(article.title)}</div>
          <img src="${article.image}" alt="${esc(article.title)}">
          <table>
            ${article.infobox
              .map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`)
              .join("")}
          </table>
        </aside>

        <p>${esc(article.summary)}</p>

        ${article.sections
          .map(
            (sec) => `<section id="${esc(sec.id)}">
              <h2 class="wiki-section-heading">${esc(sec.heading)}</h2>
              <p>${esc(sec.body)}</p>
            </section>`,
          )
          .join("")}
      </main>

      ${renderAppearanceSidebar()}
    </div>
  `;
}

function renderSearchPage(q) {
  const results = matchingArticles(q);
  return `
    <div class="mw-page-container">
      <nav id="vector-toc" class="wiki-sidebar-toc" aria-label="Contents">
        <h2>Search</h2>
        <ul class="wiki-toc-list">
          <li><a href="/wiki/Main_Page" data-nav="true">Main page</a></li>
          <li><a href="/wiki/Special:Random">Random article</a></li>
        </ul>
      </nav>
      <main id="content" role="main">
        <div class="wiki-article-header">
          <h1 id="firstHeading">Search results</h1>
        </div>
        <p>Showing <strong>${results.length}</strong> result${results.length === 1 ? "" : "s"} for <strong id="wiki-search-query"></strong>.</p>
        ${
          results.length === 0
            ? `<p>No matching articles found. Try searching for <a href="/wiki/Solar_System" data-nav="true">Solar System</a> or <a href="/wiki/Marie_Curie" data-nav="true">Marie Curie</a>.</p>`
            : `<ul style="list-style:none;padding:0;">
                ${results
                  .map(
                    (a) => `<li style="margin-bottom:18px;padding-bottom:14px;border-bottom:1px solid var(--border-color-muted);">
                      <div style="font-size:18px;font-weight:600;"><a href="/wiki/${esc(a.slug)}" data-nav="true">${esc(a.title)}</a></div>
                      <div style="font-size:13px;color:var(--color-subtle);margin:2px 0 6px;">${esc(a.shortDesc)}</div>
                      <div style="font-size:14px;">${esc(a.summary)}</div>
                    </li>`,
                  )
                  .join("")}
              </ul>`
        }
      </main>
      ${renderAppearanceSidebar()}
    </div>
  `;
}

function renderWatchlist() {
  const st = ui.state;
  const items = st.watchlist
    .map((slug) => ui.articles.find((a) => a.slug === slug))
    .filter(Boolean);
  return `
    <div class="mw-page-container">
      <nav id="vector-toc" class="wiki-sidebar-toc" aria-label="Contents">
        <h2>Watchlist</h2>
        <ul class="wiki-toc-list">
          <li><a href="/wiki/Main_Page" data-nav="true">Main page</a></li>
          <li><a href="/wiki/Special:Watchlist" class="active">Watched pages</a></li>
        </ul>
      </nav>
      <main id="content" role="main">
        <div class="wiki-article-header">
          <h1 id="firstHeading">Watchlist</h1>
        </div>
        ${
          !st.signedIn
            ? `<p>You must be logged in to view or edit your watchlist. <a href="/w/index.php?title=Special:UserLogin" data-nav="true">Log in</a></p>`
            : items.length === 0
              ? `<p>Your watchlist is currently empty.</p>`
              : `<ul style="list-style:none;padding:0;">
                  ${items
                    .map(
                      (a) => `<li style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border-color-muted);">
                        <div>
                          <a href="/wiki/${esc(a.slug)}" data-nav="true"><strong>${esc(a.title)}</strong></a>
                          <div style="font-size:13px;color:var(--color-subtle);">${esc(a.shortDesc)}</div>
                        </div>
                        <button type="button" class="wiki-watch-btn watched" data-watch-slug="${esc(a.slug)}" aria-label="Remove ${esc(a.title)} from watchlist">Unwatch</button>
                      </li>`,
                    )
                    .join("")}
                </ul>`
        }
      </main>
      ${renderAppearanceSidebar()}
    </div>
  `;
}

function renderLogin() {
  return `
    <main id="content" role="main" class="wiki-login-card">
      <h1 id="firstHeading">Log in</h1>
      ${ui.loginError ? `<div class="wiki-alert" role="alert">${esc(ui.loginError)}</div>` : ""}
      <form id="userloginForm" method="post">
        <div class="wiki-field">
          <label for="wpName1">Username</label>
          <input id="wpName1" name="wpName" type="text" autocomplete="username" placeholder="Enter your username" required>
        </div>
        <div class="wiki-field">
          <label for="wpPassword1">Password</label>
          <input id="wpPassword1" name="wpPassword" type="password" autocomplete="current-password" placeholder="Enter your password" required>
        </div>
        <div class="wiki-field">
          <label style="display:flex;align-items:center;gap:8px;font-weight:400;">
            <input id="wpRemember" name="wpRemember" type="checkbox">
            <span>Keep me logged in</span>
          </label>
        </div>
        <button id="wpLoginAttempt" name="wploginattempt" type="submit" class="wiki-primary-btn">Log in</button>
      </form>
      <p style="margin-top:16px;font-size:13px;color:var(--color-subtle);">
        <a href="/stub/password-reset">Help with logging in</a>
      </p>
    </main>
  `;
}

function render() {
  if (!ui.state) return;
  applyAppearanceClasses();
  const r = currentRoute();
  document.title =
    r.kind === "article"
      ? `${r.article.title} - Wikipedia`
      : r.kind === "login"
        ? "Log in - Wikipedia"
        : r.kind === "watchlist"
          ? "Watchlist - Wikipedia"
          : "Wikipedia, the free encyclopedia";

  const bodyHtml =
    r.kind === "article"
      ? renderArticle(r.article)
      : r.kind === "search"
        ? renderSearchPage(r.q)
        : r.kind === "watchlist"
          ? renderWatchlist()
          : r.kind === "login"
            ? renderLogin()
            : renderMainPage();

  root.innerHTML = `${renderHeader()}${bodyHtml}${
    ui.toast
      ? `<div class="wiki-toast" role="status" style="display:flex;align-items:center;gap:10px;"><span>${esc(ui.toast)}</span><button type="button" id="wiki-toast-close" aria-label="Dismiss notification" style="background:transparent;border:0;color:inherit;cursor:pointer;font-size:16px;line-height:1;"><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M1 1l10 10M11 1L1 11"/></svg></button></div>`
      : ""
  }`;
  wireEvents(r);
}

function wireEvents(route) {
  const menuBtn = document.getElementById("vector-main-menu-btn");
  if (menuBtn) {
    menuBtn.addEventListener("click", () => {
      ui.menuOpen = !ui.menuOpen;
      render();
    });
  }

  const searchInput = document.getElementById("searchInput");
  if (searchInput) {
    searchInput.value = ui.searchInput;
    searchInput.addEventListener("focus", () => {
      if (ui.searchFocused) return;
      ui.searchFocused = true;
      render();
      document.getElementById("searchInput")?.focus();
    });
    searchInput.addEventListener("input", () => {
      ui.searchInput = searchInput.value;
      ui.searchFocused = true;
      render();
      const el = document.getElementById("searchInput");
      if (el) {
        el.focus();
        el.setSelectionRange(ui.searchInput.length, ui.searchInput.length);
      }
    });
  }

  const searchForm = document.getElementById("searchform");
  if (route.kind === "search") document.getElementById("wiki-search-query").textContent = route.q;
  if (searchForm) {
    searchForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const q = (document.getElementById("searchInput")?.value || "").trim();
      ui.searchInput = q;
      ui.searchFocused = false;
      const res = await apiGet(`/api/wikipedia/search?q=${encodeURIComponent(q)}`);
      ui.state = res.state;
      await navigate(`/wiki/Special:Search?search=${encodeURIComponent(q)}`);
    });
  }

  const toastClose = document.getElementById("wiki-toast-close");
  if (toastClose) {
    toastClose.addEventListener("click", clearToast);
  }

  root.querySelectorAll("[data-open-article]").forEach((li) => {
    const openItem = async () => {
      const slug = li.getAttribute("data-open-article");
      const res = await apiGet(`/api/wikipedia/search?q=${encodeURIComponent(ui.searchInput)}`);
      ui.state = res.state;
      await navigate(`/wiki/${slug}`);
    };
    li.addEventListener("click", openItem);
    li.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openItem();
      }
    });
  });

  root.querySelectorAll('a[data-nav="true"]').forEach((a) => {
    a.addEventListener("click", (e) => {
      e.preventDefault();
      navigate(a.getAttribute("href") || "/wiki/Main_Page");
    });
  });

  root.querySelectorAll("[data-toc-jump]").forEach((link) => {
    link.addEventListener("click", async (e) => {
      e.preventDefault();
      const sectionId = link.getAttribute("data-toc-jump") || "top";
      history.pushState({}, "", `#${sectionId}`);
      document.getElementById(sectionId)?.scrollIntoView({ behavior: "instant" });
      if (route.kind === "article") {
        const res = await apiPost("/api/wikipedia/toc-jump", {
          slug: route.article.slug,
          sectionId,
        });
        ui.state = res.state;
      }
    });
  });

  root.querySelectorAll("[data-watch-slug]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const slug = btn.getAttribute("data-watch-slug");
      if (!ui.state.signedIn) {
        await navigate("/w/index.php?title=Special:UserLogin");
        return;
      }
      const res = await apiPost("/api/wikipedia/watch", { slug });
      ui.state = res.state;
      showToast(res.watched ? "Added to your watchlist." : "Removed from your watchlist.");
    });
  });

  root.querySelectorAll('input[name="skin-client-pref-vector-feature-custom-font-size-group"]').forEach((radio) => {
    radio.addEventListener("change", async () => {
      const res = await apiPost("/api/wikipedia/appearance", { textSize: radio.value });
      ui.state = res.state;
      render();
    });
  });

  root.querySelectorAll('input[name="skin-client-pref-vector-feature-limited-width-group"]').forEach((radio) => {
    radio.addEventListener("change", async () => {
      const res = await apiPost("/api/wikipedia/appearance", { widthMode: radio.value });
      ui.state = res.state;
      render();
    });
  });

  root.querySelectorAll('input[name="skin-client-pref-skin-theme-group"]').forEach((radio) => {
    radio.addEventListener("change", async () => {
      const res = await apiPost("/api/wikipedia/appearance", { theme: radio.value });
      ui.state = res.state;
      render();
    });
  });

  const loginForm = document.getElementById("userloginForm");
  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const username = document.getElementById("wpName1")?.value || "";
      const password = document.getElementById("wpPassword1")?.value || "";
      try {
        const res = await apiPost("/api/wikipedia/login", { username, password });
        ui.state = res.state;
        ui.loginError = "";
        await navigate("/wiki/Main_Page");
      } catch (err) {
        ui.loginError = err.message || "Incorrect username or password entered.";
        render();
      }
    });
  }

  const logoutBtn = document.getElementById("pt-logout");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
      const res = await apiPost("/api/wikipedia/logout", {});
      ui.state = res.state;
      await navigate("/wiki/Main_Page");
      showToast("You are now logged out.");
    });
  }
}

window.addEventListener("popstate", async () => {
  clearToast();
  const r = currentRoute();
  if (r.kind === "search") {
    const res = await apiGet(`/api/wikipedia/search?q=${encodeURIComponent(r.q)}`);
    ui.state = res.state;
  } else if (r.kind === "article" && r.article.slug !== ui.state.currentArticle) {
    const res = await apiPost("/api/wikipedia/visit", { slug: r.article.slug, returning: true });
    ui.state = res.state;
  }
  render();
});

(async () => {
  const boot = await apiGet("/api/wikipedia/bootstrap");
  ui.state = boot.state;
  ui.articles = boot.articles;
  render();
})();
