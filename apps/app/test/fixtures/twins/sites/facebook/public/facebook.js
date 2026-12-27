

const SVG_FB_LOGO = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M22 12.037C22 6.494 17.523 2 12 2S2 6.494 2 12.037c0 4.707 3.229 8.656 7.584 9.741v-6.674H7.522v-3.067h2.062v-1.322c0-3.416 1.54-5 4.882-5 .634 0 1.727.125 2.174.25v2.78a12.807 12.807 0 0 0-1.155-.037c-1.64 0-2.273.623-2.273 2.244v1.085h3.266l-.56 3.067h-2.706V22C18.164 21.4 22 17.168 22 12.037z"></path></svg>`;

const SVG_VERIFIED = `<svg class="fb-verified-icon" viewBox="0 0 24 24" width="15" height="15" fill="currentColor" role="img" aria-label="Verified account"><title>Verified account</title><path d="M12 2l2.4 2.1 3.1-.3 1.1 2.9 2.7 1.6-.6 3.1.6 3.1-2.7 1.6-1.1 2.9-3.1-.3L12 22l-2.4-2.1-3.1.3-1.1-2.9-2.7-1.6.6-3.1-.6-3.1 2.7-1.6 1.1-2.9 3.1.3L12 2zm-1.1 13.4l5.2-5.2-1.4-1.4-3.8 3.8-1.7-1.7-1.4 1.4 3.1 3.1z"></path></svg>`;

const SVG_PUBLIC = `<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" role="img" aria-label="Shared with Public"><title>Shared with Public</title><path d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1zm4.9 6h-2.1a10.4 10.4 0 0 0-.8-3.4A5.5 5.5 0 0 1 12.9 7zM8 2.5c.7 1 1.3 2.6 1.5 4.5h-3C6.7 5.1 7.3 3.5 8 2.5zM3.1 9h2.1c.1 1.2.4 2.4.8 3.4A5.5 5.5 0 0 1 3.1 9zm2.1-2H3.1A5.5 5.5 0 0 1 6 3.6c-.4 1-.7 2.2-.8 3.4zM8 13.5c-.7-1-1.3-2.6-1.5-4.5h3c-.2 1.9-.8 3.5-1.5 4.5zM10 12.4c.4-1 .7-2.2.8-3.4h2.1a5.5 5.5 0 0 1-2.9 3.4z"></path></svg>`;

const SVG_SEARCH = `<svg class="fb-search-icon" viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M6.5 1a5.5 5.5 0 0 1 4.38 8.82l3.65 3.65a.75.75 0 1 1-1.06 1.06l-3.65-3.65A5.5 5.5 0 1 1 6.5 1zm0 1.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"></path></svg>`;

const SVG_LIKE = `<svg viewBox="0 0 20 20" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M10.5 2.2c.9 0 1.7.7 1.7 1.6 0 1-.4 2.1-.8 3.2h4.2c1.1 0 2 .9 1.9 2l-.7 5.6c-.2 1.2-1.2 2.2-2.4 2.2H7.5V8.1l2.1-4.8c.2-.6.6-1.1.9-1.1zM3 8.5h3v8.3H3a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1z"></path></svg>`;

const SVG_COMMENT = `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 4.5h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 17 15.5H8.5L4.5 18v-2.5H3A1.5 1.5 0 0 1 1.5 14V6A1.5 1.5 0 0 1 3 4.5z" stroke-linejoin="round"></path></svg>`;

const SVG_SHARE = `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 4l6 5.5L12 15v-3.5C7.5 11.5 4.5 13 2.5 16c.8-4.5 3.8-8 9.5-8.5V4z" stroke-linejoin="round"></path></svg>`;

