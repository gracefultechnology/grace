
import {
  SVG_CLOSE,
  SVG_COMMENT,
  SVG_INSTAGRAM,
  SVG_LIKE,
  SVG_MORE_OPTIONS,
  SVG_POSTS,
  SVG_REELS,
  SVG_SAVE,
  SVG_SHARE,
  SVG_TAGGED,
  SVG_VERIFIED,
} from './icons.js';

const SVG_UNLIKE = `<svg aria-label="Unlike" fill="rgb(255, 48, 64)" height="24" role="img" viewBox="0 0 48 48" width="24"><title>Unlike</title><path d="M34.6 3.1c-4.5 0-7.9 1.8-10.6 5.6-2.7-3.7-6.1-5.5-10.6-5.5C6 3.1 0 9.6 0 17.6c0 7.3 5.4 12 10.6 16.5.6.5 1.3 1.1 1.9 1.7l2.3 2c4.4 3.9 6.6 5.9 7.6 6.5.5.3 1.1.5 1.6.5s1.1-.2 1.6-.5c1-.6 2.8-2.2 7.8-6.8l2-1.8c.7-.6 1.3-1.2 2-1.7C42.7 29.6 48 25 48 17.6c0-8-6-14.5-13.4-14.5z"></path></svg>`;

const SVG_SHARE_POST = SVG_SHARE.replaceAll('aria-label="Share"', 'aria-label="Share Post"').replaceAll(
  '<title>Share</title>',
  '<title>Share Post</title>',
);

const SVG_REMOVE_SAVE = `<svg aria-label="Remove" fill="currentColor" height="24" role="img" viewBox="0 0 24 24" width="24"><title>Remove</title><path d="M20 22a.999.999 0 0 1-.687-.273L12 14.815l-7.313 6.912A1 1 0 0 1 3 21V3a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1Z"></path></svg>`;

const SVG_IG_CAMERA = `<svg aria-label="Instagram" fill="currentColor" height="24" role="img" viewBox="0 0 24 24" width="24"><title>Instagram</title><rect x="2" y="2" width="20" height="20" rx="5" ry="5" fill="none" stroke="currentColor" stroke-width="2"></rect><circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="2"></circle><circle cx="17.5" cy="6.5" r="1.2" fill="currentColor"></circle></svg>`;

const SVG_HOME = `<svg aria-label="Home" fill="currentColor" height="24" role="img" viewBox="0 0 24 24" width="24"><title>Home</title><path d="M9.005 16.545a2.997 2.997 0 0 1 2.997-2.997A2.997 2.997 0 0 1 15 16.545V22h7V11.543L12 2 2 11.543V22h7.005Z" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2"></path></svg>`;

const SVG_SEARCH = `<svg aria-label="Search" fill="currentColor" height="24" role="img" viewBox="0 0 24 24" width="24"><title>Search</title><path d="M19 10.5A8.5 8.5 0 1 1 10.5 2a8.5 8.5 0 0 1 8.5 8.5Z" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"></path><line fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" x1="16.511" x2="22" y1="16.511" y2="22"></line></svg>`;

const SVG_EXPLORE = `<svg aria-label="Explore" fill="currentColor" height="24" role="img" viewBox="0 0 24 24" width="24"><title>Explore</title><polygon fill="none" points="13.941 13.953 7.581 16.424 10.06 10.056 16.42 7.585 13.941 13.953" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"></polygon><circle cx="12.001" cy="12.005" fill="none" r="10.5" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"></circle></svg>`;

const SVG_SETTINGS = `<svg aria-label="Settings" fill="currentColor" height="24" role="img" viewBox="0 0 24 24" width="24"><title>Settings</title><line fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" x1="3" x2="21" y1="4" y2="4"></line><line fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" x1="3" x2="21" y1="12" y2="12"></line><line fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" x1="3" x2="21" y1="20" y2="20"></line></svg>`;

const app = {
  state: null,
  route: { view: 'home', handle: null, postId: null },
  searchOpen: false,
  searchQuery: '',
  searchResults: null,
  moreOpen: false,
  postMenuId: null,
  sharePostId: null,
  shareMode: 'share',
  shareRecipients: new Set(),
  shareMessage: '',
  commentDrafts: {},
  loginError: '',
  toast: '',
  toastTimer: null,
};

function esc(v) {
  return String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function fmtNum(n) {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return n.toLocaleString('en-US');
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
    document.querySelector('.ig-toast')?.remove();
  }, 3500);
}

function parseRoute() {
  const p = window.location.pathname;
  if (p === '/accounts/login' || p === '/accounts/login/') return { view: 'login', handle: null, postId: null };
  if (p === '/explore' || p === '/explore/') return { view: 'explore', handle: null, postId: null };
  const postMatch = p.match(/^\/p\/([^/]+)\/?$/);
  if (postMatch) return { view: 'post', handle: null, postId: decodeURIComponent(postMatch[1]) };
  const handleMatch = p.match(/^\/([a-zA-Z0-9._]+)(?:\/(reels|tagged|saved))?\/?$/);
  if (handleMatch && handleMatch[1] !== 'stub') {
    return { view: 'profile', handle: handleMatch[1], tab: handleMatch[2] || 'posts', postId: null };
  }
  return { view: 'home', handle: null, postId: null };
}

