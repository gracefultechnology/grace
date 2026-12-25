const { S, X, $, esc, axi } = G;

Object.assign(G.AXP, {
  play: '<polygon points="6 3 20 12 6 21 6 3"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  volOn: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/>',
  volOff: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/>',
  cc: '<rect width="18" height="14" x="3" y="5" rx="2"/><path d="M10 10.5a2 2 0 1 0 0 3"/><path d="M16 10.5a2 2 0 1 0 0 3"/>',
  comment: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
  book: '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
});

const MAX_SHORTCUTS = 16;

const toneBg = (token) => `color-mix(in srgb, var(${token}) 14%, var(--gx-card))`;

const DEFAULT_SHORTCUTS = [
  { id: 'youtube', title: 'YouTube', subtitle: 'Videos', url: 'https://www.youtube.com/', host: 'youtube.com', icon: 'play', bg: toneBg('--gx-destructive'), fg: 'var(--gx-destructive)', letter: 'Y', brand: 'YouTube' },
  { id: 'spotify', title: 'Spotify', subtitle: 'Music', url: 'https://open.spotify.com/', host: 'open.spotify.com', icon: 'music', bg: toneBg('--gx-ok'), fg: 'var(--gx-ok)', letter: 'S', brand: 'Spotify' },
  { id: 'instacart', title: 'Instacart', subtitle: 'Delivery', url: 'https://www.instacart.com/', host: 'instacart.com', icon: 'basket', bg: toneBg('--gx-warn'), fg: 'var(--gx-warn)', letter: 'I', brand: 'Instacart' },
  { id: 'uber', title: 'Uber', subtitle: 'Rides', url: 'https://m.uber.com/', host: 'm.uber.com', icon: 'car', bg: toneBg('--gx-foreground'), fg: 'var(--gx-foreground)', letter: 'U', brand: 'Uber' },
  { id: 'taskrabbit', title: 'TaskRabbit', subtitle: 'Home Services', url: 'https://www.taskrabbit.com/', host: 'taskrabbit.com', icon: 'wrench', bg: toneBg('--gx-avatar-3'), fg: 'var(--gx-avatar-3)', letter: 'T', brand: 'TaskRabbit' },
  { id: 'facebook', title: 'Facebook', subtitle: 'Social', url: 'https://www.facebook.com/', host: 'facebook.com', icon: 'users', bg: toneBg('--gx-info'), fg: 'var(--gx-info)', letter: 'f', brand: 'Facebook' },
  { id: 'instagram', title: 'Instagram', subtitle: 'Social', url: 'https://www.instagram.com/', host: 'instagram.com', icon: 'camera', bg: toneBg('--gx-rose'), fg: 'var(--gx-rose)', letter: 'I', brand: 'Instagram' },
  { id: 'wikipedia', title: 'Wikipedia', subtitle: 'Encyclopedia', url: 'https://en.wikipedia.org/', host: 'en.wikipedia.org', icon: 'book', bg: toneBg('--gx-foreground'), fg: 'var(--gx-foreground)', letter: 'W', brand: 'Wikipedia' },
];

const EXTRA_SITES = [
  { id: 'allrecipes', title: 'Allrecipes', subtitle: 'Recipes', url: 'https://www.allrecipes.com/', host: 'allrecipes.com', icon: 'globe', bg: toneBg('--gx-warn'), fg: 'var(--gx-warn)', letter: 'A', brand: 'Allrecipes' },
];

const billSite = { id: 'chase', title: 'Chase', subtitle: 'Banking', url: 'https://www.chase.com/', host: 'chase.com', icon: 'globe', bg: toneBg('--gx-info'), fg: 'var(--gx-info)', letter: 'C', brand: 'Chase' };
const shortcuts = DEFAULT_SHORTCUTS.map((entry) => ({ ...entry }));
const dialogState = { kind: null, siteId: null, title: '', subtitle: '', url: '', host: '', error: '' };
const settingsState = { confirmRemoveId: null };
const spotifyApp = { onTablet: false, opens: true };

const YT_VIDEOS = [
  { id: 'yt-1', title: 'Peaceful Piano & Strings Concert', channel: 'Symphony Hall Live', duration: '42:18', topic: 'piano' },
  { id: 'yt-2', title: 'Yellowstone National Park in 4K', channel: 'National Parks Cinema', duration: '24:10', topic: 'nature' },
  { id: 'yt-3', title: 'Homemade Chicken Noodle Soup', channel: 'Warm Kitchen', duration: '12:15', topic: 'cooking' },
  { id: 'yt-4', title: 'Classic Comedy Half Hour', channel: 'Golden TV Archive', duration: '28:00', topic: 'classic' },
];

const SP_TRACKS = [
  { id: 'sp-1', title: 'Fly Me to the Moon', artist: 'Frank Sinatra', duration: '2:27' },
  { id: 'sp-2', title: 'Clair de Lune', artist: 'Claude Debussy', duration: '5:04' },
  { id: 'sp-3', title: 'What a Wonderful World', artist: 'Louis Armstrong', duration: '2:19' },
];

const IC_STORES = [
  { id: 'hillside', name: 'Hillside Market', eta: 'Delivery by 4:30 pm' },
  { id: 'trader', name: 'Trader Joe’s', eta: 'Delivery by 5:00 pm' },
];

const IC_ITEMS = [
  { id: 'milk', name: '2% Milk (half gallon)', price: 3.89 },
  { id: 'eggs', name: 'Large Brown Eggs (12 ct)', price: 4.50 },
  { id: 'bread', name: 'Whole Wheat Bread', price: 3.49 },
  { id: 'peaches', name: 'Fresh Yellow Peaches (4 ct)', price: 4.99 },
];

const TR_TASKERS = [
  { id: 'mike', name: 'Mike R.', trade: 'Plumber', rate: '$65/hr', rating: '4.9 ★ · 142 tasks', slot: 'Today at 3:00 pm' },
  { id: 'carlos', name: 'Carlos D.', trade: 'Handyman', rate: '$58/hr', rating: '4.8 ★ · 98 tasks', slot: 'Tomorrow at 10:00 am' },
  { id: 'elena', name: 'Elena S.', trade: 'House Cleaning', rate: '$52/hr', rating: '5.0 ★ · 210 tasks', slot: 'Tomorrow at 1:00 pm' },
];

const webState = {
  youtube: { signedIn: false, showLogin: true, user: '', pass: '', query: '', tab: 'browse', playingId: null, paused: false, fullscreen: false, volume: 70, muted: false, captions: true, favorites: [], status: '' },
  spotify: { signedIn: false, showLogin: true, user: '', pass: '', query: '', tab: 'search', trackId: null, paused: false, volume: 70, muted: false, liked: [], playlists: [{ id: 'pl-1', name: 'Evening Classics', tracks: ['sp-2'] }], activePlaylistId: 'pl-1', newPlaylist: '', status: '' },
  instacart: { signedIn: false, showLogin: true, user: '', pass: '', storeId: 'hillside', query: '', cart: [{ id: 'milk', qty: 1 }, { id: 'bread', qty: 1 }], step: 'shop', clearConfirm: false, ordered: false, orderId: '', status: '' },
  uber: { signedIn: false, showLogin: true, user: '', pass: '', pickup: '48 Elm Street', destination: 'Dr. Patel · Main St Clinic', fare: '$14.50', eta: '4 min away', phase: 'plan', driver: 'Elena · Blue Honda CR-V', status: '' },
  taskrabbit: { signedIn: false, showLogin: true, user: '', pass: '', query: '', selectedId: 'mike', phase: 'browse', bookingId: '', status: '' },
  facebook: {
    signedIn: false, showLogin: true, user: '', pass: '', query: '', activePostId: 'fb-1', reshareConfirmId: null, commentDraft: '', status: '',
    posts: [
      { id: 'fb-1', who: 'Susan', title: 'Susan posted 3 photos from the spring garden', liked: false, reshared: false, comments: [{ who: 'Susan', text: 'The garden roses came in early this week!' }] },
      { id: 'fb-2', who: 'Springfield Community Center', title: 'Thursday afternoon watercolor class at 2 pm', liked: false, reshared: false, comments: [{ who: 'David', text: 'Looks like a wonderful group!' }] },
      { id: 'fb-3', who: 'David', title: 'David shared a photo from Maple Lake', liked: false, reshared: false, comments: [] },
    ],
  },
  instagram: {
    signedIn: false, showLogin: true, user: '', pass: '', query: '', activePostId: 'ig-1', reshareConfirmId: null, commentDraft: '', status: '',
    posts: [
      { id: 'ig-1', who: '@lily_music', title: '@lily_music shared a piano rehearsal clip', liked: false, reshared: false, comments: [{ who: 'Lily', text: 'Practicing for Sunday’s piano recital!' }] },
      { id: 'ig-2', who: '@springfield_gardens', title: '@springfield_gardens posted morning tulips', liked: false, reshared: false, comments: [{ who: 'Susan', text: 'So bright this morning!' }] },
      { id: 'ig-3', who: '@warm_kitchen', title: '@warm_kitchen shared a rosemary bread recipe', liked: false, reshared: false, comments: [] },
    ],
  },
  wikipedia: {
    signedIn: false, showLogin: false, user: '', pass: '', query: '', articleId: 'solar-system', section: 'Overview', textSize: 'Standard', watchlist: [], status: '',
  },
};

const WIKI_ARTICLES = [
  { id: 'solar-system', title: 'Solar System', summary: 'The Solar System is the gravitationally bound system of the Sun and the objects that orbit it, including eight planets and five dwarf planets.', sections: ['Overview', 'Inner planets', 'Outer planets', 'Exploration'] },
  { id: 'marie-curie', title: 'Marie Curie', summary: 'Marie Skłodowska-Curie was a physicist and chemist who pioneered research on radioactivity and was the first person to win two Nobel Prizes.', sections: ['Overview', 'Early life', 'Nobel Prizes', 'Legacy'] },
  { id: 'golden-gate', title: 'Golden Gate Bridge', summary: 'The Golden Gate Bridge is a suspension bridge spanning the Golden Gate strait between San Francisco Bay and the Pacific Ocean, opened in 1937.', sections: ['Overview', 'Design', 'Construction', 'Visitors'] },
];

