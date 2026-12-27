const { S, X, AXP, PHOTO, esc, axi } = G;

Object.assign(AXP, {
  pause: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
  cc: '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M10 10.2a2.5 2.5 0 1 0 0 3.6"/><path d="M17 10.2a2.5 2.5 0 1 0 0 3.6"/>',
  radio: '<path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/>',
  next: '<path d="m5 4 10 8-10 8z"/><path d="M19 5v14"/>',
});

const STATIONS = {
  news: { name: 'Springfield News 1020', genre: 'News', mark: '1020', from: '--gx-avatar-2', to: '--gx-site-brand' },
  classical: { name: 'Classical 104.9', genre: 'Classical', mark: '104.9', from: '--gx-lavender', to: '--gx-primary' },
  oldies: { name: 'Oldies 101', genre: 'Oldies', mark: '101', from: '--gx-calendar-from', to: '--gx-rose' },
  bigband: { name: 'Swing Street Radio', genre: 'Big band', mark: 'Band', from: '--gx-avatar-5', to: '--gx-espresso' },
  jazz: { name: 'Jazz 88.3', genre: 'Jazz', mark: '88.3', from: '--gx-avatar-1', to: '--gx-shade' },
  country: { name: 'Country Gold', genre: 'Country', mark: 'Gold', from: '--gx-visit', to: '--gx-ok' },
  hymns: { name: 'Sunday Hymns', genre: 'Hymns', mark: 'Hymn', from: '--gx-avatar-6', to: '--gx-primary' },
  holiday: { name: 'Holiday Classics', genre: 'Holiday', mark: 'Noel', from: '--gx-alert', to: '--gx-espresso' },
  standards: { name: 'Standards Lounge', genre: 'Standards', mark: 'Song', from: '--gx-info', to: '--gx-primary' },
  bluegrass: { name: 'Bluegrass Porch', genre: 'Bluegrass', mark: 'Porch', from: '--gx-warn', to: '--gx-espresso' },
};
const DEFAULT_STATIONS = ['news', 'classical', 'oldies', 'bigband', 'jazz', 'country'];
const SONGS = { oldies: 'The Platters · Only You', bigband: 'Glenn Miller · In the Mood', jazz: 'Ella Fitzgerald · Misty', country: 'Patsy Cline · Crazy', holiday: 'Bing Crosby · White Christmas', standards: 'Nat King Cole · Unforgettable', hymns: 'Mahalia Jackson · Precious Lord' };
const BROKEN_UNTIL_RETRY = new Set(['country']);
const GENRE_WORDS = [[/big ?band|swing/, 'bigband'], [/jazz/, 'jazz'], [/classical|symphony|piano/, 'classical'], [/country/, 'country'], [/oldies|fifties|50s|sixties/, 'oldies'], [/news/, 'news'], [/christmas|holiday|carol/, 'holiday'], [/gospel|hymn|church/, 'hymns'], [/standard|sinatra|crooner/, 'standards'], [/bluegrass|banjo/, 'bluegrass']];
const RADIO_WORDS = {
  stopped: 'Not playing',
  starting: 'Starting…',
  playing: 'Playing',
  paused: 'Paused',
  pausedForCall: 'Paused for a call',
  pausedForVideo: 'Paused for video',
  failed: 'This station isn’t working',
};

const VIDEOS = [
  { id: 'lily', kind: 'clip', from: 'Susan', day: 'Sunday', title: 'Lily plays at her recital', photo: 'stage', seconds: 42, seen: false,
    captions: [[0, 'Okay Mom, Lily is on next.'], [6, '♪ piano playing ♪'], [20, 'She practiced every night this week.'], [30, '♪ piano playing ♪'], [37, '[applause]'], [40, 'We love you, Mom!']] },
  { id: 'pepper', kind: 'clip', from: 'David', day: 'Tuesday', title: 'Pepper finds the box', photo: 'cat', seconds: 24, seen: true,
    captions: [[0, 'Mom, look at Pepper.'], [6, '[laughing]'], [12, 'She has been in there all morning.'], [19, 'Okay, bye Mom!']] },
  { id: 'lake', kind: 'clip', from: 'Susan', day: 'November 22', title: 'Sunset at the lake', photo: 'lake', seconds: 31, seen: true,
    captions: [[0, 'Look how still the water is.'], [14, '[birds calling]'], [24, 'Wish you were here, Mom.']] },
  { id: 'welk', kind: 'show', from: 'Susan', title: 'Lawrence Welk', seconds: 3120, art: { from: '--gx-rose', to: '--gx-espresso', icon: 'music' },
    captions: [[0, '♪ Winter wonderland ♪'], [60, 'A-one, an’ a-two.']] },
  { id: 'painting', kind: 'show', from: 'Susan', title: 'Painting a winter mountain', seconds: 1620, art: { from: '--gx-info', to: '--gx-shade', icon: 'image' },
    captions: [[0, 'Let’s put a happy little cloud right here.'], [40, 'There are no mistakes, only happy accidents.']] },
];