function navigate(path, push = true, search = false) {
  const previous = app.route;
  if (push) window.history.pushState({ search, fromProfile: previous.view === 'profile' && path.startsWith('/p/') }, '', path);
  app.route = parseRoute();
  app.searchOpen = app.route.view === 'explore' && window.history.state?.search !== false;
  app.moreOpen = false;
  app.sharePostId = null;
  app.postMenuId = null;
  render();
  if (!push && previous.view === 'post' && app.route.view === 'profile') {
    document.querySelector(`.ig-grid-tile[href="/p/${CSS.escape(previous.postId)}/"]`)?.focus();
  }
}

async function refreshState() {
  app.state = await api('/api/instagram/state');
  app.route = parseRoute();
  app.searchOpen = app.route.view === 'explore' && window.history.state?.search !== false;
  if (!app.state.signedIn) {
    if (app.route.view !== 'login') {
      window.history.replaceState({}, '', '/accounts/login/');
      app.route = { view: 'login', handle: null, postId: null };
    }
  } else if (app.route.view === 'login') {
    window.history.replaceState({}, '', '/');
    app.route = { view: 'home', handle: null, postId: null };
  }
  render();
}

function renderLogin() {
  document.title = 'Login • Instagram';
  return `
    <div class="ig-login-page">
      <main class="ig-login-main">
        <div class="ig-login-stack">
          <div class="ig-login-card">
            <div class="ig-login-wordmark">${SVG_INSTAGRAM}</div>
            <form id="login_form" method="POST" novalidate>
              <div class="ig-login-field">
                <label for="ig-username">Phone number, username, or email</label>
                <input
                  id="ig-username"
                  name="username"
                  type="text"
                  autocomplete="username"
                  aria-label="Phone number, username, or email"
                  placeholder="Phone number, username, or email"
                  required
                >
              </div>
              <div class="ig-login-field">
                <label for="ig-password">Password</label>
                <input
                  id="ig-password"
                  name="password"
                  type="password"
                  autocomplete="current-password"
                  aria-label="Password"
                  placeholder="Password"
                  required
                >
              </div>
              <button class="ig-login-submit" type="submit" aria-label="Log in" disabled>Log in</button>
              ${app.loginError ? `<div class="ig-login-alert" role="alert">${esc(app.loginError)}</div>` : ''}
              <div class="ig-login-divider">OR</div>
              <a class="ig-login-forgot" href="/stub/forgot-password">Forgot password?</a>
            </form>
          </div>
          <div class="ig-signup-card">
            Don't have an account? <a href="/stub/signup">Sign up</a>
          </div>
        </div>
      </main>
      <footer class="ig-login-footer" role="contentinfo">
        <a href="/stub/meta-verified">Meta Verified</a>
        <a href="/stub/threads">Threads</a>
        <a href="/stub/help">Help</a>
        <span>© 2026 Instagram from Meta</span>
      </footer>
    </div>
  `;
}

function renderSidebar() {
  const me = app.state.currentUser;
  const view = app.route.view;
  return `
    <nav class="ig-sidebar ${app.searchOpen ? 'narrow' : ''}" aria-label="Primary navigation">
      <div>
        <a class="ig-sidebar-brand" href="/" data-nav="/" aria-label="Instagram">
          ${SVG_IG_CAMERA}${SVG_INSTAGRAM}
        </a>
        <div class="ig-nav-list">
          <a class="ig-nav-item ${view === 'home' && !app.searchOpen ? 'active' : ''}" href="/" data-nav="/" aria-label="Home" ${view === 'home' ? 'aria-current="page"' : ''}>
            ${SVG_HOME}<span class="ig-nav-label">Home</span>
          </a>
          <a class="ig-nav-item ${app.searchOpen ? 'active' : ''}" href="/explore/" aria-label="Search" aria-expanded="${app.searchOpen}" data-action="toggle-search">
            ${SVG_SEARCH}<span class="ig-nav-label">Search</span>
          </a>
          <a class="ig-nav-item" href="/explore/" data-nav="/explore/" aria-label="Explore" ${view === 'explore' && !app.searchOpen ? 'aria-current="page"' : ''}>
            ${SVG_EXPLORE}<span class="ig-nav-label">Explore</span>
          </a>
          <a class="ig-nav-item" href="/stub/reels" aria-label="Reels">
            ${SVG_REELS}<span class="ig-nav-label">Reels</span>
          </a>
          <a class="ig-nav-item ${view === 'profile' && app.route.handle === me.handle ? 'active' : ''}" href="/${esc(me.handle)}/" data-nav="/${esc(me.handle)}/" aria-label="Profile">
            <img class="ig-nav-avatar" src="${esc(me.avatar)}" alt="${esc(me.handle)}"><span class="ig-nav-label">Profile</span>
          </a>
        </div>
      </div>

      <div>
        <a class="ig-nav-item" href="/stub/threads" aria-label="Threads">
          <span aria-hidden="true" style="width:24px;text-align:center;font-weight:700;">@</span><span class="ig-nav-label">Threads</span>
        </a>
        <div
          class="ig-nav-item"
          role="button"
          tabindex="0"
          aria-label="Settings"
          aria-haspopup="menu"
          aria-expanded="${app.moreOpen ? 'true' : 'false'}"
          data-action="toggle-more"
        >
          ${SVG_SETTINGS}<span class="ig-nav-label">More</span>
        </div>
      </div>
    </nav>
    ${
      app.moreOpen
        ? `<div class="ig-more-menu" role="menu" aria-label="More options">
            <a class="ig-more-item" role="menuitem" href="/stub/meta-verified">Meta Verified</a>
            <a class="ig-more-item" role="menuitem" href="/stub/help">Help</a>
            <div class="ig-more-divider"></div>
            <button class="ig-more-item" type="button" role="menuitem" data-action="logout">Log out</button>
          </div>`
        : ''
    }
  `;
}

