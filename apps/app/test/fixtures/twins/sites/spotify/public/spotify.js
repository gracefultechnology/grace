function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const app = {
  state: null,
  tracks: [],
  categories: [],
  searchTab: 'all',
  lastVolume: 50,
  playTimer: null,
  toastTimer: null,
};

async function api(path, opts = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: opts.body ? { 'Content-Type': 'application/json' } : {},
    ...opts,
  });
  return { ok: res.ok, status: res.status, data: await res.json() };
}

function showToast(msg) {
  const el = document.getElementById('sp-toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(app.toastTimer);
  app.toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

function closeMenus() {
  document.getElementById('user-widget-menu').hidden = true;
  document.getElementById('context-menu').hidden = true;
  document.getElementById('context-submenu').hidden = true;
  const uw = document.querySelector('[data-testid="user-widget-link"]');
  if (uw) uw.setAttribute('aria-expanded', 'false');
}

function closeModal() {
  document.getElementById('sp-modal-backdrop').hidden = true;
  document.getElementById('sp-modal-host').innerHTML = '';
}

function openModal(html) {
  closeMenus();
  document.getElementById('sp-modal-host').innerHTML = html;
  document.getElementById('sp-modal-backdrop').hidden = false;
}

function openLoginGateModal(title = 'Start listening with a free Spotify account', desc = 'Log in to play songs, save your Liked Songs, and build playlists.') {
  const cont = encodeURIComponent(location.pathname + location.search);
  openModal(`
    <div class="sp-modal" data-testid="dialog-root" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <h2 style="margin:0;font-size:22px;">${esc(title)}</h2>
        <button id="modal-close-btn" type="button" class="sp-icon-btn" aria-label="Close">✕</button>
      </div>
      <p style="color:#b3b3b3;font-size:15px;margin:0 0 22px;">${esc(desc)}</p>
      <div style="display:flex;justify-content:flex-end;gap:12px;">
        <button id="modal-not-now" type="button" class="sp-chip" style="height:40px;padding:0 18px;">Not now</button>
        <a class="sp-btn-green" style="height:40px;" href="/login?continue=${cont}">Log in</a>
      </div>
    </div>
  `);
  document.getElementById('modal-close-btn').addEventListener('click', closeModal);
  document.getElementById('modal-not-now').addEventListener('click', closeModal);
}

async function updatePlayer(patch) {
  const res = await api('/api/spotify/player', { method: 'POST', body: JSON.stringify({ positionSec: app.state.player.positionSec, ...patch }) });
  if (res.ok) app.state.player = res.data.player;
  return res.ok;
}

function showPlayer() {
  renderFooter();
  const sin = document.getElementById('sp-search-input');
  const typed = sin.value;
  renderRoute();
  sin.value = typed;
  document.getElementById('sp-clear-btn').hidden = !typed.trim();
}

async function refreshBootstrap() {
  const { data } = await api('/api/spotify/bootstrap');
  const shown = app.state?.player;
  app.state = data.state;
  if (shown && shown.trackId === app.state.player.trackId) app.state.player.positionSec = shown.positionSec;
  app.tracks = data.tracks;
  app.categories = data.categories;
  renderNavRight();
  renderSidebar();
  renderFooter();
}

function navigate(url) {
  if (url.startsWith('/login') || url.startsWith('/logout') || url.startsWith('/stub/')) {
    location.assign(url);
    return;
  }
  closeMenus();
  closeModal();
  history.pushState({}, '', url);
  renderRoute();
}

function renderNavRight() {
  const el = document.getElementById('sp-nav-right');
  const cont = encodeURIComponent(location.pathname + location.search);
  if (!app.state.signedIn) {
    el.innerHTML = `
      <a class="sp-nav-link" href="/stub/premium">Premium</a>
      <a class="sp-nav-link" href="/stub/support">Support</a>
      <a class="sp-nav-link" href="/stub/download">Download</a>
      <button type="button" data-testid="signup-button" class="sp-nav-link" style="background:transparent;border:none;">Sign up</button>
      <a data-testid="login-button" class="sp-btn-white" href="/login?continue=${cont}">Log in</a>
    `;
    el.querySelector('[data-testid="signup-button"]').addEventListener('click', () => {
      location.assign('/stub/signup');
    });
  } else {
    const u = app.state.user;
    el.innerHTML = `
      <a class="sp-nav-link" href="/stub/premium">Explore Premium</a>
      <button type="button" data-testid="user-widget-link" class="sp-user-btn"
              aria-label="${esc(u.displayName)}" aria-expanded="false" aria-haspopup="menu">
        <span data-testid="user-widget-avatar">${esc(u.initials || 'MH')}</span>
      </button>
    `;
    const btn = el.querySelector('[data-testid="user-widget-link"]');
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const menu = document.getElementById('user-widget-menu');
      const open = menu.hidden;
      closeMenus();
      if (!open) return;
      menu.style.right = '16px';
      menu.style.top = '64px';
      menu.innerHTML = `
        <a class="sp-menu-item" role="menuitem" href="/stub/account">Account</a>
        <a class="sp-menu-item" role="menuitem" href="/stub/profile">Profile</a>
        <a class="sp-menu-item" role="menuitem" href="/stub/settings">Settings</a>
        <button type="button" class="sp-menu-item" role="menuitem" data-testid="user-widget-dropdown-logout">Log out</button>
      `;
      menu.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      menu.querySelector('[data-testid="user-widget-dropdown-logout"]').addEventListener('click', () => {
        location.assign('/logout');
      });
    });
  }
}