const radio = { directory: 'ready', station: 'oldies', status: 'stopped', more: false, triedOnce: new Set(), stopReason: null, byGrace: false };
const library = { setUp: true, list: VIDEOS.map((video) => ({ ...video })), open: null, at: 0, running: false, ended: false, captions: true };
let startTimer = null;

const isPlaying = () => radio.status === 'playing' || radio.status === 'starting';
const station = (id) => STATIONS[id] || STATIONS.oldies;
const songOf = (id) => radio.status === 'playing' ? SONGS[id] || '' : '';
const videoById = (id) => library.list.find((video) => video.id === id) || null;
const clips = () => library.list.filter((video) => video.kind === 'clip');
const isNew = (video) => video.kind === 'clip' && !video.seen;
const newestClip = (from) => {
  const sent = clips().filter((video) => !from || video.from === from);
  return sent.find((video) => !video.seen) || sent[0] || null;
};
const minutes = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const whenOf = (video) => `${video.from} · ${video.kind === 'clip' ? video.day : `${Math.floor(video.seconds / 60)} minutes`}`;
const NEW_DOT = '<span role="img" aria-label="New" style="display:inline-block;width:12px;height:12px;margin-left:10px;border-radius:50%;background:var(--gx-unread);vertical-align:middle"></span>';
const captionAt = (video, at) => (video.captions || []).filter(([from]) => at >= from).map(([, line]) => line).pop() || '';
const callable = (video) => video.kind === 'clip' && !!LAYER.need('calling') && LAYER.need('calling').helpers().includes(video.from) && LAYER.need('calling').offers(video.from);
const nextAfter = (video) => library.list[(library.list.indexOf(video) + 1) % library.list.length];

function stationTile(id, size) {
  const entry = station(id);
  const fontSize = Math.round(size * (entry.mark.length <= 3 ? 0.3 : entry.mark.length === 4 ? 0.25 : 0.21));
  return `<span class="gx-mv-tile" aria-hidden="true" style="width:${size}px;height:${size}px;border-radius:${Math.round(size * 0.24)}px;padding:0 0 ${Math.round(size * 0.12)}px ${Math.round(size * 0.12)}px;background:linear-gradient(135deg,var(${entry.from}),var(${entry.to}))"><span class="gx-mv-mark" style="font-size:${fontSize}px;line-height:${Math.round(fontSize * 1.1)}px">${esc(entry.mark)}</span></span>`;
}

const SCENES = {
  welk: '<svg viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice"><rect width="160" height="100" fill="#3A1F2E"/><path d="M0 0h160v14H0z" fill="#7A2E3F"/><path d="M0 0h26c-4 30-4 62 0 100H0z" fill="#8E3446"/><path d="M160 0h-26c4 30 4 62 0 100h26z" fill="#8E3446"/><ellipse cx="80" cy="30" rx="58" ry="40" fill="#F6D58A" opacity=".18"/><path d="M18 78h124v22H18z" fill="#6B4430"/><path d="M18 78h124v4H18z" fill="#8C5C40"/><g fill="#2B2230"><circle cx="50" cy="44" r="6"/><path d="M42 52h16l2 26H40z"/><circle cx="80" cy="40" r="6.5"/><path d="M71 48h18l2 30H69z"/><circle cx="110" cy="44" r="6"/><path d="M102 52h16l2 26h-20z"/></g><path d="M56 58l14-6" stroke="#E7C36A" stroke-width="3" stroke-linecap="round"/><path d="M86 52l10 12" stroke="#E7C36A" stroke-width="2.5" stroke-linecap="round"/><path d="M112 58c6 0 8 8 2 12" stroke="#E7C36A" stroke-width="3" fill="none" stroke-linecap="round"/><g fill="#F6D58A"><circle cx="40" cy="20" r="1.6"/><circle cx="64" cy="16" r="1.4"/><circle cx="96" cy="16" r="1.4"/><circle cx="120" cy="20" r="1.6"/></g></svg>',
  painting: '<svg viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice"><rect width="160" height="100" fill="#DCE7EE"/><path d="M0 76h160v24H0z" fill="#B9A58C"/><path d="M58 92l22-82 22 82" stroke="#7A5A3A" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M80 10v84" stroke="#7A5A3A" stroke-width="3"/><path d="M48 64h64" stroke="#7A5A3A" stroke-width="4" stroke-linecap="round"/><rect x="46" y="18" width="68" height="46" rx="2" fill="#FBFAF6" stroke="#8C6A48" stroke-width="2"/><path d="M50 22h60v38H50z" fill="#A9C6DE"/><path d="M50 60l18-24 10 12 12-20 20 32z" fill="#5C7189"/><path d="M68 36l-5 7 5-2 4 3zM90 28l-6 10 6-3 5 4z" fill="#FFFFFF"/><path d="M50 60h60v-6c-10-3-22 2-30-1s-20 2-30 1z" fill="#3F6B52"/><circle cx="102" cy="30" r="4" fill="#F6E7B2"/><path d="M124 70l14-26" stroke="#A0522D" stroke-width="3" stroke-linecap="round"/><path d="M137 46l3-6" stroke="#3F6B52" stroke-width="4" stroke-linecap="round"/></svg>',
};