function renderSearchDrawer() {
  if (!app.searchOpen) return '';
  const q = app.searchQuery;
  const results = app.searchResults;
  const accounts = q
    ? results?.accounts || []
    : app.state.profiles.filter((p) => (app.state.recentSearches || []).includes(p.handle));
  const posts = q ? results?.posts || [] : [];

  return `
    <aside class="ig-search-drawer" role="region" aria-label="Search">
      <div class="ig-search-drawer-head">
        <h2>Search</h2>
        <div class="ig-search-input-wrap">
          <input
            id="ig-search-input"
            class="ig-search-input"
            type="text"
            aria-label="Search input"
            placeholder="Search"
            value="${esc(q)}"
          >
          ${
            q
              ? `<div class="ig-search-clear" role="button" tabindex="0" aria-label="Clear the search box" data-action="clear-search">&times;</div>`
              : ''
          }
        </div>
      </div>
      <div class="ig-search-results">
        <div class="ig-search-section-title">${q ? 'Accounts' : 'Recent'}</div>
        ${
          accounts.length > 0
            ? accounts
                .map(
                  (p) => `<a class="ig-search-row" href="/${esc(p.handle)}/" data-nav="/${esc(p.handle)}/" data-recent="${esc(p.handle)}"
                    aria-label="${esc(p.handle)} ${p.verified ? 'Verified ' : ''}${esc(p.fullName)}">
                    <img src="${esc(p.avatar)}" alt="">
                    <div>
                      <div style="font-weight:600;display:flex;align-items:center;gap:4px;">
                        <span>${esc(p.handle)}</span>${p.verified ? SVG_VERIFIED : ''}
                      </div>
                      <div style="font-size:13px;color:var(--ig-secondary-text);">${esc(p.fullName)} · ${fmtNum(p.followers)} followers</div>
                    </div>
                  </a>`,
                )
                .join('')
            : `<div style="padding:12px 20px;color:var(--ig-secondary-text);">No results found.</div>`
        }
        ${
          posts.length > 0
            ? `<div class="ig-search-section-title" style="margin-top:10px;">Posts</div>
              ${posts
                .map(
                  (post) => `<a class="ig-search-row" href="/p/${esc(post.id)}/" data-nav="/p/${esc(post.id)}/">
                    <img src="${esc(post.imageUrl)}" alt="${esc(post.imageAlt)}" style="border-radius:6px;">
                    <div style="min-width:0;">
                      <div style="font-weight:600;">${esc(post.authorHandle)}</div>
                      <div style="font-size:13px;color:var(--ig-secondary-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(post.caption)}</div>
                    </div>
                  </a>`,
                )
                .join('')}`
            : ''
        }
      </div>
    </aside>
  `;
}

function localDialog(id, title, content) {
  return `<dialog class="ig-dialog ig-local-dialog" id="${id}" aria-label="${title}">
    <div class="ig-dialog-head"><h2>${title}</h2></div>
    <form method="dialog">
      <div class="ig-dialog-body">${content}</div>
      <button class="ig-more-item" type="submit">Cancel</button>
    </form>
  </dialog>`;
}