const app = {
  state: null,
  route: { view: 'home', query: '', filter: 'all' },
  searchResults: null,
  accountMenuOpen: false,
  postMenuId: null,
  sharePostId: null,
  shareCaption: '',
  commentDrafts: {},
  loginError: '',
  toast: '',
  toastTimer: null,
};

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtCount(n) {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function showToast(msg) {
  app.toast = msg;
  if (app.toastTimer) clearTimeout(app.toastTimer);
  render();
  app.toastTimer = setTimeout(() => {
    app.toast = '';
    document.querySelector('.fb-toast')?.remove();
  }, 3500);
}

function parseRouteFromLocation(u = new URL(window.location.href)) {
  const p = u.pathname;
  if (p === '/login' || p === '/login/') return { view: 'login', query: '', filter: 'all' };
  if (p.startsWith('/pages/')) return { view: 'page', id: p.split('/')[2], tab: u.searchParams.get('tab') };
  if (p === '/marketplace' || p.startsWith('/marketplace/')) {
    const id = p.startsWith('/marketplace/item/') ? p.split('/')[3] : '';
    const saved = p.startsWith('/marketplace/saved') || (id && u.searchParams.get('source') === 'saved');
    return { view: 'marketplace', id, filter: saved ? 'saved' : 'marketplace', query: saved ? '' : u.searchParams.get('query') || '' };
  }
  if (p.startsWith('/search/')) {
    const seg = p.split('/')[2] || 'top';
    const filterMap = { top: 'all', posts: 'posts', people: 'people', pages: 'pages', reels: 'reels', groups: 'groups', events: 'events' };
    return {
      view: 'search',
      query: u.searchParams.get('q') || '',
      result: u.searchParams.get('result'),
      filter: Object.hasOwn(filterMap, seg) ? filterMap[seg]
        : Object.values(filterMap).find((option) => option === u.searchParams.get('filter')) || 'all',
    };
  }
  if (p === '/friends' || p === '/friends/') return { view: 'friends', query: '', filter: 'all' };
  if (p === '/watch' || p === '/watch/') return { view: 'watch', query: '', filter: 'all' };
  if (p.startsWith('/groups')) return { view: 'groups', query: '', filter: 'all' };
  return { view: 'home', query: '', filter: 'all' };
}

async function renderRoute(path) {
  const route = app.route;
  if (app.state?.signedIn && (route.view === 'search' || (route.view === 'marketplace' && !route.id))) {
    const results = await api(`/api/facebook/search?q=${encodeURIComponent(route.query)}&filter=${encodeURIComponent(route.filter)}`);
    if (app.route !== route) return;
    app.searchResults = results;
  }
  if (path) window.history.pushState({ from: window.location.pathname + window.location.search }, '', path);
  render();
}

function navigate(path, push = true) {
  app.route = parseRouteFromLocation(new URL(path, window.location.href));
  app.accountMenuOpen = false;
  app.postMenuId = null;
  app.searchOpen = false;
  return renderRoute(push ? path : undefined);
}

async function refreshState() {
  app.state = await api('/api/facebook/state');
  app.route = parseRouteFromLocation();
  if (!app.state.signedIn) {
    if (app.route.view !== 'login') {
      window.history.replaceState({}, '', '/login/');
      app.route = { view: 'login', query: '', filter: 'all' };
    }
  } else if (app.route.view === 'login') {
    window.history.replaceState({}, '', '/');
    app.route = { view: 'home', query: '', filter: 'all' };
  }
  await renderRoute();
}

function renderLoginPage() {
  document.title = 'Facebook - log in or sign up';
  return `
    <div class="fb-login-page">
      <main class="fb-login-main">
        <div class="fb-login-hero">
          <div class="fb-wordmark" aria-label="Facebook">facebook</div>
          <p class="fb-login-tagline">Connect with friends and the world around you on Facebook.</p>
        </div>
        <div class="fb-login-card-wrap">
          <div class="fb-login-card">
            <h2>Log into Facebook</h2>
            ${app.loginError ? `<div class="fb-login-alert" role="alert">${esc(app.loginError)}</div>` : ''}
            <form id="login_form" method="POST" novalidate>
              <div class="fb-login-field">
                <label for="email">Email or mobile number</label>
                <input
                  id="email"
                  name="email"
                  type="text"
                  autocomplete="username webauthn"
                  aria-label="Email or mobile number"
                  placeholder="Email or mobile number"
                  required
                >
              </div>
              <div class="fb-login-field">
                <label for="pass">Password</label>
                <input
                  id="pass"
                  name="pass"
                  type="password"
                  autocomplete="current-password"
                  aria-label="Password"
                  placeholder="Password"
                  required
                >
              </div>
              <button class="fb-login-submit" type="submit" name="login" aria-label="Log In">Log In</button>
              <a class="fb-login-forgot" href="/stub/forgot-password">Forgot password?</a>
              <hr class="fb-login-divider">
              <div class="fb-create-account-wrap">
                <a class="fb-create-account" href="/stub/register">Create new account</a>
              </div>
            </form>
          </div>
        </div>
      </main>
      <footer class="fb-login-footer" role="contentinfo">
        <div class="fb-login-footer-inner">
          <span>English (US)</span>
          <a href="/stub/marketplace">Marketplace</a>
          <a href="/stub/gaming">Gaming</a>
          <a href="/stub/ads">Advertising</a>
          <a href="/stub/privacy">Privacy</a>
          <a href="/stub/terms">Terms</a>
          <span>Meta © 2026</span>
        </div>
      </footer>
    </div>
  `;
}

function renderTopBanner() {
  const user = app.state.user;
  const view = app.route.view;
  return `
    <div class="fb-banner" role="banner">
      <div class="fb-banner-left">
        <a class="fb-logo-link" href="/" aria-label="Facebook" data-nav="/">
          ${SVG_FB_LOGO}
        </a>
        <div class="fb-search-box">
          <div class="fb-search-input-wrap">
            ${SVG_SEARCH}
            <input
              id="fb-search-input"
              class="fb-search-input"
              type="search"
              role="combobox"
              aria-label="Search Facebook"
              placeholder="Search Facebook"
              aria-autocomplete="list"
              aria-controls="fb-search-options"
              aria-expanded="false"
            >
          </div>
          <div id="fb-search-options" class="fb-search-popover" role="listbox" hidden></div>
        </div>
      </div>

      <nav class="fb-center-nav" aria-label="Facebook">
        <a class="fb-nav-tab" href="/" aria-label="Home" data-nav="/" ${view === 'home' ? 'aria-current="page"' : ''}>Home</a>
        <a class="fb-nav-tab" href="/friends" aria-label="Friends" data-nav="/friends" ${view === 'friends' ? 'aria-current="page"' : ''}>Friends</a>
        <a class="fb-nav-tab" href="/watch" aria-label="Watch" data-nav="/watch" ${view === 'watch' ? 'aria-current="page"' : ''}>Watch</a>
        <a class="fb-nav-tab" href="/groups/feed/" aria-label="Groups" data-nav="/groups/feed/" ${view === 'groups' ? 'aria-current="page"' : ''}>Groups</a>
      </nav>

      <div class="fb-banner-right" role="navigation" aria-label="Account Controls and Settings">
        <a class="fb-circle-btn" href="/marketplace/" data-nav="/marketplace/" aria-label="Marketplace" title="Marketplace">M</a>
        <a class="fb-circle-btn" href="/stub/gaming" aria-label="Gaming" title="Gaming">G</a>
        <div
          class="fb-avatar-btn"
          role="button"
          tabindex="0"
          aria-label="Your profile"
          aria-haspopup="menu"
          aria-expanded="${app.accountMenuOpen ? 'true' : 'false'}"
          data-action="toggle-account-menu"
        >
          <img src="${esc(user.avatar)}" alt="${esc(user.name)}">
        </div>
      </div>
    </div>
    ${
      app.accountMenuOpen
        ? `<div class="fb-account-menu" role="dialog" aria-label="Your profile">
            <div class="fb-account-profile-card">
              <img src="${esc(user.avatar)}" alt="${esc(user.name)}">
              <div>
                <div class="fb-account-name">${esc(user.name)}</div>
                <div class="fb-account-email">${esc(user.email)}</div>
              </div>
            </div>
            <div role="menu" aria-label="Account menu">
              <a class="fb-menu-item" role="menuitem" href="/stub/privacy">
                <span class="fb-menu-item-icon">⚙</span><span>Settings &amp; privacy</span>
              </a>
              <a class="fb-menu-item" role="menuitem" href="/stub/ads">
                <span class="fb-menu-item-icon">?</span><span>Help &amp; support</span>
              </a>
              <button class="fb-menu-item" type="button" role="menuitem" data-action="logout">
                <span class="fb-menu-item-icon">↪</span><span>Log out</span>
              </button>
            </div>
          </div>`
        : ''
    }
  `;
}

const reels = [
  { id: 'post-nasa-meteor', name: 'NASA Geminid meteor shower', subtitle: 'Reel · 0:24' },
  { id: 'post-elena-walk', name: 'Cedar Park Morning Walking Club', subtitle: 'Reel · 0:38' },
];

function bindReel() {
  const video = document.getElementById('fb-reel');
  if (!video) return;
  const toggle = video.nextElementSibling;
  const poster = new Image();
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const night = video.dataset.post === 'post-nasa-meteor';
  let frame, previous, elapsed = 0;
  function draw() {
    ctx.drawImage(poster, 0, 0);
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const x = (elapsed * (night ? 350 + i * 20 : 48) + i * 145) % 720 - 40;
      const y = night ? i * 32 + x * 0.25 : 50 + i * 21 + Math.sin(elapsed + i) * 10;
      ctx.beginPath();
      ctx.moveTo(x, y);
      if (night) {
        const tail = ctx.createLinearGradient(x, y, x - 80, y - 20);
        tail.addColorStop(0, '#fff');
        tail.addColorStop(1, 'transparent');
        ctx.strokeStyle = tail;
        ctx.lineTo(x - 80, y - 20);
      } else {
        const wing = y - 6 * Math.sin(elapsed * 6 + i);
        ctx.strokeStyle = '#073c37';
        ctx.moveTo(x - 10, wing);
        ctx.quadraticCurveTo(x - 4, wing - 2, x, y);
        ctx.quadraticCurveTo(x + 4, wing - 2, x + 10, wing);
      }
      ctx.stroke();
    }
  }
  function animate(now) {
    if (!video.isConnected || video.paused) return;
    elapsed += (now - previous) / 1000;
    previous = now;
    draw();
    frame = requestAnimationFrame(animate);
  }
  poster.onload = () => {
    canvas.width = poster.width;
    canvas.height = poster.height;
    video.srcObject = canvas.captureStream(24);
    draw();
    toggle.disabled = false;
  };
  video.onplay = () => {
    toggle.textContent = 'Pause';
    previous = performance.now();
    frame = requestAnimationFrame(animate);
  };
  video.onpause = () => {
    cancelAnimationFrame(frame);
    toggle.textContent = 'Play';
  };
  toggle.onclick = () => video.paused ? video.play() : video.pause();
  poster.src = video.poster;
  return () => {
    poster.onload = null;
    cancelAnimationFrame(frame);
    video.srcObject?.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
  };
}

let releaseReel;