function poster(video, size) {
  if (video.photo) return `<span class="gx-mv-poster" aria-hidden="true">${PHOTO[video.photo] || ''}</span>`;
  if (SCENES[video.id]) return `<span class="gx-mv-poster" aria-hidden="true">${SCENES[video.id]}</span>`;
  return `<span class="gx-mv-poster" aria-hidden="true" style="background:linear-gradient(160deg,var(${video.art.from}),var(${video.art.to}))"><span class="gx-mv-motif">${axi(video.art.icon, size || 56, 1.6)}</span></span>`;
}

function stopStarting() {
  clearTimeout(startTimer);
  startTimer = null;
}

function playStation(id, byGrace = false) {
  stopStarting();
  radio.byGrace = byGrace;
  radio.station = STATIONS[id] ? id : radio.station;
  radio.more = false;
  radio.status = 'starting';
  if (library.open) closeVideo();
  const chosen = radio.station;
  startTimer = setTimeout(() => {
    startTimer = null;
    if (radio.station !== chosen || radio.status !== 'starting') return;
    if (!G.isOnline()) radio.status = 'failed';
    else if (BROKEN_UNTIL_RETRY.has(chosen) && !radio.triedOnce.has(chosen)) {
      radio.triedOnce.add(chosen);
      radio.status = 'failed';
    } else radio.status = 'playing';
    if (radio.status === 'playing' && radio.byGrace) tellPlaying();
    G.render();
  }, 1400);
}

const MUSIC_PAGE = LAYER.pages.findIndex((page) => page.cards.includes('music'));

function tellPlaying() {
  const name = station(radio.station).name;
  radio.byGrace = false;
  G.notice({ i: axi('music', 30, 2.2), c: '', radio: true, t: `Playing ${name}`, l: '', b: [['Pause', 'gx-music-notice-pause', 1]], x: 'ntcx' }, 0);
  if (S.view === 'home' && MUSIC_PAGE >= 0) G.hmGo(MUSIC_PAGE);
  if (!S.open) return;
  LAYER.grace(`${name} is playing. To stop it, tap Pause next to Playing ${name}.`);
  LAYER.point('.nb[data-ax="gx-music-notice-pause"]');
}

function pauseRadio(reason) {
  stopStarting();
  radio.byGrace = false;
  if (isPlaying()) radio.status = reason || 'paused';
  if (X.ntc && X.ntc.radio) X.ntc = null;
}

function toggleRadio() {
  if (isPlaying()) pauseRadio('paused');
  else playStation(radio.station);
}

function closeVideo() {
  library.open = null;
  library.running = false;
  library.ended = false;
  library.at = 0;
}

function openVideo(id) {
  const video = videoById(id);
  if (!video) return;
  video.seen = true;
  pauseRadio('pausedForVideo');
  Object.assign(library, { open: video.id, at: 0, running: true, ended: false });
  X._key = null;
}

const CALL_PHASES = new Set(['incoming', 'calling', 'ringing', 'live']);
function callUnderWay() {
  const calling = LAYER.need('calling');
  const current = calling && calling.state().call;
  return !!current && CALL_PHASES.has(current.phase);
}

function tick() {
  let changed = false;
  const onCall = callUnderWay();
  if (onCall && (isPlaying() || library.running)) {
    pauseRadio('pausedForCall');
    library.running = false;
    changed = true;
  }
  if (!onCall && radio.status === 'pausedForCall') {
    playStation(radio.station);
    changed = true;
  }
  if (!G.isOnline() && isPlaying()) {
    pauseRadio('paused');
    changed = true;
  }
  const video = library.open && videoById(library.open);
  if (video && library.running) {
    if (S.view !== 'videos' || !G.isOnline()) library.running = false;
    else {
      library.at = Math.min(video.seconds, library.at + 1);
      if (library.at >= video.seconds) {
        library.running = false;
        library.ended = true;
      }
    }
    changed = true;
  }
  if (changed) G.render();
}
setInterval(tick, 1000);

document.addEventListener('keydown', (event) => {
  if ((event.key === 'Enter' || event.key === ' ') && event.target.matches && event.target.matches('.gx-mv-round, .gx-mv-more')) {
    event.preventDefault();
    event.target.click();
  }
});