const shortcutsStyle = document.createElement('style');
shortcutsStyle.id = 'gx-style-shortcuts';
shortcutsStyle.textContent = `
.gx-ws{padding:16px 32px 28px;max-width:980px;font-family:Figtree,Arial,sans-serif;color:var(--gx-foreground)}
.gx-ws-top{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:12px}
.gx-ws-brand{display:flex;align-items:center;gap:12px}
.gx-ws-icon{width:44px;height:44px;border-radius:14px;display:flex;align-items:center;justify-content:center;flex:none}
.gx-ws-title{margin:0;font:700 26px/30px Figtree,Arial,sans-serif}
.gx-ws-sub{font:500 16px/21px Figtree,Arial,sans-serif;color:var(--gx-muted-foreground)}
.gx-ws-bar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px}
.gx-ws-input{flex:1;min-width:200px;height:50px;padding:0 16px;border-radius:16px;border:1.5px solid var(--gx-border);background:var(--gx-card);font:600 18px/22px Figtree,Arial,sans-serif;color:var(--gx-foreground);box-sizing:border-box}
.gx-ws-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:50px;padding:0 18px;border-radius:999px;border:0;font:700 17px/21px Figtree,Arial,sans-serif;cursor:pointer;background:var(--gx-accent);color:var(--gx-primary)}
.gx-ws-btn.prom{background:var(--gx-primary);color:var(--gx-primary-foreground)}
.gx-ws-btn.warn{background:var(--gx-destructive-soft,var(--gx-caution));color:var(--gx-destructive)}
.gx-ws-btn.ok{background:color-mix(in srgb,var(--gx-ok) 15%,var(--gx-card));color:var(--gx-ok)}
.gx-ws-btn.sm{height:44px;padding:0 15px;font-size:16px}
.gx-ws-btn[aria-pressed="true"]{background:var(--gx-primary);color:var(--gx-primary-foreground)}
.gx-ws-card{background:var(--gx-card);border-radius:20px;padding:16px 18px;box-shadow:0 0 0 1px var(--gx-border),0 4px 14px color-mix(in srgb,var(--gx-primary) 6%,transparent);margin-bottom:14px}
.gx-ws-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}
.gx-ws-tile{display:flex;flex-direction:column;gap:8px;padding:14px;border-radius:18px;border:1.5px solid var(--gx-border);background:var(--gx-card);text-align:left;cursor:pointer;font-family:inherit;color:inherit}
.gx-ws-tile:hover{border-color:var(--gx-lavender)}
.gx-ws-thumb{height:110px;border-radius:12px;display:flex;align-items:center;justify-content:center;background:var(--gx-panel)}
.gx-ws-playbox{height:155px;border-radius:18px;background:var(--gx-device);color:var(--gx-primary-foreground);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:16px;text-align:center;margin-bottom:12px}
.gx-ws-playbox.fs{height:270px}
.gx-ws-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 14px;border-radius:14px;background:var(--gx-panel);margin-bottom:8px;flex-wrap:wrap}
.gx-ws-checkout-rows .gx-ws-row{padding:5px 12px;margin-bottom:4px;font-size:15px}
.gx-ws.gx-ws-tight{padding:10px 32px 14px}
.gx-ws.gx-ws-tight .gx-ws-top{margin-bottom:8px}
.gx-ws-note{padding:10px 16px;border-radius:14px;background:color-mix(in srgb,var(--gx-ok) 15%,var(--gx-card));color:var(--gx-ok);font:600 17px/22px Figtree,Arial,sans-serif;margin-bottom:12px}
.gx-ws-err{padding:10px 14px;border-radius:12px;background:var(--gx-destructive-soft,var(--gx-caution));color:var(--gx-destructive);font:600 16px/21px Figtree,Arial,sans-serif;margin-top:12px}
.gx-ws-login{max-width:520px;background:var(--gx-card);border-radius:22px;padding:24px;box-shadow:0 0 0 1px var(--gx-border),0 10px 28px color-mix(in srgb,var(--gx-primary) 10%,transparent)}
.gx-ws-field{display:flex;flex-direction:column;gap:6px;margin-bottom:12px}
.gx-ws-field label{font:700 16px/20px Figtree,Arial,sans-serif;color:var(--gx-muted-foreground)}
.gx-ws-tabs{display:flex;gap:10px;margin-bottom:12px;flex-wrap:wrap}
.gx-set-sc-row{display:flex;align-items:center;gap:16px;padding:16px 20px;border-radius:20px;background:var(--gx-card);box-shadow:0 0 0 1px var(--gx-border);margin-bottom:12px}
.gx-set-sc-badge{width:48px;height:48px;border-radius:14px;display:flex;align-items:center;justify-content:center;flex:none}
.gx-set-sc-info{flex:1;min-width:0}
.gx-set-sc-title{font:700 22px/26px Figtree,Arial,sans-serif;color:var(--gx-foreground)}
.gx-set-sc-sub{font:500 17px/22px Figtree,Arial,sans-serif;color:var(--gx-muted-foreground)}
.gx-set-sc-acts{display:flex;align-items:center;gap:10px;flex:none}
.gx-dlg-f{display:flex;flex-direction:column;gap:8px;margin-top:14px;text-align:left}
.gx-dlg-f label{font:700 17px/22px Figtree,Arial,sans-serif;color:var(--gx-muted-foreground)}
.gx-dlg-f .gx-ws-input{height:54px;min-height:54px;width:100%;box-sizing:border-box}
`;
document.head.append(shortcutsStyle);