function renderArticle(post) {
  const draft = app.commentDrafts[post.id] || '';
  const hasDraft = draft.trim().length > 0;
  return `
    <article class="ig-post" data-post-id="${esc(post.id)}">
      <header class="ig-post-header">
        <div class="ig-post-header-left">
          <a class="ig-post-avatar" href="/${esc(post.authorHandle)}/" data-nav="/${esc(post.authorHandle)}/">
            <img src="${esc(post.authorAvatar)}" alt="${esc(post.authorHandle)}'s profile picture">
          </a>
          <div>
            <div class="ig-handle-row">
              <a href="/${esc(post.authorHandle)}/" data-nav="/${esc(post.authorHandle)}/">${esc(post.authorHandle)}</a>
              ${post.verified ? SVG_VERIFIED : ''}
              <span>•</span>
              <time title="${esc(post.timeTitle)}">${esc(post.timeAgo)}</time>
            </div>
            ${post.location ? `<div class="ig-post-location">${esc(post.location)}</div>` : ''}
          </div>
        </div>
        <button class="ig-icon-btn" type="button" aria-label="More options" aria-haspopup="dialog"
          data-action="open-post-menu" data-post-id="${esc(post.id)}">
          ${SVG_MORE_OPTIONS}
        </button>
      </header>

      <div class="ig-media-frame">
        <img src="${esc(post.imageUrl)}" alt="${esc(post.imageAlt)}">
      </div>

      <div class="ig-action-bar">
        <div class="ig-action-left">
          <div class="ig-icon-btn ${post.liked ? 'liked' : ''}" role="button" tabindex="0" aria-label="${post.liked ? 'Unlike' : 'Like'}" data-action="like" data-post-id="${esc(post.id)}">
            ${post.liked ? SVG_UNLIKE : SVG_LIKE}
          </div>
          <div class="ig-icon-btn" role="button" tabindex="0" aria-label="Comment" data-action="focus-comment" data-post-id="${esc(post.id)}">
            ${SVG_COMMENT}
          </div>
          <div class="ig-icon-btn" role="button" tabindex="0" aria-label="Share Post" data-action="open-share" data-post-id="${esc(post.id)}">
            ${SVG_SHARE_POST}
          </div>
        </div>
        <div class="ig-icon-btn" role="button" tabindex="0" aria-label="${post.saved ? 'Remove' : 'Save'}" data-action="save" data-post-id="${esc(post.id)}">
          ${post.saved ? SVG_REMOVE_SAVE : SVG_SAVE}
        </div>
      </div>

      <div class="ig-likes-line" data-like-count="${esc(post.id)}">${fmtNum(post.likes)} likes</div>
      ${post.reposted ? '<div class="ig-reposted-pill">You reposted this.</div>' : ''}
      <div class="ig-caption">
        <a href="/${esc(post.authorHandle)}/" data-nav="/${esc(post.authorHandle)}/"><strong>${esc(post.authorHandle)}</strong></a>
        <span> ${esc(post.caption)}</span>
        ${(post.tagged || []).map((handle) =>
          `<a href="/${esc(handle)}/" data-nav="/${esc(handle)}/">@${esc(handle)}</a>`).join(' ')}
      </div>

      ${
        post.comments.length > 0
          ? `<div class="ig-comments-list">
              ${post.comments
                .map(
                  (c) => `<div class="ig-comment-row">
                    <strong>${esc(c.handle)}</strong> <span>${esc(c.text)}</span>
                  </div>`,
                )
                .join('')}
            </div>`
          : ''
      }

      <form class="ig-comment-form" data-comment-form="${esc(post.id)}">
        <textarea
          class="ig-comment-textarea"
          aria-label="Add a comment…"
          placeholder="Add a comment…"
          rows="1"
          data-comment-input="${esc(post.id)}"
        >${esc(draft)}</textarea>
        <button
          class="ig-comment-post-btn"
          type="submit"
          aria-label="Post"
          ${hasDraft ? '' : 'disabled'}
        >Post</button>
      </form>
    </article>
  `;
}

function renderHomeFeed() {
  document.title = 'Instagram';
  const me = app.state.currentUser;
  const suggestions = app.state.profiles.filter((p) => !p.isSelf);
  return `
    <div class="ig-feed-layout">
      <div class="ig-feed-col">
        ${app.state.posts.map(renderArticle).join('')}
      </div>
      <aside class="ig-right-rail" aria-label="Suggested accounts">
        <div class="ig-right-user">
          <a class="ig-right-user-left" href="/${esc(me.handle)}/" data-nav="/${esc(me.handle)}/">
            <img src="${esc(me.avatar)}" alt="${esc(me.handle)}">
            <div>
              <div style="font-weight:600;">${esc(me.handle)}</div>
              <div style="color:var(--ig-secondary-text);">${esc(me.fullName)}</div>
            </div>
          </a>
        </div>
        <div class="ig-suggested-head">Suggested for you</div>
        ${suggestions
          .map(
            (p) => `<div class="ig-suggested-row">
              <a class="ig-suggested-row-left" href="/${esc(p.handle)}/" data-nav="/${esc(p.handle)}/">
                <img src="${esc(p.avatar)}" alt="${esc(p.handle)}">
                <div>
                  <div style="font-weight:600;display:flex;align-items:center;gap:4px;">
                    <span>${esc(p.handle)}</span>${p.verified ? SVG_VERIFIED : ''}
                  </div>
                  <div style="font-size:12px;color:var(--ig-secondary-text);">${esc(p.fullName)}</div>
                </div>
              </a>
              <button class="ig-text-btn" type="button" data-action="toggle-follow" data-handle="${esc(p.handle)}">
                ${p.isFollowed ? 'Following' : 'Follow'}
              </button>
            </div>`,
          )
          .join('')}
      </aside>
    </div>
  `;
}

function renderNotFound(heading = "Sorry, this page isn't available.") {
  document.title = 'Page not found • Instagram';
  return `
    <div class="ig-profile-wrap" data-testid="not-found-page" style="text-align:center;padding:48px 16px;">
      <h2 style="margin:0 0 12px;font-size:22px;">${esc(heading)}</h2>
      <p style="margin:0 0 20px;color:var(--ig-secondary-text);">The link you followed may be broken, or the page may have been removed.</p>
      <a class="ig-text-btn" href="/" data-nav="/">Go back to Instagram</a>
    </div>
  `;
}