const moduleStyle = document.createElement('style');
moduleStyle.id = 'gx-style-music-videos';
moduleStyle.textContent = `
.gx-mv-tile{display:flex;align-items:flex-end;flex:none;box-sizing:border-box;overflow:hidden;box-shadow:0 2px 10px color-mix(in oklch,var(--gx-shade) 14%,transparent)}
.gx-mv-mark{font-family:Figtree,Arial,sans-serif;font-weight:800;color:var(--gx-primary-foreground);letter-spacing:-.01em;white-space:nowrap}
.gx-mv-row{display:flex;align-items:center;gap:16px;padding:12px 14px 12px 12px;box-sizing:border-box;min-height:88px}
.gx-mv-row .gx-mv-text{flex:1;min-width:0}
.gx-mv-row b{display:block;font:700 22px/28px Figtree,Arial,sans-serif;color:var(--gx-foreground);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gx-mv-row .gx-mv-sub{display:flex;align-items:center;gap:8px;font:500 20px/26px Figtree,Arial,sans-serif;color:var(--gx-muted-foreground);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}
.gx-mv-round{width:64px;height:64px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:var(--gx-primary);color:var(--gx-primary-foreground);cursor:pointer}
.gx-mv-round:focus-visible{outline:3px solid var(--gx-ring);outline-offset:3px}
.gx-mv-thumb{position:relative;width:112px;height:72px;flex:none;border-radius:14px;overflow:hidden}
.gx-mv-poster{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--gx-primary-foreground)}
.gx-mv-poster>img,.gx-mv-poster>svg:not([aria-hidden]){width:100%;height:100%;object-fit:cover;display:block}
.gx-mv-off{opacity:.45;pointer-events:none}
.gx-mv-play{position:absolute;left:50%;top:50%;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:color-mix(in oklch,var(--gx-background) 92%,transparent);color:var(--gx-primary);display:flex;align-items:center;justify-content:center}
.gx-mv-motif{position:absolute;right:8%;bottom:10%;display:flex;opacity:.5}
.gx-mv-face{display:flex;flex:none;margin-left:-34px;margin-top:44px;border-radius:50%;box-shadow:0 0 0 3px var(--gx-background)}
.gx-mv-face .a-av{display:flex}
.gx-mv-card{min-height:0}
.gx-mv-card .gx-mv-face{order:1}
.gx-mv-card .gx-mv-text{order:2}
.gx-mv-card .gx-mv-dot{order:3}
.gx-mv-card b{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.gx-mv-dot{width:12px;height:12px;border-radius:50%;background:var(--gx-unread);flex:none}
.gx-mv-now{display:flex;align-items:center;gap:30px}
.gx-mv-now .gx-mv-text{flex:1;min-width:0}
.gx-mv-name{font:700 30px/36px Figtree,Arial,sans-serif;color:var(--gx-foreground)}
.gx-mv-state{display:flex;align-items:center;gap:10px;margin-top:8px}
.gx-mv-state.err{color:var(--gx-destructive)}
.gx-mv-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:20px}
.gx-mv-st{display:flex;align-items:center;gap:16px;min-height:96px;padding:14px 18px;box-sizing:border-box;border:0;border-radius:22px;background:var(--gx-panel);text-align:left;font:700 21px/26px Figtree,Arial,sans-serif;color:var(--gx-foreground);cursor:pointer}
.gx-mv-st.sel{background:var(--gx-background);box-shadow:inset 0 0 0 2.5px var(--gx-primary)}
.gx-mv-st span:last-child{min-width:0}
.gx-mv-more{margin-top:12px;cursor:pointer}
.gx-mv-genre{margin:22px 0 10px}
.gx-mv-genre:first-child{margin-top:0}
.gx-mv-vgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:22px 18px;align-items:start}
.gx-mv-vt{display:block;padding:0;border:0;background:none;text-align:left;cursor:pointer;font-family:Figtree,Arial,sans-serif}
.gx-mv-vt .gx-mv-frame{position:relative;height:190px;border-radius:18px;overflow:hidden;box-shadow:0 2px 10px color-mix(in oklch,var(--gx-shade) 12%,transparent)}
.gx-mv-vt .a-ttl{font-size:22px;line-height:28px;margin-top:12px}
.gx-mv-vt .a-sub{display:flex;align-items:center;gap:10px}
.gx-mv-player{display:flex;flex-direction:column;align-items:center;gap:18px}
.gx-mv-screen{position:relative;width:880px;height:495px;border-radius:24px;overflow:hidden;background:var(--gx-grace-ink);box-shadow:0 8px 30px color-mix(in oklch,var(--gx-shade) 20%,transparent)}
.gx-mv-caption{position:absolute;left:50%;bottom:28px;transform:translateX(-50%);max-width:760px;padding:10px 22px;border-radius:14px;background:color-mix(in oklch,var(--gx-scrim) 80%,transparent);color:var(--gx-primary-foreground);font:600 26px/34px Figtree,Arial,sans-serif;text-align:center}
.gx-mv-end{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:16px;background:color-mix(in oklch,var(--gx-scrim) 55%,transparent)}
.gx-mv-end .gx-mv-mini{position:relative;width:64px;height:40px;border-radius:8px;overflow:hidden;flex:none}
.gx-mv-controls{display:flex;align-items:center;gap:18px;width:880px}
.gx-mv-bar{flex:1;height:10px;border-radius:5px;background:var(--gx-border);overflow:hidden}
.gx-mv-bar i{display:block;height:100%;border-radius:5px;background:var(--gx-primary)}
.gx-mv-time{font:600 20px/1 Figtree,Arial,sans-serif;color:var(--gx-muted-foreground);white-space:nowrap}
`;
document.head.append(moduleStyle);