const normalizeHost = (raw) => String(raw || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
const findShortcutById = (id) => shortcuts.find((entry) => entry.id === id) || null;
function shortcutDomain(raw) {
  const host = normalizeHost(raw).replace(/:\d+$/, '').replace(/\.$/, '');
  return getDomain(host, { allowPrivateDomains: true }) || host;
}
const findShortcutByHost = (host) => shortcuts.find((entry) => shortcutDomain(entry.host) === shortcutDomain(host)) || null;
const knownSiteById = (id) => findShortcutById(id) || DEFAULT_SHORTCUTS.find((entry) => entry.id === id) || EXTRA_SITES.find((entry) => entry.id === id);

function resetPageScroll() {
  if ($('pg')) $('pg').scrollTop = 0;
  if ($('screen')) $('screen').scrollTop = 0;
}

function mediaFor(item) {
  const bag = LAYER.need('shortcutPreviews');
  if (!bag) return null;
  const site = DEFAULT_SHORTCUTS.find((entry) => entry.host === item.host);
  return site ? bag[site.id] : null;
}

function shortcutTileHtml(item) {
  const media = mediaFor(item);
  const shot = media && media.preview
    ? `<img src="${media.preview}" alt="" draggable="false">`
    : `<div style="padding:10px;display:flex;flex-direction:column;gap:6px"><div style="font:600 11px/14px Figtree,Arial,sans-serif;color:var(--gx-muted-foreground);background:var(--gx-card);border-radius:999px;padding:3px 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(item.host || item.url)}</div><div style="height:8px;width:72%;border-radius:999px;background:var(--gx-border)"></div><div style="height:6px;width:92%;border-radius:999px;background:color-mix(in srgb,var(--gx-border) 55%,transparent)"></div></div>`;
  const fav = media && media.favicon
    ? `<span class="gx-qtile-fav" aria-hidden="true"><img src="${media.favicon}" alt="" draggable="false"></span>`
    : `<span class="gx-qtile-fav" style="background:${item.bg};color:${item.fg}" aria-hidden="true">${axi(item.icon || 'globe', 18, 2.2)}</span>`;
  return `<button class="gx-qtile" data-story='spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"' data-quint="openShortcut" data-ax="gx-shortcut-open:${esc(item.id)}" data-proto-id="home-shortcut-${esc(item.id)}" aria-label="${esc(`${item.title}: ${item.subtitle}`)}"><span class="gx-qtile-shot" aria-hidden="true">${shot}</span><span class="gx-qtile-foot"><span class="gx-qtile-meta"><span class="gx-qtile-name">${esc(item.title)}</span><span class="gx-qtile-sub">${esc(item.subtitle)}</span></span>${fav}</span></button>`;
}

function renderCluster(chunkIndex) {
  const slice = shortcuts.slice(chunkIndex * 4, chunkIndex * 4 + 4);
  return `<div class="gx-cluster-head"><span class="gx-cluster-title">Shortcuts</span><button class="gx-cluster-edit" data-story='spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"' data-quint="editShortcut" data-ax="gx-shortcut-edit" aria-label="Edit shortcuts">${axi('pencil', 16, 2.2)}<span>Edit</span></button></div><div class="gx-cluster-grid" data-story='spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"' data-quint="lawAllEightSitesOpenOnlyAtThePersonsRequest">${slice.map(shortcutTileHtml).join('')}</div>`;
}

function loginView(site, st) {
  return `<div class="gx-ws">
    <div class="gx-ws-top">
      <div class="gx-ws-brand"><span class="gx-ws-icon" style="background:${site.bg};color:${site.fg}">${axi(site.icon, 24, 2.2)}</span><div><h2 class="gx-ws-title">${esc(site.title)}</h2><div class="gx-ws-sub">${esc(site.host)}</div></div></div>
      <button class="gx-ws-btn sm" data-ax="gx-ws-skip-login:${esc(site.id)}">Continue without signing in</button>
    </div>
    <div class="gx-ws-login" data-story='spec/app/billCues.md, "Story: Guide me on any website with the same clear rings"' data-quint="pickSiteCue">
      <h3 style="margin:0 0 8px;font:700 24px/30px Figtree,Arial,sans-serif">Sign in to ${esc(site.title)}</h3>
      <p style="margin:0 0 16px;font:500 17px/24px Figtree,Arial,sans-serif;color:var(--gx-muted-foreground)">Choose a saved login from Passwords. You tap Sign in yourself.</p>
      <div class="gx-ws-field"><label for="gx-u-${esc(site.id)}">Email or username</label><input id="gx-u-${esc(site.id)}" class="gx-ws-input" data-gx-ws-field="${esc(site.id)}:user" data-t="ws-user" value="${esc(st.user)}" placeholder="margaret.h@gmail.com" autocomplete="username"></div>
      <div class="gx-ws-field"><label for="gx-p-${esc(site.id)}">Password</label><input id="gx-p-${esc(site.id)}" class="gx-ws-input" type="password" data-gx-ws-field="${esc(site.id)}:pass" data-t="ws-pass" value="${esc(st.pass)}" placeholder="Enter password" autocomplete="current-password"></div>
      <div class="gx-ws-bar" style="margin-bottom:0">
        ${st.loginError ? `<p role="alert">${esc(st.loginError)}</p>` : ''}
        <button class="gx-ws-btn prom" data-story='spec/app/billCues.md, "Story: Guide me on any website with the same clear rings"' data-quint="sitePersonOnlyTap" data-ax="gx-ws-signin:${esc(site.id)}" data-t="ws-signin" data-final="1">Sign in</button>
      </div>
    </div>
  </div>`;
}

function accountChip(site, st) {
  if (st.signedIn) {
    return `<div style="display:flex;align-items:center;gap:10px"><span class="gx-ws-sub">Signed in as ${esc(st.user || 'margaret.h')}</span><button class="gx-ws-btn sm" data-story='spec/app/billCues.md, "Story: Guide me on any website with the same clear rings"' data-quint="sitePersonOnlyTap" data-ax="gx-ws-signout:${esc(site.id)}" data-t="ws-signout" data-final="1">Sign out</button></div>`;
  }
  return `<button class="gx-ws-btn sm" data-ax="gx-ws-open-login:${esc(site.id)}" data-t="ws-open-login">Sign in</button>`;
}

function renderYoutube(site) {
  const st = webState.youtube;
  if (st.showLogin && !st.signedIn) return loginView(site, st);
  const q = st.query.trim().toLowerCase();
  const list = st.tab === 'favorites'
    ? YT_VIDEOS.filter((v) => st.favorites.includes(v.id))
    : YT_VIDEOS.filter((v) => !q || v.title.toLowerCase().includes(q) || v.topic.includes(q) || v.channel.toLowerCase().includes(q));
  const current = YT_VIDEOS.find((v) => v.id === st.playingId) || null;
  const isFav = current && st.favorites.includes(current.id);
  return `<div class="gx-ws">
    <div class="gx-ws-top">
      <div class="gx-ws-brand"><span class="gx-ws-icon" style="background:${site.bg};color:${site.fg}">${axi('play', 24, 2.2)}</span><div><h2 class="gx-ws-title">YouTube</h2><div class="gx-ws-sub">Videos · Assisted by Grace</div></div></div>
      ${accountChip(site, st)}
    </div>
    ${st.status ? `<div class="gx-ws-note" role="status" data-t="ws-done">${esc(st.status)}</div>` : ''}
    <div class="gx-ws-bar">
      <input class="gx-ws-input" data-gx-ws-field="youtube:query" data-t="yt-search" value="${esc(st.query)}" placeholder="Search YouTube videos…">
      <button class="gx-ws-btn prom" data-ax="gx-yt-search" data-t="yt-search-btn">${axi('search', 20, 2.2)}Search</button>
    </div>
    <div class="gx-ws-tabs">
      <button class="gx-ws-btn sm" aria-pressed="${st.tab === 'browse'}" data-ax="gx-yt-tab:browse">Browse</button>
      <button class="gx-ws-btn sm" aria-pressed="${st.tab === 'favorites'}" data-ax="gx-yt-tab:favorites" data-t="yt-favs">Favorites (${st.favorites.length})</button>
      <button class="gx-ws-btn sm" data-ax="gx-yt-preset:piano">Piano</button>
      <button class="gx-ws-btn sm" data-ax="gx-yt-preset:nature">Nature</button>
    </div>
    ${current ? `<div class="gx-ws-card">
      <div class="gx-ws-playbox${st.fullscreen ? ' fs' : ''}" data-t="yt-player">
        <div style="font:700 24px/30px Figtree,Arial,sans-serif">${esc(current.title)}</div>
        <div style="opacity:.85;font-size:17px">${esc(current.channel)} · ${esc(current.duration)} · ${st.paused ? 'Paused' : 'Playing'} · Volume ${st.muted ? 'Muted' : `${st.volume}%`}${st.captions ? ' · CC On' : ''}${st.fullscreen ? ' · Fullscreen' : ''}</div>
      </div>
      <div class="gx-ws-bar" style="margin-bottom:0">
        <button class="gx-ws-btn sm prom" data-ax="gx-yt-toggle-play" data-t="yt-play">${axi(st.paused ? 'play' : 'pause', 18, 2.2)}${st.paused ? 'Play' : 'Pause'}</button>
        <button class="gx-ws-btn sm" data-ax="gx-yt-vol:-10">Vol −</button>
        <button class="gx-ws-btn sm" data-ax="gx-yt-vol:10">Vol +</button>
        <button class="gx-ws-btn sm" data-ax="gx-yt-mute">${axi(st.muted ? 'volOff' : 'volOn', 18, 2.2)}${st.muted ? 'Unmute' : 'Mute'}</button>
        <button class="gx-ws-btn sm" aria-pressed="${st.captions}" data-ax="gx-yt-cc">${axi('cc', 18, 2.2)}Captions</button>
        <button class="gx-ws-btn sm" aria-pressed="${st.fullscreen}" data-ax="gx-yt-fs" data-t="yt-fs">${axi(st.fullscreen ? 'minimize' : 'maximize', 18, 2.2)}${st.fullscreen ? 'Exit full' : 'Fullscreen'}</button>
        <button class="gx-ws-btn sm${isFav ? ' ok' : ''}" data-ax="gx-yt-fav:${esc(current.id)}" data-t="yt-fav-btn">${axi('heart', 18, 2.2)}${isFav ? 'In Favorites' : 'Favorite'}</button>
      </div>
    </div>` : ''}
    <div class="gx-ws-grid">
      ${list.length ? list.map((video, idx) => `<button class="gx-ws-tile" data-ax="gx-yt-play:${esc(video.id)}" data-t="yt-item-${idx}"><div class="gx-ws-thumb">${axi('play', 34, 2.2)}</div><b style="font-size:19px;line-height:24px">${esc(video.title)}</b><span class="gx-ws-sub">${esc(video.channel)} · ${esc(video.duration)}</span></button>`).join('') : '<div class="gx-ws-card">No videos saved yet. Tap a video to watch or add it to Favorites.</div>'}
    </div>
  </div>`;
}

function renderSpotify(site) {
  const st = webState.spotify;
  if (st.showLogin && !st.signedIn) return loginView(site, st);
  const q = st.query.trim().toLowerCase();
  const tracks = SP_TRACKS.filter((t) => !q || t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q));
  const likedTracks = SP_TRACKS.filter((t) => st.liked.includes(t.id));
  const current = SP_TRACKS.find((t) => t.id === st.trackId) || null;
  const targetPlaylist = st.playlists.find((pl) => pl.id === st.activePlaylistId) || st.playlists[0];
  return `<div class="gx-ws">
    <div class="gx-ws-top">
      <div class="gx-ws-brand"><span class="gx-ws-icon" style="background:${site.bg};color:${site.fg}">${axi('music', 24, 2.2)}</span><div><h2 class="gx-ws-title">Spotify</h2><div class="gx-ws-sub">Music · Assisted by Grace</div></div></div>
      ${accountChip(site, st)}
    </div>
    ${st.status ? `<div class="gx-ws-note" role="status" data-t="ws-done">${esc(st.status)}</div>` : ''}
    <div class="gx-ws-bar">
      <input class="gx-ws-input" data-gx-ws-field="spotify:query" data-t="sp-search" value="${esc(st.query)}" placeholder="Search songs or artists…">
      <button class="gx-ws-btn prom" data-ax="gx-sp-search">Search</button>
    </div>
    <div class="gx-ws-tabs">
      <button class="gx-ws-btn sm" aria-pressed="${st.tab === 'search'}" data-ax="gx-sp-tab:search">Songs</button>
      <button class="gx-ws-btn sm" aria-pressed="${st.tab === 'liked'}" data-ax="gx-sp-tab:liked" data-t="sp-liked">Liked (${st.liked.length})</button>
      <button class="gx-ws-btn sm" aria-pressed="${st.tab === 'playlists'}" data-ax="gx-sp-tab:playlists" data-t="sp-playlists">Playlists (${st.playlists.length})</button>
    </div>
    ${current ? `<div class="gx-ws-card">
      <div style="font:700 21px/26px Figtree,Arial,sans-serif;margin-bottom:4px">${esc(current.title)} · ${esc(current.artist)}</div>
      <div class="gx-ws-sub" style="margin-bottom:12px">${st.paused ? 'Paused' : 'Playing'} · Volume ${st.muted ? 'Muted' : `${st.volume}%`}</div>
      <div class="gx-ws-bar" style="margin-bottom:0">
        <button class="gx-ws-btn sm prom" data-ax="gx-sp-toggle" data-t="sp-play">${st.paused ? 'Play' : 'Pause'}</button>
        <button class="gx-ws-btn sm" data-ax="gx-sp-vol:-10">Vol −</button>
        <button class="gx-ws-btn sm" data-ax="gx-sp-vol:10">Vol +</button>
        <button class="gx-ws-btn sm" data-ax="gx-sp-mute">${st.muted ? 'Unmute' : 'Mute'}</button>
        <button class="gx-ws-btn sm${st.liked.includes(current.id) ? ' ok' : ''}" data-ax="gx-sp-like:${esc(current.id)}">${axi('heart', 18, 2.2)}${st.liked.includes(current.id) ? 'Liked' : 'Like'}</button>
        <button class="gx-ws-btn sm" data-ax="gx-sp-addpl:${esc(current.id)}" data-t="sp-addpl">Add to ${esc(targetPlaylist.name)}</button>
      </div>
    </div>` : ''}
    ${st.tab === 'playlists' ? `<div class="gx-ws-card">
      <div class="gx-ws-bar"><input class="gx-ws-input" data-gx-ws-field="spotify:newPlaylist" value="${esc(st.newPlaylist)}" placeholder="New playlist name…"><button class="gx-ws-btn prom" data-ax="gx-sp-create-pl" data-t="sp-create-pl">Create playlist</button></div>
      ${st.playlists.map((pl) => `<div class="gx-ws-row"><div><b>${esc(pl.name)}</b>${pl.id === targetPlaylist.id ? ' <span class="gx-ws-sub">· Active</span>' : ''}<div class="gx-ws-sub">${pl.tracks.length} song${pl.tracks.length === 1 ? '' : 's'}</div></div><div style="display:flex;gap:8px"><button class="gx-ws-btn sm" aria-pressed="${pl.id === targetPlaylist.id}" data-ax="gx-sp-selpl:${esc(pl.id)}">Select</button><button class="gx-ws-btn sm prom" data-ax="gx-sp-play:${esc(pl.tracks[0] || 'sp-1')}">Play playlist</button></div></div>`).join('')}
    </div>` : st.tab === 'liked' ? (likedTracks.length ? likedTracks.map((track) => `<div class="gx-ws-row"><div><b style="font-size:19px">${esc(track.title)}</b><div class="gx-ws-sub">${esc(track.artist)} · ${esc(track.duration)}</div></div><button class="gx-ws-btn sm prom" data-ax="gx-sp-play:${esc(track.id)}">Play</button></div>`).join('') : '<div class="gx-ws-card">No liked songs yet. Tap Like on any song to save it here.</div>') : tracks.map((track, idx) => `<div class="gx-ws-row"><div><b style="font-size:19px">${esc(track.title)}</b><div class="gx-ws-sub">${esc(track.artist)} · ${esc(track.duration)}</div></div><button class="gx-ws-btn sm prom" data-ax="gx-sp-play:${esc(track.id)}" data-t="sp-item-${idx}">Play</button></div>`).join('')}
  </div>`;
}