function bindReel() {
  const video = document.getElementById('ig-reel');
  if (!video) return;
  const toggle = video.nextElementSibling;
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  const earth = ctx.createRadialGradient(180, 730, 160, 180, 730, 416);
  for (const [offset, color] of [[0, '#041c41'], [.76, '#1154aa'], [.9, '#5ed6ff'], [.92, '#d8fff9'], [.94, '#449efe'], [1, '#050e28']])
    earth.addColorStop(offset, color);
  let frame;
  function draw() {
    ctx.fillStyle = earth;
    ctx.fillRect(0, 0, 360, 540);
    ctx.fillStyle = '#f5fbff';
    for (let i = 1; i <= 84; i++) ctx.fillRect((i * 173) % 360, (i * i * 17) % 300, i % 3 || 1, 1);
    const angle = Math.sin(video.currentTime * .55) * .27;
    ctx.save();
    ctx.translate(180, 730);
    ctx.rotate(angle);
    ctx.translate(0, -505);
    ctx.fillRect(-54, -2, 108, 4);
    ctx.fillRect(-12, -18, 24, 36);
    ctx.fillStyle = '#deac59';
    ctx.fillRect(-10, -11, 20, 20);
    ctx.fillStyle = '#63a1fc';
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) ctx.fillRect(side * (22 + i * 10) - 4, -13, 8, 26);
    }
    ctx.restore();
    if (!video.paused && video.isConnected) frame = requestAnimationFrame(draw);
  }
  video.srcObject = canvas.captureStream(24);
  draw();
  video.poster = canvas.toDataURL();
  toggle.onclick = () => video.paused ? video.play() : video.pause();
  video.onplay = () => {
    toggle.textContent = 'Pause';
    draw();
  };
  video.onpause = () => {
    cancelAnimationFrame(frame);
    toggle.textContent = 'Play';
  };
  return () => {
    cancelAnimationFrame(frame);
    video.srcObject.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
  };
}

let releaseReel;

function renderProfile(handle) {
  const profile = app.state.profiles.find((p) => p.handle === handle);
  if (!profile) return renderNotFound("Sorry, this page isn't available.");
  const userPosts = app.state.posts.filter((p) => p.authorHandle === profile.handle);
  const sections = profile.isSelf
    ? [['Posts', SVG_POSTS], ['Saved', SVG_SAVE]]
    : [['Posts', SVG_POSTS], ['Reels', SVG_REELS], ['Tagged', SVG_TAGGED]];
  const tab = app.route.tab || 'posts';
  const visiblePosts = tab === 'posts' ? userPosts : app.state.posts.filter((p) =>
    tab === 'saved' ? profile.isSelf && p.saved : tab === 'tagged' && (p.tagged?.includes(handle) || p.taggedHandles?.includes(handle)));
  const empty = { posts: 'No posts yet.', reels: 'No reels yet.', tagged: 'No tagged photos yet.', saved: 'No saved posts yet.' };
  document.title = `${profile.fullName} (@${profile.handle}) • Instagram`;

  return `
    <div class="ig-profile-wrap">
      <header class="ig-profile-header">
        <img class="ig-profile-avatar" src="${esc(profile.avatar)}" alt="${esc(profile.handle)}'s profile picture">
        <div>
          <div class="ig-profile-top-row">
            <h2>${esc(profile.handle)}</h2>
            ${profile.verified ? SVG_VERIFIED : ''}
            ${
              profile.isSelf
                ? `<a class="ig-follow-btn following" href="/stub/help">Edit profile</a>`
                : `<button class="ig-follow-btn ${profile.isFollowed ? 'following' : ''}" type="button" data-action="toggle-follow" data-handle="${esc(profile.handle)}" aria-pressed="${profile.isFollowed}">
                    ${profile.isFollowed ? 'Following' : 'Follow'}
                  </button>
                  <button type="button" class="ig-follow-btn following" data-action="open-dialog" aria-controls="ig-message" aria-haspopup="dialog">Message</button>
                  ${localDialog('ig-message', 'Message', `
                    <p>Draft to @${esc(profile.handle)}. Nothing will be sent.</p>
                    <textarea autofocus aria-label="Message" class="ig-dialog-input" rows="3" placeholder="Message…"></textarea>`)}`
            }
          </div>
          <div class="ig-profile-stats">
            <span><strong>${userPosts.length}</strong> ${userPosts.length === 1 ? 'post' : 'posts'}</span>
            <span><strong>${fmtNum(profile.followers)}</strong> followers</span>
            <span><strong>${profile.following}</strong> following</span>
          </div>
          <div style="font-weight:600;margin-bottom:4px;">${esc(profile.fullName)}</div>
          <div>${esc(profile.bio)}</div>
        </div>
      </header>

      <nav class="ig-profile-tabs" aria-label="Profile sections">
        ${sections.map(([label, icon]) => {
          const slug = label.toLowerCase();
          const href = `/${esc(profile.handle)}/${slug === 'posts' ? '' : slug + '/'}`;
          return `<a class="ig-profile-tab" href="${href}" data-nav="${href}" data-tab="${slug}" aria-label="${label}"
            aria-selected="${tab === slug ? 'true' : 'false'}" ${tab === slug ? 'aria-current="page"' : ''}>${icon}<span>${label}</span></a>`;
        }).join('')}
      </nav>

      ${
        tab === 'reels' && profile.reel
          ? `<figure class="ig-reel">
              <video id="ig-reel" aria-label="${esc(profile.reel)}" muted playsinline></video>
              <button type="button" class="ig-follow-btn following" aria-controls="ig-reel">Play</button>
              <figcaption>${esc(profile.reel)}</figcaption>
            </figure>`
          : visiblePosts.length > 0
          ? `<div class="ig-grid-3" data-testid="profile-posts-grid">
              ${visiblePosts
                .map(
                  (post) => `<a class="ig-grid-tile" href="/p/${esc(post.id)}/" data-nav="/p/${esc(post.id)}/">
                    <img src="${esc(post.imageUrl)}" alt="${esc(post.imageAlt)}">
                  </a>`,
                )
                .join('')}
            </div>`
          : `<p data-testid="profile-empty-state" style="text-align:center;color:var(--ig-secondary-text);padding:32px 0;">${empty[tab]}</p>`
      }
    </div>
  `;
}