function radioRow({ online, onCard }) {
  const entry = station(radio.station);
  const live = online && radio.status !== 'failed';
  const song = online ? songOf(radio.station) : '';
  const playing = isPlaying();
  const button = live ? `<span role="button" tabindex="0" class="gx-mv-round" data-ax="gx-music-toggle" aria-label="${playing ? 'Pause' : 'Play'} ${esc(entry.name)}">${axi(playing ? 'pause' : 'play', 28, 2.4)}</span>` : '';
  const sub = song ? `<span class="gx-mv-sub">${esc(song)}</span>` : '';
  return `<div class="lpanel gx-mv-row">${stationTile(radio.station, onCard ? 64 : 72)}<span class="gx-mv-text"><b>${esc(entry.name)}</b>${sub}</span>${button}</div>`;
}

LAYER.card('music', {
  glance: ({ online }) => {
    const dimRow = (mark) => radioRow({ online: false, onCard: true }).replace('class="lpanel gx-mv-row"', 'class="lpanel gx-mv-row" style="opacity:.55"').replace(/<\/div>$/, mark ? `<span class="gx-mv-round" aria-hidden="true">${mark}</span></div>` : '</div>');
    if (radio.directory === 'reaching') return { status: 'Trying again…', body: dimRow(LAYER.ui.spinner()) };
    if (radio.directory !== 'ready') return { status: 'Can’t reach the radio', body: dimRow('') + LAYER.ui.quietLine('Open Music to try again', 'retry') };
    const status = online ? RADIO_WORDS[radio.status] : 'Needs the internet';
    return { status, body: radioRow({ online, onCard: true }), label: `Music: ${status}, ${station(radio.station).name}` };
  },
  local: true,
});

LAYER.card('videos', {
  glance: ({ online }) => {
    if (!library.setUp) return LAYER.ui.notSetUpCard();
    const video = newestClip();
    if (!video) return { status: 'No videos yet', body: LAYER.ui.ghost(false, 1) + LAYER.ui.quietLine('Videos your family sends will appear here.', 'film') };
    const status = !video.seen && online ? `New from ${video.from}` : `${video.from} · ${video.day}`;
    const body = `<div class="lpanel gx-mv-row gx-mv-card"><span class="gx-mv-thumb">${poster(video)}<span class="gx-mv-play">${axi('play', 22, 2.4)}</span></span><span class="gx-mv-text"><b>${esc(video.title)}</b></span>${!video.seen ? '<span class="gx-mv-dot" aria-hidden="true"></span>' : ''}<span class="gx-mv-face">${LAYER.avatar(video.from, 40)}</span></div>`;
    return { status, body, label: `Videos: ${status}, ${video.title}` };
  },
});

function musicStateLine() {
  if (radio.status === 'starting') return `<div class="gx-mv-state a-s">${LAYER.ui.spinner()}Starting…</div>`;
  if (radio.status === 'failed') return `<div class="gx-mv-state a-s err" role="alert">${axi('alert', 24, 2.2)}${RADIO_WORDS.failed}</div>`;
  if (radio.status === 'pausedForCall') return `<div class="gx-mv-state a-s">${axi('phone', 24, 2.2)}${RADIO_WORDS.pausedForCall}</div>`;
  if (radio.status === 'pausedForVideo') return `<div class="gx-mv-state a-s">${axi('film', 24, 2.2)}${RADIO_WORDS.pausedForVideo}</div>`;
  const song = songOf(radio.station);
  return `<div class="gx-mv-state a-s">${radio.status === 'playing' ? axi('music', 24, 2.2) : ''}${esc(song || RADIO_WORDS[radio.status])}</div>`;
}

function unreachableHero() {
  const reaching = radio.directory === 'reaching';
  const line = reaching ? `<div class="gx-mv-state a-s">${LAYER.ui.spinner()}Trying again…</div>` : '<div class="gx-mv-state a-s">The stations aren’t answering right now.</div>';
  const action = reaching ? '' : `<button class="a-btn prom" data-ax="gx-music-directory" data-t="music-try">${axi('retry', 24, 2.2)}Try again</button>`;
  return `<div class="a-panel gx-mv-now" role="alert"><span class="gx-empty-art gx-empty-warn" style="width:168px;height:168px;border-radius:40px;margin:0">${axi('radio', 72, 2)}</span><div class="gx-mv-text"><div class="gx-mv-name">Can’t reach the radio</div>${line}</div>${action}</div>`;
}