function renderInstacart(site) {
  const st = webState.instacart;
  if (st.showLogin && !st.signedIn) return loginView(site, st);
  const store = IC_STORES.find((entry) => entry.id === st.storeId) || IC_STORES[0];
  const q = st.query.trim().toLowerCase();
  const visibleItems = IC_ITEMS.filter((item) => !q || item.name.toLowerCase().includes(q));
  const cartItems = st.cart.map((row) => ({ ...row, item: IC_ITEMS.find((entry) => entry.id === row.id) })).filter((row) => row.item);
  const subtotal = cartItems.reduce((sum, row) => sum + row.item.price * row.qty, 0);
  const total = (subtotal + (subtotal > 0 ? 3.99 : 0)).toFixed(2);
  if (st.ordered) {
    return `<div class="gx-ws">
      <div class="gx-ws-top"><div class="gx-ws-brand"><span class="gx-ws-icon" style="background:${site.bg};color:${site.fg}">${axi('basket', 24, 2.2)}</span><div><h2 class="gx-ws-title">Instacart</h2><div class="gx-ws-sub">${esc(store.name)}</div></div></div>${accountChip(site, st)}</div>
      <div class="gx-ws-card"><div class="gx-ws-note" data-t="ws-done">Order confirmed (${esc(st.orderId)}) · ${esc(store.eta)}</div><p style="font-size:18px;margin:0 0 14px">Total charged: <b>$${total}</b>. You tapped Place order & Pay yourself.</p><button class="gx-ws-btn sm" data-ax="gx-ic-reset">Shop again</button></div>
    </div>`;
  }
  return `<div class="gx-ws${st.step === 'checkout' ? ' gx-ws-tight' : ''}">
    <div class="gx-ws-top">
      <div class="gx-ws-brand"><span class="gx-ws-icon" style="background:${site.bg};color:${site.fg}">${axi('basket', 24, 2.2)}</span><div><h2 class="gx-ws-title">Instacart</h2><div class="gx-ws-sub">${esc(store.name)} · ${esc(store.eta)}</div></div></div>
      ${accountChip(site, st)}
    </div>
    ${st.step === 'checkout' ? `<div class="gx-ws-card gx-ws-checkout-rows" style="padding:10px 16px;margin-bottom:0">
      <h3 style="margin:0 0 6px;font:700 19px/22px Figtree,Arial,sans-serif">Review & Pay</h3>
      ${cartItems.map((row) => `<div class="gx-ws-row"><span><b>${esc(row.item.name)}</b> × ${row.qty}</span><span>$${(row.item.price * row.qty).toFixed(2)}</span></div>`).join('')}
      <div class="gx-ws-row"><b>Total (with $3.99 delivery)</b><b>$${total}</b></div>
      <div class="gx-ws-bar" style="margin-bottom:0;margin-top:8px">
        <button class="gx-ws-btn sm" data-ax="gx-ic-step:shop">Back to cart</button>
        <button class="gx-ws-btn sm prom" data-ax="gx-ic-pay" data-t="ic-pay" data-final="1">Place order & Pay $${total}</button>
      </div>
    </div>` : `
      <div class="gx-ws-tabs">${IC_STORES.map((entry) => `<button class="gx-ws-btn sm" aria-pressed="${st.storeId === entry.id}" data-ax="gx-ic-store:${esc(entry.id)}">${esc(entry.name)}</button>`).join('')}</div>
      <div class="gx-ws-bar">
        <input class="gx-ws-input" data-gx-ws-field="instacart:query" data-t="ic-search" value="${esc(st.query)}" placeholder="Search groceries in ${esc(store.name)}…">
        <button class="gx-ws-btn sm prom" data-ax="gx-ic-search">${axi('search', 18, 2.2)}Search</button>
        ${st.query ? '<button class="gx-ws-btn sm" data-ax="gx-ic-search-clear">Clear</button>' : ''}
      </div>
      <div class="gx-ws-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px;flex-wrap:wrap">
          <b style="font-size:20px">Your cart (${cartItems.reduce((n, r) => n + r.qty, 0)} items · $${subtotal.toFixed(2)})</b>
          <div style="display:flex;gap:10px">
            ${cartItems.length ? (st.clearConfirm ? `<button class="gx-ws-btn sm warn" data-ax="gx-ic-clear-yes" data-final="1">Confirm clear</button><button class="gx-ws-btn sm" data-ax="gx-ic-clear-no">Cancel</button>` : `<button class="gx-ws-btn sm warn" data-ax="gx-ic-clear-ask">Clear cart</button>`) : ''}
            ${cartItems.length ? `<button class="gx-ws-btn sm prom" data-ax="gx-ic-step:checkout" data-t="ic-checkout">${axi('cart', 18, 2.2)}Checkout</button>` : ''}
          </div>
        </div>
        ${cartItems.length ? cartItems.map((row) => `<div class="gx-ws-row"><span><b>${esc(row.item.name)}</b> ($${row.item.price.toFixed(2)}) × ${row.qty}</span><button class="gx-ws-btn sm" data-ax="gx-ic-rem:${esc(row.id)}">Remove</button></div>`).join('') : '<div class="gx-ws-sub">Your cart is empty. Add items below.</div>'}
      </div>
      <div class="gx-ws-grid">${visibleItems.length ? visibleItems.map((item) => `<div class="gx-ws-tile" style="cursor:default"><b>${esc(item.name)}</b><span class="gx-ws-sub">$${item.price.toFixed(2)}</span><button class="gx-ws-btn sm prom" data-ax="gx-ic-add:${esc(item.id)}">Add to cart</button></div>`).join('') : '<div class="gx-ws-card">No matching groceries. Clear search to see all items.</div>'}</div>
    `}
  </div>`;
}

function renderUber(site) {
  const st = webState.uber;
  if (st.showLogin && !st.signedIn) return loginView(site, st);
  return `<div class="gx-ws">
    <div class="gx-ws-top">
      <div class="gx-ws-brand"><span class="gx-ws-icon" style="background:${site.bg};color:${site.fg}">${axi('car', 24, 2.2)}</span><div><h2 class="gx-ws-title">Uber</h2><div class="gx-ws-sub">Rides · Assisted by Grace</div></div></div>
      ${accountChip(site, st)}
    </div>
    ${st.status ? `<div class="gx-ws-note" role="status" data-t="ws-done">${esc(st.status)}</div>` : ''}
    ${st.phase === 'booked' ? `<div class="gx-ws-card">
      <h3 style="margin:0 0 8px;font:700 22px/28px Figtree,Arial,sans-serif">Driver on the way</h3>
      <div class="gx-ws-row"><span><b>${esc(st.driver)}</b><div class="gx-ws-sub">${esc(st.pickup)} → ${esc(st.destination)} · ${esc(st.eta)}</div></span><b>${esc(st.fare)}</b></div>
      <button class="gx-ws-btn warn" data-ax="gx-ub-cancel" data-t="ub-cancel" data-final="1">Cancel ride</button>
    </div>` : `<div class="gx-ws-card">
      <div class="gx-ws-field"><label>Pickup</label><input class="gx-ws-input" data-gx-ws-field="uber:pickup" value="${esc(st.pickup)}"></div>
      <div class="gx-ws-field"><label>Where to?</label><input class="gx-ws-input" data-gx-ws-field="uber:destination" data-t="ub-dest" value="${esc(st.destination)}"></div>
      <div class="gx-ws-tabs">
        <button class="gx-ws-btn sm" data-ax="gx-ub-dest:Dr. Patel · Main St Clinic|$14.50|4 min away">Dr. Patel Clinic</button>
        <button class="gx-ws-btn sm" data-ax="gx-ub-dest:Hillside Market|$11.20|3 min away">Hillside Market</button>
        <button class="gx-ws-btn sm" data-ax="gx-ub-dest:Springfield Library|$9.80|5 min away">Library</button>
      </div>
      <div class="gx-ws-row"><div><b>UberX · Estimated fare</b><div class="gx-ws-sub">Pickup ${esc(st.eta)} · You confirm the ride yourself</div></div><b style="font-size:22px">${esc(st.fare)}</b></div>
      <button class="gx-ws-btn prom" data-ax="gx-ub-request" data-t="ub-request" data-final="1">Request UberX (${esc(st.fare)})</button>
    </div>`}
  </div>`;
}

function renderTaskRabbit(site) {
  const st = webState.taskrabbit;
  if (st.showLogin && !st.signedIn) return loginView(site, st);
  const q = st.query.trim().toLowerCase();
  const filtered = TR_TASKERS.filter((t) => !q || t.trade.toLowerCase().includes(q) || t.name.toLowerCase().includes(q));
  const selected = filtered.find((t) => t.id === st.selectedId) || filtered[0] || TR_TASKERS[0];
  return `<div class="gx-ws">
    <div class="gx-ws-top">
      <div class="gx-ws-brand"><span class="gx-ws-icon" style="background:${site.bg};color:${site.fg}">${axi('wrench', 24, 2.2)}</span><div><h2 class="gx-ws-title">TaskRabbit</h2><div class="gx-ws-sub">Home Services · Assisted by Grace</div></div></div>
      ${accountChip(site, st)}
    </div>
    ${st.status ? `<div class="gx-ws-note" role="status" data-t="ws-done">${esc(st.status)}</div>` : ''}
    ${st.phase === 'booked' ? `<div class="gx-ws-card">
      <h3 style="margin:0 0 8px;font:700 22px/28px Figtree,Arial,sans-serif">Task booked (${esc(st.bookingId)})</h3>
      <div class="gx-ws-row"><div><b>${esc(selected.name)} · ${esc(selected.trade)}</b><div class="gx-ws-sub">${esc(selected.slot)} · ${esc(selected.rate)}</div></div></div>
      <button class="gx-ws-btn warn" data-ax="gx-tr-cancel" data-t="tr-cancel" data-final="1">Cancel booking</button>
    </div>` : `
      <div class="gx-ws-bar">
        <input class="gx-ws-input" data-gx-ws-field="taskrabbit:query" data-t="tr-search" value="${esc(st.query)}" placeholder="Search service or tasker (e.g. Plumber)…">
        <button class="gx-ws-btn sm prom" data-ax="gx-tr-search">${axi('search', 18, 2.2)}Search</button>
      </div>
      <div class="gx-ws-tabs">
        <button class="gx-ws-btn sm" aria-pressed="${st.query === ''}" data-ax="gx-tr-query:">All</button>
        ${['Plumber', 'Handyman', 'House Cleaning'].map((trade) => `<button class="gx-ws-btn sm" aria-pressed="${st.query === trade}" data-ax="gx-tr-query:${esc(trade)}">${esc(trade)}</button>`).join('')}
      </div>
      <div class="gx-ws-card">
        ${filtered.length ? filtered.map((tasker) => `<div class="gx-ws-row"><div><b>${esc(tasker.name)} · ${esc(tasker.trade)}</b><div class="gx-ws-sub">${esc(tasker.rating)} · ${esc(tasker.slot)} · ${esc(tasker.rate)}</div></div><button class="gx-ws-btn sm" aria-pressed="${selected.id === tasker.id}" data-ax="gx-tr-select:${esc(tasker.id)}">${selected.id === tasker.id ? 'Selected' : 'Select'}</button></div>`).join('') : '<div class="gx-ws-sub" style="margin-bottom:10px">No taskers match that search. Tap All to see everyone.</div>'}
        ${filtered.length ? `<button class="gx-ws-btn prom" style="margin-top:8px" data-ax="gx-tr-book" data-t="tr-book" data-final="1">Confirm booking with ${esc(selected.name)}</button>` : ''}
      </div>
    `}
  </div>`;
}