function renderSidebar() {
  const list = document.getElementById('sp-lib-list');
  if (!app.state.signedIn) {
    list.innerHTML = `
      <section class="sp-lib-promo">
        <h2>Create your first playlist</h2>
        <p>It's easy, we'll help you</p>
        <button id="promo-create-pl" type="button" class="sp-btn-white" style="height:34px;padding:0 16px;font-size:13px;">Create playlist</button>
      </section>
      <section class="sp-lib-promo">
        <h2>Let's find some podcasts to follow</h2>
        <p>We'll keep you updated on new episodes</p>
        <a class="sp-btn-white" style="height:34px;padding:0 16px;font-size:13px;" href="/search" data-nav="true">Browse podcasts</a>
      </section>
      <div style="padding:16px 12px;display:flex;flex-wrap:wrap;gap:10px;font-size:11px;color:#b3b3b3;">
        <a href="/stub/legal">Legal</a>
        <a href="/stub/privacy">Privacy Center</a>
        <a href="/stub/cookies">Cookies</a>
      </div>
    `;
    document.getElementById('promo-create-pl').addEventListener('click', () => {
      openLoginGateModal('Create a playlist', 'Log in to create and share playlists.');
    });
    return;
  }

  const savedPls = app.state.playlists.filter(p => p.savedToLibrary);
  const path = location.pathname;
  list.innerHTML = `
    <a class="sp-lib-item" data-testid="collection-songs" href="/collection/tracks" data-nav="true" ${path === '/collection/tracks' ? 'aria-current="page"' : ''}>
      <div class="sp-lib-thumb sp-liked-thumb" aria-hidden="true">♥</div>
      <div style="min-width:0;">
        <div class="sp-lib-title">Liked Songs</div>
        <div class="sp-lib-sub">Playlist • ${app.state.likedTrackIds.length} song${app.state.likedTrackIds.length === 1 ? '' : 's'}</div>
      </div>
    </a>
    ${savedPls.map(pl => `
      <a class="sp-lib-item" href="/playlist/${esc(pl.id)}" data-nav="true" ${path === `/playlist/${pl.id}` ? 'aria-current="page"' : ''}>
        <img class="sp-lib-thumb" src="${esc(pl.cover)}" alt="${esc(pl.name)}">
        <div style="min-width:0;">
          <div class="sp-lib-title">${esc(pl.name)}</div>
          <div class="sp-lib-sub">Playlist • ${esc(pl.owner)}</div>
        </div>
      </a>
    `).join('')}
  `;
}

async function playTrack(trackId, queue = null, positionSec = trackId === app.state.player.trackId ? app.state.player.positionSec : 0) {
  if (!app.state.signedIn) {
    openLoginGateModal();
    return;
  }
  const patch = { trackId, playing: true, positionSec };
  if (queue) patch.queue = queue;
  if (await updatePlayer(patch)) showPlayer();
}

async function toggleLikeTrack(trackId) {
  if (!app.state.signedIn) {
    openLoginGateModal('Save your Liked Songs', 'Log in to save songs to your Liked Songs library.');
    return;
  }
  const res = await api('/api/spotify/like', { method: 'POST', body: JSON.stringify({ trackId }) });
  if (res.ok) {
    app.state.likedTrackIds = res.data.likedTrackIds;
    renderSidebar();
    renderFooter();
    renderRoute();
    showToast(res.data.liked ? 'Added to Liked Songs.' : 'Removed from Liked Songs.');
  }
}

function openTrackContextMenu(e, trackId, currentPlaylist = null) {
  e.stopPropagation();
  closeMenus();
  const menu = document.getElementById('context-menu');
  const submenu = document.getElementById('context-submenu');
  const rect = e.currentTarget.getBoundingClientRect();
  menu.style.left = `${Math.max(12, Math.min(window.innerWidth - 230, rect.left - 160))}px`;
  menu.style.top = `${Math.max(12, Math.min(window.innerHeight - 240, rect.bottom + 4))}px`;

  const liked = app.state.signedIn && app.state.likedTrackIds.includes(trackId);
  const owned = currentPlaylist && currentPlaylist.ownedByUser;

  menu.innerHTML = `
    <button id="ctx-add-pl" type="button" class="sp-menu-item" role="menuitem" aria-haspopup="menu"><span>Add to playlist</span><span>▸</span></button>
    <button id="ctx-like" type="button" class="sp-menu-item" role="menuitem">${liked ? 'Remove from your Liked Songs' : 'Save to your Liked Songs'}</button>
    ${owned ? `<button id="ctx-remove-pl" type="button" class="sp-menu-item" role="menuitem">Remove from this playlist</button>` : ''}
    <button id="ctx-copy" type="button" class="sp-menu-item" role="menuitem">Copy Song Link</button>
  `;
  menu.hidden = false;

  document.getElementById('ctx-add-pl').addEventListener('click', ev => {
    ev.stopPropagation();
    if (!app.state.signedIn) {
      closeMenus();
      return openLoginGateModal('Add to a playlist', 'Log in to add songs to your playlists.');
    }
    const mRect = menu.getBoundingClientRect();
    submenu.style.left = `${Math.max(12, mRect.left - 220)}px`;
    submenu.style.top = `${mRect.top}px`;
    const ownedPls = app.state.playlists.filter(p => p.ownedByUser);
    submenu.innerHTML = `
      <button id="ctx-new-pl" type="button" class="sp-menu-item" role="menuitem" style="font-weight:700;">+ New playlist</button>
      ${ownedPls.map(pl => `<button type="button" class="sp-menu-item ctx-pick-pl" role="menuitem" data-pl-id="${esc(pl.id)}">${esc(pl.name)}</button>`).join('')}
    `;
    submenu.hidden = false;

    document.getElementById('ctx-new-pl').addEventListener('click', async () => {
      const res = await api('/api/spotify/playlists/create', {
        method: 'POST',
        body: JSON.stringify({ trackId }),
      });
      closeMenus();
      if (res.ok) {
        await refreshBootstrap();
        showToast(`Added to ${res.data.playlist.name}`);
      }
    });
    submenu.querySelectorAll('.ctx-pick-pl').forEach(btn => {
      btn.addEventListener('click', async () => {
        const res = await api('/api/spotify/playlists/add-track', {
          method: 'POST',
          body: JSON.stringify({ playlistId: btn.dataset.plId, trackId }),
        });
        closeMenus();
        if (res.ok) {
          await refreshBootstrap();
          showToast(`Added to ${res.data.playlist.name}`);
        }
      });
    });
  });

  document.getElementById('ctx-like').addEventListener('click', () => {
    closeMenus();
    toggleLikeTrack(trackId);
  });

  const rmBtn = document.getElementById('ctx-remove-pl');
  if (rmBtn) {
    rmBtn.addEventListener('click', async () => {
      closeMenus();
      const res = await api('/api/spotify/playlists/remove-track', {
        method: 'POST',
        body: JSON.stringify({ playlistId: currentPlaylist.id, trackId }),
      });
      if (res.ok) {
        await refreshBootstrap();
        renderRoute();
        showToast(`Removed from ${currentPlaylist.name}`);
      }
    });
  }

  document.getElementById('ctx-copy').addEventListener('click', async () => {
    closeMenus();
    const { title } = app.tracks.find(t => t.id === trackId);
    try {
      await navigator.clipboard.writeText(`${location.origin}/search/${encodeURIComponent(title)}`);
      showToast('Link copied to clipboard');
    } catch {
      showToast('The link could not be copied');
    }
  });
}