function renderCategoryResults({ filter, query }) {
  const headings = { reels: 'Reels', groups: 'Groups', events: 'Events' };
  if (!Object.hasOwn(headings, filter)) return '';
  const entries = {
    reels,
    groups: [
      { id: 'grp-skywatchers', name: 'NASA Skywatchers', subtitle: 'Public group · 820 members', description: 'Share your meteor sightings and plan local stargazing walks.' },
      ...app.state.groups.map((group) => ({
        id: group.id, name: group.name, subtitle: `Public group · ${group.members}`,
        description: `${group.postsPerDay} · ${group.joined ? 'Joined' : 'Suggested'}`,
      })),
    ],
    events: [
      { id: 'post-nasa-meteor', name: 'NASA meteor watch party', subtitle: 'Tonight at 9 PM · Cedar Park' },
      { id: 'post-riverside-concert', name: 'Riverside Winter String Quartet', subtitle: 'Thursday at 2 PM · Magnolia Room' },
    ],
  }[filter];
  const matches = entries.filter((item) => `${item.name} ${item.subtitle}`.toLowerCase().includes(query.toLowerCase()));
  if (!matches.length) return '';
  const path = `/search/${filter}/?q=${encodeURIComponent(query)}`;
  const selected = matches.find((item) => item.id === app.route.result);
  if (selected) {
    const post = app.state.posts.find((item) => item.id === selected.id);
    document.title = `${selected.name} | Facebook`;
    return `<article class="fb-entity-card">
      <a href="${path}" data-nav="${path}">Back to search results</a>
      <h2>${esc(selected.name)}</h2>
      <p>${esc(selected.subtitle)}</p>
      ${filter === 'reels' ? `<video id="fb-reel" class="fb-post-media" data-post="${esc(selected.id)}"
        aria-label="${esc(selected.name)}" poster="${esc(post.imageUrl)}" autoplay muted playsinline></video>
        <button type="button" class="fb-secondary-btn" disabled>Play</button>`
        : post ? `<img class="fb-post-media" src="${esc(post.imageUrl)}" alt="${esc(post.imageAlt)}">` : ''}
      <p>${esc(selected.description || post?.body)}</p>
    </article>`;
  }
  return `<section class="fb-entity-card" aria-label="${headings[filter]}">
    <h2>${headings[filter]}</h2>
    ${matches.map((item) => {
      const href = `${path}&amp;result=${encodeURIComponent(item.id)}`;
      return `<div class="fb-entity-row"><div>
        <a href="${href}" data-nav="${href}">${esc(item.name)}</a>
        <div style="color:var(--secondary-text)">${esc(item.subtitle)}</div>
      </div></div>`;
    }).join('')}
  </section>`;
}

function renderPageProfile() {
  const page = app.state.pages.find((entry) => entry.id === app.route.id);
  if (!page) return `${renderTopBanner()}<main class="fb-search-results-main" style="padding-top:calc(var(--header-height) + 20px)"><h1>Page unavailable</h1></main>`;
  document.title = `${page.name} | Facebook`;
  const posts = app.state.posts.filter((post) => post.authorId === page.id);
  const sections = ['All', 'About', 'Reels', 'Photos', 'Followers'];
  const active = sections.find((name) => name.toLowerCase() === app.route.tab) ?? 'All';
  const tabs = sections.map((name) => {
    const slug = name.toLowerCase();
    const href = `/pages/${encodeURIComponent(page.id)}/?tab=${slug}`;
    const selected = name === active;
    return `<a class="fb-nav-tab" style="min-width:90px;height:48px" role="tab" id="fb-page-${slug}"
      aria-controls="fb-page-panel" aria-selected="${selected}" tabindex="${selected ? 0 : -1}"
      ${selected ? 'aria-current="page"' : ''} href="${href}" data-nav="${href}">${name}</a>`;
  });
  function panel() {
    if (active === 'All') return posts.map(renderPostCard).join('') || '<div class="fb-entity-card">No posts yet.</div>';
    const photos = posts.filter((post) => post.imageUrl).map((post) =>
      `<img class="fb-post-media" src="${esc(post.imageUrl)}" alt="${esc(post.imageAlt || page.name)}">`);
    const content = {
      About: `${esc(page.name)} · ${esc(page.category)}`,
      Reels: reels.filter((reel) => posts.some((post) => post.id === reel.id)).map((reel) => {
        const href = `/search/reels/?q=${encodeURIComponent(page.shortName)}&amp;result=${reel.id}`;
        return `<a href="${href}" data-nav="${href}">${esc(reel.name)}</a>`;
      }).join('') || 'No reels yet.',
      Photos: photos.join('') || 'No photos yet.',
      Followers: esc(page.followers),
    };
    return `<div class="fb-entity-card"><h2>${active}</h2>${content[active]}</div>`;
  }
  return `${renderTopBanner()}
    <main class="fb-search-results-main" style="padding-top:calc(var(--header-height) + 20px)">
      <header class="fb-entity-card fb-info-anchor">
        <div class="fb-entity-row" style="flex-wrap:wrap">
          <div class="fb-entity-left" style="flex:1 1 320px">
            <img src="${esc(page.avatar)}" alt="">
            <div>
              <h1 style="font-size:22px;margin:0 0 4px">${esc(page.name)} ${page.verified ? SVG_VERIFIED : ''}</h1>
              <div style="color:var(--secondary-text)">${esc(page.category)} · ${esc(page.followers)}</div>
            </div>
          </div>
          <button type="button" class="${page.following ? 'fb-secondary-btn' : 'fb-primary-sm-btn'}"
            data-action="toggle-page" data-page-id="${esc(page.id)}" aria-pressed="${page.following}">
            ${page.following ? 'Following' : 'Follow'}
          </button>
        </div>
        <div class="fb-page-tabs" role="tablist" aria-label="Page sections" style="display:flex;overflow:auto;border-top:1px solid var(--divider)">
          ${tabs.join('')}
          <button type="button" class="fb-nav-tab fb-page-more" role="tab" id="fb-page-more"
            tabindex="-1" aria-selected="false" aria-haspopup="menu" aria-controls="fb-page-menu"
            aria-expanded="false">More profile sections</button>
        </div>
        ${renderInfoMenu('fb-page', [['about', 'About'], ['photos', 'Photos'], ['followers', 'Followers']])}
      </header>
      <section id="fb-page-panel" role="tabpanel" tabindex="0" aria-labelledby="fb-page-${active.toLowerCase()}">${panel()}</section>
    </main>`;
}

function renderInfoMenu(id, destinations) {
  return `<div class="fb-info-menu" role="menu" id="${id}-menu" aria-labelledby="${id}-more" hidden>
    ${destinations.map(([slug, label]) =>
      `<button type="button" class="fb-menu-item" role="menuitem" tabindex="-1" data-jump="${id}-${slug}">${label}</button>`
    ).join('')}
  </div>`;
}

function bindInfoMenu(id) {
  const trigger = document.getElementById(`${id}-more`);
  const menu = document.getElementById(`${id}-menu`);
  const items = Array.from(menu.querySelectorAll('[role="menuitem"]'));
  function setOpen(open, index = 0) {
    menu.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
    if (open) items[index].focus();
  }
  trigger.addEventListener('mousedown', (event) => {
    if (!menu.hidden) event.preventDefault();
  });
  trigger.addEventListener('click', () => {
    setOpen(menu.hidden);
    if (menu.hidden) trigger.focus();
  });
  trigger.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    setOpen(true, event.key === 'ArrowDown' ? 0 : items.length - 1);
  });
  menu.addEventListener('mousedown', (event) => event.preventDefault());
  menu.addEventListener('focusout', (event) => {
    if (!menu.contains(event.relatedTarget)) setOpen(false);
  });
  menu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
      }
      setOpen(false);
      trigger.focus();
      return;
    }
    const index = items.indexOf(event.target);
    const target = {
      ArrowDown: (index + 1) % items.length,
      ArrowUp: (index + items.length - 1) % items.length,
      Home: 0,
      End: items.length - 1,
    }[event.key];
    if (typeof target !== 'number') return;
    event.preventDefault();
    items[target].focus();
  });
  for (const item of items) {
    item.addEventListener('click', () => {
      const target = document.getElementById(item.dataset.jump);
      setOpen(false);
      if (target.getAttribute('role') === 'tab') target.click();
      else target.focus();
    });
  }
  return trigger;
}