function musicMain() {
  const entry = station(radio.station);
  const reachable = radio.directory === 'ready';
  const action = radio.status === 'failed'
    ? `<button class="a-btn prom" data-ax="gx-music-play:${radio.station}" data-t="music-play" data-story='spec/app/music.md, "Story: Listen to the radio"' data-quint="play">${axi('retry', 24, 2.2)}Try again</button>`
    : `<button class="a-btn prom" data-ax="gx-music-toggle" data-t="music-play" data-story='spec/app/music.md, "Story: Listen to the radio"' data-quint="${isPlaying() ? 'pause' : 'play'}">${axi(isPlaying() ? 'pause' : 'play', 24, 2.4)}${isPlaying() ? 'Pause' : 'Play'}</button>`;
  const grid = DEFAULT_STATIONS.map((id) => `<button class="gx-mv-st${reachable && id === radio.station ? ' sel' : ''}" data-ax="gx-music-play:${id}" data-t="st-${id}" data-story='spec/app/music.md, "Story: Listen to the radio"' data-quint="chooseStations" aria-label="${esc(station(id).name)}"${reachable && id === radio.station ? ' aria-current="true"' : ''}${reachable ? '' : ' aria-disabled="true" tabindex="-1"'}>${stationTile(id, 64)}<span>${esc(station(id).name)}</span></button>`).join('');
  const hero = reachable ? `<div class="a-panel gx-mv-now">${stationTile(radio.station, 168)}<div class="gx-mv-text"><div class="gx-mv-name">${esc(entry.name)}</div>${musicStateLine()}</div>${action}</div>` : unreachableHero();
  return `${hero}
  <div class="gx-mv-grid${reachable ? '' : ' gx-mv-off'}">${grid}</div>
  <div class="a-row gx-mv-more${reachable ? '' : ' gx-mv-off'}" data-ax="gx-music-more" data-t="music-more" role="button" tabindex="${reachable ? 0 : -1}"${reachable ? '' : ' aria-disabled="true"'}><span style="display:flex;color:var(--gx-primary)">${axi('radio', 30, 2)}</span><div class="a-ttl">More stations</div><span class="chev">${axi('chevR', 28, 2.2)}</span></div>`;
}

function musicMore() {
  return `<div class="gx-mv-grid" style="margin-top:0">${Object.keys(STATIONS).map((id) => `<button class="gx-mv-st${id === radio.station ? ' sel' : ''}" data-ax="gx-music-play:${id}" data-t="st-${id}" aria-label="${esc(`${STATIONS[id].name}, ${STATIONS[id].genre}`)}"${id === radio.station ? ' aria-current="true"' : ''}>${stationTile(id, 64)}<span><span style="display:block">${esc(STATIONS[id].name)}</span><span class="a-sub" style="display:block">${esc(STATIONS[id].genre)}</span></span></button>`).join('')}</div>`;
}

LAYER.view('music', {
  title: 'Music',
  icon: 'music',
  needsInternet: 'Music needs the internet.',
  greeting: () => {
    if (radio.directory !== 'ready' && radio.directory !== 'reaching') return { text: 'I can’t reach the radio right now. Tap Try again.', point: 'music-try' };
    return radio.status === 'playing' ? { text: `${station(radio.station).name} is playing. Tap Pause to stop it, or tap another station.`, point: 'music-play' } : '';
  },
  header: () => radio.more ? { title: 'More stations', back: ['Music', 'gx-music-back'] } : {},
  render: () => {
    if (!G.isOnline()) return LAYER.ui.needsInternet('Music needs the internet.');
    return radio.more && radio.directory === 'ready' ? musicMore() : musicMain();
  },
  state: () => radio.directory !== 'ready'
    ? 'Music: can’t reach the radio; the stations are not answering. Try again is on screen (music-try).'
    : `Music: ${station(radio.station).name} (${radio.station}), ${RADIO_WORDS[radio.status].toLowerCase()}${songOf(radio.station) ? `, now playing ${songOf(radio.station)}` : ''}. ${radio.more ? 'More stations list is open.' : 'Play or Pause button: music-play. Station tiles: st-<id>. More stations: music-more.'}`,
});

function videoList() {
  if (!library.setUp) return LAYER.ui.notSetUpPage('film');
  if (!library.list.length) return LAYER.ui.empty({ icon: 'film', title: 'No videos yet', line: 'Videos your family sends will appear here.' });
  return `<div class="gx-mv-vgrid">${library.list.map((video) => `<button class="gx-mv-vt" data-ax="gx-video-open:${video.id}" data-t="v-${video.id}" data-story='spec/app/videos.md, "Story: Watch what my family sent"' data-quint="playVideo" aria-label="${esc(`${video.title}, ${whenOf(video)}${isNew(video) ? ', new' : ''}`)}"><span class="gx-mv-frame" style="display:block">${poster(video, 64)}<span class="gx-mv-play">${axi('play', 22, 2.4)}</span></span><div class="a-ttl">${esc(video.title)}${isNew(video) ? NEW_DOT : ''}</div><div class="a-sub">${LAYER.avatar(video.from, 30)}${esc(whenOf(video))}</div></button>`).join('')}</div>`;
}

