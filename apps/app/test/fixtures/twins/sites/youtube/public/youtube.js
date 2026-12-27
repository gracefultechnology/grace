function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = String(s % 60).padStart(2, '0');
  return `${m}:${r}`;
}

function fmtCount(n) {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${Math.round(n / 1000)}K`;
  return String(n);
}

const app = {
  state: null,
  videos: [],
  activeChip: 'All',
  searchFilters: { upload: '', duration: '', sort: 'relevance' },
  playerTimer: null,
  settingsOpen: false,
  toastTimer: null,
};

async function api(path, opts = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: opts.body ? { 'Content-Type': 'application/json' } : {},
    ...opts,
  });
  const data = await res.json();
  return { ok: res.ok, status: res.status, data };
}

function showToast(msg) {
  const el = document.getElementById('yt-toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(app.toastTimer);
  app.toastTimer = setTimeout(() => { el.hidden = true; }, 2800);
}

function closePopups() {
  document.getElementById('account-dropdown').hidden = true;
  document.getElementById('action-dropdown').hidden = true;
  document.getElementById('dialog-backdrop').hidden = true;
  document.getElementById('search-suggestions').hidden = true;
  const searchInput = document.getElementById('search');
  if (searchInput) searchInput.setAttribute('aria-expanded', 'false');
  const avatarBtn = document.getElementById('avatar-btn');
  if (avatarBtn) avatarBtn.setAttribute('aria-expanded', 'false');
  const settingsBtn = document.getElementById('masthead-settings-btn');
  if (settingsBtn) settingsBtn.setAttribute('aria-expanded', 'false');
}

function openDialog(innerHtml) {
  closePopups();
  const dlg = document.getElementById('active-dialog');
  dlg.innerHTML = innerHtml;
  document.getElementById('dialog-backdrop').hidden = false;
  dlg.focus();
}

function openSignInPrompt(title, subtitle, anchorEl) {
  closePopups();
  const dd = document.getElementById('action-dropdown');
  const rect = anchorEl ? anchorEl.getBoundingClientRect() : { left: 480, bottom: 260 };
  dd.style.left = `${Math.max(16, Math.min(window.innerWidth - 310, rect.left))}px`;
  dd.style.top = `${Math.min(window.innerHeight - 190, rect.bottom + 8)}px`;
  const next = encodeURIComponent(location.pathname + location.search);
  dd.innerHTML = `
    <ytd-modal-with-title-and-button-renderer style="display:block;padding:18px 20px;width:280px;">
      <div id="title" style="font-size:1.6rem;font-weight:500;margin-bottom:8px;">${esc(title)}</div>
      <div id="content" style="font-size:1.4rem;color:var(--yt-spec-text-secondary);margin-bottom:16px;">${esc(subtitle)}</div>
      <div style="display:flex;justify-content:flex-end;">
        <a class="yt-signin-btn" aria-label="Sign in" href="/signin?next=${next}">Sign in</a>
      </div>
    </ytd-modal-with-title-and-button-renderer>
  `;
  dd.hidden = false;
}

async function refreshBootstrap() {
  const { data } = await api('/api/youtube/bootstrap');
  const shown = app.state?.player;
  app.state = data.state;
  if (shown && shown.videoId === app.state.player.videoId) app.state.player.currentTime = shown.currentTime;
  app.videos = data.videos;
  document.documentElement.toggleAttribute('dark', Boolean(app.state.darkMode));
  renderMastheadEnd();
  renderGuides();
}

function navigate(url, replace = false) {
  if (url.startsWith('/signin') || url.startsWith('/logout') || url.startsWith('/stub/')) {
    location.assign(url);
    return;
  }
  closePopups();
  setGuideDrawer(false);
  if (replace) history.replaceState({}, '', url);
  else history.pushState({}, '', url);
  renderRoute();
}

function setGuideDrawer(open) {
  const drawer = document.getElementById('guide-drawer');
  drawer.hidden = !open;
  document.querySelectorAll('#guide-button button, #drawer-guide-close').forEach(b => {
    b.setAttribute('aria-pressed', open ? 'true' : 'false');
  });
}

function renderMastheadEnd() {
  const end = document.getElementById('end');
  const next = encodeURIComponent(location.pathname + location.search);
  if (!app.state.signedIn) {
    end.innerHTML = `
      <ytd-topbar-menu-button-renderer>
        <button id="masthead-settings-btn" type="button" class="yt-pill-btn" style="background:transparent;width:40px;padding:0;justify-content:center;" aria-label="Settings" aria-haspopup="true" aria-expanded="false">⋮</button>
      </ytd-topbar-menu-button-renderer>
      <ytd-button-renderer>
        <a id="masthead-signin-btn" class="yt-signin-btn" aria-label="Sign in" href="/signin?next=${next}">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 4c1.93 0 3.5 1.57 3.5 3.5S13.93 13 12 13s-3.5-1.57-3.5-3.5S10.07 6 12 6zm0 14c-2.67 0-5.04-1.3-6.5-3.3.03-2.16 4.33-3.35 6.5-3.35s6.47 1.19 6.5 3.35C17.04 18.7 14.67 20 12 20z"/></svg>
          <span>Sign in</span>
        </a>
      </ytd-button-renderer>
    `;
    document.getElementById('masthead-settings-btn').addEventListener('click', e => {
      e.stopPropagation();
      const dd = document.getElementById('account-dropdown');
      const willOpen = dd.hidden;
      closePopups();
      if (!willOpen) return;
      dd.style.right = '16px';
      dd.style.left = 'auto';
      dd.style.top = '52px';
      dd.innerHTML = `
        <ytd-multi-page-menu-renderer style="display:block;width:240px;" role="menu" aria-label="Settings">
          <div style="padding:8px 0;">
            <button id="toggle-theme-btn" type="button" class="yt-menu-item" role="menuitem">Appearance: ${app.state.darkMode ? 'Dark' : 'Light'}</button>
            <a class="yt-menu-item" role="menuitem" href="/stub/help">Help</a>
            <a class="yt-menu-item" role="menuitem" href="/stub/feedback">Send feedback</a>
          </div>
        </ytd-multi-page-menu-renderer>
      `;
      dd.hidden = false;
      e.currentTarget.setAttribute('aria-expanded', 'true');
      document.getElementById('toggle-theme-btn').addEventListener('click', async () => {
        const res = await api('/api/youtube/theme', { method: 'POST', body: JSON.stringify({ darkMode: !app.state.darkMode }) });
        if (res.ok) {
          app.state.darkMode = res.data.darkMode;
          document.documentElement.toggleAttribute('dark', app.state.darkMode);
          showToast(app.state.darkMode ? 'Dark theme enabled' : 'Light theme enabled');
          closePopups();
        }
      });
    });
  } else {
    const u = app.state.user;
    end.innerHTML = `
      <a class="yt-pill-btn" href="/stub/studio" aria-label="Create">+ Create</a>
      <button id="avatar-btn" type="button" aria-label="Account menu" aria-haspopup="true" aria-expanded="false">${esc(u.initials || 'MH')}</button>
    `;
    document.getElementById('avatar-btn').addEventListener('click', e => {
      e.stopPropagation();
      const dd = document.getElementById('account-dropdown');
      const willOpen = dd.hidden;
      closePopups();
      if (!willOpen) return;
      dd.style.right = '16px';
      dd.style.left = 'auto';
      dd.style.top = '52px';
      dd.innerHTML = `
        <ytd-multi-page-menu-renderer style="display:block;width:280px;">
          <ytd-active-account-header-renderer>
            <div class="yt-avatar-circle" style="background:#065fd4;">${esc(u.initials || 'MH')}</div>
            <div>
              <div style="font-weight:500;font-size:1.5rem;">${esc(u.displayName)}</div>
              <div style="font-size:1.3rem;color:var(--yt-spec-text-secondary);">${esc(u.handle)}</div>
              <div style="font-size:1.2rem;color:var(--yt-spec-text-secondary);">${esc(u.email)}</div>
            </div>
          </ytd-active-account-header-renderer>
          <div style="padding:8px 0;">
            <a class="yt-menu-item" href="/feed/playlists" data-nav="true">Your playlists</a>
            <a class="yt-menu-item" href="/playlist?list=LL" data-nav="true">Liked videos</a>
            <button id="toggle-theme-btn" type="button" class="yt-menu-item">Appearance: ${app.state.darkMode ? 'Dark' : 'Light'}</button>
            <a class="yt-menu-item" href="/stub/settings">Settings</a>
            <a id="signout-link" class="yt-menu-item" href="/logout">Sign out</a>
          </div>
        </ytd-multi-page-menu-renderer>
      `;
      dd.hidden = false;
      e.currentTarget.setAttribute('aria-expanded', 'true');
      document.getElementById('toggle-theme-btn').addEventListener('click', async () => {
        const res = await api('/api/youtube/theme', { method: 'POST', body: JSON.stringify({ darkMode: !app.state.darkMode }) });
        if (res.ok) {
          app.state.darkMode = res.data.darkMode;
          document.documentElement.toggleAttribute('dark', app.state.darkMode);
          closePopups();
        }
      });
    });
  }
}

function renderGuides() {
  const path = location.pathname + location.search;
  const mini = document.getElementById('mini-guide');
  mini.innerHTML = `
    <ytd-mini-guide-entry-renderer ${location.pathname === '/' ? 'active' : ''}>
      <a href="/" data-nav="true" title="Home" aria-label="Home">🏠<span>Home</span></a>
    </ytd-mini-guide-entry-renderer>
    <ytd-mini-guide-entry-renderer>
      <a href="/stub/shorts" title="Shorts" aria-label="Shorts">▶<span>Shorts</span></a>
    </ytd-mini-guide-entry-renderer>
    <ytd-mini-guide-entry-renderer ${location.pathname === '/feed/subscriptions' ? 'active' : ''}>
      <a href="/feed/subscriptions" data-nav="true" title="Subscriptions" aria-label="Subscriptions">📺<span>Subscriptions</span></a>
    </ytd-mini-guide-entry-renderer>
    <ytd-mini-guide-entry-renderer ${location.pathname === '/feed/you' ? 'active' : ''}>
      <a href="/feed/you" data-nav="true" title="You" aria-label="You">👤<span>You</span></a>
    </ytd-mini-guide-entry-renderer>
  `;

  const userPlaylists = Object.values(app.state.playlists).filter(p => !p.system);
  const guide = document.getElementById('guide-renderer');
  const next = encodeURIComponent(path);
  guide.innerHTML = `
    <div class="yt-guide-header">
      <yt-icon-button>
        <button id="drawer-guide-close" type="button" aria-label="Guide" aria-pressed="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21 6H3V5h18v1zm0 5H3v1h18v-1zm0 6H3v1h18v-1z"/></svg>
        </button>
      </yt-icon-button>
      <a href="/" data-nav="true" style="display:inline-flex;align-items:center;gap:4px;" title="YouTube Home">
        <span style="color:#ff0000;font-size:2rem;">▶</span>
        <span class="yt-wordmark">YouTube</span>
      </a>
    </div>
    <ytd-guide-section-renderer>
      <ytd-guide-entry-renderer ${location.pathname === '/' ? 'active' : ''}>
        <a id="endpoint" href="/" data-nav="true" title="Home"><span>🏠</span><span>Home</span></a>
      </ytd-guide-entry-renderer>
      <ytd-guide-entry-renderer>
        <a id="endpoint" href="/stub/shorts" title="Shorts"><span>⚡</span><span>Shorts</span></a>
      </ytd-guide-entry-renderer>
      <ytd-guide-entry-renderer ${location.pathname === '/feed/subscriptions' ? 'active' : ''}>
        <a id="endpoint" href="/feed/subscriptions" data-nav="true" title="Subscriptions"><span>📺</span><span>Subscriptions</span></a>
      </ytd-guide-entry-renderer>
    </ytd-guide-section-renderer>

    <ytd-guide-section-renderer>
      <h3 class="yt-guide-section-title">You</h3>
      <ytd-guide-entry-renderer ${location.pathname === '/feed/history' ? 'active' : ''}>
        <a id="endpoint" href="/feed/history" data-nav="true" title="History"><span>🕒</span><span>History</span></a>
      </ytd-guide-entry-renderer>
      <ytd-guide-entry-renderer ${location.pathname === '/feed/playlists' ? 'active' : ''}>
        <a id="endpoint" href="/feed/playlists" data-nav="true" title="Playlists"><span>📑</span><span>Playlists</span></a>
      </ytd-guide-entry-renderer>
      <ytd-guide-entry-renderer ${path === '/playlist?list=WL' ? 'active' : ''}>
        <a id="endpoint" href="/playlist?list=WL" data-nav="true" title="Watch later"><span>⏱</span><span>Watch later</span></a>
      </ytd-guide-entry-renderer>
      <ytd-guide-entry-renderer ${path === '/playlist?list=LL' ? 'active' : ''}>
        <a id="endpoint" href="/playlist?list=LL" data-nav="true" title="Liked videos"><span>👍</span><span>Liked videos</span></a>
      </ytd-guide-entry-renderer>
      ${app.state.signedIn ? userPlaylists.map(pl => `
        <ytd-guide-entry-renderer ${path === `/playlist?list=${pl.id}` ? 'active' : ''}>
          <a id="endpoint" href="/playlist?list=${esc(pl.id)}" data-nav="true" title="${esc(pl.title)}"><span>★</span><span>${esc(pl.title)}</span></a>
        </ytd-guide-entry-renderer>
      `).join('') : ''}
    </ytd-guide-section-renderer>

    ${!app.state.signedIn ? `
      <ytd-guide-signin-promo-renderer>
        <p>Sign in to like videos, comment, and subscribe.</p>
        <a class="yt-signin-btn" aria-label="Sign in" href="/signin?next=${next}">Sign in</a>
      </ytd-guide-signin-promo-renderer>
    ` : ''}

    <ytd-guide-section-renderer style="border-bottom:none;font-size:1.2rem;color:var(--yt-spec-text-secondary);">
      <div style="display:flex;flex-wrap:wrap;gap:8px 12px;padding:4px 12px;">
        <a href="/stub/about">About</a>
        <a href="/stub/terms">Terms</a>
        <a href="/stub/privacy">Privacy</a>
        <a href="/stub/help">Help</a>
      </div>
    </ytd-guide-section-renderer>
  `;
  document.getElementById('drawer-guide-close').addEventListener('click', () => setGuideDrawer(false));
}

function renderHome() {
  document.title = 'YouTube';
  const pm = document.getElementById('page-manager');
  pm.classList.remove('watch-mode');
  document.getElementById('mini-guide').hidden = false;

  const chips = ['All', 'Music', 'Classical music', 'Nature', 'Cooking', 'Wellness', 'Gardening', 'News'];
  const filtered = app.activeChip === 'All'
    ? app.videos
    : app.videos.filter(v => v.category === app.activeChip);

  pm.innerHTML = `
    <ytd-browse page-subtype="home">
      <ytd-feed-filter-chip-bar-renderer role="tablist" aria-label="Category filters">
        ${chips.map(c => `
          <yt-chip-cloud-chip-renderer role="tab" tabindex="0" ${app.activeChip === c ? 'selected aria-selected="true"' : 'aria-selected="false"'} data-chip="${esc(c)}">${esc(c)}</yt-chip-cloud-chip-renderer>
        `).join('')}
      </ytd-feed-filter-chip-bar-renderer>
      <ytd-rich-grid-renderer>
        ${filtered.map(v => `
          <ytd-rich-item-renderer>
            <a id="thumbnail" class="yt-thumb-wrap" href="/watch?v=${esc(v.id)}" data-nav="true">
              <img src="${esc(v.poster)}" alt="${esc(v.title)}">
              <span class="yt-duration-badge">${esc(v.duration)}</span>
            </a>
            <div class="yt-card-meta">
              <div class="yt-avatar-circle" style="background:${esc(v.avatarColor)};">${esc(v.avatarInitials)}</div>
              <div class="yt-card-text">
                <a id="video-title-link" class="yt-card-title" href="/watch?v=${esc(v.id)}" title="${esc(v.title)}" data-nav="true">${esc(v.title)}</a>
                <div class="yt-card-sub">${esc(v.channel)}</div>
                <div class="yt-card-sub">${esc(v.views)} • ${esc(v.published)}</div>
              </div>
            </div>
          </ytd-rich-item-renderer>
        `).join('')}
      </ytd-rich-grid-renderer>
    </ytd-browse>
  `;

  pm.querySelectorAll('yt-chip-cloud-chip-renderer').forEach(el => {
    el.addEventListener('click', () => {
      app.activeChip = el.dataset.chip;
      renderHome();
    });
  });
}

function renderSearch() {
  const params = new URLSearchParams(location.search);
  const q = (params.get('search_query') || '').trim();
  const upload = params.get('upload') || '';
  const duration = params.get('duration') || '';
  const sort = params.get('sort') || 'relevance';
  app.searchFilters = { upload, duration, sort };

  const searchInput = document.getElementById('search');
  searchInput.value = q;
  document.getElementById('clear-search-btn').hidden = !q;
  document.title = q ? `${q} - YouTube` : 'Search - YouTube';

  const pm = document.getElementById('page-manager');
  pm.classList.remove('watch-mode');
  document.getElementById('mini-guide').hidden = false;

  api('/api/youtube/search', { method: 'POST', body: JSON.stringify({ query: q, filters: app.searchFilters }) });

  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  let results = app.videos.filter(v => {
    const hay = `${v.title} ${v.channel} ${v.category} ${v.description}`.toLowerCase();
    const textOk = terms.length === 0 || terms.some(t => hay.includes(t));
    const upOk = !upload || (upload === 'today' ? v.uploadBucket === 'today' : upload === 'week' ? ['today', 'week'].includes(v.uploadBucket) : true);
    const durOk = !duration || v.durationBucket === duration;
    return textOk && upOk && durOk;
  });
  if (sort === 'views') results = [...results].sort((a, b) => b.viewsNum - a.viewsNum);
  if (sort === 'rating') results = [...results].sort((a, b) => b.likes - a.likes);

  pm.innerHTML = `
    <ytd-search>
      <ytd-search-sub-menu-renderer>
        <div style="font-size:1.3rem;color:var(--yt-spec-text-secondary);">
          ${results.length} result${results.length === 1 ? '' : 's'}${q ? ` for "${esc(q)}"` : ''}
          ${upload || duration || sort !== 'relevance' ? ` (Filtered)` : ''}
        </div>
        <div id="filter-button">
          <button id="open-filters-btn" type="button" class="yt-filter-btn" aria-label="Search filters">☰ Filters</button>
        </div>
      </ytd-search-sub-menu-renderer>
      ${results.length === 0 ? `<p style="padding:32px 0;color:var(--yt-spec-text-secondary);">No matching videos found. Try another search or clear filters.</p>` : ''}
      ${results.map(v => `
        <ytd-video-renderer>
          <a id="thumbnail" class="yt-thumb-wrap" href="/watch?v=${esc(v.id)}" data-nav="true">
            <img src="${esc(v.poster)}" alt="${esc(v.title)}">
            <span class="yt-duration-badge">${esc(v.duration)}</span>
          </a>
          <div class="yt-search-info">
            <a id="video-title" href="/watch?v=${esc(v.id)}" title="${esc(v.title)}" data-nav="true">${esc(v.title)}</a>
            <div class="yt-card-sub">${esc(v.views)} • ${esc(v.published)}</div>
            <div class="yt-search-channel">
              <div class="yt-avatar-circle" style="width:24px;height:24px;font-size:1rem;background:${esc(v.avatarColor)};">${esc(v.avatarInitials)}</div>
              <span>${esc(v.channel)}</span>
            </div>
            <div class="yt-search-desc">${esc(v.description)}</div>
          </div>
        </ytd-video-renderer>
      `).join('')}
    </ytd-search>
  `;

  document.getElementById('open-filters-btn').addEventListener('click', () => {
    openDialog(`
      <ytd-search-filter-options-dialog-renderer>
        <div class="yt-dialog-header">
          <h2>Search filters</h2>
          <yt-icon-button id="close-button">
            <button id="button" type="button" aria-label="Cancel">✕</button>
          </yt-icon-button>
        </div>
        <div class="yt-filter-grid">
          <ytd-search-filter-group-renderer>
            <h4 id="filter-group-name">Upload date</h4>
            <ytd-search-filter-renderer><button type="button" data-fk="upload" data-fv="" aria-pressed="${!upload}">Any time</button></ytd-search-filter-renderer>
            <ytd-search-filter-renderer><button type="button" data-fk="upload" data-fv="today" aria-pressed="${upload === 'today'}">Today</button></ytd-search-filter-renderer>
            <ytd-search-filter-renderer><button type="button" data-fk="upload" data-fv="week" aria-pressed="${upload === 'week'}">This week</button></ytd-search-filter-renderer>
          </ytd-search-filter-group-renderer>
          <ytd-search-filter-group-renderer>
            <h4 id="filter-group-name">Duration</h4>
            <ytd-search-filter-renderer><button type="button" data-fk="duration" data-fv="" aria-pressed="${!duration}">Any duration</button></ytd-search-filter-renderer>
            <ytd-search-filter-renderer><button type="button" data-fk="duration" data-fv="short" aria-pressed="${duration === 'short'}">Under 4 minutes</button></ytd-search-filter-renderer>
            <ytd-search-filter-renderer><button type="button" data-fk="duration" data-fv="medium" aria-pressed="${duration === 'medium'}">4 - 20 minutes</button></ytd-search-filter-renderer>
            <ytd-search-filter-renderer><button type="button" data-fk="duration" data-fv="long" aria-pressed="${duration === 'long'}">Over 20 minutes</button></ytd-search-filter-renderer>
          </ytd-search-filter-group-renderer>
          <ytd-search-filter-group-renderer>
            <h4 id="filter-group-name">Sort by</h4>
            <ytd-search-filter-renderer><button type="button" data-fk="sort" data-fv="relevance" aria-pressed="${sort === 'relevance'}">Relevance</button></ytd-search-filter-renderer>
            <ytd-search-filter-renderer><button type="button" data-fk="sort" data-fv="views" aria-pressed="${sort === 'views'}">View count</button></ytd-search-filter-renderer>
            <ytd-search-filter-renderer><button type="button" data-fk="sort" data-fv="rating" aria-pressed="${sort === 'rating'}">Rating</button></ytd-search-filter-renderer>
          </ytd-search-filter-group-renderer>
        </div>
      </ytd-search-filter-options-dialog-renderer>
    `);
    document.querySelector('#active-dialog #close-button button').addEventListener('click', closePopups);
    document.querySelectorAll('#active-dialog button[data-fk]').forEach(btn => {
      btn.addEventListener('click', () => {
        app.searchFilters[btn.dataset.fk] = btn.dataset.fv;
        const p = new URLSearchParams();
        if (q) p.set('search_query', q);
        if (app.searchFilters.upload) p.set('upload', app.searchFilters.upload);
        if (app.searchFilters.duration) p.set('duration', app.searchFilters.duration);
        if (app.searchFilters.sort && app.searchFilters.sort !== 'relevance') p.set('sort', app.searchFilters.sort);
        closePopups();
        navigate(`/results?${p.toString()}`);
      });
    });
  });
}

function stopPlayerTimer() {
  if (app.playerTimer) {
    clearInterval(app.playerTimer);
    app.playerTimer = null;
  }
}

async function syncPlayerState(patch) {
  const res = await api('/api/youtube/player', { method: 'POST', body: JSON.stringify({ currentTime: app.state.player.currentTime, ...patch }) });
  if (res.ok) app.state.player = { ...res.data.player, currentTime: app.state.player.currentTime };
  return app.state.player;
}

function renderWatch(opened) {
  stopPlayerTimer();
  const params = new URLSearchParams(location.search);
  const vidId = params.get('v') || app.videos[0].id;
  const video = app.videos.find(v => v.id === vidId) || app.videos[0];
  document.title = `${video.title} - YouTube`;

  const pm = document.getElementById('page-manager');
  pm.classList.add('watch-mode');
  document.getElementById('mini-guide').hidden = true;

  if (opened) {
    const sameVideo = app.state.player.videoId === video.id;
    app.state.player.videoId = video.id;
    app.state.player.playing = true;
    if (!sameVideo) app.state.player.currentTime = 0;
    syncPlayerState({ videoId: video.id, playing: true, opened: true });
  }

  const p = app.state.player;
  const liked = app.state.signedIn && app.state.likedIds.includes(video.id);
  const disliked = app.state.signedIn && app.state.dislikedIds.includes(video.id);
  const subbed = app.state.signedIn && app.state.subscribedChannels.includes(video.channel);
  const related = app.videos.filter(v => v.id !== video.id);
  const nextVideo = related[0] || video;

  pm.innerHTML = `
    <ytd-watch-flexy ${p.theater ? 'theater' : ''}>
      <div id="primary">
        <div id="movie_player" class="html5-video-player ${p.playing ? 'playing-mode' : 'paused-mode'} ${p.fullscreen ? 'ytp-fullscreen' : ''}" aria-label="YouTube Video Player" tabindex="0">
          <div id="player-stage" style="background-image:url('${esc(video.poster)}');">
            <div class="yt-player-visual-pill">
              <div style="font-size:1.8rem;font-weight:700;">${esc(video.shortTitle)}</div>
              <div id="player-visual-state" class="yt-player-visual-state">${p.playing ? 'Playing' : 'Paused'} • ${p.muted ? 'Muted' : `${p.volume}% volume`}</div>
            </div>
          </div>

          <div id="caption-overlay" class="ytp-caption-window-container" ${p.captionsOn ? '' : 'hidden'}>
            <span id="caption-text" class="ytp-caption-segment">${esc(video.captions[0] || '')}</span>
          </div>

          <div id="player-settings-menu" class="ytp-settings-menu" role="menu" hidden>
            <button type="button" class="ytp-menuitem" role="menuitem" id="settings-speed-btn"><span>Playback speed</span><span id="speed-val">${p.playbackRate === 1 ? 'Normal' : `${p.playbackRate}x`}</span></button>
            <button type="button" class="ytp-menuitem" role="menuitem" id="settings-cc-btn"><span>Subtitles/CC</span><span id="cc-val">${p.captionsOn ? 'English' : 'Off'}</span></button>
            <button type="button" class="ytp-menuitem" role="menuitem" id="settings-quality-btn"><span>Quality</span><span id="quality-val">${esc(p.quality || '1080p HD')}</span></button>
          </div>

          <div class="ytp-chrome-bottom">
            <div class="ytp-progress-bar-container" id="seek-bar-wrap">
              <div class="ytp-progress-bar" id="seek-bar" role="slider" tabindex="0" aria-label="Seek slider"
                   aria-valuemin="0" aria-valuemax="${video.durationSec}" aria-valuenow="${p.currentTime}"
                   aria-valuetext="${fmtTime(p.currentTime)} of ${video.duration}">
                <div class="ytp-play-progress" id="seek-progress" style="width:${(p.currentTime / video.durationSec) * 100}%;"></div>
                <div class="ytp-scrubber-button" id="seek-scrubber" style="left:${(p.currentTime / video.durationSec) * 100}%;"></div>
              </div>
            </div>

            <div class="ytp-chrome-controls">
              <div class="ytp-left-controls">
                <button type="button" class="ytp-play-button ytp-button" id="ytp-play-btn"
                        aria-keyshortcuts="k"
                        data-title-no-tooltip="${p.playing ? 'Pause' : 'Play'}"
                        data-tooltip-title="${p.playing ? 'Pause (k)' : 'Play (k)'}"
                        aria-label="${p.playing ? 'Pause (k)' : 'Play (k)'}">${p.playing ? '⏸' : '▶'}</button>

                <a class="ytp-next-button ytp-button" role="button" href="/watch?v=${esc(nextVideo.id)}" data-nav="true"
                   aria-keyshortcuts="SHIFT+n" aria-label="Next (SHIFT+n)" title="Next: ${esc(nextVideo.title)}">⏭</a>

                <span class="ytp-volume-area">
                  <div class="ytp-mute-button" id="ytp-mute-wrap">
                    <button type="button" class="ytp-volume-icon ytp-button" id="ytp-mute-btn"
                            aria-keyshortcuts="m"
                            data-title-no-tooltip="${p.muted ? 'Unmute' : 'Mute'}"
                            data-tooltip-title="${p.muted ? 'Unmute (m)' : 'Mute (m)'}"
                            aria-label="${p.muted ? 'Unmute (m)' : 'Mute (m)'}">${p.muted || p.volume === 0 ? '🔇' : '🔊'}</button>
                  </div>
                  <button type="button" class="ytp-button ytp-vol-step-btn" id="ytp-vol-down" aria-label="Volume down">−</button>
                  <div class="ytp-volume-panel" id="ytp-volume-panel" role="slider" tabindex="0"
                       aria-label="Volume" aria-valuemin="0" aria-valuemax="100"
                       aria-valuenow="${p.muted ? 0 : p.volume}" aria-valuetext="${p.muted ? 0 : p.volume}% volume">
                    <div class="ytp-volume-slider" id="ytp-volume-slider">
                      <div class="ytp-volume-slider-fill" id="ytp-volume-fill" style="width:${p.muted ? 0 : p.volume}%;"></div>
                      <div class="ytp-volume-slider-handle" id="ytp-volume-handle" style="left:${p.muted ? 0 : p.volume}%;"></div>
                    </div>
                  </div>
                  <button type="button" class="ytp-button ytp-vol-step-btn" id="ytp-vol-up" aria-label="Volume up">+</button>
                </span>

                <div class="ytp-time-display">
                  <span class="ytp-time-current" id="ytp-time-current">${fmtTime(p.currentTime)}</span>
                  <span> / </span>
                  <span class="ytp-time-duration">${esc(video.duration)}</span>
                </div>
              </div>

              <div class="ytp-right-controls">
                <button type="button" class="ytp-subtitles-button ytp-button" id="ytp-cc-btn"
                        aria-keyshortcuts="c" aria-pressed="${p.captionsOn ? 'true' : 'false'}"
                        aria-label="Subtitles/closed captions (c)" title="Subtitles/closed captions (c)">CC</button>
                <button type="button" class="ytp-settings-button ytp-button" id="ytp-settings-btn"
                        aria-haspopup="true" aria-expanded="false" aria-label="Settings" title="Settings">⚙</button>
                <button type="button" class="ytp-size-button ytp-button" id="ytp-theater-btn"
                        aria-keyshortcuts="t" aria-label="${p.theater ? 'Default view (t)' : 'Theater mode (t)'}" title="Theater mode (t)">▭</button>
                <button type="button" class="ytp-fullscreen-button ytp-button" id="ytp-fullscreen-btn"
                        aria-keyshortcuts="f" aria-label="${p.fullscreen ? 'Exit full screen (f)' : 'Full screen (f)'}" title="Full screen (f)">⛶</button>
              </div>
            </div>
          </div>
        </div>

        <ytd-watch-metadata>
          <h1><yt-formatted-string>${esc(video.title)}</yt-formatted-string></h1>
          <div id="top-row">
            <ytd-video-owner-renderer>
              <div class="yt-avatar-circle" style="width:40px;height:40px;background:${esc(video.avatarColor)};">${esc(video.avatarInitials)}</div>
              <div>
                <div style="font-size:1.6rem;font-weight:500;">${esc(video.channel)}</div>
                <div id="owner-sub-count" style="font-size:1.2rem;color:var(--yt-spec-text-secondary);">${esc(video.subscribers)}</div>
              </div>
              <subscribe-button-view-model>
                <button id="subscribe-btn" type="button" class="yt-sub-btn" aria-pressed="${subbed ? 'true' : 'false'}">${subbed ? 'Subscribed' : 'Subscribe'}</button>
              </subscribe-button-view-model>
            </ytd-video-owner-renderer>

            <div id="actions">
              <segmented-like-dislike-button-view-model>
                <like-button-view-model>
                  <button id="like-btn" type="button" class="yt-pill-btn yt-seg-start"
                          aria-pressed="${liked ? 'true' : 'false'}"
                          aria-label="like this video along with ${video.likes.toLocaleString('en-US')} other people">
                    👍 <span id="like-count">${fmtCount(video.likes)}</span>
                  </button>
                </like-button-view-model>
                <dislike-button-view-model>
                  <button id="dislike-btn" type="button" class="yt-pill-btn yt-seg-end"
                          aria-pressed="${disliked ? 'true' : 'false'}"
                          aria-label="Dislike this video">👎</button>
                </dislike-button-view-model>
              </segmented-like-dislike-button-view-model>

              <button id="share-btn" type="button" class="yt-pill-btn" aria-label="Share">↗ Share</button>
              <button id="save-btn" type="button" class="yt-pill-btn" aria-label="Save to playlist">＋ Save</button>
              <button id="more-actions-btn" type="button" class="yt-pill-btn" aria-label="More actions" aria-haspopup="true">•••</button>
            </div>
          </div>

          <div class="yt-desc-box">
            <div style="font-weight:500;margin-bottom:6px;">${esc(video.views)} • ${esc(video.published)}</div>
            <div>${esc(video.description)}</div>
          </div>
        </ytd-watch-metadata>

        <ytd-comments id="comments">
          <h2 style="font-size:1.8rem;margin:0 0 16px;">${video.comments.length} Comments</h2>
          ${app.state.signedIn ? `
            <form id="comment-form" class="yt-comment-form">
              <div class="yt-avatar-circle" style="background:#065fd4;">${esc(app.state.user.initials || 'MH')}</div>
              <input id="comment-input" type="text" class="yt-comment-input" placeholder="Add a comment..." aria-label="Add a comment">
              <button type="submit" class="yt-pill-btn" style="background:var(--yt-spec-call-to-action);color:#fff;">Comment</button>
            </form>
          ` : `<p style="color:var(--yt-spec-text-secondary);margin-bottom:16px;"><a class="g-link" href="/signin?next=${encodeURIComponent(location.pathname + location.search)}">Sign in</a> to add a comment.</p>`}
          <div id="comments-list">
            ${video.comments.map(c => `
              <div class="yt-comment-row">
                <div class="yt-avatar-circle" style="width:34px;height:34px;background:#555;">${esc(c.author.slice(0, 2).toUpperCase())}</div>
                <div>
                  <div style="font-size:1.3rem;"><strong>${esc(c.author)}</strong> <span style="color:var(--yt-spec-text-secondary);">${esc(c.time)}</span></div>
                  <div style="margin-top:4px;">${esc(c.text)}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </ytd-comments>
      </div>

      <div id="secondary">
        <ytd-watch-next-secondary-results-renderer>
          ${related.map(r => `
            <ytd-compact-video-renderer>
              <a id="thumbnail" class="yt-thumb-wrap" href="/watch?v=${esc(r.id)}" data-nav="true">
                <img src="${esc(r.poster)}" alt="${esc(r.title)}">
                <span class="yt-duration-badge">${esc(r.duration)}</span>
              </a>
              <div style="flex:1;min-width:0;">
                <a id="video-title" class="yt-compact-title" href="/watch?v=${esc(r.id)}" title="${esc(r.title)}" data-nav="true">${esc(r.title)}</a>
                <div class="yt-card-sub">${esc(r.channel)}</div>
                <div class="yt-card-sub">${esc(r.views)} • ${esc(r.published)}</div>
              </div>
            </ytd-compact-video-renderer>
          `).join('')}
        </ytd-watch-next-secondary-results-renderer>
      </div>
    </ytd-watch-flexy>
  `;

  function updatePlayerUI() {
    const cur = app.state.player;
    const playerEl = document.getElementById('movie_player');
    if (!playerEl) return;
    playerEl.classList.toggle('playing-mode', cur.playing);
    playerEl.classList.toggle('paused-mode', !cur.playing);
    playerEl.classList.toggle('ytp-fullscreen', cur.fullscreen);

    const playBtn = document.getElementById('ytp-play-btn');
    playBtn.textContent = cur.playing ? '⏸' : '▶';
    playBtn.setAttribute('data-title-no-tooltip', cur.playing ? 'Pause' : 'Play');
    playBtn.setAttribute('data-tooltip-title', cur.playing ? 'Pause (k)' : 'Play (k)');
    playBtn.setAttribute('aria-label', cur.playing ? 'Pause (k)' : 'Play (k)');

    const muteBtn = document.getElementById('ytp-mute-btn');
    const effVol = cur.muted ? 0 : cur.volume;
    muteBtn.textContent = effVol === 0 ? '🔇' : '🔊';
    muteBtn.setAttribute('data-title-no-tooltip', cur.muted ? 'Unmute' : 'Mute');
    muteBtn.setAttribute('data-tooltip-title', cur.muted ? 'Unmute (m)' : 'Mute (m)');
    muteBtn.setAttribute('aria-label', cur.muted ? 'Unmute (m)' : 'Mute (m)');

    const vPanel = document.getElementById('ytp-volume-panel');
    vPanel.setAttribute('aria-valuenow', String(effVol));
    vPanel.setAttribute('aria-valuetext', `${effVol}% volume`);
    document.getElementById('ytp-volume-fill').style.width = `${effVol}%`;
    document.getElementById('ytp-volume-handle').style.left = `${effVol}%`;

    const ccBtn = document.getElementById('ytp-cc-btn');
    ccBtn.setAttribute('aria-pressed', cur.captionsOn ? 'true' : 'false');
    const ccOverlay = document.getElementById('caption-overlay');
    ccOverlay.hidden = !cur.captionsOn;
    const cueIdx = Math.floor(cur.currentTime / 4) % Math.max(1, video.captions.length);
    document.getElementById('caption-text').textContent = video.captions[cueIdx] || '';

    const fsBtn = document.getElementById('ytp-fullscreen-btn');
    fsBtn.setAttribute('aria-label', cur.fullscreen ? 'Exit full screen (f)' : 'Full screen (f)');

    const thBtn = document.getElementById('ytp-theater-btn');
    thBtn.setAttribute('aria-label', cur.theater ? 'Default view (t)' : 'Theater mode (t)');
    const flexy = document.querySelector('ytd-watch-flexy');
    if (flexy) flexy.toggleAttribute('theater', cur.theater);

    const pct = Math.min(100, (cur.currentTime / video.durationSec) * 100);
    document.getElementById('seek-progress').style.width = `${pct}%`;
    document.getElementById('seek-scrubber').style.left = `${pct}%`;
    const seekBar = document.getElementById('seek-bar');
    seekBar.setAttribute('aria-valuenow', String(cur.currentTime));
    seekBar.setAttribute('aria-valuetext', `${fmtTime(cur.currentTime)} of ${video.duration}`);
    document.getElementById('ytp-time-current').textContent = fmtTime(cur.currentTime);
    document.getElementById('player-visual-state').textContent = `${cur.playing ? 'Playing' : 'Paused'} • ${cur.muted ? 'Muted' : `${cur.volume}% volume`}${cur.captionsOn ? ' • CC' : ''}`;
    document.getElementById('speed-val').textContent = cur.playbackRate === 1 ? 'Normal' : `${cur.playbackRate}x`;
    document.getElementById('cc-val').textContent = cur.captionsOn ? 'English' : 'Off';
    const qualityEl = document.getElementById('quality-val');
    if (qualityEl) qualityEl.textContent = cur.quality || '1080p HD';
  }

  async function togglePlay() {
    app.state.player.playing = !app.state.player.playing;
    updatePlayerUI();
    await syncPlayerState({ playing: app.state.player.playing });
  }
  async function toggleMute() {
    app.state.player.muted = !app.state.player.muted;
    updatePlayerUI();
    await syncPlayerState({ muted: app.state.player.muted });
  }
  async function setVolume(nextVol) {
    const v = Math.max(0, Math.min(100, Math.round(nextVol)));
    app.state.player.volume = v;
    app.state.player.muted = v === 0;
    updatePlayerUI();
    await syncPlayerState({ volume: v, muted: app.state.player.muted });
  }
  async function toggleCaptions() {
    app.state.player.captionsOn = !app.state.player.captionsOn;
    updatePlayerUI();
    await syncPlayerState({ captionsOn: app.state.player.captionsOn });
  }
  async function toggleFullscreen() {
    app.state.player.fullscreen = !app.state.player.fullscreen;
    updatePlayerUI();
    await syncPlayerState({ fullscreen: app.state.player.fullscreen });
  }
  async function toggleTheater() {
    app.state.player.theater = !app.state.player.theater;
    updatePlayerUI();
    await syncPlayerState({ theater: app.state.player.theater });
  }

  document.getElementById('player-stage').addEventListener('click', togglePlay);
  document.getElementById('ytp-play-btn').addEventListener('click', togglePlay);
  document.getElementById('ytp-mute-btn').addEventListener('click', toggleMute);
  document.getElementById('ytp-vol-down').addEventListener('click', () => setVolume(app.state.player.volume - 10));
  document.getElementById('ytp-vol-up').addEventListener('click', () => setVolume(app.state.player.volume + 10));
  document.getElementById('ytp-volume-panel').addEventListener('click', e => {
    const rect = document.getElementById('ytp-volume-slider').getBoundingClientRect();
    const pct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setVolume(pct);
  });
  document.getElementById('seek-bar-wrap').addEventListener('click', async e => {
    const rect = document.getElementById('seek-bar').getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    app.state.player.currentTime = Math.round(ratio * video.durationSec);
    updatePlayerUI();
    await syncPlayerState({ currentTime: app.state.player.currentTime });
  });
  document.getElementById('ytp-cc-btn').addEventListener('click', toggleCaptions);
  document.getElementById('ytp-fullscreen-btn').addEventListener('click', toggleFullscreen);
  document.getElementById('ytp-theater-btn').addEventListener('click', toggleTheater);

  document.getElementById('ytp-settings-btn').addEventListener('click', e => {
    e.stopPropagation();
    const menu = document.getElementById('player-settings-menu');
    menu.hidden = !menu.hidden;
    e.currentTarget.setAttribute('aria-expanded', menu.hidden ? 'false' : 'true');
  });
  document.getElementById('settings-speed-btn').addEventListener('click', async () => {
    const rates = [0.75, 1, 1.25, 1.5, 2];
    const next = rates[(rates.indexOf(app.state.player.playbackRate) + 1) % rates.length];
    app.state.player.playbackRate = next;
    updatePlayerUI();
    await syncPlayerState({ playbackRate: next });
  });
  document.getElementById('settings-cc-btn').addEventListener('click', toggleCaptions);
  document.getElementById('settings-quality-btn').addEventListener('click', async () => {
    const qualities = ['Auto (1080p)', '1080p HD', '720p', '480p', '360p'];
    const current = app.state.player.quality || '1080p HD';
    const next = qualities[(qualities.indexOf(current) + 1) % qualities.length];
    app.state.player.quality = next;
    updatePlayerUI();
    await syncPlayerState({ quality: next });
    showToast(`Video quality set to ${next}`);
  });

  document.getElementById('subscribe-btn').addEventListener('click', async e => {
    const button = e.currentTarget;
    if (!app.state.signedIn) return openSignInPrompt('Want to subscribe to this channel?', 'Sign in to subscribe to this channel.', button);
    const res = await api('/api/youtube/subscribe', { method: 'POST', body: JSON.stringify({ channel: video.channel }) });
    if (res.ok) {
      app.state.subscribedChannels = res.data.subscribedChannels;
      const isSub = app.state.subscribedChannels.includes(video.channel);
      button.setAttribute('aria-pressed', isSub ? 'true' : 'false');
      button.textContent = isSub ? 'Subscribed' : 'Subscribe';
      showToast(isSub ? `Subscribed to ${video.channel}` : `Unsubscribed from ${video.channel}`);
    }
  });

  document.getElementById('like-btn').addEventListener('click', async e => {
    if (!app.state.signedIn) return openSignInPrompt('Like this video?', 'Sign in to make your opinion count.', e.currentTarget);
    const res = await api('/api/youtube/like', { method: 'POST', body: JSON.stringify({ videoId: video.id }) });
    if (res.ok) {
      await refreshBootstrap();
      renderWatch();
      showToast(res.data.liked ? 'Added to Liked videos' : 'Removed from Liked videos');
    }
  });

  document.getElementById('dislike-btn').addEventListener('click', async e => {
    if (!app.state.signedIn) return openSignInPrompt("Don't like this video?", 'Sign in to make your opinion count.', e.currentTarget);
    const res = await api('/api/youtube/dislike', { method: 'POST', body: JSON.stringify({ videoId: video.id }) });
    if (res.ok) {
      await refreshBootstrap();
      renderWatch();
    }
  });

  document.getElementById('share-btn').addEventListener('click', () => {
    const shareUrl = `${location.origin}/watch?v=${video.id}`;
    openDialog(`
      <ytd-unified-share-panel-renderer>
        <div class="yt-dialog-header">
          <h2>Share</h2>
          <yt-icon-button id="close-button"><button type="button" aria-label="Close">✕</button></yt-icon-button>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <input id="share-url" type="text" readonly value="${esc(shareUrl)}" class="g-field-input" style="height:40px;font-size:1.4rem;">
          <button id="copy-share-btn" type="button" class="g-primary-btn">Copy</button>
        </div>
      </ytd-unified-share-panel-renderer>
    `);
    document.querySelector('#active-dialog #close-button button').addEventListener('click', closePopups);
    document.getElementById('copy-share-btn').addEventListener('click', () => {
      navigator.clipboard?.writeText(shareUrl).catch(() => {});
      showToast('Link copied to clipboard');
      closePopups();
    });
  });

  function openSaveModal(anchorEl) {
    if (!app.state.signedIn) {
      return openSignInPrompt('Want to watch this again later?', 'Sign in to add this video to a playlist.', anchorEl);
    }
    const lists = Object.values(app.state.playlists).filter(pl => pl.id !== 'LL');
    openDialog(`
      <ytd-add-to-playlist-renderer>
        <div class="yt-dialog-header">
          <h2>Save video to...</h2>
          <yt-icon-button id="close-button"><button type="button" aria-label="Close">✕</button></yt-icon-button>
        </div>
        <div id="playlist-options">
          ${lists.map(pl => {
            const checked = pl.videoIds.includes(video.id);
            return `
              <ytd-playlist-add-to-option-renderer>
                <input type="checkbox" id="pl-opt-${esc(pl.id)}" data-pl-id="${esc(pl.id)}" ${checked ? 'checked' : ''}>
                <label for="pl-opt-${esc(pl.id)}" style="cursor:pointer;flex:1;">${esc(pl.title)}</label>
                <span style="font-size:1.2rem;color:var(--yt-spec-text-secondary);">${esc(pl.privacy)}</span>
              </ytd-playlist-add-to-option-renderer>
            `;
          }).join('')}
        </div>
        <ytd-add-to-playlist-create-renderer style="display:block;margin-top:16px;padding-top:12px;border-top:1px solid var(--yt-spec-outline-opaque);">
          <button id="show-create-pl-btn" type="button" class="yt-pill-btn" style="width:100%;justify-content:center;">＋ Create new playlist</button>
          <form id="create-pl-form" hidden style="margin-top:12px;display:flex;flex-direction:column;gap:10px;">
            <input id="new-pl-title" type="text" class="g-field-input" style="height:40px;" placeholder="Enter playlist title..." aria-label="Playlist title" required>
            <div style="display:flex;justify-content:flex-end;gap:8px;">
              <button type="submit" class="g-primary-btn">Create</button>
            </div>
          </form>
        </ytd-add-to-playlist-create-renderer>
      </ytd-add-to-playlist-renderer>
    `);
    document.querySelector('#active-dialog #close-button button').addEventListener('click', closePopups);
    document.querySelectorAll('#playlist-options input[type="checkbox"]').forEach(cb => {
      cb.addEventListener('change', async () => {
        const res = await api('/api/youtube/playlist/toggle', {
          method: 'POST',
          body: JSON.stringify({ playlistId: cb.dataset.plId, videoId: video.id }),
        });
        if (res.ok) {
          await refreshBootstrap();
          showToast(res.data.saved ? `Saved to ${res.data.playlist.title}` : `Removed from ${res.data.playlist.title}`);
        }
      });
    });
    document.getElementById('show-create-pl-btn').addEventListener('click', e => {
      e.currentTarget.hidden = true;
      document.getElementById('create-pl-form').hidden = false;
      document.getElementById('new-pl-title').focus();
    });
    document.getElementById('create-pl-form').addEventListener('submit', async e => {
      e.preventDefault();
      const title = document.getElementById('new-pl-title').value;
      const res = await api('/api/youtube/playlist/create', {
        method: 'POST',
        body: JSON.stringify({ title, videoId: video.id }),
      });
      if (res.ok) {
        await refreshBootstrap();
        showToast(`Saved to ${res.data.playlist.title}`);
        closePopups();
      }
    });
  }

  document.getElementById('save-btn').addEventListener('click', e => openSaveModal(e.currentTarget));
  document.getElementById('more-actions-btn').addEventListener('click', e => {
    e.stopPropagation();
    const dd = document.getElementById('action-dropdown');
    const rect = e.currentTarget.getBoundingClientRect();
    closePopups();
    dd.style.left = `${Math.max(16, Math.min(window.innerWidth - 220, rect.left))}px`;
    dd.style.top = `${rect.bottom + 8}px`;
    dd.innerHTML = `
      <div style="padding:8px 0;width:200px;">
        <button id="more-save-item" type="button" class="yt-menu-item">＋ Save</button>
        <a class="yt-menu-item" href="/stub/report">⚑ Report</a>
      </div>
    `;
    dd.hidden = false;
    document.getElementById('more-save-item').addEventListener('click', () => openSaveModal(e.currentTarget));
  });

  const cForm = document.getElementById('comment-form');
  if (cForm) {
    cForm.addEventListener('submit', async e => {
      e.preventDefault();
      const input = document.getElementById('comment-input');
      const text = input.value.trim();
      if (!text) return;
      const res = await api('/api/youtube/comment', { method: 'POST', body: JSON.stringify({ videoId: video.id, text }) });
      if (res.ok) {
        await refreshBootstrap();
        renderWatch();
        showToast('Comment added');
      }
    });
  }

  app.watchHandlers = { togglePlay, toggleMute, setVolume, toggleCaptions, toggleFullscreen, toggleTheater };
  app.playerTimer = setInterval(() => {
    if (!app.state.player.playing) return;
    app.state.player.currentTime = (app.state.player.currentTime + 1) % video.durationSec;
    updatePlayerUI();
  }, 1000);
}

function renderPlaylistView(listId) {
  const pl = app.state.playlists[listId];
  const pm = document.getElementById('page-manager');
  pm.classList.remove('watch-mode');
  document.getElementById('mini-guide').hidden = false;

  if (!app.state.signedIn) {
    document.title = 'Playlists - YouTube';
    const next = encodeURIComponent(location.pathname + location.search);
    pm.innerHTML = `
      <div style="padding:64px 24px;text-align:center;">
        <h1 style="font-size:2.4rem;">Enjoy your favorite videos</h1>
        <p style="color:var(--yt-spec-text-secondary);margin-bottom:20px;">Sign in to access videos that you've liked or saved.</p>
        <a class="yt-signin-btn" aria-label="Sign in" href="/signin?next=${next}">Sign in</a>
      </div>
    `;
    return;
  }

  if (!pl) {
    pm.innerHTML = `<div style="padding:32px;"><h1>Playlist not found</h1></div>`;
    return;
  }

  document.title = `${pl.title} - YouTube`;
  const vids = pl.videoIds.map(id => app.videos.find(v => v.id === id)).filter(Boolean);
  pm.innerHTML = `
    <div class="yt-playlist-layout">
      <ytd-playlist-header-renderer>
        ${vids[0] ? `<img src="${esc(vids[0].poster)}" alt="${esc(pl.title)}" style="width:100%;border-radius:12px;margin-bottom:16px;">` : ''}
        <h1 style="font-size:2.4rem;margin:0 0 8px;">${esc(pl.title)}</h1>
        <div style="font-size:1.4rem;opacity:0.9;">${esc(app.state.user.displayName)}</div>
        <div style="font-size:1.3rem;opacity:0.8;margin:6px 0 18px;">${vids.length} video${vids.length === 1 ? '' : 's'} • ${esc(pl.privacy)}</div>
        ${vids[0] ? `<a class="yt-pill-btn" style="background:#fff;color:#0f0f0f;" href="/watch?v=${esc(vids[0].id)}&list=${esc(pl.id)}" data-nav="true">▶ Play all</a>` : ''}
      </ytd-playlist-header-renderer>

      <ytd-playlist-video-list-renderer>
        ${vids.length === 0 ? `<p style="color:var(--yt-spec-text-secondary);padding:16px;">No videos in this playlist yet.</p>` : ''}
        ${vids.map((v, idx) => `
          <ytd-playlist-video-renderer>
            <div style="width:24px;text-align:center;color:var(--yt-spec-text-secondary);">${idx + 1}</div>
            <a class="yt-thumb-wrap" href="/watch?v=${esc(v.id)}&list=${esc(pl.id)}" data-nav="true">
              <img src="${esc(v.poster)}" alt="${esc(v.title)}">
              <span class="yt-duration-badge">${esc(v.duration)}</span>
            </a>
            <div style="flex:1;min-width:0;">
              <a class="yt-card-title" href="/watch?v=${esc(v.id)}&list=${esc(pl.id)}" data-nav="true">${esc(v.title)}</a>
              <div class="yt-card-sub">${esc(v.channel)} • ${esc(v.views)}</div>
            </div>
            <button type="button" class="yt-pill-btn remove-pl-vid" data-pl="${esc(pl.id)}" data-vid="${esc(v.id)}" aria-label="Remove ${esc(v.title)}">Remove</button>
          </ytd-playlist-video-renderer>
        `).join('')}
      </ytd-playlist-video-list-renderer>
    </div>
  `;

  pm.querySelectorAll('.remove-pl-vid').forEach(btn => {
    btn.addEventListener('click', async () => {
      const res = await api('/api/youtube/playlist/toggle', {
        method: 'POST',
        body: JSON.stringify({ playlistId: btn.dataset.pl, videoId: btn.dataset.vid }),
      });
      if (res.ok) {
        await refreshBootstrap();
        renderPlaylistView(listId);
        showToast('Removed from playlist');
      }
    });
  });
}

function renderPlaylistsLibrary() {
  document.title = 'Playlists - YouTube';
  const pm = document.getElementById('page-manager');
  pm.classList.remove('watch-mode');
  document.getElementById('mini-guide').hidden = false;

  if (!app.state.signedIn) {
    return renderPlaylistView('LL');
  }
  const lists = Object.values(app.state.playlists);
  pm.innerHTML = `
    <div style="padding:24px;">
      <h1 style="font-size:2.8rem;margin:0 0 20px;">Playlists</h1>
      <ytd-rich-grid-renderer style="padding:0;">
        ${lists.map(pl => {
          const first = app.videos.find(v => v.id === pl.videoIds[0]);
          return `
            <ytd-rich-item-renderer>
              <a class="yt-thumb-wrap" href="/playlist?list=${esc(pl.id)}" data-nav="true" style="display:flex;align-items:center;justify-content:center;color:#fff;font-size:1.8rem;">
                ${first ? `<img src="${esc(first.poster)}" alt="${esc(pl.title)}">` : `<span>${esc(pl.title)}</span>`}
                <span class="yt-duration-badge">${pl.videoIds.length} videos</span>
              </a>
              <div style="margin-top:10px;">
                <a class="yt-card-title" href="/playlist?list=${esc(pl.id)}" data-nav="true">${esc(pl.title)}</a>
                <div class="yt-card-sub">${esc(pl.privacy)} • View full playlist</div>
              </div>
            </ytd-rich-item-renderer>
          `;
        }).join('')}
      </ytd-rich-grid-renderer>
    </div>
  `;
}

function renderFeedHistory() {
  document.title = 'Watch history - YouTube';
  const pm = document.getElementById('page-manager');
  pm.classList.remove('watch-mode');
  document.getElementById('mini-guide').hidden = false;
  const vids = app.state.historyIds.map(id => app.videos.find(v => v.id === id)).filter(Boolean);
  pm.innerHTML = `
    <div style="padding:24px;max-width:960px;">
      <h1 style="font-size:2.8rem;margin:0 0 20px;">Watch history</h1>
      ${vids.length === 0 ? `<p style="color:var(--yt-spec-text-secondary);">No videos watched yet.</p>` : ''}
      ${vids.map(v => `
        <ytd-video-renderer>
          <a class="yt-thumb-wrap" style="flex:0 0 246px;" href="/watch?v=${esc(v.id)}" data-nav="true">
            <img src="${esc(v.poster)}" alt="${esc(v.title)}">
            <span class="yt-duration-badge">${esc(v.duration)}</span>
          </a>
          <div class="yt-search-info">
            <a id="video-title" href="/watch?v=${esc(v.id)}" data-nav="true">${esc(v.title)}</a>
            <div class="yt-card-sub">${esc(v.channel)} • ${esc(v.views)}</div>
          </div>
        </ytd-video-renderer>
      `).join('')}
    </div>
  `;
}

function renderSubscriptions() {
  document.title = 'Subscriptions - YouTube';
  const pm = document.getElementById('page-manager');
  pm.classList.remove('watch-mode');
  document.getElementById('mini-guide').hidden = false;

  if (!app.state.signedIn) {
    const next = encodeURIComponent(location.pathname + location.search);
    pm.innerHTML = `
      <div style="padding:64px 24px;text-align:center;" data-testid="subscriptions-signed-out">
        <h1 style="font-size:2.4rem;">Don't miss new videos</h1>
        <p style="color:var(--yt-spec-text-secondary);margin-bottom:20px;">Sign in to see updates from your favorite YouTube channels.</p>
        <a class="yt-signin-btn" aria-label="Sign in" href="/signin?next=${next}">Sign in</a>
      </div>
    `;
    return;
  }

  const subscribed = app.state.subscribedChannels || [];
  const subVideos = app.videos.filter(v => subscribed.includes(v.channel));
  pm.innerHTML = `
    <ytd-browse page-subtype="subscriptions" data-testid="subscriptions-feed">
      <div style="padding:20px 24px 8px;display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:8px;">
        <h1 style="font-size:2.4rem;margin:0;">Latest from your subscriptions</h1>
        <div style="font-size:1.3rem;color:var(--yt-spec-text-secondary);" data-testid="subscriptions-channels-summary">
          ${subscribed.length === 0 ? '0 subscribed channels' : `Subscribed to ${subscribed.map(esc).join(', ')}`}
        </div>
      </div>
      ${
        subVideos.length === 0
          ? `<div style="padding:48px 24px;text-align:center;" data-testid="subscriptions-empty">
              <p style="font-size:1.6rem;margin:0 0 12px;">No videos from subscribed channels yet.</p>
              <p style="color:var(--yt-spec-text-secondary);margin:0 0 20px;">Subscribe to a channel while watching a video to see its latest uploads here.</p>
              <a class="yt-pill-btn" href="/" data-nav="true">Browse Home</a>
            </div>`
          : `<ytd-rich-grid-renderer>
              ${subVideos.map(v => `
                <ytd-rich-item-renderer data-channel="${esc(v.channel)}">
                  <a class="yt-thumb-wrap" href="/watch?v=${esc(v.id)}" data-nav="true">
                    <img src="${esc(v.poster)}" alt="${esc(v.title)}">
                    <span class="yt-duration-badge">${esc(v.duration)}</span>
                  </a>
                  <div class="yt-card-meta">
                    <div class="yt-avatar-circle" style="background:${esc(v.avatarColor)};">${esc(v.avatarInitials)}</div>
                    <div class="yt-card-text">
                      <a class="yt-card-title" href="/watch?v=${esc(v.id)}" title="${esc(v.title)}" data-nav="true">${esc(v.title)}</a>
                      <div class="yt-card-sub">${esc(v.channel)}</div>
                      <div class="yt-card-sub">${esc(v.views)} • ${esc(v.published)}</div>
                    </div>
                  </div>
                </ytd-rich-item-renderer>
              `).join('')}
            </ytd-rich-grid-renderer>`
      }
    </ytd-browse>
  `;
}

function renderRoute() {
  stopPlayerTimer();
  app.watchHandlers = null;
  renderGuides();
  const path = location.pathname;
  if (path === '/results') return renderSearch();
  if (path === '/watch') return renderWatch(true);
  if (path === '/playlist') {
    const listId = new URLSearchParams(location.search).get('list') || 'LL';
    return renderPlaylistView(listId);
  }
  if (path === '/feed/playlists' || path === '/feed/you') return renderPlaylistsLibrary();
  if (path === '/feed/history') return renderFeedHistory();
  if (path === '/feed/subscriptions') return renderSubscriptions();
  return renderHome();
}

function wireGlobalEvents() {
  document.getElementById('guide-button').querySelector('button').addEventListener('click', () => {
    const drawer = document.getElementById('guide-drawer');
    setGuideDrawer(drawer.hidden);
  });
  document.getElementById('guide-scrim').addEventListener('click', () => setGuideDrawer(false));

  const searchInput = document.getElementById('search');
  const clearBtn = document.getElementById('clear-search-btn');
  const sugBox = document.getElementById('search-suggestions');

  function updateSuggestions() {
    const q = searchInput.value.trim().toLowerCase();
    clearBtn.hidden = !q;
    if (!q) {
      sugBox.hidden = true;
      searchInput.setAttribute('aria-expanded', 'false');
      return;
    }
    const matches = app.videos
      .map(v => v.shortTitle)
      .filter(t => t.toLowerCase().includes(q))
      .slice(0, 5);
    if (!matches.includes(searchInput.value.trim())) matches.unshift(searchInput.value.trim());
    sugBox.innerHTML = matches.map((m, i) => `
      <div role="option" class="ytSearchboxComponentSuggestion" aria-selected="${i === 0 ? 'true' : 'false'}" data-q="${esc(m)}">🔍 <span>${esc(m)}</span></div>
    `).join('');
    sugBox.hidden = false;
    searchInput.setAttribute('aria-expanded', 'true');
    sugBox.querySelectorAll('[role="option"]').forEach(opt => {
      opt.addEventListener('mousedown', e => {
        e.preventDefault();
        searchInput.value = opt.dataset.q;
        submitSearch();
      });
    });
  }

  function submitSearch() {
    const q = searchInput.value.trim();
    sugBox.hidden = true;
    searchInput.setAttribute('aria-expanded', 'false');
    navigate(`/results?search_query=${encodeURIComponent(q)}`);
  }

  searchInput.addEventListener('input', updateSuggestions);
  searchInput.addEventListener('focus', updateSuggestions);
  clearBtn.addEventListener('click', () => {
    searchInput.value = '';
    clearBtn.hidden = true;
    sugBox.hidden = true;
    searchInput.focus();
  });
  document.getElementById('search-form').addEventListener('submit', e => {
    e.preventDefault();
    submitSearch();
  });
  document.getElementById('search-icon-legacy').addEventListener('click', submitSearch);

  const voiceBtn = document.querySelector('#voice-search-button button');
  if (voiceBtn) {
    voiceBtn.addEventListener('click', () => {
      const suggestions = ['Relaxing piano music', 'Chicken noodle soup', 'Gentle chair yoga', 'Kyoto bamboo forest'];
      openDialog(`
        <div data-testid="voice-search-dialog" style="padding:20px;width:360px;">
          <div class="yt-dialog-header">
            <h2>Search with your voice</h2>
            <yt-icon-button id="close-button"><button type="button" aria-label="Close">✕</button></yt-icon-button>
          </div>
          <p style="font-size:1.3rem;color:var(--yt-spec-text-secondary);margin:0 0 14px;">Say a phrase or choose a spoken query below:</p>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;">
            ${suggestions.map(s => `<button type="button" class="yt-pill-btn voice-phrase-btn" data-phrase="${esc(s)}">🎙 ${esc(s)}</button>`).join('')}
          </div>
          <form id="voice-phrase-form" style="display:flex;gap:8px;">
            <input id="voice-phrase-input" type="text" class="g-field-input" style="height:40px;flex:1;" placeholder="Speak or type search..." aria-label="Voice search query">
            <button type="submit" class="g-primary-btn">Search</button>
          </form>
        </div>
      `);
      document.querySelector('#active-dialog #close-button button').addEventListener('click', closePopups);
      document.querySelectorAll('#active-dialog .voice-phrase-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          searchInput.value = btn.dataset.phrase;
          closePopups();
          submitSearch();
        });
      });
      document.getElementById('voice-phrase-form').addEventListener('submit', e => {
        e.preventDefault();
        const phrase = document.getElementById('voice-phrase-input').value.trim();
        if (!phrase) return;
        searchInput.value = phrase;
        closePopups();
        submitSearch();
      });
    });
  }

  document.addEventListener('click', e => {
    const a = e.target.closest('a[data-nav="true"]');
    if (a && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      navigate(a.getAttribute('href'));
      return;
    }
    if (e.target.id === 'dialog-backdrop') closePopups();
    if (
      !e.target.closest('#account-dropdown') &&
      !e.target.closest('#avatar-btn') &&
      !e.target.closest('#masthead-settings-btn') &&
      !e.target.closest('#action-dropdown') &&
      !e.target.closest('#actions')
    ) {
      document.getElementById('account-dropdown').hidden = true;
      document.getElementById('action-dropdown').hidden = true;
    }
    if (!e.target.closest('yt-searchbox')) {
      sugBox.hidden = true;
    }
  });

  document.addEventListener('keydown', e => {
    const tag = (e.target?.tagName || '').toLowerCase();
    const editing = tag === 'input' || tag === 'textarea' || e.target?.isContentEditable;
    if (e.key === 'Escape') {
      closePopups();
      setGuideDrawer(false);
      if (app.watchHandlers && app.state.player.fullscreen) app.watchHandlers.toggleFullscreen();
      return;
    }
    if (editing || !app.watchHandlers || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === ' ' && e.target.closest('button, a, [role="button"], [role="tab"]')) return;
    if (e.key === 'k' || e.key === 'K' || e.key === ' ') {
      e.preventDefault();
      app.watchHandlers.togglePlay();
    } else if (e.key === 'm' || e.key === 'M') {
      e.preventDefault();
      app.watchHandlers.toggleMute();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      app.watchHandlers.setVolume(app.state.player.volume + 5);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      app.watchHandlers.setVolume(app.state.player.volume - 5);
    } else if (e.key === 'c' || e.key === 'C') {
      e.preventDefault();
      app.watchHandlers.toggleCaptions();
    } else if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      app.watchHandlers.toggleFullscreen();
    } else if (e.key === 't' || e.key === 'T') {
      e.preventDefault();
      app.watchHandlers.toggleTheater();
    } else if (e.shiftKey && (e.key === 'n' || e.key === 'N')) {
      e.preventDefault();
      document.querySelector('.ytp-next-button').click();
    }
  });

  window.addEventListener('popstate', renderRoute);
}

(async function init() {
  await refreshBootstrap();
  wireGlobalEvents();
  renderRoute();
})();