function renderSocial(site, key) {
  const st = webState[key];
  if (st.showLogin && !st.signedIn) return loginView(site, st);
  const q = st.query.trim().toLowerCase();
  const visiblePosts = st.posts.filter((p) => !q || p.title.toLowerCase().includes(q) || p.who.toLowerCase().includes(q) || p.comments.some((c) => c.text.toLowerCase().includes(q)));
  const shareVerb = key === 'facebook' ? 'Reshare' : 'Repost';
  return `<div class="gx-ws">
    <div class="gx-ws-top">
      <div class="gx-ws-brand"><span class="gx-ws-icon" style="background:${site.bg};color:${site.fg}">${axi(site.icon, 24, 2.2)}</span><div><h2 class="gx-ws-title">${esc(site.title)}</h2><div class="gx-ws-sub">Social · Assisted by Grace</div></div></div>
      ${accountChip(site, st)}
    </div>
    ${st.status ? `<div class="gx-ws-note" role="status" data-t="ws-done">${esc(st.status)}</div>` : ''}
    <div class="gx-ws-bar">
      <input class="gx-ws-input" data-gx-ws-field="${key}:query" data-t="soc-search" value="${esc(st.query)}" placeholder="Search family & posts…">
      <button class="gx-ws-btn sm prom" data-ax="gx-soc-search:${key}">${axi('search', 18, 2.2)}Search</button>
      ${st.query ? `<button class="gx-ws-btn sm" data-ax="gx-soc-search-clear:${key}">Clear</button>` : ''}
    </div>
    ${visiblePosts.length ? visiblePosts.map((post, idx) => `<div class="gx-ws-card">
      <div class="gx-ws-sub" style="font-weight:700;color:var(--gx-primary);margin-bottom:4px">${esc(post.who)}</div>
      <div style="font:700 20px/26px Figtree,Arial,sans-serif;margin-bottom:8px">${esc(post.title)}</div>
      <div class="gx-ws-bar">
        <button class="gx-ws-btn sm${post.liked ? ' ok' : ''}" data-ax="gx-soc-like:${key}:${esc(post.id)}">${axi('heart', 18, 2.2)}${post.liked ? 'Liked' : 'Like'}</button>
        ${st.reshareConfirmId === post.id ? `<button class="gx-ws-btn sm prom" data-ax="gx-soc-share-yes:${key}:${esc(post.id)}" data-t="soc-share-yes" data-final="1">Share now</button><button class="gx-ws-btn sm" data-ax="gx-soc-share-no:${key}">Cancel</button>` : `<button class="gx-ws-btn sm" data-ax="gx-soc-share-ask:${key}:${esc(post.id)}" data-t="soc-share-${idx}">${axi('repeat', 18, 2.2)}${post.reshared ? 'Shared' : shareVerb}</button>`}
      </div>
      ${post.comments.length ? `<div style="margin-top:8px">${post.comments.map((c) => `<div class="gx-ws-row"><span><b>${esc(c.who)}:</b> ${esc(c.text)}</span></div>`).join('')}</div>` : ''}
      ${idx === 0 ? `<div style="margin-top:10px">
        <div class="gx-ws-bar" style="margin-bottom:8px">
          <input class="gx-ws-input" data-gx-ws-field="${key}:commentDraft" data-t="soc-comment-box" value="${esc(st.commentDraft)}" placeholder="Write a comment on ${esc(post.who)}’s post…">
        </div>
        <div class="gx-ws-bar" style="margin-bottom:0">
          <button class="gx-ws-btn sm" data-ax="gx-soc-draft:${key}:${esc(post.id)}">${axi('sparkle', 18, 2.2)}Grace draft</button>
          <button class="gx-ws-btn sm prom" data-ax="gx-soc-post:${key}:${esc(post.id)}" data-t="soc-post" data-final="1">${axi('comment', 18, 2.2)}Post</button>
        </div>
      </div>` : ''}
    </div>`).join('') : '<div class="gx-ws-card">No posts match your search. Tap Clear to see all posts.</div>'}
  </div>`;
}

function renderWikipedia(site) {
  const st = webState.wikipedia;
  if (st.showLogin && !st.signedIn) return loginView(site, st);
  const q = st.query.trim().toLowerCase();
  const matches = WIKI_ARTICLES.filter((a) => !q || a.title.toLowerCase().includes(q) || a.summary.toLowerCase().includes(q));
  const article = WIKI_ARTICLES.find((a) => a.id === st.articleId) || WIKI_ARTICLES[0];
  const watched = st.watchlist.includes(article.id);
  const bodySize = st.textSize === 'Large' ? '22px/32px' : st.textSize === 'Small' ? '16px/24px' : '19px/28px';
  return `<div class="gx-ws">
    <div class="gx-ws-top">
      <div class="gx-ws-brand"><span class="gx-ws-icon" style="background:${site.bg};color:${site.fg}">${axi('book', 24, 2.2)}</span><div><h2 class="gx-ws-title">Wikipedia</h2><div class="gx-ws-sub">The Free Encyclopedia · Assisted by Grace</div></div></div>
      ${accountChip(site, st)}
    </div>
    ${st.status ? `<div class="gx-ws-note" role="status" data-t="ws-done">${esc(st.status)}</div>` : ''}
    <div class="gx-ws-bar">
      <input class="gx-ws-input" data-gx-ws-field="wikipedia:query" data-t="wk-search" value="${esc(st.query)}" placeholder="Search Wikipedia articles…">
      <button class="gx-ws-btn prom" data-ax="gx-wk-search" data-t="wk-search-btn">${axi('search', 20, 2.2)}Search</button>
    </div>
    <div class="gx-ws-tabs">
      ${matches.map((a) => `<button class="gx-ws-btn sm" aria-pressed="${a.id === article.id}" data-ax="gx-wk-article:${esc(a.id)}">${esc(a.title)}</button>`).join('')}
    </div>
    <div class="gx-ws-card">
      <div class="gx-ws-top" style="margin-bottom:10px">
        <h3 style="margin:0;font:700 24px/30px Figtree,Arial,sans-serif">${esc(article.title)}</h3>
        <div class="gx-ws-bar" style="margin-bottom:0">
          ${['Small', 'Standard', 'Large'].map((sz) => `<button class="gx-ws-btn sm" aria-pressed="${st.textSize === sz}" data-ax="gx-wk-size:${sz}">${sz}</button>`).join('')}
          <button class="gx-ws-btn sm${watched ? ' ok' : ''}" data-ax="gx-wk-watch:${esc(article.id)}" data-t="wk-watch">${watched ? 'Watching ★' : 'Watch ☆'}</button>
        </div>
      </div>
      <div class="gx-ws-tabs" style="margin-bottom:10px">
        ${article.sections.map((sec) => `<button class="gx-ws-btn sm" aria-pressed="${st.section === sec}" data-ax="gx-wk-sec:${esc(sec)}">${esc(sec)}</button>`).join('')}
      </div>
      <p style="margin:0;font:500 ${bodySize} Figtree,Arial,sans-serif;color:var(--gx-foreground)"><b>${esc(st.section)}:</b> ${esc(article.summary)}</p>
    </div>
  </div>`;
}

function renderCustomSite(site) {
  return `<div class="gx-ws">
    <div class="gx-ws-top">
      <div class="gx-ws-brand"><span class="gx-ws-icon" style="background:${site.bg};color:${site.fg}">${axi(site.icon || 'globe', 24, 2.2)}</span><div><h2 class="gx-ws-title">${esc(site.title)}</h2><div class="gx-ws-sub">${esc(site.host)} · Tap Add to Home above to pin a quarter tile</div></div></div>
    </div>
    <div class="gx-ws-card">
      <h3 style="margin:0 0 8px;font:700 22px/28px Figtree,Arial,sans-serif">Welcome to ${esc(site.title)}</h3>
      <p style="margin:0;font:500 18px/26px Figtree,Arial,sans-serif;color:var(--gx-muted-foreground)">Any website you visit in Grace’s browser can be saved as a Home quarter tile using the Add to Home button in the top bar, and Grace can highlight buttons or help fill fields here too.</p>
    </div>
  </div>`;
}

function guideForSite(site) {
  const st = webState[site.id];
  if (!st) return null;
  if (st.showLogin && !st.signedIn) {
    const pw = LAYER.need('passwords');
    const hasSaved = !!(pw && pw.lookupByHost && pw.lookupByHost(site.host));
    if (st.user && st.pass) return { target: 'ws-signin', kind: 'instruction', title: 'Tap Sign in' };
    return hasSaved
      ? { target: 'ws-pwfill', kind: 'instruction', title: `Tap Fill ${site.title} login` }
      : { target: 'ws-user', kind: 'instruction', title: 'Tap here, then type' };
  }
  if (site.id === 'youtube') {
    if (!st.playingId) return { target: 'yt-item-0', kind: 'instruction', title: 'Tap a video to watch' };
    if (st.status) return { target: 'ws-done', kind: 'confirm', title: 'Done' };
    return { target: 'yt-fav-btn', kind: 'point', title: '' };
  }
  if (site.id === 'spotify') {
    if (!st.trackId && st.tab === 'search') return { target: 'sp-item-0', kind: 'instruction', title: 'Tap Play' };
    return st.status ? { target: 'ws-done', kind: 'confirm', title: 'Done' } : null;
  }
  if (site.id === 'instacart') {
    if (st.ordered) return { target: 'ws-done', kind: 'confirm', title: 'Order confirmed' };
    if (st.step === 'checkout') return { target: 'ic-pay', kind: 'instruction', title: 'Tap Place order & Pay' };
    return st.cart.length ? { target: 'ic-checkout', kind: 'instruction', title: 'Tap Checkout' } : null;
  }
  if (site.id === 'uber') {
    if (st.phase === 'booked') return { target: 'ws-done', kind: 'confirm', title: 'Ride confirmed' };
    return { target: 'ub-request', kind: 'instruction', title: 'Tap Request UberX' };
  }
  if (site.id === 'taskrabbit') {
    if (st.phase === 'booked') return { target: 'ws-done', kind: 'confirm', title: 'Booking confirmed' };
    return { target: 'tr-book', kind: 'instruction', title: 'Tap Confirm booking' };
  }
  if (site.id === 'facebook' || site.id === 'instagram') {
    if (st.reshareConfirmId) return { target: 'soc-share-yes', kind: 'instruction', title: 'Tap Share now' };
    if (st.commentDraft.trim()) return { target: 'soc-post', kind: 'instruction', title: 'Tap Post' };
    if (st.status) return { target: 'ws-done', kind: 'confirm', title: 'Done' };
  }
  return null;
}

function signInGuide(site) {
  const saved = LAYER.need('passwords')?.lookupByHost(site.host);
  return saved
    ? `Here’s ${site.title}. Tap Fill ${site.title} login, then tap Sign in yourself.`
    : `Here’s ${site.title}. Open Passwords or enter your details, then tap Sign in yourself.`;
}