function openEditPlaylistModal(pl) {
  openModal(`
    <div class="sp-modal" data-testid="playlist-edit-details-modal" role="dialog" aria-modal="true" aria-label="Edit details">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
        <h2 style="margin:0;font-size:22px;">Edit details</h2>
        <button id="edit-close-btn" type="button" class="sp-icon-btn" aria-label="Close">✕</button>
      </div>
      <form id="edit-pl-form" style="display:flex;flex-direction:column;gap:12px;">
        <label style="font-size:13px;font-weight:700;">Name
          <input data-testid="playlist-edit-details-name-input" type="text" class="sp-field" style="margin-top:6px;" value="${esc(pl.name)}" required>
        </label>
        <label style="font-size:13px;font-weight:700;">Description
          <textarea data-testid="playlist-edit-details-description-input" rows="3" class="sp-field" style="margin-top:6px;" placeholder="Add an optional description">${esc(pl.description)}</textarea>
        </label>
        <div style="display:flex;justify-content:flex-end;margin-top:6px;">
          <button type="submit" data-testid="playlist-edit-details-save-button" class="sp-btn-white" style="height:40px;">Save</button>
        </div>
      </form>
    </div>
  `);
  document.getElementById('edit-close-btn').addEventListener('click', closeModal);
  document.getElementById('edit-pl-form').addEventListener('submit', async e => {
    e.preventDefault();
    const name = document.querySelector('[data-testid="playlist-edit-details-name-input"]').value;
    const description = document.querySelector('[data-testid="playlist-edit-details-description-input"]').value;
    const res = await api('/api/spotify/playlists/edit', {
      method: 'POST',
      body: JSON.stringify({ id: pl.id, name, description }),
    });
    if (res.ok) {
      closeModal();
      await refreshBootstrap();
      renderRoute();
      showToast('Playlist details saved');
    }
  });
}