function videoPlayer(video) {
  const caption = library.captions && !library.ended ? captionAt(video, library.at) : '';
  const next = nextAfter(video);
  const end = library.ended ? `<div class="gx-mv-end"><button class="a-btn prom" data-ax="gx-video-again" data-t="video-again" data-story='spec/app/videos.md, "Story: Watch what my family sent"' data-quint="playVideo">${axi('retry', 24, 2.2)}Watch again</button>${next && next !== video ? `<button class="a-btn" data-ax="gx-video-open:${next.id}" data-t="video-next" data-story='spec/app/videos.md, "Story: Watch what my family sent"' data-quint="nextVideo"><span class="gx-mv-mini">${poster(next, 24)}</span>Next: ${esc(next.title)}</button>` : ''}${callable(video) ? `<button class="a-btn" data-ax="gx-photo-call:${esc(video.from)}" data-t="video-call">${axi('video', 22, 2.2)}Video call ${esc(video.from)}</button>` : ''}</div>` : '';
  const percent = Math.min(100, (library.at / video.seconds) * 100).toFixed(1);
  const controls = `<div class="gx-mv-controls"><button class="a-btn prom" data-ax="gx-video-toggle" data-t="video-play" data-story='spec/app/videos.md, "Story: Watch what my family sent"' data-quint="${library.running ? 'pauseVideo' : 'resumeVideo'}" aria-label="${library.running ? 'Pause' : 'Play'}" style="width:64px;padding:0;justify-content:center">${axi(library.running ? 'pause' : 'play', 26, 2.4)}</button><span class="gx-mv-bar" role="progressbar" aria-label="Played" aria-valuemin="0" aria-valuemax="${video.seconds}" aria-valuenow="${Math.round(library.at)}"><i style="width:${percent}%"></i></span><span class="gx-mv-time">${minutes(library.at)} / ${minutes(video.seconds)}</span><button class="a-btn" role="switch" data-ax="gx-video-captions" data-t="video-captions" data-story='spec/app/videos.md, "Story: Watch what my family sent"' data-quint="setCaptions" aria-checked="${library.captions}">${axi('cc', 24, 2)}Captions<span class="a-sw${library.captions ? '' : ' off'}" aria-hidden="true" style="margin-left:6px"></span></button></div>`;
  return `<div class="gx-mv-player"><div class="gx-mv-screen" role="img" aria-label="${esc(video.title)}">${poster(video, 120)}${caption ? `<span class="gx-mv-caption" aria-live="polite">${esc(caption)}</span>` : ''}${end}</div>${library.ended ? '' : controls}</div>`;
}

LAYER.view('videos', {
  title: 'Videos',
  icon: 'film',
  needsInternet: 'Videos need the internet.',
  greeting: () => {
    const video = library.open && videoById(library.open);
    if (video) return library.ended ? '' : `This is ${video.title}, from ${video.from}. ${library.running ? 'Tap Pause to stop it.' : 'Tap Play to watch it.'}`;
    return library.setUp && !library.list.length ? 'No videos yet. When your family sends one, it will be here.' : '';
  },
  header: () => {
    const video = library.open && videoById(library.open);
    return video ? { title: video.title, back: ['Videos', 'gx-video-close'] } : {};
  },
  render: () => {
    if (!G.isOnline()) return LAYER.ui.needsInternet('Videos need the internet.');
    const video = library.open && videoById(library.open);
    return video ? videoPlayer(video) : videoList();
  },
  state: () => {
    const video = library.open && videoById(library.open);
    if (video) return `Videos: watching "${video.title}" (${whenOf(video)}), ${minutes(library.at)} of ${minutes(video.seconds)}, ${library.ended ? `finished; Watch again (video-again), Next (video-next)${callable(video) ? ` and Video call ${video.from} (video-call)` : ''} on screen` : library.running ? 'playing' : 'paused'}, captions ${library.captions ? 'on' : 'off'} (video-captions).`;
    return `Videos: ${library.list.map((entry) => `${entry.id} "${entry.title}" (${whenOf(entry)}${isNew(entry) ? ', new' : ''})`).join('; ')}. Tiles: v-<id>.`;
  },
});

LAYER.act('music-toggle', () => toggleRadio());
LAYER.act('music-notice-pause', () => pauseRadio('paused'));
LAYER.act('music-play', (id) => playStation(id));
LAYER.act('music-more', () => {
  radio.more = true;
  X._key = null;
});
LAYER.act('music-back', () => {
  radio.more = false;
  X._key = null;
});
LAYER.act('music-directory', () => {
  radio.directory = 'reaching';
  setTimeout(() => {
    radio.directory = G.isOnline() ? 'ready' : 'unreached';
    G.render();
  }, 1500);
});
LAYER.act('video-open', (id) => openVideo(id));
LAYER.act('video-close', () => {
  closeVideo();
  X._key = null;
});
LAYER.act('video-toggle', () => {
  library.running = !library.running;
  if (library.running) pauseRadio('pausedForVideo');
});
LAYER.act('video-again', () => Object.assign(library, { at: 0, ended: false, running: true }));
LAYER.act('video-captions', () => {
  library.captions = !library.captions;
});