function bindPageTabs() {
  const list = document.querySelector('.fb-page-tabs');
  if (!list) return;
  const more = bindInfoMenu('fb-page');
  const tabs = Array.from(list.querySelectorAll('[role="tab"]'));
  list.addEventListener('keydown', (event) => {
    const index = tabs.indexOf(event.target);
    if (index < 0) return;
    const target = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
      ' ': index,
    }[event.key];
    if (typeof target !== 'number') return;
    event.preventDefault();
    if (tabs[target] === more && event.key !== ' ') more.focus();
    else tabs[target].click();
  });
  list.addEventListener('click', (event) => {
    if (event.target !== more && tabs.includes(event.target)) document.getElementById(event.target.id)?.focus();
  });
}

function renderPostCard(post) {
  const user = app.state.user;
  const draft = app.commentDrafts[post.id] || '';
  const hasDraft = draft.trim().length > 0;
  return `
    <div class="fb-card" role="article" data-post-id="${esc(post.id)}">
      <div class="fb-post-header">
        <div class="fb-post-author-wrap">
          <img class="fb-post-avatar" src="${esc(post.authorAvatar)}" alt="${esc(post.authorName)}">
          <div class="fb-post-author-meta">
            <h2 class="fb-post-author-name">
              <span>${esc(post.authorName)}</span>
              ${post.verified ? SVG_VERIFIED : ''}
            </h2>
            <div class="fb-post-submeta">
              <span title="${esc(post.timestampFull)}">${esc(post.timestamp)}</span>
              <span>·</span>
              ${SVG_PUBLIC}
            </div>
          </div>
        </div>
        <div style="position:relative;">
          <div
            class="fb-circle-btn"
            role="button"
            tabindex="0"
            aria-label="Actions for this post"
            aria-haspopup="menu"
            aria-expanded="${app.postMenuId === post.id ? 'true' : 'false'}"
            data-action="toggle-post-menu"
            data-post-id="${esc(post.id)}"
            style="background:transparent;width:36px;height:36px;"
          >•••</div>
          ${
            app.postMenuId === post.id
              ? `<div class="fb-account-menu" role="menu" aria-label="Post actions" data-testid="post-actions-menu" style="position:absolute;top:40px;right:0;width:220px;z-index:20;">
                  <button class="fb-menu-item" type="button" role="menuitem" data-action="save-post" data-post-id="${esc(post.id)}">
                    <span>${post.saved ? 'Unsave post' : 'Save post'}</span>
                  </button>
                  <button class="fb-menu-item" type="button" role="menuitem" data-action="copy-post-link" data-post-id="${esc(post.id)}">
                    <span>Copy link</span>
                  </button>
                  <button class="fb-menu-item" type="button" role="menuitem" data-action="report-post" data-post-id="${esc(post.id)}">
                    <span>Report post</span>
                  </button>
                </div>`
              : ''
          }
        </div>
      </div>

      <div class="fb-post-body">${esc(post.body)}</div>

      ${
        post.sharedFrom
          ? `<div class="fb-shared-embed">
              ${post.imageUrl ? `<img class="fb-post-media" src="${esc(post.imageUrl)}" alt="${esc(post.imageAlt || post.sharedFrom.authorName)}">` : ''}
              <div class="fb-shared-embed-meta">
                <div class="fb-shared-embed-author">${esc(post.sharedFrom.authorName)}</div>
                <div>${esc(post.sharedFrom.body)}</div>
              </div>
            </div>`
          : post.imageUrl
            ? `<img class="fb-post-media" src="${esc(post.imageUrl)}" alt="${esc(post.imageAlt || post.authorName)}">`
            : ''
      }

      <div class="fb-reactions-row">
        <span class="fb-reactions-left" role="toolbar" aria-label="See who reacted to this">
          <span class="fb-like-badge" aria-hidden="true">👍</span>
          <span data-like-count="${esc(post.id)}">${fmtCount(post.likes)}</span>
        </span>
        <div class="fb-reactions-right">
          <span>${post.comments.length} ${post.comments.length === 1 ? 'comment' : 'comments'}</span>
          <span>${fmtCount(post.shares)} ${post.shares === 1 ? 'share' : 'shares'}</span>
        </div>
      </div>

      <div class="fb-action-bar">
        <div
          class="fb-action-btn"
          role="button"
          tabindex="0"
          aria-label="${post.liked ? 'Remove Like' : 'Like'}"
          aria-pressed="${post.liked ? 'true' : 'false'}"
          data-action="like"
          data-post-id="${esc(post.id)}"
        >
          ${SVG_LIKE}<span>${post.liked ? 'Liked' : 'Like'}</span>
        </div>
        <div
          class="fb-action-btn"
          role="button"
          tabindex="0"
          aria-label="Comment"
          data-action="focus-comment"
          data-post-id="${esc(post.id)}"
        >
          ${SVG_COMMENT}<span>Comment</span>
        </div>
        <div
          class="fb-action-btn"
          role="button"
          tabindex="0"
          aria-label="${app.route.view === 'page' ? 'Share' : 'Send this to friends or post it on your profile.'}"
          data-action="open-share"
          data-post-id="${esc(post.id)}"
        >
          ${SVG_SHARE}<span>Share</span>
        </div>
      </div>

      <div class="fb-comments-section">
        ${post.comments
          .map(
            (c) => `
          <div class="fb-comment-item" role="article" aria-label="Comment by ${esc(c.authorName)} ${esc(c.timeFull)}">
            <img class="fb-comment-avatar" src="${esc(c.authorAvatar)}" alt="${esc(c.authorName)}">
            <div>
              <div class="fb-comment-bubble">
                <div class="fb-comment-author">${esc(c.authorName)}</div>
                <div class="fb-comment-text">${esc(c.text)}</div>
              </div>
              <div class="fb-comment-meta">
                <span>${esc(c.time)}</span>
                <button
                  type="button"
                  data-action="like-comment"
                  data-post-id="${esc(post.id)}"
                  data-comment-id="${esc(c.id)}"
                  aria-pressed="${c.liked ? 'true' : 'false'}"
                  style="background:none;border:0;padding:0;font:inherit;cursor:pointer;color:${c.liked ? 'var(--primary-button-background,#0866FF)' : 'inherit'};font-weight:${c.liked ? '700' : '600'};"
                >${c.liked ? 'Liked' : 'Like'}${c.likes > 0 ? ` (${c.likes})` : ''}</button>
                <button
                  type="button"
                  data-action="reply-comment"
                  data-post-id="${esc(post.id)}"
                  data-reply-to="${esc(c.authorName)}"
                  style="background:none;border:0;padding:0;font:inherit;cursor:pointer;color:inherit;font-weight:600;"
                >Reply</button>
              </div>
            </div>
          </div>`,
          )
          .join('')}

        <div class="fb-comment-composer">
          <img class="fb-comment-avatar" src="${esc(user.avatar)}" alt="${esc(user.name)}">
          <div class="fb-comment-input-box">
            <div
              class="fb-comment-textbox"
              role="textbox"
              contenteditable="true"
              aria-label="Write a comment…"
              data-placeholder="Write a comment…"
              data-comment-input="${esc(post.id)}"
            >${esc(draft)}</div>
            <button
              class="fb-comment-submit"
              type="button"
              aria-label="Comment"
              data-action="submit-comment"
              data-post-id="${esc(post.id)}"
              ${hasDraft ? '' : 'disabled'}
            >Comment</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderFeedShell() {
  const user = app.state.user;
  const view = app.route.view;
  let posts = app.state.posts;
  if (view === 'watch') posts = app.state.posts.filter((p) => p.category === 'watch' || p.category === 'pages');
  if (view === 'groups') posts = app.state.posts.filter((p) => p.category === 'groups' || p.category === 'friends');

  document.title =
    view === 'friends'
      ? 'Friends | Facebook'
      : view === 'watch'
        ? 'Watch | Facebook'
        : view === 'groups'
          ? 'Groups | Facebook'
          : 'Facebook';

  return `
    ${renderTopBanner()}
    <div class="fb-shell">
      <aside class="fb-left-rail" aria-label="Shortcuts">
        <div class="fb-rail-item">
          <img class="fb-rail-avatar" src="${esc(user.avatar)}" alt="${esc(user.name)}">
          <span>${esc(user.name)}</span>
        </div>
        <a class="fb-rail-item ${view === 'friends' ? 'active' : ''}" href="/friends" data-nav="/friends">Friends</a>
        <a class="fb-rail-item ${view === 'watch' ? 'active' : ''}" href="/watch" data-nav="/watch">Watch</a>
        <a class="fb-rail-item ${view === 'groups' ? 'active' : ''}" href="/groups/feed/" data-nav="/groups/feed/">Groups</a>
        <a class="fb-rail-item" href="/marketplace/" data-nav="/marketplace/">Marketplace</a>
        <a class="fb-rail-item" href="/stub/gaming">Gaming</a>
        <div class="fb-rail-footer">
          <a href="/stub/privacy">Privacy</a>
          <a href="/stub/terms">Terms</a>
          <a href="/stub/ads">Advertising</a>
          <span>Meta © 2026</span>
        </div>
      </aside>

      <main class="fb-feed-col">
        ${
          view === 'friends'
            ? `<div class="fb-entity-card">
                <h2>People you may know &amp; Friends</h2>
                ${app.state.people
                  .map(
                    (p) => `<div class="fb-entity-row">
                      <div class="fb-entity-left">
                        <img src="${esc(p.avatar)}" alt="${esc(p.name)}">
                        <div>
                          <div style="font-weight:600;">${esc(p.name)}</div>
                          <div style="font-size:13px;color:var(--secondary-text);">${esc(p.subtitle)}</div>
                        </div>
                      </div>
                      <button type="button" class="${p.isFriend ? 'fb-secondary-btn' : 'fb-primary-sm-btn'}" data-action="toggle-friend" data-person-id="${esc(p.id)}">
                        ${p.isFriend ? 'Friends' : 'Add friend'}
                      </button>
                    </div>`,
                  )
                  .join('')}
              </div>`
            : ''
        }
        ${
          view === 'groups'
            ? `<div class="fb-entity-card">
                <h2>Your groups</h2>
                ${app.state.groups
                  .map(
                    (g) => `<div class="fb-entity-row">
                      <div>
                        <div style="font-weight:600;">${esc(g.name)}</div>
                        <div style="font-size:13px;color:var(--secondary-text);">${esc(g.members)} · ${esc(g.postsPerDay)}</div>
                      </div>
                      <button
                        type="button"
                        class="${g.joined ? 'fb-secondary-btn' : 'fb-primary-sm-btn'}"
                        data-action="toggle-group"
                        data-group-id="${esc(g.id)}"
                        aria-pressed="${g.joined ? 'true' : 'false'}"
                      >${g.joined ? 'Joined' : 'Join group'}</button>
                    </div>`,
                  )
                  .join('')}
              </div>`
            : ''
        }
        ${posts.map(renderPostCard).join('')}
      </main>

      <aside class="fb-right-rail" aria-label="Contacts">
        <h3 class="fb-rail-heading">Contacts</h3>
        ${app.state.people
          .filter((p) => p.isFriend)
          .map(
            (p) => `<div class="fb-contact-row">
              <div class="fb-contact-dot-wrap">
                <img src="${esc(p.avatar)}" alt="${esc(p.name)}">
                ${p.online ? '<span class="fb-online-dot" aria-hidden="true"></span>' : ''}
              </div>
              <span>${esc(p.name)}</span>
            </div>`,
          )
          .join('')}
      </aside>
    </div>
  `;
}

function filterSearchResults(results) {
  const { filter } = results;
  const labels = filter === 'people' ? ['City', 'Education', 'Work'] : filter === 'pages' ? ['Location'] : [];
  if (!labels.length) return { res: results, controls: '' };
  const params = new URLSearchParams(window.location.search);
  const entries = results[filter];
  let matches = entries;
  const selects = labels.map((label) => {
    const field = label.toLowerCase();
    const values = [...new Set(entries.map((entry) => entry[field]))].sort();
    const selected = params.get(field);
    if (values.includes(selected)) matches = matches.filter((entry) => entry[field] === selected);
    return `<label>${label}
      <select name="${field}" aria-label="${label}" class="fb-secondary-btn" style="width:100%;margin-top:4px">
        <option value="">Any</option>
        ${values.map((value) => `<option ${value === selected ? 'selected' : ''}>${esc(value)}</option>`).join('')}
      </select>
    </label>`;
  });
  const controls = `<form id="fb-search-filters" style="display:grid;gap:10px;padding:12px 16px">
    ${selects.join('')}
    <button class="fb-primary-sm-btn" type="reset">Clear filters</button>
  </form>`;
  return { res: { ...results, [filter]: matches }, controls };
}

function bindSearchFilters() {
  const form = document.getElementById('fb-search-filters');
  if (!form) return;
  function update(event) {
    const clear = event.type === 'reset';
    if (clear) event.preventDefault();
    const url = new URL(window.location.href);
    for (const [name, value] of new FormData(form)) {
      if (clear || !value) url.searchParams.delete(name);
      else url.searchParams.set(name, value);
    }
    window.history.replaceState(window.history.state, '', url);
    render();
    document.getElementById('fb-search-filters').elements[clear ? 0 : event.target.name].focus();
  }
  form.addEventListener('change', update);
  form.addEventListener('reset', update);
}

function renderSearchPage() {
  const { res, controls } = filterSearchResults(app.searchResults || {
    query: app.route.query, filter: app.route.filter, people: [], pages: [], posts: [],
  });
  const filters = [
    { id: 'all', label: 'All', path: `/search/top/?q=${encodeURIComponent(res.query)}` },
    { id: 'posts', label: 'Posts', path: `/search/posts/?q=${encodeURIComponent(res.query)}` },
    { id: 'people', label: 'People', path: `/search/people/?q=${encodeURIComponent(res.query)}` },
    { id: 'reels', label: 'Reels results', path: `/search/reels/?q=${encodeURIComponent(res.query)}` },
    { id: 'marketplace', label: 'Marketplace results', path: marketSearchPath(res.query) },
    { id: 'pages', label: 'Pages', path: `/search/pages/?q=${encodeURIComponent(res.query)}` },
    { id: 'groups', label: 'Groups results', path: `/search/groups/?q=${encodeURIComponent(res.query)}` },
    { id: 'events', label: 'Events', path: `/search/events/?q=${encodeURIComponent(res.query)}` },
  ];
  document.title = `${res.query ? `${res.query} - ` : ''}Search results | Facebook`;

  const category = renderCategoryResults(res);
  const empty = res.people.length === 0 && res.pages.length === 0 && res.posts.length === 0 && !category;

  return `
    ${renderTopBanner()}
    <div class="fb-search-layout">
      <aside class="fb-search-sidebar">
        <h1>Search results${res.query ? ` for ${esc(res.query)}` : ''}</h1>
        <h2 class="fb-search-filter-label">Filters</h2>
        <nav aria-label="Search results filters">
          ${filters
            .map(
              (f) => `<a class="fb-filter-btn" href="${f.path}" data-nav="${f.path}" ${
                res.filter === f.id ? 'aria-current="page"' : ''
              }>${f.label}</a>${res.filter === f.id ? controls : ''}`,
            )
            .join('')}
        </nav>
      </aside>
      <main class="fb-search-results-main">
        ${
          res.people.length > 0
            ? `<section class="fb-entity-card" aria-label="People">
                <h2>People</h2>
                ${res.people
                  .map(
                    (p) => `<div class="fb-entity-row" role="group" aria-label="${esc(p.name)}">
                      <div class="fb-entity-left">
                        <img src="${esc(p.avatar)}" alt="${esc(p.name)}">
                        <div>
                          <div style="font-weight:600;">${esc(p.name)}</div>
                          <div style="font-size:13px;color:var(--secondary-text);">${esc(p.subtitle)}</div>
                        </div>
                      </div>
                      <button type="button" class="${p.isFriend ? 'fb-secondary-btn' : 'fb-primary-sm-btn'}" data-action="toggle-friend" data-person-id="${esc(p.id)}">
                        ${p.isFriend ? 'Friends' : 'Add friend'}
                      </button>
                    </div>`,
                  )
                  .join('')}
              </section>`
            : ''
        }
        ${
          res.pages.length > 0
            ? `<section class="fb-entity-card" aria-label="Pages">
                <h2>Pages</h2>
                ${res.pages
                  .map(
                    (pg) => `<div class="fb-entity-row" role="group" aria-label="${esc(pg.name)}">
                      <div class="fb-entity-left">
                        <img src="${esc(pg.avatar)}" alt="${esc(pg.name)}">
                        <div>
                          <div style="font-weight:600;display:flex;align-items:center;gap:5px;">
                            <a href="/pages/${pg.id}/" data-nav="/pages/${pg.id}/">${esc(pg.name)}</a>${pg.verified ? SVG_VERIFIED : ''}
                          </div>
                          <div style="font-size:13px;color:var(--secondary-text);">${esc(pg.category)} · ${esc(pg.location)} · ${esc(pg.followers)}</div>
                        </div>
                      </div>
                      <button type="button" class="${pg.following ? 'fb-secondary-btn' : 'fb-primary-sm-btn'}" data-action="toggle-page" data-page-id="${esc(pg.id)}">
                        ${pg.following ? 'Following' : 'Follow'}
                      </button>
                    </div>`,
                  )
                  .join('')}
              </section>`
            : ''
        }
        ${res.posts.map(renderPostCard).join('')}
        ${category}
        ${empty ? `<div class="fb-entity-card"><p style="margin:0;color:var(--secondary-text);">No results found for “<span id="fb-empty-query"></span>”.</p></div>` : ''}
      </main>
    </div>
  `;
}

function marketSearchPath(query) {
  return query ? `/marketplace/local/search/?query=${encodeURIComponent(query)}` : '/marketplace/';
}

function renderListing(listing) {
  const seller = app.state.people.find((person) => person.id === listing.sellerId);
  const saved = app.state.savedListingIds.includes(listing.id);
  return `<div class="fb-dialog-backdrop">
    <div role="dialog" aria-modal="true" class="fb-listing" aria-labelledby="fb-listing-title">
    <div class="fb-listing-grid">
      <button type="button" class="fb-dialog-close" aria-label="Close">&times;</button>
      <img class="fb-listing-photo" src="${esc(listing.photo)}" alt="${esc(listing.title)}">
      <section class="fb-dialog-body">
        <h1 id="fb-listing-title">${esc(listing.title)}</h1>
        <strong>$${listing.price}</strong>
        <p>Local pickup in ${esc(listing.city)}</p>
        <div class="fb-listing-actions fb-info-anchor">
          <button type="button" class="fb-primary-sm-btn" data-draft="Message">Message</button>
          <button type="button" class="fb-secondary-btn" id="fb-save-listing">${saved ? 'Remove from saved' : 'Save'}</button>
          <button type="button" class="fb-secondary-btn" aria-label="Share ${esc(listing.title)}" data-draft="Share">Share</button>
          <button type="button" class="fb-secondary-btn" id="fb-item-more" aria-label="More Item Options"
            aria-haspopup="menu" aria-controls="fb-item-menu" aria-expanded="false">•••</button>
          ${renderInfoMenu('fb-item', [['details', 'Details'], ['seller', 'Seller information']])}
        </div>
        <div id="fb-draft" hidden>
          <p>Practice draft only. Nothing will be sent.</p>
          <textarea rows="3"></textarea>
          <button type="button" class="fb-secondary-btn">Cancel</button>
        </div>
        <h2 id="fb-item-details" tabindex="-1">Details</h2>
        <strong>Condition</strong> · ${esc(listing.condition)}
        <p>${esc(listing.details)}</p>
        <h2 id="fb-item-seller" tabindex="-1">Seller information</h2>
        <div class="fb-entity-left">
          <img src="${esc(seller.avatar)}" alt="">
          <div><strong>${esc(seller.name)}</strong><br>
            <a href="#fb-seller" aria-controls="fb-seller" aria-expanded="false">Seller details</a>
          </div>
        </div>
        <p id="fb-seller" hidden>${esc(seller.subtitle)}</p>
      </section>
    </div>
    </div>
  </div>`;
}

function renderMarketplace() {
  const { id, filter, query } = app.route;
  const saved = filter === 'saved';
  const selected = app.state.listings.find((item) => item.id === id);
  document.title = `${selected?.title || (saved ? 'Saved' : 'Marketplace')} | Facebook`;
  if (selected) return renderListing(selected);
  const suffix = saved ? '?source=saved' : query ? `?query=${encodeURIComponent(query)}` : '';
  const results = id ? [] : app.searchResults.listings;
  return `${renderTopBanner()}
    <div class="fb-search-layout">
      <aside class="fb-search-sidebar">
        <h1>Marketplace</h1>
        <form role="search" id="fb-market-search" class="fb-search-input-wrap">
          ${SVG_SEARCH}
          <input class="fb-search-input" type="search" role="combobox" aria-expanded="false"
            aria-label="Search Marketplace" placeholder="Search Marketplace" name="query" value="${esc(query)}">
        </form>
        <nav aria-label="Marketplace">
          <a class="fb-filter-btn" href="/marketplace/" data-nav="/marketplace/" ${saved || query ? '' : 'aria-current="page"'}>Browse all</a>
          <a class="fb-filter-btn" href="/marketplace/saved/" data-nav="/marketplace/saved/" ${saved ? 'aria-current="page"' : ''}>Saved</a>
        </nav>
      </aside>
      <main class="fb-market-results">
        <h2>${saved ? 'Saved' : query ? `Search results for ${esc(query)}` : "Today's picks"}</h2>
        <div class="fb-market-grid">
          ${results.map((item) => {
            const url = `/marketplace/item/${item.id}/${suffix}`;
            return `<a href="${url}" data-nav="${url}" class="fb-market-card">
              <img src="${esc(item.photo)}" alt="">
              <strong>$${item.price}</strong>
              <span>${esc(item.title)}</span>
              <small>${esc(item.city)}</small>
            </a>`;
          }).join('')}
        </div>
        ${!id && !results.length ? `<p role="status">${saved ? 'No saved listings.' : 'No listings found.'}</p>` : ''}
        ${id && !selected ? '<p role="status">Listing unavailable.</p>' : ''}
      </main>
    </div>`;
}

function bindMarketplace() {
  const form = document.getElementById('fb-market-search');
  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    navigate(marketSearchPath(form.elements.query.value.trim()));
  });
  const dialog = document.querySelector('.fb-listing');
  if (!dialog) return;
  bindInfoMenu('fb-item');
  const route = app.route;
  const results = route.filter === 'saved' ? '/marketplace/saved/' : marketSearchPath(route.query);
  const close = dialog.querySelector('.fb-dialog-close');
  close.addEventListener('click', () => {
    if (window.history.state?.from === results) window.history.back();
    else {
      window.history.replaceState({}, '', results);
      navigate(results, false);
    }
  });
  const save = dialog.querySelector('#fb-save-listing');
  save.addEventListener('click', async () => {
    const remove = app.state.savedListingIds.includes(route.id);
    save.disabled = true;
    try {
      const result = await api(`/api/facebook/marketplace/${route.id}/${remove ? 'unsave' : 'save'}`,
        { method: 'POST', body: '{}' });
      app.state.savedListingIds = result.savedListingIds;
      save.textContent = remove ? 'Save' : 'Remove from saved';
    } finally {
      save.disabled = false;
    }
  });
  const seller = dialog.querySelector('#fb-seller');
  dialog.querySelector('[aria-controls="fb-seller"]').addEventListener('click', (event) => {
    event.preventDefault();
    seller.hidden = !seller.hidden;
    event.currentTarget.setAttribute('aria-expanded', String(!seller.hidden));
  });
  const draft = dialog.querySelector('#fb-draft');
  const textarea = draft.querySelector('textarea');
  let opener;
  for (const button of dialog.querySelectorAll('[data-draft]')) {
    button.addEventListener('click', () => {
      opener = button;
      draft.hidden = false;
      textarea.setAttribute('aria-label', `${button.dataset.draft} draft`);
      textarea.value = '';
      textarea.focus();
    });
  }
  function cancelDraft() {
    textarea.value = '';
    draft.hidden = true;
    opener.focus();
  }
  draft.querySelector('button').addEventListener('click', cancelDraft);
  dialog.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (draft.hidden) close.click();
    else cancelDraft();
  });
  close.focus();
}

function renderShareDialog() {
  if (!app.sharePostId) return '';
  const post = app.state.posts.find((p) => p.id === app.sharePostId);
  if (!post) return '';
  const user = app.state.user;
  return `
    <div class="fb-dialog-backdrop" data-action="close-share-backdrop">
      <div class="fb-dialog" role="dialog" aria-modal="true" aria-label="Share">
        <div class="fb-dialog-header">
          <h2>Share</h2>
          <button class="fb-dialog-close" type="button" aria-label="Close" data-action="close-share">&times;</button>
        </div>
        <div class="fb-dialog-body">
          <div class="fb-dialog-actor">
            <img src="${esc(user.avatar)}" alt="${esc(user.name)}">
            <div>
              <div style="font-weight:600;">${esc(user.name)}</div>
              <span class="fb-audience-pill">Feed · Public</span>
            </div>
          </div>
          <div
            class="fb-share-caption"
            role="textbox"
            contenteditable="true"
            aria-label="Say something about this..."
            data-placeholder="Say something about this..."
            id="fb-share-caption"
          >${esc(app.shareCaption)}</div>
          <div class="fb-shared-embed" style="margin:0;">
            <div class="fb-shared-embed-meta">
              <div class="fb-shared-embed-author">${esc(post.authorName)}</div>
              <div>${esc(post.body)}</div>
            </div>
          </div>
        </div>
        <div class="fb-dialog-footer">
          <button class="fb-secondary-btn" type="button" data-action="close-share">Cancel</button>
          <button class="fb-share-now-btn" type="button" aria-label="Share now" data-action="confirm-share" data-post-id="${esc(post.id)}">Share now</button>
        </div>
      </div>
    </div>
  `;
}

function render() {
  const root = document.getElementById('mount_0_0_fb');
  if (!root || !app.state) return;
  if (!app.state.signedIn) {
    root.innerHTML = renderLoginPage();
    bindEvents();
    return;
  }
  const body = app.route.view === 'search' ? renderSearchPage()
    : app.route.view === 'page' ? renderPageProfile()
    : app.route.view === 'marketplace' ? renderMarketplace() : renderFeedShell();
  root.innerHTML = `${body}${renderShareDialog()}${app.toast ? `<div class="fb-toast" role="status">${esc(app.toast)}</div>` : ''}`;
  const emptyQuery = document.getElementById('fb-empty-query');
  if (emptyQuery) emptyQuery.textContent = app.searchResults?.query ?? app.route.query;
  bindEvents();
}

async function submitComment(postId) {
  const text = (app.commentDrafts[postId] || '').trim();
  if (!text) return;
  await api(`/api/facebook/posts/${encodeURIComponent(postId)}/comments`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
  app.commentDrafts[postId] = '';
  await refreshState();
  showToast('Comment posted.');
}

function bindSearch() {
  const input = document.getElementById('fb-search-input');
  if (!input) return;
  const list = document.getElementById('fb-search-options');
  input.value = app.route.view === 'search' ? app.route.query : '';
  let active = -1;
  const searchPath = (term) => app.state.listings.some((listing) => listing.title.toLowerCase() === term.toLowerCase())
    ? marketSearchPath(term)
    : `/search/top/?q=${encodeURIComponent(term)}`;
  function hide() {
    active = -1;
    input.removeAttribute('aria-activedescendant');
    input.setAttribute('aria-expanded', 'false');
    list.hidden = true;
  }
  function suggest(query) {
    hide();
    const matches = [...app.state.people, ...app.state.pages, ...app.state.listings]
      .map((item) => item.name || item.title)
      .filter((name) => name.toLowerCase().includes(query.toLowerCase()));
    const terms = query ? [...new Set([query, ...matches])].slice(0, 8) : app.state.recentSearches;
    list.setAttribute('aria-label', query ? `${terms.length} suggested searches` : 'Recent searches');
    list.innerHTML = (query ? '' : '<div class="fb-search-popover-head">Recent</div>') + terms.map((term, index) =>
      `<div id="fb-option-${index}" role="option" aria-selected="false">
        <a class="fb-search-option" tabindex="-1" href="${searchPath(term)}">${SVG_SEARCH}<span>${esc(term)}</span></a>
       </div>`).join('');
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }
  input.addEventListener('focus', () => suggest(''));
  input.addEventListener('input', () => suggest(input.value.trim()));
  input.addEventListener('blur', (event) => {
    if (!list.contains(event.relatedTarget)) hide();
  });
  list.addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (!link) return;
    event.preventDefault();
    navigate(link.getAttribute('href'));
  });
  input.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      hide();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const link = list.querySelector('[aria-selected=true] a');
      navigate(!list.hidden && link ? link.getAttribute('href') : searchPath(input.value.trim()));
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (list.hidden) suggest(input.value.trim());
      const options = list.querySelectorAll('[role=option]');
      if (!options.length) return;
      options[active]?.setAttribute('aria-selected', 'false');
      active = event.key === 'ArrowDown' ? (active + 1) % options.length : active <= 0 ? options.length - 1 : active - 1;
      options[active].setAttribute('aria-selected', 'true');
      input.setAttribute('aria-activedescendant', options[active].id);
      options[active].scrollIntoView({ block: 'nearest' });
    }
  });
}

function bindEvents() {
  releaseReel?.();
  releaseReel = bindReel();
  const loginForm = document.getElementById('login_form');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = loginForm.querySelector('#email')?.value || '';
      const pass = loginForm.querySelector('#pass')?.value || '';
      try {
        await api('/api/facebook/login', { method: 'POST', body: JSON.stringify({ email, password: pass }) });
        app.loginError = '';
        await refreshState();
      } catch (err) {
        app.loginError = err.message;
        render();
      }
    });
    return;
  }

  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      navigate(el.getAttribute('data-nav'));
    });
  });

  bindSearch();
  bindSearchFilters();
  bindPageTabs();
  if (app.route.view === 'marketplace') bindMarketplace();

  document.querySelectorAll('[data-comment-input]').forEach((box) => {
    const postId = box.getAttribute('data-comment-input');
    box.addEventListener('input', () => {
      const val = box.textContent || '';
      app.commentDrafts[postId] = val;
      const btn = box.parentElement?.querySelector('[data-action="submit-comment"]');
      if (btn) btn.disabled = val.trim().length === 0;
    });
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitComment(postId);
      }
    });
  });

  const shareCaption = document.getElementById('fb-share-caption');
  if (shareCaption) {
    shareCaption.addEventListener('input', () => {
      app.shareCaption = shareCaption.textContent || '';
    });
  }

  document.querySelectorAll('[data-action]').forEach((el) => {
    const act = el.getAttribute('data-action');
    const run = async (e) => {
      if (act === 'close-share-backdrop' && e.target !== el) return;
      if (act === 'toggle-account-menu') {
        app.accountMenuOpen = !app.accountMenuOpen;
        render();
      } else if (act === 'logout') {
        await api('/api/facebook/logout', { method: 'POST', body: '{}' });
        app.accountMenuOpen = false;
        app.sharePostId = null;
        await refreshState();
      } else if (act === 'like') {
        const postId = el.getAttribute('data-post-id');
        await api(`/api/facebook/posts/${encodeURIComponent(postId)}/like`, { method: 'POST', body: '{}' });
        await refreshState();
      } else if (act === 'focus-comment') {
        const postId = el.getAttribute('data-post-id');
        const input = document.querySelector(`[data-comment-input="${CSS.escape(postId)}"]`);
        if (input) input.focus();
      } else if (act === 'submit-comment') {
        await submitComment(el.getAttribute('data-post-id'));
      } else if (act === 'open-share') {
        app.sharePostId = el.getAttribute('data-post-id');
        app.shareCaption = '';
        render();
      } else if (act === 'close-share' || act === 'close-share-backdrop') {
        app.sharePostId = null;
        app.shareCaption = '';
        render();
      } else if (act === 'confirm-share') {
        const postId = el.getAttribute('data-post-id');
        await api(`/api/facebook/posts/${encodeURIComponent(postId)}/share`, {
          method: 'POST',
          body: JSON.stringify({ caption: app.shareCaption }),
        });
        app.sharePostId = null;
        app.shareCaption = '';
        await refreshState();
        showToast('Shared to your feed.');
      } else if (act === 'toggle-friend') {
        const personId = el.getAttribute('data-person-id');
        await api(`/api/facebook/friends/${encodeURIComponent(personId)}/toggle`, { method: 'POST', body: '{}' });
        await refreshState();
      } else if (act === 'toggle-page') {
        const pageId = el.getAttribute('data-page-id');
        await api(`/api/facebook/pages/${encodeURIComponent(pageId)}/toggle`, { method: 'POST', body: '{}' });
        await refreshState();
      } else if (act === 'toggle-post-menu') {
        const postId = el.getAttribute('data-post-id');
        app.postMenuId = app.postMenuId === postId ? null : postId;
        app.accountMenuOpen = false;
        render();
      } else if (act === 'save-post') {
        const postId = el.getAttribute('data-post-id');
        const res = await api(`/api/facebook/posts/${encodeURIComponent(postId)}/save`, { method: 'POST', body: '{}' });
        app.postMenuId = null;
        await refreshState();
        showToast(res.post.saved ? 'Saved post.' : 'Removed from saved posts.');
      } else if (act === 'copy-post-link') {
        const postId = el.getAttribute('data-post-id');
        const url = `${window.location.origin}/?post=${encodeURIComponent(postId)}`;
        navigator.clipboard?.writeText(url).catch(() => {});
        app.postMenuId = null;
        showToast('Link copied to clipboard.');
      } else if (act === 'report-post') {
        const postId = el.getAttribute('data-post-id');
        await api(`/api/facebook/posts/${encodeURIComponent(postId)}/report`, {
          method: 'POST',
          body: JSON.stringify({ reason: 'Inappropriate content' }),
        });
        app.postMenuId = null;
        await refreshState();
        showToast('Thanks for letting us know. Post reported.');
      } else if (act === 'like-comment') {
        const postId = el.getAttribute('data-post-id');
        const commentId = el.getAttribute('data-comment-id');
        await api(`/api/facebook/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/like`, {
          method: 'POST',
          body: '{}',
        });
        await refreshState();
      } else if (act === 'reply-comment') {
        const postId = el.getAttribute('data-post-id');
        const replyTo = el.getAttribute('data-reply-to') || '';
        const prefix = replyTo ? `@${replyTo} ` : '';
        if (!app.commentDrafts[postId] || !app.commentDrafts[postId].startsWith(prefix)) {
          app.commentDrafts[postId] = `${prefix}${app.commentDrafts[postId] || ''}`;
        }
        render();
        const input = document.querySelector(`[data-comment-input="${CSS.escape(postId)}"]`);
        if (input) {
          input.focus();
          try {
            const range = document.createRange();
            range.selectNodeContents(input);
            range.collapse(false);
            const sel = window.getSelection();
            sel?.removeAllRanges();
            sel?.addRange(range);
          } catch {}
        }
      } else if (act === 'toggle-group') {
        const groupId = el.getAttribute('data-group-id');
        const res = await api(`/api/facebook/groups/${encodeURIComponent(groupId)}/toggle`, { method: 'POST', body: '{}' });
        await refreshState();
        showToast(res.group.joined ? `Joined ${res.group.name}.` : `Left ${res.group.name}.`);
      }
    };
    el.addEventListener('click', run);
    if (el.getAttribute('role') === 'button') {
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          run(e);
        }
      });
    }
  });
}

window.addEventListener('popstate', () => navigate(window.location.pathname + window.location.search, false));
window.addEventListener('keydown', (e) => {
  if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && !document.activeElement?.isContentEditable) {
    const si = document.getElementById('fb-search-input');
    if (si) {
      e.preventDefault();
      si.focus();
    }
  } else if (e.key === 'Escape' && (app.sharePostId || app.accountMenuOpen || app.searchOpen || app.postMenuId)) {
    app.sharePostId = null;
    app.accountMenuOpen = false;
    app.searchOpen = false;
    app.postMenuId = null;
    render();
  }
});

refreshState();