function renderExplore() {
  document.title = 'Explore • Instagram';
  return `
    <div class="ig-profile-wrap">
      <h2 style="margin:0 0 18px;font-size:20px;">Explore</h2>
      <div class="ig-grid-3">
        ${app.state.posts
          .map(
            (post) => `<a class="ig-grid-tile" href="/p/${esc(post.id)}/" data-nav="/p/${esc(post.id)}/">
              <img src="${esc(post.imageUrl)}" alt="${esc(post.imageAlt)}">
            </a>`,
          )
          .join('')}
      </div>
    </div>
  `;
}

function renderSinglePost(postId) {
  const post = app.state.posts.find((p) => p.id === postId || p.shortcode === postId);
  if (!post) {
    return renderNotFound("Sorry, this post isn't available.");
  }
  document.title = `${post.authorHandle} on Instagram`;
  return `<div class="ig-feed-col">${renderArticle(post)}</div>`;
}

function renderPostOptionsDialog() {
  if (!app.postMenuId) return '';
  const post = app.state.posts.find((p) => p.id === app.postMenuId);
  if (!post) return '';
  return `
    <div class="ig-dialog-backdrop" data-action="close-post-menu-backdrop">
      <div class="ig-dialog" role="dialog" aria-modal="true" aria-label="More options" data-testid="post-options-menu" style="max-width:360px;">
        <div role="menu" style="display:flex;flex-direction:column;">
          <a
            class="ig-more-item"
            role="menuitem"
            style="justify-content:center;padding:14px;border-bottom:1px solid var(--ig-border,#DBDBDB);"
            href="/${esc(post.authorHandle)}/"
            data-nav="/${esc(post.authorHandle)}/"
          >View profile</a>
          <button
            type="button"
            class="ig-more-item"
            role="menuitem"
            style="justify-content:center;color:#ED4956;font-weight:700;padding:14px;border-bottom:1px solid var(--ig-border,#DBDBDB);"
            data-action="report-post"
            data-post-id="${esc(post.id)}"
          >Report</button>
          <button
            type="button"
            class="ig-more-item"
            role="menuitem"
            style="justify-content:center;padding:14px;border-bottom:1px solid var(--ig-border,#DBDBDB);"
            data-action="copy-post-link"
            data-post-id="${esc(post.id)}"
          >Copy link</button>
          <button
            type="button"
            class="ig-more-item"
            role="menuitem"
            style="justify-content:center;padding:14px;"
            data-action="close-post-menu"
          >Cancel</button>
        </div>
      </div>
    </div>
  `;
}