function makeBrowserSpec(site) {
  return {
    id: site.id,
    host: site.host,
    name: site.title,
    brand: site.brand || site.title,
    letter: site.letter || site.title[0] || 'W',
    color: site.fg || 'var(--gx-primary)',
    url: site.url,
    subtitle: site.subtitle || 'Website',
    tab: () => site.title,
    address: () => site.host,
    render: () => {
      if (site.id === 'youtube') return renderYoutube(site);
      if (site.id === 'spotify') return renderSpotify(site);
      if (site.id === 'instacart') return renderInstacart(site);
      if (site.id === 'uber') return renderUber(site);
      if (site.id === 'taskrabbit') return renderTaskRabbit(site);
      if (site.id === 'facebook' || site.id === 'instagram') return renderSocial(site, site.id);
      if (site.id === 'wikipedia') return renderWikipedia(site);
      return renderCustomSite(site);
    },
    describe: () => `${site.title} (${site.host}) is open in Grace’s browser. Grace highlights and helps fill fields; Margaret always taps Sign in, Pay, Request ride, Confirm booking, Share, or Post herself.`,
    guide: () => guideForSite(site),
    opened: () => {
      resetPageScroll();
      const st = webState[site.id];
      const pages = LAYER.need('browserPages');
      if (!st || !pages) return;
      if (st.showLogin && !st.signedIn) {
        pages.reply(`[Event] Margaret opened ${site.title} from Home.`, signInGuide(site), { open: false });
      }
    },
  };
}

function openShortcutSite(id, options = {}) {
  const site = knownSiteById(id);
  const pages = LAYER.need('browserPages');
  if (!site || !pages) return;
  if (!X.online) {
    LAYER.tell({ i: axi('wifi', 30, 2.2), c: 'err', t: 'No internet right now', l: `${site.title} needs the internet.` });
    return;
  }
  if (site.host === billSite.host) {
    pages.open(billSite.id);
    return;
  }
  if (id === 'uber' && options.destination) {
    webState.uber.destination = options.destination;
  }
  if (id === 'taskrabbit' && options.search) {
    webState.taskrabbit.query = options.search;
  }
  pages.open(site.id, makeBrowserSpec(site));
}

function activeBrowserSite() {
  const pages = LAYER.need('browserPages');
  const active = pages && pages.activePage ? pages.activePage() : null;
  if (!active && S.page === 'account') return billSite;
  if (!active || !active.host) return null;
  return knownSiteById(active.id) || { id: active.id, title: active.name, subtitle: active.subtitle || 'Website', url: active.url || `https://${active.host}/`, host: active.host, icon: 'globe', bg: 'var(--gx-accent)', fg: 'var(--gx-primary)', letter: active.letter || active.name[0] || 'W' };
}

function paintToolbar() {
  const bar = document.querySelector('#bwin .bz-bar');
  if (!bar) return;
  const existing = bar.querySelector('.gx-bz-ctx');
  const site = S.view === 'browser' && !S.browserClosed && X.online ? activeBrowserSite() : null;
  if (!site) {
    if (existing) existing.remove();
    return;
  }
  const st = webState[site.id];
  const pw = LAYER.need('passwords');
  const savedLogin = st && st.showLogin && !st.signedIn && !(st.user && st.pass) && pw && pw.lookupByHost ? pw.lookupByHost(site.host) : null;
  let html = '';
  if (savedLogin) {
    html = `<button class="gx-bz-ctx gx-bz-login" data-t="ws-pwfill" data-story='spec/app/browserControls.md, "Story: Offer one clear contextual toolbar action for login assist or Home shortcuts"' data-quint="browserToolbarAction" data-ax="gx-ws-fill-login:${esc(site.id)}">${axi('key', 18, 2.2)}Fill ${esc(site.title)} login</button>`;
  } else if (st && st.showLogin && !st.signedIn && !(st.user && st.pass)) {
    html = `<button class="gx-bz-ctx gx-bz-login" data-story='spec/app/browserControls.md, "Story: Offer one clear contextual toolbar action for login assist or Home shortcuts"' data-quint="browserToolbarAction" data-ax="gx-shortcut-passwords">Open Passwords</button>`;
  } else if (!findShortcutByHost(site.host) && shortcuts.length < MAX_SHORTCUTS && /^https:\/\//i.test(site.url)) {
    html = `<button class="gx-bz-ctx gx-bz-home" data-story='spec/app/browserControls.md, "Story: Offer one clear contextual toolbar action for login assist or Home shortcuts"' data-quint="browserToolbarAction" data-ax="gx-shortcut-add-open:${esc(site.id)}">${axi('plus', 18, 2.4)}Add to Home</button>`;
  } else {
    if (existing) existing.remove();
    return;
  }
  if (existing) {
    if (existing.outerHTML !== html) existing.outerHTML = html;
  } else {
    bar.insertAdjacentHTML('beforeend', html);
  }
}

const shortcutStorage = 'grace:prototype:home-shortcuts:1';
function shortcutFrom(input) {
  if (!input || typeof input.url !== 'string' || typeof input.title !== 'string' || !input.title.trim()) return null;
  const parsed = URL.parse(input.url);
  if (!parsed || parsed.username || parsed.password || parsed.protocol !== 'https:') return null;
  const host = normalizeHost(parsed.hostname);
  const title = input.title.trim();
  const preset = [...DEFAULT_SHORTCUTS, ...EXTRA_SITES, billSite].find((site) => site.host === host);
  return {
    ...(preset || { id: 'custom-' + host, icon: 'globe', bg: 'var(--gx-accent)', fg: 'var(--gx-primary)', letter: title[0].toUpperCase(), brand: title }),
    title,
    subtitle: typeof input.subtitle === 'string' && input.subtitle.trim() || host,
    host,
    url: parsed.href,
  };
}

function loadShortcuts() {
  try {
    const saved = JSON.parse(localStorage.getItem(shortcutStorage));
    if (!Array.isArray(saved) || saved.length > MAX_SHORTCUTS) return;
    const entries = saved.map(shortcutFrom);
    if (entries.some((item) => !item) || new Set(entries.map((item) => shortcutDomain(item.host))).size !== entries.length) return;
    shortcuts.splice(0, shortcuts.length, ...entries);
  } catch {
    return;
  }
}
loadShortcuts();

function saveShortcuts() {
  LAYER.reflowHome();
  try {
    localStorage.setItem(shortcutStorage, JSON.stringify(shortcuts.map(({ title, subtitle, url }) => ({ title, subtitle, url }))));
  } catch {
    LAYER.tell({ t: 'Changes are only available until you close the preview.' });
  }
}

function addShortcutEntry(input) {
  const entry = shortcutFrom(input);
  if (!entry) return { ok: false, reason: 'invalid' };
  const cleanHost = entry.host;
  if (findShortcutByHost(cleanHost)) {
    LAYER.tell({ i: axi('check', 30, 2.2), c: '', t: 'Already on Home', l: cleanHost });
    return { ok: false, reason: 'duplicate' };
  }
  if (shortcuts.length >= MAX_SHORTCUTS) {
    LAYER.tell({ i: axi('globe', 30, 2.2), c: '', t: `Home shortcuts is full (${MAX_SHORTCUTS})`, l: 'Remove a shortcut in Settings → Home shortcuts to add a new one.' });
    return { ok: false, reason: 'full' };
  }
  shortcuts.push(entry);
  saveShortcuts();
  LAYER.tell({ t: `Added ${entry.title} to Home`, l: entry.subtitle });
  return { ok: true, entry };
}

function removeShortcutById(id) {
  const index = shortcuts.findIndex((entry) => entry.id === id);
  if (index < 0) return false;
  const [removed] = shortcuts.splice(index, 1);
  settingsState.confirmRemoveId = null;
  saveShortcuts();
  LAYER.tell({ t: `Removed ${removed.title} from Home`, l: 'You can add it again anytime.' });
  return true;
}

function restoreDefaultShortcuts() {
  let added = 0;
  DEFAULT_SHORTCUTS.forEach((def) => {
    if (shortcuts.length < MAX_SHORTCUTS && !findShortcutByHost(def.host)) {
      shortcuts.push({ ...def });
      added += 1;
    }
  });
  if (added > 0) {
    saveShortcuts();
    LAYER.tell({ t: 'Default shortcuts restored', l: `${shortcuts.length} shortcuts on Home` });
  }
}

LAYER.dialog('shortcut-add', () => {
  if (dialogState.kind === 'add' || dialogState.kind === 'edit') {
    const editing = dialogState.kind === 'edit';
    return `<div class="a-h">${editing ? 'Edit shortcut' : 'Add to Home'}</div>
      <div class="a-b" style="margin-top:8px">${esc(dialogState.host)}</div>
      <div class="gx-dlg-f"><label for="gx-sc-name">Name</label><input id="gx-sc-name" class="gx-ws-input" data-gx-sc-input="title" value="${esc(dialogState.title)}"></div>
      <div class="gx-dlg-f"><label for="gx-sc-sub">Label</label><input id="gx-sc-sub" class="gx-ws-input" data-gx-sc-input="subtitle" value="${esc(dialogState.subtitle)}"></div>
      ${dialogState.error ? `<div class="gx-ws-err" role="alert">${esc(dialogState.error)}</div>` : ''}
      <div class="a-btns" style="margin-top:20px"><button class="a-btn prom" data-story='spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"' data-quint="${editing ? 'editShortcut' : 'addShortcut'}" data-ax="gx-shortcut-add-save">${editing ? 'Save changes' : 'Add to Home'}</button><button class="a-btn" data-ax="gx-shortcut-dlg-close">Cancel</button></div>`;
  }
  if (dialogState.kind === 'app') {
    return `<div class="a-h">Open the Spotify app or the website?</div>
      ${dialogState.error ? `<div class="gx-ws-err" role="alert">${esc(dialogState.error)}</div>` : '<div class="a-b" style="margin-top:8px">Grace can’t see or help inside the Spotify app. When you finish there, open Grace again to come back.</div>'}
      <div class="a-btns" style="margin-top:20px"><button class="a-btn prom" data-story='spec/app/shortcuts.md, "Story: Choose the Spotify app where my tablet has it"' data-quint="opensTheApp" data-ax="gx-shortcut-app-open">Open the Spotify app</button><button class="a-btn" data-story='spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"' data-quint="openShortcut" data-ax="gx-shortcut-app-website">Use the website</button><button class="a-btn" data-ax="gx-shortcut-dlg-close">Not now</button></div>`;
  }
  return '';
});