function renderTrackRow(track, idx, compact = false, currentPlaylist = null) {
  const liked = app.state.signedIn && app.state.likedTrackIds.includes(track.id);
  const active = app.state.signedIn && app.state.player.trackId === track.id;
  return `
    <div class="sp-track-row ${compact ? 'compact' : ''}" data-testid="tracklist-row" role="row" data-track-id="${esc(track.id)}">
      <button type="button" class="sp-icon-btn row-play-btn" data-track-id="${esc(track.id)}"
              aria-label="${active && app.state.player.playing ? 'Pause' : 'Play'} ${esc(track.title)} by ${esc(track.artist)}">
        ${active && app.state.player.playing ? '⏸' : '▶'}
      </button>
      <div style="display:flex;align-items:center;gap:12px;min-width:0;">
        <img src="${esc(track.cover)}" alt="" style="width:40px;height:40px;border-radius:4px;flex-shrink:0;">
        <div style="min-width:0;">
          <span class="sp-track-title ${active ? 'playing' : ''}" data-testid="internal-track-link">${esc(track.title)}</span>
          <span class="sp-track-artist">${esc(track.artist)}</span>
        </div>
      </div>
      ${compact ? '' : `<div style="font-size:13px;color:#b3b3b3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(track.album)}</div>`}
      <div style="font-size:13px;color:#b3b3b3;text-align:right;">${esc(track.duration)}</div>
      <div class="sp-row-actions">
        <button type="button" class="sp-icon-btn sp-save-btn row-like-btn" data-testid="add-button"
                data-track-id="${esc(track.id)}" role="checkbox" aria-checked="${liked ? 'true' : 'false'}"
                aria-label="${liked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}">${liked ? '✓' : '＋'}</button>
        <button type="button" class="sp-icon-btn row-more-btn" data-testid="more-button"
                data-track-id="${esc(track.id)}" aria-haspopup="menu"
                aria-label="More options for ${esc(track.title)} by ${esc(track.artist)}">•••</button>
      </div>
    </div>
  `;
}

function wireTrackRows(container, queueIds, currentPlaylist = null) {
  container.querySelectorAll('.row-play-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const tid = btn.dataset.trackId;
      if (app.state.signedIn && app.state.player.trackId === tid && app.state.player.playing) {
        togglePlayPause();
      } else {
        playTrack(tid, queueIds);
      }
    });
  });
  container.querySelectorAll('.row-like-btn').forEach(btn => {
    btn.addEventListener('click', () => toggleLikeTrack(btn.dataset.trackId));
  });
  container.querySelectorAll('.row-more-btn').forEach(btn => {
    btn.addEventListener('click', e => openTrackContextMenu(e, btn.dataset.trackId, currentPlaylist));
  });
}

function renderHome() {
  document.title = 'Spotify - Web Player: Listen to Music Online';
  const mv = document.getElementById('main-view');
  mv.innerHTML = `
    <section data-testid="home-page">
      <section class="sp-shelf" data-testid="component-shelf" aria-label="Featured Playlists">
        <div class="sp-shelf-header"><h2>Featured Playlists</h2></div>
        <div class="sp-card-grid">
          ${app.state.playlists.map(pl => `
            <div class="sp-card">
              <div class="sp-card-cover-wrap">
                <a href="/playlist/${esc(pl.id)}" data-nav="true"><img class="sp-card-cover" src="${esc(pl.cover)}" alt="${esc(pl.name)}"></a>
                <button type="button" class="sp-play-fab home-play-pl" data-testid="play-button" data-pl-id="${esc(pl.id)}" aria-label="Play ${esc(pl.name)}">▶</button>
              </div>
              <a class="sp-card-title" href="/playlist/${esc(pl.id)}" data-nav="true">${esc(pl.name)}</a>
              <div class="sp-card-sub">${esc(pl.description || `By ${pl.owner}`)}</div>
            </div>
          `).join('')}
        </div>
      </section>

      <section class="sp-shelf" data-testid="component-shelf" aria-label="Trending songs">
        <div class="sp-shelf-header"><h2>Trending songs</h2></div>
        <div class="sp-card-grid">
          ${app.tracks.slice(0, 6).map(t => `
            <div class="sp-card">
              <div class="sp-card-cover-wrap">
                <img class="sp-card-cover" src="${esc(t.cover)}" alt="${esc(t.title)}">
                <button type="button" class="sp-play-fab home-play-tr" data-testid="play-button" data-tr-id="${esc(t.id)}" aria-label="Play ${esc(t.title)}">▶</button>
              </div>
              <span class="sp-card-title">${esc(t.title)}</span>
              <div class="sp-card-sub">${esc(t.artist)}</div>
            </div>
          `).join('')}
        </div>
      </section>
    </section>
  `;
  mv.querySelectorAll('.home-play-pl').forEach(b => {
    b.addEventListener('click', () => {
      const pl = app.state.playlists.find(x => x.id === b.dataset.plId);
      if (pl && pl.trackIds[0]) playTrack(pl.trackIds[0], pl.trackIds);
    });
  });
  mv.querySelectorAll('.home-play-tr').forEach(b => {
    b.addEventListener('click', () => playTrack(b.dataset.trId, app.tracks.map(t => t.id)));
  });
}

function renderSearch(rawQuery) {
  const q = rawQuery.trim();
  const sin = document.getElementById('sp-search-input');
  sin.value = q;
  document.getElementById('sp-clear-btn').hidden = !q;

  const mv = document.getElementById('main-view');
  if (!q) {
    document.title = 'Search | Spotify';
    mv.innerHTML = `
      <section>
        <h2 style="font-size:24px;margin:0 0 18px;">Browse all</h2>
        <div class="sp-card-grid">
          ${app.categories.map(c => `
            <a data-testid="browse-card" href="/search/${encodeURIComponent(c.query)}" data-nav="true"
               style="display:block;height:140px;border-radius:8px;padding:16px;background:${esc(c.color)};font-size:20px;font-weight:700;">
              ${esc(c.title)}
            </a>
          `).join('')}
        </div>
      </section>
    `;
    return;
  }

  document.title = `Search for ${q} | Spotify`;
  api('/api/spotify/search', { method: 'POST', body: JSON.stringify({ query: q }) });

  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const matchingTracks = app.tracks.filter(t => {
    const hay = `${t.title} ${t.artist} ${t.album} ${t.genre}`.toLowerCase();
    return terms.some(w => hay.includes(w));
  });
  const phrase = q.toLowerCase();
  const closeness = t => {
    const title = t.title.toLowerCase();
    const hay = `${title} ${t.artist} ${t.album} ${t.genre}`.toLowerCase();
    return (title === phrase ? 200 : title.includes(phrase) ? 100 : 0) + terms.filter(w => hay.includes(w)).length;
  };
  matchingTracks.sort((a, b) => closeness(b) - closeness(a));
  const matchingPlaylists = app.state.playlists.filter(p => {
    const hay = `${p.name} ${p.description} ${p.owner}`.toLowerCase();
    return terms.some(w => hay.includes(w));
  });
  const topTrack = matchingTracks[0] || null;
  const noMatchesAtAll = matchingTracks.length === 0 && matchingPlaylists.length === 0;
  const tabs = [
    ['all', 'All'],
    ['songs', 'Songs'],
    ['playlists', 'Playlists'],
    ['artists', 'Artists'],
    ['albums', 'Albums'],
  ];

  const renderEmptyState = (label = 'results') => `
    <div data-testid="search-empty-state" role="status" style="padding:48px 16px;text-align:center;">
      <h2 style="font-size:22px;margin:0 0 8px;">No ${esc(label)} found for "${esc(q)}"</h2>
      <p style="color:#b3b3b3;margin:0;">Please make sure your words are spelled correctly, or use fewer or different keywords.</p>
    </div>
  `;

  mv.innerHTML = `
    <section>
      <div class="sp-chips" role="list" aria-label="Search filters">
        ${tabs.map(([id, label]) => `
          <button type="button" class="sp-chip" data-tab="${id}" aria-pressed="${app.searchTab === id ? 'true' : 'false'}">${label}</button>
        `).join('')}
      </div>

      ${noMatchesAtAll ? renderEmptyState('results') : ''}

      ${!noMatchesAtAll && app.searchTab === 'all' && topTrack ? `
        <div class="sp-search-top-grid">
          <div>
            <h2 style="font-size:22px;margin:0 0 12px;">Top result</h2>
            <div class="sp-top-result" data-testid="top-result-card">
              <img src="${esc(topTrack.cover)}" alt="" style="width:92px;height:92px;border-radius:6px;margin-bottom:14px;">
              <div style="font-size:28px;font-weight:700;margin-bottom:6px;">${esc(topTrack.title)}</div>
              <div style="font-size:14px;color:#b3b3b3;">Song • <strong style="color:#fff;">${esc(topTrack.artist)}</strong></div>
              <button type="button" class="sp-play-fab" id="top-result-play" data-testid="play-button"
                      style="position:absolute;right:20px;bottom:20px;" aria-label="Play ${esc(topTrack.title)}">▶</button>
            </div>
          </div>
          <div>
            <h2 style="font-size:22px;margin:0 0 12px;">Songs</h2>
            <div role="grid" id="search-songs-grid">
              ${matchingTracks.slice(0, 4).map((t, i) => renderTrackRow(t, i, true)).join('')}
            </div>
          </div>
        </div>
      ` : ''}

      ${!noMatchesAtAll && app.searchTab === 'songs' ? (
        matchingTracks.length > 0
          ? `<h2 style="font-size:22px;margin:0 0 12px;">Songs</h2>
            <div role="grid" id="search-songs-grid">
              ${matchingTracks.map((t, i) => renderTrackRow(t, i, false)).join('')}
            </div>`
          : renderEmptyState('songs')
      ) : ''}

      ${!noMatchesAtAll && (app.searchTab === 'all' || app.searchTab === 'playlists') ? (
        matchingPlaylists.length > 0
          ? `<section class="sp-shelf">
              <div class="sp-shelf-header"><h2>Playlists</h2></div>
              <div class="sp-card-grid">
                ${matchingPlaylists.map(pl => `
                  <div class="sp-card">
                    <div class="sp-card-cover-wrap">
                      <a href="/playlist/${esc(pl.id)}" data-nav="true"><img class="sp-card-cover" src="${esc(pl.cover)}" alt="${esc(pl.name)}"></a>
                      <button type="button" class="sp-play-fab search-play-pl" data-testid="play-button" data-pl-id="${esc(pl.id)}" aria-label="Play ${esc(pl.name)}">▶</button>
                    </div>
                    <a class="sp-card-title" href="/playlist/${esc(pl.id)}" data-nav="true">${esc(pl.name)}</a>
                    <div class="sp-card-sub">By ${esc(pl.owner)}</div>
                  </div>
                `).join('')}
              </div>
            </section>`
          : app.searchTab === 'playlists'
            ? renderEmptyState('playlists')
            : ''
      ) : ''}

      ${!noMatchesAtAll && (app.searchTab === 'artists' || app.searchTab === 'albums') ? (
        matchingTracks.length > 0
          ? `<div class="sp-card-grid">
              ${matchingTracks.map(t => `
                <div class="sp-card">
                  <img class="sp-card-cover" src="${esc(t.cover)}" alt="">
                  <div class="sp-card-title" style="margin-top:10px;">${esc(app.searchTab === 'artists' ? t.artist : t.album)}</div>
                  <div class="sp-card-sub">${app.searchTab === 'artists' ? 'Artist' : t.artist}</div>
                </div>
              `).join('')}
            </div>`
          : renderEmptyState(app.searchTab)
      ) : ''}
    </section>
  `;

  mv.querySelectorAll('.sp-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      app.searchTab = btn.dataset.tab;
      renderSearch(q);
    });
  });
  const topPlay = document.getElementById('top-result-play');
  if (topPlay && topTrack) topPlay.addEventListener('click', () => playTrack(topTrack.id, matchingTracks.map(t => t.id)));
  const grid = document.getElementById('search-songs-grid');
  if (grid) wireTrackRows(grid, matchingTracks.map(t => t.id));
  mv.querySelectorAll('.search-play-pl').forEach(b => {
    b.addEventListener('click', () => {
      const pl = app.state.playlists.find(x => x.id === b.dataset.plId);
      if (pl && pl.trackIds[0]) playTrack(pl.trackIds[0], pl.trackIds);
    });
  });
}

function renderPlaylistPage(playlistId) {
  const pl = app.state.playlists.find(p => p.id === playlistId);
  const mv = document.getElementById('main-view');
  if (!pl) {
    mv.innerHTML = `<h1>Playlist not found</h1>`;
    return;
  }
  document.title = `${pl.name} | Spotify Playlist`;
  const tracks = pl.trackIds.map(id => app.tracks.find(t => t.id === id)).filter(Boolean);
  mv.innerHTML = `
    <section data-testid="playlist-page">
      <div class="sp-entity-header" data-testid="entity-header">
        <img class="sp-entity-cover" src="${esc(pl.cover)}" alt="${esc(pl.name)}">
        <div>
          <div style="font-size:13px;font-weight:700;margin-bottom:6px;">${pl.ownedByUser ? 'Playlist' : 'Public Playlist'}</div>
          <span data-testid="entityTitle">
            ${pl.ownedByUser ? `<button id="edit-title-trigger" type="button" class="sp-entity-title-btn" aria-label="Edit details for ${esc(pl.name)}">${esc(pl.name)}</button>` : `<h1 class="sp-entity-title-btn">${esc(pl.name)}</h1>`}
          </span>
          ${pl.description ? `<p style="color:#b3b3b3;font-size:14px;margin:10px 0 8px;">${esc(pl.description)}</p>` : ''}
          <div style="font-size:14px;margin-top:8px;">
            <strong data-testid="creator-link">${esc(pl.owner)}</strong> • ${tracks.length} song${tracks.length === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      <div class="sp-action-bar" data-testid="action-bar-row">
        <button id="pl-play-btn" type="button" class="sp-play-fab" style="width:56px;height:56px;font-size:22px;"
                data-testid="play-button" aria-label="Play ${esc(pl.name)}">▶</button>
        ${pl.ownedByUser ? `<button id="pl-edit-btn" type="button" class="sp-chip" style="height:36px;">Edit details</button>` : `
          <button id="pl-save-lib-btn" type="button" class="sp-icon-btn sp-save-btn" data-testid="add-button"
                  role="checkbox" aria-checked="${pl.savedToLibrary ? 'true' : 'false'}"
                  aria-label="${pl.savedToLibrary ? 'Remove from Your Library' : 'Save to Your Library'}">${pl.savedToLibrary ? '✓' : '＋'}</button>
        `}
        <button id="pl-more-btn" type="button" class="sp-icon-btn" data-testid="more-button" aria-haspopup="menu" aria-label="More options for ${esc(pl.name)}">•••</button>
      </div>

      <div data-testid="playlist-tracklist" role="grid">
        <div class="sp-tracklist-head">
          <div>#</div><div>Title</div><div>Album</div><div style="text-align:right;">Duration</div><div></div>
        </div>
        ${tracks.length === 0 ? `<p style="color:#b3b3b3;padding:24px 12px;">Let's find something for your playlist — use the search bar above and choose ••• → Add to playlist.</p>` : ''}
        ${tracks.map((t, i) => renderTrackRow(t, i, false, pl)).join('')}
      </div>
    </section>
  `;

  document.getElementById('pl-play-btn').addEventListener('click', () => {
    if (tracks[0]) playTrack(tracks[0].id, tracks.map(t => t.id));
  });
  const editTrigger = document.getElementById('edit-title-trigger');
  if (editTrigger) editTrigger.addEventListener('click', () => openEditPlaylistModal(pl));
  const editBtn = document.getElementById('pl-edit-btn');
  if (editBtn) editBtn.addEventListener('click', () => openEditPlaylistModal(pl));

  async function toggleSaveLibrary() {
    if (!app.state.signedIn) {
      return openLoginGateModal('Save to Your Library', 'Log in to save playlists to Your Library.');
    }
    const res = await api('/api/spotify/playlists/toggle-save', {
      method: 'POST',
      body: JSON.stringify({ playlistId: pl.id }),
    });
    if (res.ok) {
      await refreshBootstrap();
      renderRoute();
      showToast(res.data.savedToLibrary ? 'Saved to Your Library.' : 'Removed from Your Library.');
    }
  }

  const saveLibBtn = document.getElementById('pl-save-lib-btn');
  if (saveLibBtn) saveLibBtn.addEventListener('click', toggleSaveLibrary);

  const moreBtn = document.getElementById('pl-more-btn');
  if (moreBtn) {
    moreBtn.addEventListener('click', e => {
      e.stopPropagation();
      closeMenus();
      const menu = document.getElementById('context-menu');
      const rect = e.currentTarget.getBoundingClientRect();
      menu.style.left = `${Math.max(12, Math.min(window.innerWidth - 230, rect.left))}px`;
      menu.style.top = `${Math.max(12, Math.min(window.innerHeight - 240, rect.bottom + 6))}px`;
      menu.innerHTML = `
        ${pl.ownedByUser
          ? `<button id="pl-ctx-edit" type="button" class="sp-menu-item" role="menuitem">Edit details</button>`
          : `<button id="pl-ctx-save" type="button" class="sp-menu-item" role="menuitem">${pl.savedToLibrary ? 'Remove from Your Library' : 'Save to Your Library'}</button>`}
        <button id="pl-ctx-queue" type="button" class="sp-menu-item" role="menuitem">Add to queue</button>
        <button id="pl-ctx-copy" type="button" class="sp-menu-item" role="menuitem">Copy link to playlist</button>
        <a class="sp-menu-item" role="menuitem" href="/stub/report">Report</a>
      `;
      menu.hidden = false;
      const ctxEdit = document.getElementById('pl-ctx-edit');
      if (ctxEdit) ctxEdit.addEventListener('click', () => { closeMenus(); openEditPlaylistModal(pl); });
      const ctxSave = document.getElementById('pl-ctx-save');
      if (ctxSave) ctxSave.addEventListener('click', () => { closeMenus(); toggleSaveLibrary(); });
      document.getElementById('pl-ctx-queue').addEventListener('click', async () => {
        closeMenus();
        if (!app.state.signedIn) {
          return openLoginGateModal('Add to queue', 'Log in to manage your playback queue.');
        }
        const merged = [...app.state.player.queue, ...tracks.map(t => t.id)];
        if (await updatePlayer({ queue: merged })) showToast(`Added ${pl.name} to queue.`);
      });
      document.getElementById('pl-ctx-copy').addEventListener('click', () => {
        closeMenus();
        const url = `${location.origin}/playlist/${encodeURIComponent(pl.id)}`;
        navigator.clipboard?.writeText(url).catch(() => {});
        showToast('Link copied to clipboard');
      });
    });
  }

  wireTrackRows(mv.querySelector('[data-testid="playlist-tracklist"]'), tracks.map(t => t.id), pl);
}

function renderLikedSongs() {
  const mv = document.getElementById('main-view');
  if (!app.state.signedIn) {
    openLoginGateModal('View your Liked Songs', 'Log in to access your Liked Songs.');
    return renderHome();
  }
  document.title = 'Liked Songs | Spotify';
  const tracks = app.state.likedTrackIds.map(id => app.tracks.find(t => t.id === id)).filter(Boolean);
  mv.innerHTML = `
    <section data-testid="playlist-page">
      <div class="sp-entity-header" data-testid="entity-header">
        <div class="sp-entity-cover sp-liked-thumb" style="font-size:64px;">♥</div>
        <div>
          <div style="font-size:13px;font-weight:700;margin-bottom:6px;">Playlist</div>
          <span data-testid="entityTitle"><h1 class="sp-entity-title-btn">Liked Songs</h1></span>
          <div style="font-size:14px;margin-top:8px;"><strong>${esc(app.state.user.displayName)}</strong> • ${tracks.length} song${tracks.length === 1 ? '' : 's'}</div>
        </div>
      </div>
      <div class="sp-action-bar" data-testid="action-bar-row">
        <button id="liked-play-btn" type="button" class="sp-play-fab" style="width:56px;height:56px;font-size:22px;"
                data-testid="play-button" aria-label="Play Liked Songs">▶</button>
      </div>
      <div data-testid="playlist-tracklist" role="grid">
        <div class="sp-tracklist-head"><div>#</div><div>Title</div><div>Album</div><div style="text-align:right;">Duration</div><div></div></div>
        ${tracks.map((t, i) => renderTrackRow(t, i, false, null)).join('')}
      </div>
    </section>
  `;
  document.getElementById('liked-play-btn').addEventListener('click', () => {
    if (tracks[0]) playTrack(tracks[0].id, tracks.map(t => t.id));
  });
  wireTrackRows(mv.querySelector('[data-testid="playlist-tracklist"]'), tracks.map(t => t.id), null);
}

async function togglePlayPause() {
  if (!app.state.signedIn) return openLoginGateModal();
  const next = !app.state.player.playing;
  if (await updatePlayer({ playing: next })) showPlayer();
}

function playQueue() {
  return app.state.player.queue.length ? app.state.player.queue : app.tracks.map(t => t.id);
}

async function finishTrack() {
  const { repeat, trackId } = app.state.player;
  if (repeat !== 'track' && (repeat === 'context' || trackId !== playQueue().at(-1))) return skipTrack(1);
  if (await updatePlayer({ positionSec: 0, playing: repeat === 'track' })) showPlayer();
}

async function skipTrack(delta) {
  if (!app.state.signedIn) return openLoginGateModal();
  const q = playQueue();
  const idx = Math.max(0, q.indexOf(app.state.player.trackId));
  const nextId = q[(idx + delta + q.length) % q.length];
  await playTrack(nextId, q, 0);
}

function renderFooter() {
  const slot = document.getElementById('sp-footer-slot');
  if (!app.state.signedIn) {
    slot.innerHTML = `
      <footer class="sp-signup-bar" data-testid="signup-bar">
        <div>
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;">Preview of Spotify</div>
          <div style="font-size:15px;">Sign up to get unlimited songs and podcasts with occasional ads.</div>
        </div>
        <a class="sp-btn-white" href="/login?continue=${encodeURIComponent(location.pathname + location.search)}">Log in</a>
      </footer>
    `;
    return;
  }

  const p = app.state.player;
  const track = app.tracks.find(t => t.id === p.trackId) || app.tracks[0];
  const liked = app.state.likedTrackIds.includes(track.id);
  const effVol = p.muted ? 0 : p.volume;

  slot.innerHTML = `
    <footer class="sp-npb" data-testid="now-playing-bar">
      <div class="sp-npb-left" data-testid="now-playing-widget">
        <img class="sp-npb-cover" src="${esc(track.cover)}" alt="">
        <div style="min-width:0;">
          <div data-testid="context-item-info-title" style="font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(track.title)}</div>
          <div data-testid="context-item-info-subtitles" style="font-size:12px;color:#b3b3b3;">${esc(track.artist)}</div>
        </div>
        <button id="npb-like-btn" type="button" class="sp-icon-btn sp-save-btn" data-testid="add-button"
                role="checkbox" aria-checked="${liked ? 'true' : 'false'}"
                aria-label="${liked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}">${liked ? '✓' : '＋'}</button>
      </div>

      <div class="sp-npb-center" data-testid="player-controls">
        <div class="sp-npb-buttons">
          <button id="npb-shuffle" type="button" class="sp-ctrl-btn" data-testid="control-button-shuffle"
                  role="switch" aria-checked="${p.shuffle ? 'true' : 'false'}"
                  aria-label="${p.shuffle ? 'Disable shuffle' : 'Enable shuffle'}">🔀</button>
          <button id="npb-prev" type="button" class="sp-ctrl-btn" data-testid="control-button-skip-back" aria-label="Previous">⏮</button>
          <button id="npb-playpause" type="button" class="sp-playpause-btn" data-testid="control-button-playpause"
                  aria-label="${p.playing ? 'Pause' : 'Play'}">${p.playing ? '⏸' : '▶'}</button>
          <button id="npb-next" type="button" class="sp-ctrl-btn" data-testid="control-button-skip-forward" aria-label="Next">⏭</button>
          <button id="npb-repeat" type="button" class="sp-ctrl-btn" data-testid="control-button-repeat"
                  role="checkbox" aria-checked="${p.repeat === 'off' ? 'false' : p.repeat === 'track' ? 'mixed' : 'true'}"
                  aria-label="${p.repeat === 'off' ? 'Enable repeat' : 'Disable repeat'}">🔁</button>
        </div>
        <div class="sp-progress-row">
          <div id="npb-pos" data-testid="playback-position">${fmtTime(p.positionSec)}</div>
          <div data-testid="playback-progressbar" style="flex:1;display:flex;align-items:center;">
            <input id="npb-progress-range" data-testid="progress-bar" class="sp-range" type="range"
                   aria-label="Change progress" min="0" max="${track.durationSec}" value="${p.positionSec}">
          </div>
          <div data-testid="playback-duration">${esc(track.duration)}</div>
        </div>
      </div>

      <div class="sp-npb-right">
        <div class="sp-vol-wrap" data-testid="volume-bar">
          <button id="npb-mute" type="button" class="sp-ctrl-btn" data-testid="volume-bar-toggle-mute-button"
                  aria-label="${p.muted || p.volume === 0 ? 'Unmute' : 'Mute'}">${p.muted || p.volume === 0 ? '🔇' : '🔊'}</button>
          <button id="npb-vol-down" type="button" class="sp-ctrl-btn" aria-label="Volume down">−</button>
          <input id="npb-vol-range" class="sp-range" style="width:90px;" type="range"
                 aria-label="Change volume" min="0" max="100" value="${effVol}">
          <button id="npb-vol-up" type="button" class="sp-ctrl-btn" aria-label="Volume up">+</button>
        </div>
      </div>
    </footer>
  `;

  document.getElementById('npb-like-btn').addEventListener('click', () => toggleLikeTrack(track.id));
  document.getElementById('npb-playpause').addEventListener('click', togglePlayPause);
  document.getElementById('npb-prev').addEventListener('click', () => skipTrack(-1));
  document.getElementById('npb-next').addEventListener('click', () => skipTrack(1));
  document.getElementById('npb-shuffle').addEventListener('click', async () => {
    if (await updatePlayer({ shuffle: !app.state.player.shuffle })) renderFooter();
  });
  document.getElementById('npb-repeat').addEventListener('click', async () => {
    const order = ['off', 'context', 'track'];
    const next = order[(order.indexOf(app.state.player.repeat) + 1) % order.length];
    if (await updatePlayer({ repeat: next })) renderFooter();
  });
  document.getElementById('npb-progress-range').addEventListener('input', async e => {
    const pos = Number(e.target.value);
    app.state.player.positionSec = pos;
    document.getElementById('npb-pos').textContent = fmtTime(pos);
    await api('/api/spotify/player', { method: 'POST', body: JSON.stringify({ positionSec: pos }) });
  });
  document.getElementById('npb-mute').addEventListener('click', async () => {
    const { muted, volume } = app.state.player;
    if (await updatePlayer(volume === 0 ? { muted: false, volume: app.lastVolume } : { muted: !muted })) renderFooter();
  });
  async function setVol(v) {
    const next = Math.max(0, Math.min(100, Math.round(v)));
    if (app.state.player.volume > 0) app.lastVolume = app.state.player.volume;
    if (await updatePlayer({ volume: next, muted: next === 0 })) renderFooter();
  }
  document.getElementById('npb-vol-range').addEventListener('input', e => setVol(Number(e.target.value)));
  document.getElementById('npb-vol-down').addEventListener('click', () => setVol(app.state.player.volume - 10));
  document.getElementById('npb-vol-up').addEventListener('click', () => setVol(app.state.player.volume + 10));
}

function renderRoute() {
  const path = location.pathname;
  document.getElementById('home-btn').setAttribute('aria-current', path === '/' ? 'page' : 'false');
  renderSidebar();
  if (!app.state.signedIn) {
    renderNavRight();
    renderFooter();
  }
  if (path === '/search') return renderSearch('');
  if (path.startsWith('/search/')) return renderSearch(decodeURIComponent(path.slice('/search/'.length)));
  if (path.startsWith('/playlist/')) return renderPlaylistPage(path.slice('/playlist/'.length));
  if (path === '/collection/tracks') return renderLikedSongs();
  return renderHome();
}

function wireGlobal() {
  document.getElementById('home-btn').addEventListener('click', () => navigate('/'));
  document.getElementById('sp-browse-btn').addEventListener('click', () => navigate('/search'));

  const sin = document.getElementById('sp-search-input');
  const clearBtn = document.getElementById('sp-clear-btn');
  sin.addEventListener('input', () => {
    clearBtn.hidden = !sin.value.trim();
  });
  clearBtn.addEventListener('click', () => {
    sin.value = '';
    clearBtn.hidden = true;
    navigate('/search');
    sin.focus();
  });
  document.getElementById('sp-search-form').addEventListener('submit', e => {
    e.preventDefault();
    const q = sin.value.trim();
    app.searchTab = 'all';
    navigate(q ? `/search/${encodeURIComponent(q)}` : '/search');
  });

  document.getElementById('lib-create-btn').addEventListener('click', async () => {
    if (!app.state.signedIn) {
      return openLoginGateModal('Create a playlist', 'Log in to create and share playlists.');
    }
    const res = await api('/api/spotify/playlists/create', { method: 'POST', body: JSON.stringify({}) });
    if (res.ok) {
      await refreshBootstrap();
      navigate(`/playlist/${res.data.playlist.id}`);
      showToast(`Created ${res.data.playlist.name}`);
    }
  });

  document.addEventListener('click', e => {
    const a = e.target.closest('a[data-nav="true"]');
    if (a && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      navigate(a.getAttribute('href'));
      return;
    }
    if (e.target.id === 'sp-modal-backdrop') closeModal();
    if (!e.target.closest('.sp-menu') && !e.target.closest('[data-testid="more-button"]') && !e.target.closest('[data-testid="user-widget-link"]')) {
      closeMenus();
    }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeMenus();
      closeModal();
    }
  });

  window.addEventListener('popstate', renderRoute);

  setInterval(() => {
    if (!app.state?.signedIn || !app.state.player.playing) return;
    const t = app.tracks.find(x => x.id === app.state.player.trackId) || app.tracks[0];
    app.state.player.positionSec = Math.min(app.state.player.positionSec + 1, t.durationSec);
    const posEl = document.getElementById('npb-pos');
    const rangeEl = document.getElementById('npb-progress-range');
    if (posEl) posEl.textContent = fmtTime(app.state.player.positionSec);
    if (rangeEl) rangeEl.value = String(app.state.player.positionSec);
    if (app.state.player.positionSec === t.durationSec) {
      app.state.player.playing = false;
      finishTrack();
    }
  }, 1000);
}

(async function init() {
  await refreshBootstrap();
  wireGlobal();
  renderRoute();
})();