function renderShareDialog() {
  if (!app.sharePostId) return '';
  const post = app.state.posts.find((p) => p.id === app.sharePostId);
  if (!post) return '';
  const contacts = app.state.profiles.filter((p) => !p.isSelf);
  const isRepost = app.shareMode === 'repost';

  return `
    <div class="ig-dialog-backdrop" data-action="close-share-backdrop">
      <div class="ig-dialog" role="dialog" aria-modal="true" aria-label="Share">
        <div class="ig-dialog-head">
          <h2>Share</h2>
          <div class="ig-dialog-close" role="button" tabindex="0" aria-label="Close" data-action="close-share">
            ${SVG_CLOSE}
          </div>
        </div>
        <div class="ig-dialog-tabs" role="tablist">
          <button type="button" class="ig-dialog-tab" role="tab" aria-selected="${!isRepost ? 'true' : 'false'}" data-action="share-mode" data-mode="share">Share</button>
          <button type="button" class="ig-dialog-tab" role="tab" aria-selected="${isRepost ? 'true' : 'false'}" data-action="share-mode" data-mode="repost">Repost</button>
        </div>
        <div class="ig-dialog-body">
          ${
            !isRepost
              ? `<div style="font-size:13px;color:var(--ig-secondary-text);margin-bottom:6px;">Send to friends</div>
                <div class="ig-recipient-grid">
                  ${contacts
                    .map(
                      (c) => `<button type="button" class="ig-recipient-btn" aria-pressed="${
                        app.shareRecipients.has(c.handle) ? 'true' : 'false'
                      }" data-action="toggle-recipient" data-handle="${esc(c.handle)}">
                        <img src="${esc(c.avatar)}" alt="${esc(c.handle)}">
                        <span>${esc(c.handle)}</span>
                      </button>`,
                    )
                    .join('')}
                </div>
                <input
                  id="ig-share-message"
                  class="ig-dialog-input"
                  type="text"
                  placeholder="Write a message..."
                  aria-label="Write a message..."
                  value="${esc(app.shareMessage)}"
                >`
              : `<div style="font-size:14px;margin-bottom:10px;">Repost <strong>@${esc(post.authorHandle)}</strong>'s post to your followers</div>
                <input
                  id="ig-share-message"
                  class="ig-dialog-input"
                  type="text"
                  placeholder="Add a thought..."
                  aria-label="Add a thought..."
                  value="${esc(app.shareMessage)}"
                >`
          }
        </div>
        <div class="ig-dialog-footer">
          <button
            class="ig-primary-cta"
            type="button"
            aria-label="${isRepost ? 'Repost' : 'Share'}"
            ${!isRepost && app.shareRecipients.size === 0 ? 'disabled' : ''}
            data-action="confirm-share"
            data-post-id="${esc(post.id)}"
          >${isRepost ? 'Repost' : 'Share'}</button>
        </div>
      </div>
    </div>
  `;
}

function render() {
  const root = document.getElementById('mount_0_0_ig');
  if (!root || !app.state) return;
  releaseReel?.();
  releaseReel = undefined;
  if (!app.state.signedIn) {
    root.innerHTML = renderLogin();
    bindEvents();
    return;
  }

  let mainHtml = '';
  if (app.route.view === 'profile') mainHtml = renderProfile(app.route.handle);
  else if (app.route.view === 'explore') mainHtml = renderExplore();
  else if (app.route.view === 'post') mainHtml = renderSinglePost(app.route.postId);
  else mainHtml = renderHomeFeed();

  root.innerHTML = `
    <div class="ig-shell">
      ${renderSidebar()}
      ${renderSearchDrawer()}
      <main class="ig-main">${mainHtml}</main>
    </div>
    ${renderShareDialog()}
    ${renderPostOptionsDialog()}
    ${app.toast ? `<div class="ig-toast" role="status">${esc(app.toast)}</div>` : ''}
  `;
  releaseReel = bindReel();
  bindEvents();
}