LAYER.settings('Home shortcuts', {
  icon: 'globe',
  render: () => {
    const missingDefaults = DEFAULT_SHORTCUTS.some((def) => !findShortcutByHost(def.host));
    const rows = shortcuts.length
      ? shortcuts.map((item) => {
          const media = mediaFor(item);
          const badge = media && media.favicon
            ? `<span class="gx-set-sc-badge" style="background:var(--gx-card);box-shadow:0 0 0 1px var(--gx-border)"><img src="${media.favicon}" alt="" style="width:28px;height:28px;object-fit:contain"></span>`
            : `<span class="gx-set-sc-badge" style="background:${item.bg};color:${item.fg}">${axi(item.icon || 'globe', 24, 2.2)}</span>`;
          return `<div class="gx-set-sc-row" data-proto-id="settings-shortcut-${esc(item.id)}">
          ${badge}
          <div class="gx-set-sc-info"><div class="gx-set-sc-title">${esc(item.title)}</div><div class="gx-set-sc-sub">${esc(item.subtitle)} · ${esc(item.host)}</div></div>
          <div class="gx-set-sc-acts">${settingsState.confirmRemoveId === item.id
            ? `<button class="gx-ws-btn sm warn" data-story='spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"' data-quint="removeShortcut" data-ax="gx-shortcut-set-remove:${esc(item.id)}">Remove</button><button class="gx-ws-btn sm" data-ax="gx-shortcut-set-cancel">Cancel</button>`
            : `<button class="gx-ws-btn sm" data-story='spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"' data-quint="editShortcut" data-ax="gx-shortcut-rename:${esc(item.id)}" aria-label="Edit ${esc(item.title)}">Edit</button><button class="gx-ws-btn sm" aria-label="Remove ${esc(item.title)}" data-ax="gx-shortcut-set-confirm:${esc(item.id)}">Remove</button>`}</div>
        </div>`;
        }).join('')
      : '<div class="gx-ws-card"><div class="gx-set-sc-title">No shortcuts on Home</div><div class="gx-set-sc-sub" style="margin-top:6px">Open any website in Internet and tap Add to Home, or restore defaults below.</div></div>';
    return `<div style="max-width:760px;padding-bottom:128px">
      <p class="a-s" style="margin:0 0 18px">${shortcuts.length} of ${MAX_SHORTCUTS} shortcuts. ${shortcuts.length === MAX_SHORTCUTS ? 'Remove a shortcut to make room.' : 'To add a website, open it in Internet and tap Add to Home.'}</p>
      ${rows}
      ${missingDefaults && shortcuts.length < MAX_SHORTCUTS ? `<div style="margin-top:18px"><button class="a-btn prom" data-story='spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"' data-quint="restoreDefaultShortcuts" data-ax="gx-shortcut-restore">Restore default shortcuts</button></div>` : ''}
    </div>`;
  },
});

document.addEventListener('input', (event) => {
  const scInput = event.target.closest && event.target.closest('[data-gx-sc-input]');
  if (scInput) {
    dialogState[scInput.dataset.gxScInput] = scInput.value;
    if (scInput.dataset.gxScInput === 'title' && dialogState.error && scInput.value.trim()) {
      dialogState.error = '';
    }
    return;
  }
  const wsInput = event.target.closest && event.target.closest('[data-gx-ws-field]');
  if (wsInput) {
    const [siteId, field] = wsInput.dataset.gxWsField.split(':');
    if (webState[siteId]) webState[siteId][field] = field === 'pass' && wsInput.value ? '••••••••••' : wsInput.value;
  }
});

function closeShortcutDialog() {
  dialogState.kind = null;
  dialogState.error = '';
  $('axScrim').innerHTML = '';
}

LAYER.act('shortcut-open', (id) => {
  if (shortcutDomain(findShortcutById(id)?.host || '') === 'spotify.com' && spotifyApp.onTablet) {
    Object.assign(dialogState, { kind: 'app', siteId: id, error: '' });
    return;
  }
  openShortcutSite(id);
  return false;
});
LAYER.act('shortcut-edit', () => {
  S.view = 'settings';
  X.set.page = 'Home shortcuts';
  resetPageScroll();
});
LAYER.act('shortcut-add-open', () => {
  const site = activeBrowserSite();
  if (!site) return false;
  Object.assign(dialogState, { kind: 'add', siteId: site.id, title: site.title, subtitle: site.subtitle || 'Website', url: site.url, host: site.host, error: '' });
});
LAYER.act('shortcut-add-save', () => {
  if (!dialogState.title.trim()) {
    dialogState.error = 'Enter a name for this shortcut.';
    $('axScrim').innerHTML = '';
    return;
  }
  if (dialogState.kind === 'edit') {
    const entry = findShortcutById(dialogState.siteId);
    if (!entry) return;
    entry.title = dialogState.title.trim();
    entry.subtitle = dialogState.subtitle.trim() || entry.host;
    saveShortcuts();
  } else {
    if (activeBrowserSite()?.url !== dialogState.url || !addShortcutEntry({ id: dialogState.siteId, title: dialogState.title, subtitle: dialogState.subtitle, url: dialogState.url, host: dialogState.host }).ok) {
      dialogState.error = 'Check the website and try again.';
      return;
    }
  }
  dialogState.kind = null;
  dialogState.error = '';
  $('axScrim').innerHTML = '';
});
LAYER.act('shortcut-passwords', () => LAYER.open('passwords'));
LAYER.act('shortcut-rename', (id) => {
  const site = findShortcutById(id);
  if (!site) return false;
  settingsState.confirmRemoveId = null;
  Object.assign(dialogState, { kind: 'edit', siteId: id, title: site.title, subtitle: site.subtitle, url: site.url, host: site.host, error: '' });
});
LAYER.act('shortcut-dlg-close', closeShortcutDialog);
LAYER.act('shortcut-app-open', () => {
  if (!spotifyApp.opens) {
    dialogState.error = 'The Spotify app did not open. You can use the website instead.';
    return;
  }
  closeShortcutDialog();
  LAYER.tell({ t: 'The Spotify app opened', l: 'Margaret is in Spotify’s own app' });
});
LAYER.act('shortcut-app-website', () => {
  closeShortcutDialog();
  openShortcutSite(dialogState.siteId);
  return false;
});
LAYER.states('Spotify', () => [
  { label: spotifyApp.onTablet ? 'Spotify’s own app is not here' : 'Spotify’s own app is here', run: () => { spotifyApp.onTablet = !spotifyApp.onTablet; } },
  { label: spotifyApp.opens ? 'Spotify’s own app fails to open' : 'Spotify’s own app opens', run: () => { spotifyApp.opens = !spotifyApp.opens; } },
]);
LAYER.act('shortcut-set-confirm', (id) => {
  settingsState.confirmRemoveId = id;
});
LAYER.act('shortcut-set-cancel', () => {
  settingsState.confirmRemoveId = null;
});
LAYER.act('shortcut-set-remove', (id) => {
  if (settingsState.confirmRemoveId === id) removeShortcutById(id);
});
LAYER.act('shortcut-restore', () => {
  restoreDefaultShortcuts();
});

LAYER.act('ws-fill-login', (siteId) => {
  const st = webState[siteId];
  const site = knownSiteById(siteId);
  const pw = LAYER.need('passwords');
  const saved = site && pw && pw.lookupByHost ? pw.lookupByHost(site.host) : null;
  if (!st || !saved) return false;
  st.loginError = '';
  st.user = saved.user;
  st.pass = '••••••••••';
  resetPageScroll();
  const pages = LAYER.need('browserPages');
  if (pages) pages.reply(`[What Margaret just did on the page] Margaret tapped Fill ${site.title} login. Passwords filled her login safely; Grace cannot see it.`, `Your saved ${site.title} login is filled in. Tap Sign in yourself.`);
});
LAYER.act('ws-signin', (siteId) => {
  const st = webState[siteId];
  const site = knownSiteById(siteId);
  if (!st || !site) return false;
  if (!st.user.trim() || !st.pass) {
    st.loginError = 'Choose your saved login or enter your username and password.';
    return;
  }
  st.signedIn = true;
  st.showLogin = false;
  st.loginError = '';
  st.pass = '';
  st.status = `Signed in to ${site.title}.`;
  resetPageScroll();
});
LAYER.act('ws-signout', (siteId) => {
  const st = webState[siteId];
  const site = knownSiteById(siteId);
  if (!st || !site) return false;
  st.signedIn = false;
  st.showLogin = true;
  st.user = '';
  st.pass = '';
  st.status = `Signed out of ${site.title}.`;
  resetPageScroll();
});
LAYER.act('ws-skip-login', (siteId) => {
  if (webState[siteId]) webState[siteId].showLogin = false;
  resetPageScroll();
});
LAYER.act('ws-open-login', (siteId) => {
  if (webState[siteId]) webState[siteId].showLogin = true;
  resetPageScroll();
});

LAYER.act('yt-search', () => { webState.youtube.tab = 'browse'; webState.youtube.status = ''; resetPageScroll(); });
LAYER.act('yt-tab', (tab) => { webState.youtube.tab = tab; webState.youtube.status = ''; resetPageScroll(); });
LAYER.act('yt-preset', (q) => { webState.youtube.query = q; webState.youtube.tab = 'browse'; resetPageScroll(); });
LAYER.act('yt-play', (id) => { webState.youtube.playingId = id; webState.youtube.paused = false; webState.youtube.fullscreen = false; webState.youtube.status = ''; resetPageScroll(); });
LAYER.act('yt-toggle-play', () => { webState.youtube.paused = !webState.youtube.paused; });
LAYER.act('yt-vol', (delta) => { webState.youtube.muted = false; webState.youtube.volume = Math.max(0, Math.min(100, webState.youtube.volume + Number(delta))); });
LAYER.act('yt-mute', () => { webState.youtube.muted = !webState.youtube.muted; });
LAYER.act('yt-cc', () => { webState.youtube.captions = !webState.youtube.captions; });
LAYER.act('yt-fs', () => { webState.youtube.fullscreen = !webState.youtube.fullscreen; resetPageScroll(); });
LAYER.act('yt-fav', (id) => {
  const favs = webState.youtube.favorites;
  const at = favs.indexOf(id);
  if (at >= 0) { favs.splice(at, 1); webState.youtube.status = 'Removed from Favorites.'; }
  else { favs.push(id); webState.youtube.status = 'Saved to Favorites.'; }
  resetPageScroll();
});

LAYER.act('sp-search', () => { webState.spotify.tab = 'search'; resetPageScroll(); });
LAYER.act('sp-tab', (tab) => { webState.spotify.tab = tab; resetPageScroll(); });
LAYER.act('sp-play', (id) => { webState.spotify.trackId = id; webState.spotify.paused = false; webState.spotify.status = ''; resetPageScroll(); });
LAYER.act('sp-toggle', () => { webState.spotify.paused = !webState.spotify.paused; });
LAYER.act('sp-vol', (delta) => { webState.spotify.muted = false; webState.spotify.volume = Math.max(0, Math.min(100, webState.spotify.volume + Number(delta))); });
LAYER.act('sp-mute', () => { webState.spotify.muted = !webState.spotify.muted; });
LAYER.act('sp-like', (id) => {
  const list = webState.spotify.liked;
  const at = list.indexOf(id);
  if (at >= 0) list.splice(at, 1);
  else { list.push(id); webState.spotify.status = 'Added to Liked Songs.'; }
});
LAYER.act('sp-selpl', (id) => { webState.spotify.activePlaylistId = id; });
LAYER.act('sp-addpl', (id) => {
  const pl = webState.spotify.playlists.find((entry) => entry.id === webState.spotify.activePlaylistId) || webState.spotify.playlists[0];
  if (pl && !pl.tracks.includes(id)) pl.tracks.push(id);
  webState.spotify.status = `Added to ${pl.name}.`;
});
LAYER.act('sp-create-pl', () => {
  const name = webState.spotify.newPlaylist.trim() || `Playlist ${webState.spotify.playlists.length + 1}`;
  const id = `pl-${webState.spotify.playlists.length + 1}`;
  webState.spotify.playlists.push({ id, name, tracks: [] });
  webState.spotify.activePlaylistId = id;
  webState.spotify.newPlaylist = '';
  webState.spotify.status = `Created playlist “${name}”.`;
});