LAYER.provide('sound', {
  isPlaying,
  stationsToAdd: () => Object.keys(STATIONS).filter((id) => !DEFAULT_STATIONS.includes(id)).map((id) => ({ id, name: STATIONS[id].name })),
  receive: (item) => {
    if (item.kind === 'station') {
      if (STATIONS[item.id] && !DEFAULT_STATIONS.includes(item.id)) DEFAULT_STATIONS.push(item.id);
    } else if (!videoById(item.id)) library.list.unshift({ captions: [], ...item, seen: false });
  },
  has: (item) => (item.kind === 'station' ? DEFAULT_STATIONS.includes(item.id) : !!videoById(item.id)),
  setMusicDirectory: (reached) => {
    radio.directory = reached ? 'ready' : 'unreached';
    G.render();
  },
  setVideos: ({ setUp, empty }) => {
    library.setUp = setUp !== false;
    if (empty) library.list = [];
    G.render();
  },
});

LAYER.states('Music and Videos', () => [
  radio.directory === 'ready' ? { label: 'Radio can’t be reached', run: () => { radio.directory = 'unreached'; } } : { label: 'Radio is back', run: () => { radio.directory = 'ready'; } },
  library.setUp ? { label: 'Videos not set up', run: () => { library.setUp = false; } } : { label: 'Videos set up', run: () => { library.setUp = true; } },
  ...(library.list.length ? [{ label: 'No videos yet', run: () => { library.list = []; } }] : []),
]);

const stationList = Object.entries(STATIONS).map(([id, entry]) => `${id} (${entry.name})`).join(', ');
LAYER.rule('*', `"music": null or {"play": "<station id>"} or {"pause": true}. Stations: ${stationList}. Say only "Starting <station name>."; the Music card says Playing once it really plays. Susan picks the stations from her phone; you cannot add or remove one.`);
LAYER.rule('music', 'If the station is not working, point at Try again (guide target music-play). Never say a station is playing until [Screen now] says playing.');
LAYER.rule('videos', '"videos": null or {"open": "<video id>"} or {"captions": true|false}. Open a video only when she asks to watch it. Starting a video pauses the radio; say so if music was playing.');

LAYER.apply('music', (value) => {
  if (value && value.pause) {
    const was = isPlaying();
    pauseRadio('paused');
    return was ? ['Music paused'] : [];
  }
  if (value && STATIONS[value.play]) {
    playStation(value.play, true);
    return [`Starting ${STATIONS[value.play].name}`];
  }
  return [];
});

LAYER.apply('videos', (value) => {
  if (!value) return [];
  if (typeof value.captions === 'boolean') {
    library.captions = value.captions;
    return [`Captions ${value.captions ? 'on' : 'off'}`];
  }
  const video = videoById(value.open);
  if (!video) return [];
  if (S.view !== 'videos') S.view = 'videos';
  openVideo(video.id);
  return [`Opened ${video.title}`];
});

LAYER.canned((text) => {
  if (/\b(stop|pause|turn off)\b.*\b(music|radio)\b|\b(music|radio)\b.*\b(off|stop)\b/.test(text)) {
    const was = isPlaying();
    pauseRadio('paused');
    return was ? 'I’ve paused the music.' : 'The music isn’t playing.';
  }
  if (/\b(play|put on|turn on|listen to)\b.*\b(music|radio|station|big ?band|swing|jazz|classical|country|oldies|news|christmas|holiday|gospel|hymns?|bluegrass|standards)\b/.test(text)) {
    if (radio.directory !== 'ready') return 'I can’t reach the radio right now. You can try again in Music.';
    const id = (GENRE_WORDS.find(([words]) => words.test(text)) || [null, radio.station])[1];
    playStation(id, true);
    return `Starting ${station(id).name}.`;
  }
  if (/\b(video|videos|clip|watch)\b/.test(text) && !/video ?call|\bcall\b/.test(text)) {
    if (!library.setUp) {
      LAYER.open('videos');
      if (!LAYER.setupAsked('videos')) X.guide = { target: 'ask-setup', kind: 'instruction', title: 'Tap Ask Susan to set this up' };
      return LAYER.notSetUpSaid('videos');
    }
    const named = library.list.find((entry) => entry.title.toLowerCase().split(/\W+/).some((word) => word.length > 3 && !['plays', 'with', 'from'].includes(word) && text.includes(word)));
    const sender = clips().map((entry) => entry.from).find((name) => new RegExp(`\\b${name.toLowerCase()}\\b`).test(text));
    const video = named || newestClip(sender);
    if (!video) return 'No videos yet. Videos your family sends will appear in Videos.';
    closeVideo();
    LAYER.open('videos');
    X.guide = { target: `v-${video.id}`, kind: 'point', title: 'Tap to play' };
    return `Here’s the video ${video.from} ${video.kind === 'clip' ? 'sent' : 'added'}: ${video.title}. Tap it to play.`;
  }
  return null;
});