function bindEvents() {
  const loginForm = document.getElementById('login_form');
  if (loginForm) {
    const userEl = loginForm.querySelector('#ig-username');
    const passEl = loginForm.querySelector('#ig-password');
    const btn = loginForm.querySelector('button[type="submit"]');
    const syncDisabled = () => {
      if (btn) btn.disabled = !(userEl?.value.trim() && passEl?.value.length > 0);
    };
    userEl?.addEventListener('input', syncDisabled);
    passEl?.addEventListener('input', syncDisabled);
    syncDisabled();
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api('/api/instagram/login', {
          method: 'POST',
          body: JSON.stringify({ username: userEl?.value || '', password: passEl?.value || '' }),
        });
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
    el.addEventListener('click', async (e) => {
      e.preventDefault();
      navigate(el.getAttribute('data-nav'));
      const handle = el.getAttribute('data-recent');
      if (!handle || (app.state.recentSearches || []).includes(handle)) return;
      const { recentSearches } = await api('/api/instagram/search/recent', { method: 'POST', body: JSON.stringify({ handle }) });
      app.state.recentSearches = recentSearches;
    });
  });

  const searchInput = document.getElementById('ig-search-input');
  if (searchInput) {
    searchInput.addEventListener('input', async () => {
      const query = searchInput.value;
      app.searchQuery = query;
      const results = await api(`/api/instagram/search?q=${encodeURIComponent(query)}`);
      if (!searchInput.isConnected || app.searchQuery !== query) return;
      app.searchResults = results;
      render();
      const el = document.getElementById('ig-search-input');
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    });
  }

  const shareMsg = document.getElementById('ig-share-message');
  if (shareMsg) {
    shareMsg.addEventListener('input', () => {
      app.shareMessage = shareMsg.value;
    });
  }

  document.querySelectorAll('[data-comment-input]').forEach((ta) => {
    const postId = ta.getAttribute('data-comment-input');
    ta.addEventListener('input', () => {
      app.commentDrafts[postId] = ta.value;
      const btn = ta.closest('form')?.querySelector('button[type="submit"]');
      if (btn) btn.disabled = ta.value.trim().length === 0;
    });
  });

  document.querySelectorAll('[data-comment-form]').forEach((form) => {
    const postId = form.getAttribute('data-comment-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = (app.commentDrafts[postId] || '').trim();
      if (!text) return;
      await api(`/api/instagram/posts/${encodeURIComponent(postId)}/comments`, {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      app.commentDrafts[postId] = '';
      await refreshState();
      showToast('Comment posted.');
    });
  });

  document.querySelectorAll('[data-action]').forEach((el) => {
    const act = el.getAttribute('data-action');
    const run = async (e) => {
      if ((act === 'close-share-backdrop' || act === 'close-post-menu-backdrop') && e.target !== el) return;
      if (act === 'open-dialog') {
        const dialog = document.getElementById(el.getAttribute('aria-controls'));
        dialog.querySelector('form').reset();
        dialog.showModal();
      } else if (act === 'toggle-search') {
        e.preventDefault();
        if (app.searchOpen) closeSearch();
        else {
          navigate(el.getAttribute('href'), true, true);
          document.getElementById('ig-search-input')?.focus();
        }
      } else if (act === 'clear-search') {
        app.searchQuery = '';
        app.searchResults = null;
        render();
        document.getElementById('ig-search-input')?.focus();
      } else if (act === 'toggle-more') {
        app.moreOpen = !app.moreOpen;
        render();
      } else if (act === 'logout') {
        await api('/api/instagram/logout', { method: 'POST', body: '{}' });
        app.moreOpen = false;
        app.searchOpen = false;
        app.sharePostId = null;
        await refreshState();
      } else if (act === 'like') {
        const postId = el.getAttribute('data-post-id');
        await api(`/api/instagram/posts/${encodeURIComponent(postId)}/like`, { method: 'POST', body: '{}' });
        await refreshState();
      } else if (act === 'save') {
        const postId = el.getAttribute('data-post-id');
        const res = await api(`/api/instagram/posts/${encodeURIComponent(postId)}/save`, { method: 'POST', body: '{}' });
        await refreshState();
        if (res.post.saved) showToast('Your item has been saved.');
      } else if (act === 'focus-comment') {
        const postId = el.getAttribute('data-post-id');
        document.querySelector(`[data-comment-input="${CSS.escape(postId)}"]`)?.focus();
      } else if (act === 'open-share') {
        app.sharePostId = el.getAttribute('data-post-id');
        app.shareMode = 'share';
        app.shareRecipients = new Set();
        app.shareMessage = '';
        render();
      } else if (act === 'close-share' || act === 'close-share-backdrop') {
        app.sharePostId = null;
        render();
      } else if (act === 'share-mode') {
        app.shareMode = el.getAttribute('data-mode') || 'share';
        app.shareRecipients.clear();
        app.shareMessage = '';
        render();
      } else if (act === 'toggle-recipient') {
        const handle = el.getAttribute('data-handle');
        if (app.shareRecipients.has(handle)) app.shareRecipients.delete(handle);
        else app.shareRecipients.add(handle);
        render();
      } else if (act === 'confirm-share') {
        const postId = el.getAttribute('data-post-id');
        const mode = app.shareMode;
        await api(`/api/instagram/posts/${encodeURIComponent(postId)}/share`, {
          method: 'POST',
          body: JSON.stringify({
            mode,
            recipients: [...app.shareRecipients],
            message: app.shareMessage,
          }),
        });
        app.sharePostId = null;
        await refreshState();
        showToast(mode === 'repost' ? 'You reposted this.' : 'Sent');
      } else if (act === 'toggle-follow') {
        const handle = el.getAttribute('data-handle');
        await api(`/api/instagram/profiles/${encodeURIComponent(handle)}/follow`, { method: 'POST', body: '{}' });
        await refreshState();
      } else if (act === 'open-post-menu') {
        app.postMenuId = el.getAttribute('data-post-id');
        app.moreOpen = false;
        render();
      } else if (act === 'close-post-menu' || act === 'close-post-menu-backdrop') {
        app.postMenuId = null;
        render();
      } else if (act === 'copy-post-link') {
        const postId = el.getAttribute('data-post-id');
        const link = `${window.location.origin}/p/${encodeURIComponent(postId)}/`;
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(link).catch(() => {});
        }
        app.postMenuId = null;
        showToast('Link copied to clipboard.');
      } else if (act === 'report-post') {
        const postId = el.getAttribute('data-post-id');
        await api(`/api/instagram/posts/${encodeURIComponent(postId)}/report`, {
          method: 'POST',
          body: JSON.stringify({ reason: 'Inappropriate content' }),
        });
        app.postMenuId = null;
        await refreshState();
        showToast('Thanks for letting us know. Post reported.');
      } else if (act === 'profile-tab') {
        app.profileTab = el.getAttribute('data-tab') || 'posts';
        render();
      }
    };
    el.addEventListener('click', run);
    if (el.getAttribute('role') === 'button' || el.getAttribute('role') === 'tab') {
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          run(e);
        }
      });
    }
  });
}

function closeSearch() {
  window.history.replaceState({ search: false }, '', window.location.pathname);
  app.searchOpen = false;
  render();
  document.querySelector('[data-action="toggle-search"]')?.focus();
}

window.addEventListener('popstate', () => navigate(window.location.pathname, false));
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
  if (app.sharePostId || app.moreOpen || app.postMenuId) {
    app.sharePostId = null;
    app.moreOpen = false;
    app.postMenuId = null;
    render();
  } else if (app.searchOpen) {
    closeSearch();
  } else if (app.route.view === 'post' && window.history.state?.fromProfile) {
    window.history.back();
  }
});

refreshState();