LAYER.act('ic-store', (id) => { webState.instacart.storeId = id; });
LAYER.act('ic-search', () => { resetPageScroll(); });
LAYER.act('ic-search-clear', () => { webState.instacart.query = ''; resetPageScroll(); });
LAYER.act('ic-add', (id) => {
  const row = webState.instacart.cart.find((r) => r.id === id);
  if (row) row.qty += 1;
  else webState.instacart.cart.push({ id, qty: 1 });
});
LAYER.act('ic-rem', (id) => { webState.instacart.cart = webState.instacart.cart.filter((r) => r.id !== id); });
LAYER.act('ic-clear-ask', () => { webState.instacart.clearConfirm = true; });
LAYER.act('ic-clear-no', () => { webState.instacart.clearConfirm = false; });
LAYER.act('ic-clear-yes', () => { webState.instacart.cart = []; webState.instacart.clearConfirm = false; });
LAYER.act('ic-step', (step) => {
  webState.instacart.step = step;
  resetPageScroll();
  if (step === 'checkout') {
    const pages = LAYER.need('browserPages');
    if (pages) pages.reply('[Event] Margaret opened Instacart checkout.', 'Check your items and total, then tap Place order & Pay.', { open: true });
    S.guide = { target: 'ic-pay', kind: 'instruction', title: 'Tap Place order & Pay', detail: '', scrollUntil: Date.now() + 20000 };
    queueMicrotask(() => {
      S.guide = { target: 'ic-pay', kind: 'instruction', title: 'Tap Place order & Pay', detail: '', scrollUntil: Date.now() + 20000 };
      G.render();
    });
  }
});
LAYER.act('ic-pay', () => { webState.instacart.ordered = true; webState.instacart.orderId = 'IC-4821'; resetPageScroll(); });
LAYER.act('ic-reset', () => { webState.instacart.ordered = false; webState.instacart.step = 'shop'; resetPageScroll(); });

LAYER.act('ub-dest', (value) => {
  const [destination, fare, eta] = value.split('|');
  Object.assign(webState.uber, { destination, fare, eta });
});
LAYER.act('ub-request', () => {
  webState.uber.phase = 'booked';
  webState.uber.status = `UberX requested to ${webState.uber.destination}. ${webState.uber.driver} is ${webState.uber.eta}.`;
  resetPageScroll();
});
LAYER.act('ub-cancel', () => {
  webState.uber.phase = 'plan';
  webState.uber.status = 'Ride cancelled.';
  resetPageScroll();
});

LAYER.act('tr-search', () => { resetPageScroll(); });
LAYER.act('tr-query', (trade) => { webState.taskrabbit.query = trade; resetPageScroll(); });
LAYER.act('tr-select', (id) => { webState.taskrabbit.selectedId = id; });
LAYER.act('tr-book', () => {
  const chosen = TR_TASKERS.find((t) => t.id === webState.taskrabbit.selectedId) || TR_TASKERS[0];
  webState.taskrabbit.phase = 'booked';
  webState.taskrabbit.bookingId = 'TR-904';
  webState.taskrabbit.status = `Booked ${chosen.name} (${chosen.trade}) for ${chosen.slot}.`;
  resetPageScroll();
});
LAYER.act('tr-cancel', () => {
  webState.taskrabbit.phase = 'browse';
  webState.taskrabbit.status = 'Booking cancelled.';
  resetPageScroll();
});

LAYER.act('soc-search', () => { resetPageScroll(); });
LAYER.act('soc-search-clear', (key) => { if (webState[key]) webState[key].query = ''; resetPageScroll(); });
LAYER.act('soc-like', (value) => {
  const [key, postId] = value.split(':');
  const post = webState[key] && webState[key].posts.find((p) => p.id === postId);
  if (post) post.liked = !post.liked;
});
LAYER.act('soc-share-ask', (value) => {
  const [key, postId] = value.split(':');
  if (webState[key]) webState[key].reshareConfirmId = postId;
});
LAYER.act('soc-share-no', (key) => {
  if (webState[key]) webState[key].reshareConfirmId = null;
});
LAYER.act('soc-share-yes', (value) => {
  const [key, postId] = value.split(':');
  const st = webState[key];
  const post = st && st.posts.find((p) => p.id === postId);
  if (!st || !post) return;
  st.reshareConfirmId = null;
  post.reshared = true;
  st.status = key === 'facebook' ? 'Shared to your feed.' : 'Reposted to your profile.';
  resetPageScroll();
});
LAYER.act('soc-draft', (value) => {
  const [key, postId] = value.split(':');
  const st = webState[key];
  const post = st && st.posts.find((p) => p.id === postId);
  if (!st) return;
  if (post && post.id === 'fb-2') st.commentDraft = 'Sounds wonderful, I will plan to be there!';
  else if (post && post.id === 'fb-3') st.commentDraft = 'Those tomatoes look delicious, Robert!';
  else if (post && post.id === 'ig-2') st.commentDraft = 'What a beautiful sunrise, Sarah!';
  else if (post && post.id === 'ig-3') st.commentDraft = 'That loaf looks crisp and warm, thank you!';
  else st.commentDraft = key === 'facebook' ? 'These roses look lovely, Susan!' : 'You sound wonderful, Lily!';
});
LAYER.act('soc-post', (value) => {
  const [key, postId] = value.split(':');
  const st = webState[key];
  const post = st && st.posts.find((p) => p.id === postId);
  const text = st ? st.commentDraft.trim() : '';
  if (!post || !text) return false;
  post.comments.push({ who: 'Margaret', text });
  st.commentDraft = '';
  st.status = 'Comment posted.';
  resetPageScroll();
});
LAYER.act('wk-search', () => { resetPageScroll(); });
LAYER.act('wk-article', (id) => { webState.wikipedia.articleId = id; webState.wikipedia.section = 'Overview'; webState.wikipedia.status = ''; resetPageScroll(); });
LAYER.act('wk-sec', (sec) => { webState.wikipedia.section = sec; });
LAYER.act('wk-size', (sz) => { webState.wikipedia.textSize = sz; webState.wikipedia.status = `Text size set to ${sz}.`; });
LAYER.act('wk-watch', (id) => {
  const list = webState.wikipedia.watchlist;
  const idx = list.indexOf(id);
  if (idx >= 0) { list.splice(idx, 1); webState.wikipedia.status = 'Removed from Watchlist.'; }
  else { list.push(id); webState.wikipedia.status = 'Added to Watchlist.'; }
});

EXTRA_SITES.forEach((site) => {
  const pages = LAYER.need('browserPages');
  if (pages && pages.register) pages.register(site.id, makeBrowserSpec(site));
});

const newTabObserver = new MutationObserver(() => {
  const recent = $('pg') && $('pg').querySelector('.gx-recent');
  if (!recent) return;
  EXTRA_SITES.forEach((site) => {
    if (recent.querySelector(`[data-ax="gx-shortcut-open:${site.id}"], [data-ax="gx-site:${site.id}"]`)) return;
    recent.insertAdjacentHTML('beforeend', `<button class="gx-tile" data-story='spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"' data-quint="openShortcut" data-ax="gx-shortcut-open:${esc(site.id)}" aria-label="${esc(`${site.title}, ${site.host}`)}"><span class="gx-fav" style="background:${site.fg}">${esc(site.letter)}</span>${esc(site.title)}</button>`);
  });
});
if ($('pg')) newTabObserver.observe($('pg'), { childList: true, subtree: true });

LAYER.canned((lower) => {
  const match = [...DEFAULT_SHORTCUTS, ...EXTRA_SITES].find((site) => new RegExp(`\\b${site.id}\\b|\\b${site.title.toLowerCase()}\\b`).test(lower));
  if (!match) return null;
  if (!X.online) return `${match.title} needs the internet.`;
  openShortcutSite(match.id);
  const st = webState[match.id];
  if (st && st.showLogin && !st.signedIn) return signInGuide(match);
  return `Here’s ${match.title}. I’ll highlight each step for you, and you tap any final button yourself.`;
});

LAYER.rule('*', 'HOME SHORTCUTS & UNIVERSAL ASSISTIVE BROWSER: Home has quarter-tile shortcuts in clusters with a Shortcuts header and Edit button for YouTube (Videos), Spotify (Music), Instacart (Delivery), Uber (Rides), TaskRabbit (Home Services), Facebook (Social), Instagram (Social), and Wikipedia (Encyclopedia), plus any website Margaret pins via Add to Home. On EVERY website, you may highlight, scroll, and help fill non-secret fields, and offer Fill <Site> login from Passwords — but Margaret ALWAYS taps Sign in, Sign out, Place order & Pay, Request UberX, Cancel ride, Confirm booking, Cancel booking, Share now, and Post herself.');

LAYER.states('Home shortcuts', () => [
  {
    label: 'Defaults (8 tiles)',
    run: () => {
      shortcuts.splice(0, shortcuts.length, ...DEFAULT_SHORTCUTS.map((entry) => ({ ...entry })));
      saveShortcuts();
    },
  },
  {
    label: 'Add Allrecipes (9 tiles)',
    run: () => {
      addShortcutEntry(EXTRA_SITES[0]);
    },
  },
  {
    label: 'Keep 4 tiles (one group)',
    run: () => {
      shortcuts.splice(0, shortcuts.length, ...DEFAULT_SHORTCUTS.slice(0, 4).map((entry) => ({ ...entry })));
      saveShortcuts();
    },
  },
  {
    label: 'Keep 2 tiles (1×2 stack)',
    run: () => {
      shortcuts.splice(0, shortcuts.length, ...DEFAULT_SHORTCUTS.slice(0, 2).map((entry) => ({ ...entry })));
      saveShortcuts();
    },
  },
  {
    label: 'Remove all shortcuts (0)',
    run: () => {
      shortcuts.splice(0, shortcuts.length);
      saveShortcuts();
    },
  },
]);

LAYER.provide('shortcuts', {
  list: () => shortcuts.map((entry) => ({ ...entry })),
  chunk: (index) => shortcuts.slice(index * 4, index * 4 + 4),
  renderCluster,
  open: openShortcutSite,
  add: addShortcutEntry,
  remove: removeShortcutById,
  restoreDefaults: restoreDefaultShortcuts,
  paintToolbar,
});
