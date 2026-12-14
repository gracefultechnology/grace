(() => {
  const homeNavigation = document.getElementById('gx-home-pages');
  if (new URLSearchParams(location.search).get('layer') === 'off') {
    homeNavigation.remove();
    return;
  }
  const PARAMS = new URLSearchParams(location.search);
  const VIDEO_CALLING_ENABLED = PARAMS.get('calling') === '1';
  const REMOTE_CONTROL_REQUESTED = PARAMS.get('remoteControl') === '1';
  const REMOTE_CONTROL_ENABLED = VIDEO_CALLING_ENABLED && REMOTE_CONTROL_REQUESTED;
  const G = window.GraceCore;
  const { S, X, HM, APPS, AXP, $, esc, axi, dLong } = G;
  const plainNotice = G.notice;
  const plainInterrupt = G.interrupt;

  Object.assign(AXP, {
    video: '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    film: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 3v18"/><path d="M3 7.5h4"/><path d="M3 12h18"/><path d="M3 16.5h4"/><path d="M17 3v18"/><path d="M17 7.5h4"/><path d="M17 16.5h4"/>',
    coins: '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/><path d="m16.71 13.88.7.71-2.82 2.82"/>',
    car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
    basket: '<path d="m15 11-1 9"/><path d="m19 11-4-7"/><path d="M2 11h20"/><path d="m3.5 11 1.6 7.4a2 2 0 0 0 2 1.6h9.8a2 2 0 0 0 2-1.6l1.7-7.4"/><path d="M4.5 15.5h15"/><path d="m5 11 4-7"/><path d="m9 11 1 9"/>',
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    sparkle: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>',
  });

  const CARD_TITLES = {
    ...(VIDEO_CALLING_ENABLED ? { video: { title: 'Video calling', icon: 'video', offline: 'Needs the internet' } } : {}),
    reminders: { title: 'Reminders', icon: 'bell', local: true },
    photos: { title: 'Photos', icon: 'image', camillaApp: 'Files' },
    music: { title: 'Music', icon: 'music' },
    videos: { title: 'Videos', icon: 'film', offline: 'Needs the internet' },
    documents: { title: 'Documents', icon: 'file' },
    rides: { title: 'Rides', icon: 'car', offline: 'Needs the internet' },
    delivery: { title: 'Delivery', icon: 'basket', offline: 'Needs the internet' },
    services: { title: 'Services', icon: 'wrench', offline: 'Needs the internet' },
    passwords: { title: 'Passwords', icon: 'lock', local: true },
  };
  const CAMILLA_TITLES = { Calendar: 'Calendar', Email: 'Email', internet: 'Internet' };
  const SHORTCUT_CLUSTER_PREFIX = 'shortcuts-';
  const SHORTCUT_CHUNK_SIZE = 4;
  let activeHomePages = [];
  let homeColumns = [];
  const isShortcutCluster = (id) => String(id).startsWith(SHORTCUT_CLUSTER_PREFIX);
  const clusterIndexOf = (id) => Number(String(id).slice(SHORTCUT_CLUSTER_PREFIX.length));
  function computeHomePages() {
    const shortcuts = provided.get('shortcuts');
    const items = shortcuts && shortcuts.list ? shortcuts.list() : [];
    const clusters = Array.from({ length: Math.ceil(items.length / SHORTCUT_CHUNK_SIZE) }, (_, index) => [`${SHORTCUT_CLUSTER_PREFIX}${index}`]);
    homeColumns = [
      ['Calendar'], ['Email', 'internet'], ...(VIDEO_CALLING_ENABLED ? [['video']] : []),
      ['reminders'], ['photos'], ...clusters, ['documents'], ['passwords'],
    ];
    return homeColumns.slice(1).map((right, index) => ({
      name: index === 0 ? 'MainCards' : `Page${index + 1}`,
      columns: [homeColumns[index], right],
    }));
  }
  const VIEW_WIDTH = 1042;
  const TALL_ROW = [0, 560];
  const STACKED_ROWS = [[0, 290], [310, 250]];
  const DRUM = { pitch: 495, width: 475 };
  const FLAT = { pitch: 531, width: 511 };
  const COMPACT = { pitch: 531, width: 511 };
  const HOME_STORY = homeNavigation.dataset.story;
  const SLIDE_MS = 600;
  const MAX_SCENARIOS = 8;
  const SCENARIO_ORDER = [
    ...(VIDEO_CALLING_ENABLED ? ['Susan calls'] : []),
    'Reminder is due', 'The car is coming', 'Groceries arrive', 'Susan adds a reminder', 'A service isn’t set up', 'Margaret smells gas',
  ];
  const ASK_SETUP = 'Ask Susan to set this up';
  const ASK_SETUP_MS = 1400;
  const SETUP_CARD_LINE = 'Susan can set this up from her phone.';
  const NEVER_MIND = /^\W*(never ?mind|cancel( that| it)?|stop( that| it)?|forget it)\W*$/;
  const CALL_RINGING = ['calling', 'ringing'];
  const SETUP_NOUNS = { videos: 'your videos', delivery: 'grocery delivery', groceries: 'grocery delivery', meals: 'meal delivery', services: 'home services', rides: 'rides', ...(VIDEO_CALLING_ENABLED ? { video: 'video calling' } : {}), music: 'your radio stations' };
  const SETUP_VIEWS = { groceries: 'delivery', meals: 'delivery' };
  const NEXT_STEPS = {
    calendar: 'Tap an appointment to open it, or tap Add for a new one.',
    email: 'Tap an email to read it, or tap Write for a new one.',
    browser: 'Tap Back at the top to go back, or tell me what you need on this page.',
    ...(VIDEO_CALLING_ENABLED ? { video: 'Tap a face to video call them.' } : {}),
    reminders: 'Tap a reminder to see it, or tap Add for a new one.',
    Files: 'Tap a photo to see it bigger.',
    photos: 'Tap a photo to see it bigger.',
    music: 'Tap Play, or tap a station to hear it.',
    videos: 'Tap a video to watch it.',
    documents: 'Tap a paper to open it, or tap Scan a paper to add one.',
    rides: 'Tap where you want to go.',
    delivery: 'Tap Check out at Hillside Market when your list looks right, or tap a grocery below to add it.',
    services: 'Tap what you need help with.',
    passwords: 'Tap a website to see its password.',
    settings: 'Tap a setting on the left to change it.',
  };
  const VIEW_TITLES = { calendar: 'Calendar', email: 'Email', browser: 'Internet', settings: 'Settings', Files: 'Photos' };
  const STUCK_ASKS = /\bwhat (do i do|now|next|should i do|to do)\b|\bi(?:'m|’m| am) (stuck|lost|confused)\b|\bi don(?:'|’)?t (understand|know what)\b/;
  const GO_HOME = /^\W*(please )?((go|take me) home|(go to |show me )?(the )?home screen|close (this|it|the app))( please)?\W*$/;
  const HOW_BACK = /\bhow (do|can) i (go|get) (back|out|home)\b|\bhow do i leave\b/;
  const UNDO_SURE = /\b(take (that|it) off|undo( that| it)?|remove (that|it))\b/;
  const UNDO_VAGUE = /\b(oops|i made a mistake|my mistake|that(’|')?s wrong|wrong one)\b/;
  const PUT_BACK = /\b(put|bring)\b.{0,40}\bback\b|\bi want it back\b/;
  const POINTED_MS = 8000;
  const OFFLINE_LINES = { music: 'The radio needs the internet.', videos: 'Videos need the internet.', rides: 'Booking a ride needs the internet.', delivery: 'Ordering needs the internet.', services: 'Finding help needs the internet.', ...(VIDEO_CALLING_ENABLED ? { video: 'Video calls need the internet.' } : {}) };
  const HOME = { street: '48 Elm Street', town: 'Springfield', line: '48 Elm Street, Springfield' };
  const WEEKDAY = /\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/;
  const NOTICE_EDGE = 24;
  const NOTICE_GAP = 16;
  const UNDO_MS = 10000;
  const UNDO_HELD_MS = 10000;
  const RECENT_ADD_MS = 120000;
  const OPENERS = {
    ...(VIDEO_CALLING_ENABLED ? { video: { text: 'Who would you like to call?', chips: ['Video call Susan'] } } : {}),
    reminders: { text: 'What should I remind you about?', chips: ['Add a reminder', 'What’s left today?'] },
    music: { text: 'What would you like to hear?', chips: ['Play Oldies 101'] },
    videos: { text: 'What would you like to watch?', chips: ['Show the newest video'] },
    delivery: { text: 'I can help you order groceries.', chips: ['Order groceries'] },
    services: { text: 'Tell me what you need help with.', chips: ['Find a plumber'] },
    rides: { text: 'Where would you like to go?', chips: ['A ride to Dr. Patel'] },
    documents: { text: 'Which paper are you looking for?', chips: ['Scan a paper'] },
    photos: { text: 'Which photos would you like to see?', chips: ['Show Susan’s photos'] },
    passwords: { text: 'Which password are you looking for?', chips: ['Find a password'] },
  };
  const SAID_AS = new Map([['add a reminder', 'remind me'], ['what’s left today?', 'my reminders today'], ['find a password', 'my passwords']]);
  const MARKED_DONE = /\b(mark|i did|done|finished)\b.*\b(walk|water|plants|trash|reminder)\b|\b(walk|water|plants|trash|reminder)\b.*\b(done|finished)\b/;
  const CANNED_FALLBACK = /Of course\. Tell me a little more, and I’ll help you with it\./g;
  const NAMED_BUTTON = /\bTap ([^.,;]+?)(?: when you’re ready)?[.,]/;
  const DOCK_GAP = 16;
  const NOTICE_OBSTACLES = '#gwin, .gx-call-bar, .gx-call-incoming-btns, #apg .a-btn, #apg [data-final], #apg [role="switch"]';
  const VOLUME_STEP = 10;
  const TEXT_STEPS = ['Smaller', 'Normal', 'Larger', 'Largest'];
  const TEXT_WORDS = /\b(text|words?|letters|print|font|writing)\b/;
  const TIME_ASKS = /\bwhat time is it\b|\bwhat(’|')?s the time\b|\b(what|which) (day|date) is it\b|\bwhat(’|')?s (the date|today(’|')?s date)\b|\bwhat is (the date|today(’|')?s date)\b|\bwhat day is today\b/;
  const DO_IT_FOR_ME = /\b(you do it|do it for me|you (do|book|send|order|submit|pay|place|finish|sign|post|share|cancel|request) (it|that|this|the \w+)|go ahead and (order|book|send|submit|pay|place|do it|finish|post|share|request)|(send|submit|book|order|pay|place|finish|post|share) it|place the order|(send|submit) the application|yes,? (go ahead|do it|send|submit|order|book|post|share))\b/;
  const FINAL_BUTTONS = '[data-final], [data-t="ds-checkout"], [data-t="send"], [data-t="submit"], [data-t="signin"], [data-t="bn-apply"], [data-t="ssa-submit"]';
  const FINAL_VERBS = [[/^(sign in|log in)/i, 'sign in'], [/^(sign out|log out)/i, 'sign out'], [/^request/i, 'request it'], [/^confirm booking/i, 'confirm the booking'], [/^cancel/i, 'cancel it'], [/^(post|share|repost|reshare)/i, 'post it'], [/^pay/i, 'send the payment'], [/^book/i, 'book the ride'], [/^(place order|check out)/i, 'place the order'], [/^submit payment/i, 'send the payment'], [/application/i, 'send the application'], [/^send/i, 'send it'], [/^hire/i, 'hire them'], [/^ask susan/i, 'ask Susan'], [/^refill/i, 'order the refill']];
  const NOT_DONE_YET = { delivery: 'Your order isn’t placed yet.', rides: 'Your ride isn’t booked yet.', services: 'Nobody is booked yet.', email: 'Your email isn’t sent yet.', browser: 'Nothing is sent yet.' };
  const FALLBACK_SAY = VIDEO_CALLING_ENABLED
    ? 'I’m not sure what you need. You can say “Video call Susan” or “What’s left today?”'
    : 'I’m not sure what you need. You can say “What’s left today?” or “Book a ride.”';
  const DEVICE_ASKS = [
    { asks: TIME_ASKS, run: () => timeNow() },
    { asks: /\b(can[’']?t see|cannot see|too small|hard to (read|see))\b/, run: () => withChips(stepText(1).replace('The words are bigger now.', 'I’ve made the words bigger.'), VIDEO_CALLING_ENABLED ? ['Video call Susan'] : ['What’s left today?']) },
    { asks: /\b(louder|turn (it|the volume|the sound) up|turn up the (volume|sound)|volume up|can[’']?t hear)\b/, run: () => stepVolume(1) },
    { asks: /\b(softer|quieter|turn (it|the volume|the sound) down|turn down the (volume|sound)|volume down|too loud)\b/, run: () => stepVolume(-1) },
    { asks: (lower) => /\b(bigger|larger)\b/.test(lower) && (TEXT_WORDS.test(lower) || /^\W*(make it |a bit |even )?(bigger|larger)\W*$/.test(lower)), run: () => stepText(1) },
    { asks: (lower) => /\bsmaller\b/.test(lower) && (TEXT_WORDS.test(lower) || /^\W*(make it |a bit |even )?smaller\W*$/.test(lower)), run: () => stepText(-1) },
  ];
  const ABILITIES = {
    asks: /\bwhat (else )?can you do\b|\bhow can you help\b|\bwhat do you do\b/,
    say: VIDEO_CALLING_ENABLED
      ? 'I can video call your family, remind you, book rides, order groceries, find a plumber, read your email and help with bills.'
      : 'I can remind you, book rides, order groceries, find a plumber, read your email and help with bills.',
    chips: VIDEO_CALLING_ENABLED ? ['Video call Susan', 'Book a ride', 'Order groceries'] : ['What’s left today?', 'Book a ride', 'Order groceries'],
  };
  const FOLLOW_UPS = [[/Shall I get one for (.+?) on \w+\?/, (found) => [`Book the ride to ${found[1]}`]]];
  const CALENDAR_ASK = /\b(calendar|appointments?|schedule)\b|\bwhat(’|')?s (on )?(today|tomorrow|this week)\b/;
  const CALENDAR_ADD = /^\W*(?:please )?(?:add|put|i have|i(?:'|’)ve got)\b/i;
  const STATE_SCREENS = [
    [/^Grace Help is (closed|open)/, 'video', 'Grace Help'],
    [/^Radio /, 'music'],
    [/^Videos |^No videos yet$/, 'videos'],
    [/passwords|^Passwords /i, 'passwords'],
    [/^Photos /, 'photos'],
    [/^Rides (not )?set up$/, 'rides'],
  ];

  const cards = new Map();
  const views = new Map();
  const acts = new Map();
  const applies = new Map();
  const dialogs = [];
  const sheets = [];
  const overlays = [];
  const notices = [];
  const rules = [];
  const cannedAnswers = [];
  const scenarios = [];
  const stateGroups = [];
  const takeovers = [];
  const railTiles = [];
  const sleepLines = [];
  const protections = [];
  const settingsPages = [];
  const settingsAdditions = [];
  const companionScreens = new Map();
  const provided = new Map();
  const problems = [];
  const closedNotices = new Set();
  const urgentSaid = new Set();
  const heldTells = [];
  const undo = { notice: null, at: 0, held: false };
  const lastUndo = { key: '', at: 0, name: '', redo: null, title: '' };
  const takenOff = { name: '', redo: null, at: 0 };
  const pointed = { selector: '', until: 0 };
  let undoAsked = 0;
  const cutOff = { g: null, text: '', chips: null, at: -1 };
  const screenGreetings = new WeakMap();
  const RESUMED = 'Where we left off: ';
  let askRowTapped = false;
  const call = {};
  const companion = { current: null };
  const setupAsks = new Map();
  let answerIsRetry = false;
  let started = false;
  let lastCompact = null;
  let interrupted = null;
  let lastView = null;

  const titleOfCard = (id) => {
    if (isShortcutCluster(id)) {
      const shortcuts = provided.get('shortcuts');
      const items = shortcuts && shortcuts.chunk ? shortcuts.chunk(clusterIndexOf(id)) : [];
      return items.length ? listWords(items.map((item) => item.title)) : 'Shortcuts';
    }
    return (CARD_TITLES[id] || {}).title || CAMILLA_TITLES[id] || id;
  };
  const listWords = (words) => words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1];
  const pageLabel = (index) => {
    const entry = activeHomePages[index];
    return entry ? listWords(entry.columns.flat().map(titleOfCard)) : `Page ${index + 1}`;
  };
  const showsCard = (index, id) => activeHomePages[index]?.columns.flat().includes(id);
  const cardElement = (id) => document.querySelector(`#home .hgrid > .lc[data-app="${(CARD_TITLES[id] || {}).camillaApp || id}"]`);
  const nearestPage = (shift, shifts) => shifts.reduce((best, at, index) => Math.abs(at - shift) < Math.abs(shifts[best] - shift) ? index : best, 0);
  const currentPage = () => nearestPage(HM.shift, G.hmp());
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

  function report(where, error) {
    const line = `${where}: ${error && error.message ? error.message : String(error)}`;
    problems.push(line);
    console.error('Grace layer', line, error);
  }

  function guarded(where, run, fallback) {
    try {
      return run();
    } catch (error) {
      report(where, error);
      return fallback;
    }
  }

  function setHtml(element, html) {
    if (element && element.__gxHtml !== html) {
      element.innerHTML = html;
      element.__gxHtml = html;
    }
  }

  function setText(element, text) {
    if (element && element.textContent !== text) element.textContent = text;
  }

  function hook(name, wrap) {
    G.hook(name, (original) => {
      const wrapped = wrap(original);
      call[name] = wrapped;
      return wrapped;
    });
  }

  function firstShown(list, where) {
    for (const entry of list) {
      const html = guarded(`${where} ${entry.id}`, () => entry.render(), '');
      if (html) return { entry, html };
    }
    return null;
  }

  const ui = {
    ghost: () => '',
    graceLine: (text) => `<div class="lwait"><span class="gx-grace-mark">${axi('sparkle', 26, 2)}</span><span>${esc(text)}</span></div>`,
    askRow: (text, key) => `<button class="a-row gx-ask-row" data-ax="${esc(key)}"><span class="gx-grace-mark">${axi('sparkle', 28, 2)}</span><span class="a-ttl">${esc(text)}</span></button>`,
    quietLine: (text, icon) => `<div class="lwait"><span class="gx-quiet-mark">${axi(icon || 'users', 26, 2)}</span><span>${esc(text)}</span></div>`,
    spinner: () => '<span class="lspin"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true" style="color:var(--gx-lavender)"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-opacity=".25" stroke-width="3"/><path d="M12 3a9 9 0 0 1 9 9" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></span>',
    pendingLine: (text) => `<div class="lwait">${ui.spinner()}<span>${esc(text)}</span></div>`,
    notSetUpCard: (context, art = '') => ({ status: 'Not set up', off: true, body: `<div class="lwait gx-setup-row"><span class="gx-quiet-mark">${axi('gear', 22, 2)}</span><span>${esc(SETUP_CARD_LINE)}</span></div>`, art }),
    empty: ({ icon, tone, title, line, action }) => `<div class="gx-empty"><span class="gx-empty-art${tone === 'warn' ? ' gx-empty-warn' : ''}">${axi(icon, 44, 2)}</span><h2 class="a-h">${esc(title)}</h2><p class="a-s gx-empty-line">${esc(line)}</p>${action ? `<div class="gx-empty-act">${action}</div>` : ''}</div>`,
    notSetUpPage: (icon) => ui.empty({ icon, title: 'Not set up', line: SETUP_CARD_LINE, action: askSetupAction(S.view, icon) }),
    needsInternet: (what) => `<div class="webnote gx-webnote" role="status"><span class="wi">${axi('wifi', 34, 2.2)}</span><h2>${X.cause === 'inet' ? 'Connected, but no internet' : 'No internet right now'}</h2><p>${esc(OFFLINE_LINES[S.view] || what || 'This needs the internet.')}</p><button class="a-btn prom" data-ax="fixwifi">${X.cause === 'inet' ? 'Get help' : 'Connect'}</button></div>`,
  };

  function askSetupAction(area, icon) {
    const asked = setupAsks.get(area);
    if (asked === 'sending') return ui.pendingLine('Sending to Susan…');
    if (asked === 'delivered') return ui.quietLine('Susan’s phone got your message', 'check');
    const failed = asked === 'failed' ? '<p class="a-s">Couldn’t reach Susan. Check the internet, then try again.</p>' : '';
    return `${failed}<button class="a-btn prom" data-ax="gx-ask-setup:${esc(area)}:${esc(icon)}" data-t="ask-setup">${esc(ASK_SETUP)}</button>`;
  }

  function askSetup(area, icon) {
    if (setupAsks.get(area) === 'sending' || setupAsks.get(area) === 'delivered') return;
    setupAsks.set(area, 'sending');
    setTimeout(() => {
      const companionApi = provided.get('companion');
      if (!X.online || !companionApi) {
        setupAsks.set(area, 'failed');
      } else {
        setupAsks.set(area, 'delivered');
        companionApi.post({ kind: 'setup', area, icon, title: `${companionApi.callsHer()} asked: set up ${titleOfCard(area === 'video' ? 'video' : area)}`, detail: 'From her tablet', buttons: [['Set up', `gx-cp-setup:${area}`, 1]] });
      }
      G.render();
    }, ASK_SETUP_MS);
  }

  function notSetUpSaid(area) {
    const view = SETUP_VIEWS[area] || area;
    if (views.has(view) && S.view !== view) {
      resetToFirstScreen(view);
      open(view);
    }
    const missing = `Susan hasn’t set up ${SETUP_NOUNS[area] || titleOfCard(view)} yet.`;
    if (setupAsks.get(view) === 'delivered' || setupAsks.get(area) === 'delivered') return `${missing} Susan’s phone has your message about it.`;
    return S.view === view && !$('apg').querySelector('[data-ax^="gx-ask-setup"]') ? `${missing} She can set it up from her phone.` : `${missing} Tap ${ASK_SETUP}.`;
  }

  function calendarTruth(text) {
    if (typeof text !== 'string') return text;
    const doctor = X.cal.events.find((event) => /patel/i.test(`${event.title} ${event.who || ''}`));
    const lunch = X.cal.events.find((event) => /lunch/i.test(event.title));
    const dayName = (event) => dLong(event.day).split(',')[0];
    let out = text.replace(/Main (Street|St) clinic/g, 'Main St Clinic');
    if (doctor) out = out.replace(new RegExp(`(Dr\\. Patel )${WEEKDAY.source} at [0-9:]+ ?(AM|PM)`, 'g'), `$1${dayName(doctor)} at ${G.tLab(doctor.start)}`).replace(new RegExp(`remind you ${WEEKDAY.source}`, 'g'), `remind you ${dayName(doctor)}`);
    if (lunch) out = out.replace(new RegExp(`until ${WEEKDAY.source}, when Susan`, 'g'), `until ${dayName(lunch)}, when Susan`);
    return out;
  }

  const AVATAR_TONE = { navy: 'var(--gx-avatar-2)', green: 'var(--gx-avatar-3)', slate: 'var(--gx-avatar-4)', clay: 'var(--gx-avatar-5)', plum: 'var(--gx-avatar-6)' };
  const PEOPLE_ADDED = [['Lily', `L:${AVATAR_TONE.plum}`], ['Main St Pharmacy', `P:${AVATAR_TONE.green}`], ['Mike’s Plumbing', `M:${AVATAR_TONE.slate}`], ['Ray', `R:${AVATAR_TONE.clay}`]];
  const cast = [...G.PEOPLE, ...PEOPLE_ADDED].map(([name, key]) => ({ name, key }));
  const person = (name) => cast.find((entry) => entry.name === name) || null;
  const avatar = (name, size) => G.av((person(name) || { key: `${String(name || '?')[0]}:${AVATAR_TONE.slate}` }).key, size);

  function card(id, spec) {
    if (!CARD_TITLES[id]) throw Error(`LAYER.card: no card "${id}"; cards are ${Object.keys(CARD_TITLES).join(', ')}`);
    const base = cards.get(id) || { id, ...CARD_TITLES[id] };
    cards.set(id, { ...base, ...spec });
    if (started) call.homeCards();
  }

  function resetToFirstScreen(id) {
    const entry = views.get(id);
    if (!entry || !entry.reset) return;
    const live = typeof entry.live === 'function' && guarded(`live ${id}`, () => entry.live(), false);
    if (!live) guarded(`reset ${id}`, () => entry.reset());
  }

  function view(id, spec) {
    views.set(id, { id, icon: 'cal', ...spec });
    if (!APPS.includes(id)) APPS.push(id);
  }

  function open(id) {
    X.pop = null;
    X.guide = null;
    X._key = null;
    S.view = id;
    if (S.open && S.expanded) G.setExpanded(false);
    G.render();
  }

  function showPage(cardId) {
    const here = currentPage();
    const page = showsCard(here, cardId) ? here : Math.max(0, activeHomePages.findIndex((_, index) => showsCard(index, cardId)));
    if (S.view !== 'home') {
      S.view = 'home';
      G.render();
    }
    G.hmGo(page);
  }

  function isShowing(id) {
    if (S.open && S.expanded) return false;
    if (S.view === id) return true;
    if (S.view !== 'home') return false;
    const element = cardElement(id);
    return !!element && showsCard(currentPage(), id) && element.style.visibility !== 'hidden';
  }

  function showingAbout(about) {
    return typeof about === 'function' ? !!guarded('notice about', about, false) : isShowing(about);
  }

  function tell(shown, ms) {
    const notice = { i: axi('check', 30, 2.2), c: 'ok', b: [], x: 'ntcx', ...shown };
    const duration = ms === undefined ? 10000 : ms;
    if (shown.about && showingAbout(shown.about)) heldTells.push({ notice, duration });
    else G.notice(notice, duration);
  }

  function dropHeld(test) {
    for (let index = heldTells.length - 1; index >= 0; index -= 1) if (guarded('drop held', () => test(heldTells[index].notice), false)) heldTells.splice(index, 1);
  }

  function releaseHeldTell() {
    if (X.ntc) return;
    const index = heldTells.findIndex((held) => !showingAbout(held.notice.about));
    if (index < 0) return;
    const [held] = heldTells.splice(index, 1);
    G.notice(held.notice, held.duration);
  }

  function obstacleUnder(box, element) {
    const rect = element.getBoundingClientRect();
    if (!rect.width || rect.left >= box.right || rect.right <= box.left || rect.top >= box.bottom || rect.bottom <= box.top) return null;
    const x = (rect.left + rect.right) / 2;
    const y = (rect.top + rect.bottom) / 2;
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return rect;
    const hit = document.elementFromPoint(x, y);
    return hit && element.contains(hit) ? rect : null;
  }

  function settledBox(element) {
    const running = element.getAnimations().filter((animation) => animation.playState === 'running');
    const at = running.map((animation) => animation.currentTime);
    running.forEach((animation) => {
      animation.currentTime = Math.max(0, animation.effect.getComputedTiming().activeDuration - 1);
    });
    const box = element.getBoundingClientRect();
    running.forEach((animation, index) => {
      animation.currentTime = at[index];
    });
    return box;
  }

  function liftNotice() {
    const note = $('axBan').querySelector('.ntc');
    $('home').classList.toggle('gx-noticed', !!note && S.view === 'home');
    if (!note) return;
    note.style.bottom = `${NOTICE_EDGE}px`;
    note.style.top = '';
    const screen = $('screen');
    const screenBox = screen.getBoundingClientRect();
    const scale = screenBox.height / screen.offsetHeight || 1;
    const box = settledBox(note);
    note.style.visibility = 'hidden';
    const under = [...document.querySelectorAll(NOTICE_OBSTACLES)].map((element) => obstacleUnder(box, element)).filter(Boolean);
    note.style.visibility = '';
    if (!under.length) return;
    const lift = (screenBox.bottom - Math.min(...under.map((rect) => rect.top))) / scale + NOTICE_GAP;
    if (lift < screen.offsetHeight / 2) {
      note.style.bottom = `${lift}px`;
      return;
    }
    const graceBar = !$('gwin').hidden && $('gwin').classList.contains('exp') && $('gwin').querySelector('.hdr');
    const bar = graceBar || (S.view === 'home' ? null : $('ahdr'));
    const barBox = bar && bar.getBoundingClientRect();
    const below = barBox && barBox.height ? (barBox.bottom - screenBox.top) / scale + NOTICE_GAP : NOTICE_EDGE;
    note.style.bottom = 'auto';
    note.style.top = `${below}px`;
  }

  const spoken = (said) => (said && typeof said === 'object' ? { text: said.text || '', chips: said.chips || null, point: said.point || null } : { text: said || '', chips: null, point: null });

  function ownGreeting() {
    const current = views.get(S.view);
    return spoken(current && current.greeting ? guarded(`greeting ${S.view}`, () => current.greeting(), '') : '');
  }

  function setupGreeting() {
    if (!views.has(S.view) || !$('apg').querySelector('.gx-empty') || !/^Not set up$/.test(($('apg').querySelector('.gx-empty .a-h') || {}).textContent || '')) return null;
    const missing = `Susan hasn’t set up ${SETUP_NOUNS[S.view] || viewTitle()} yet.`;
    if (setupAsks.get(S.view) === 'delivered') return spoken(`${missing} Susan’s phone has your message about it.`);
    if (setupAsks.get(S.view) === 'sending') return spoken(`${missing} I’m sending your message to Susan.`);
    return spoken({ text: `${missing} Tap ${ASK_SETUP}.`, point: 'ask-setup' });
  }

  function opener() {
    const entry = OPENERS[S.view];
    if (!entry) return spoken('');
    const pointed = entry.point && $('apg').querySelector(`[data-t="${entry.point[0]}"]`);
    return pointed ? spoken({ text: entry.point[1], point: entry.point[0] }) : spoken(entry);
  }

  function screenGreeting() {
    const setup = setupGreeting();
    if (setup) return setup;
    const own = ownGreeting();
    return own.text ? own : opener();
  }

  function greeting() {
    return screenGreeting().text;
  }

  function greetingChips() {
    return screenGreeting().chips;
  }

  function pointAtGreeting(said) {
    if (!said.point || X.guide) return;
    const target = $('apg').querySelector(`[data-t="${said.point}"]`);
    if (!target) return;
    X.guide = { target: said.point, kind: 'instruction', title: `Tap ${target.textContent.replace(/\s+/g, ' ').trim()}` };
    G.render();
  }

  function saidAs(text) {
    const lower = text.trim().toLowerCase();
    if (SAID_AS.has(lower)) return SAID_AS.get(lower);
    if (/\balready (took|taken|had|drank) (them|it|my|the)\b/.test(lower)) return 'I took them';
    if (/\balready did (it|that)\b/.test(lower)) return 'I did it';
    if (MARKED_DONE.test(lower) && !/^\s*(did|have|has|was|is|when)\b/.test(lower) && !/\bi did it\b/.test(lower)) return `I did it: ${text}`;
    return text;
  }

  function withChips(reply, chips) {
    queueMicrotask(() => {
      if (!S.g || S.g.text !== reply) return;
      S.g.chips = chips;
      G.render();
    });
    return reply;
  }

  function followUp(said) {
    for (const [pattern, chips] of FOLLOW_UPS) {
      const found = pattern.exec(said);
      if (found) return withChips(said, chips(found));
    }
    return said;
  }

  function rememberDevice() {
    X.undoDev = { ts: X.ts, vol: X.vol, muted: X.muted, bright: X.bright, speed: S.speed, sound: S.sound, wake: X.wake };
  }

  function stepVolume(direction) {
    const from = X.muted ? 0 : X.vol;
    const to = clamp(from + direction * VOLUME_STEP, 0, 100);
    if (to === from) return direction > 0 ? 'It’s as loud as it goes.' : 'The sound is already off. Say “louder” to bring it back.';
    rememberDevice();
    X.vol = to;
    X.muted = to === 0;
    X.pop = 'Volume';
    clearTimeout(X._pt);
    X._pt = setTimeout(() => {
      if (X.pop !== 'Volume') return;
      X.pop = null;
      G.render();
    }, 3500);
    if (to === 0) return 'The sound is off now. Say “louder” to bring it back.';
    return `I turned it ${direction > 0 ? 'up' : 'down'}. Say “louder” or “softer” to change it again.`;
  }

  function stepText(direction) {
    const at = Math.max(0, TEXT_STEPS.indexOf(X.ts));
    const next = TEXT_STEPS[clamp(at + direction, 0, TEXT_STEPS.length - 1)];
    if (next === X.ts) return direction > 0 ? 'The words are as big as they go.' : 'The words are as small as they go.';
    rememberDevice();
    X.ts = next;
    return direction > 0 ? 'The words are bigger now. Say “smaller” to go back.' : 'The words are smaller now. Say “bigger” to go back.';
  }

  function timeNow() {
    const now = new Date();
    return `It’s ${G.tLab(now.getHours() * 60 + now.getMinutes())} on ${now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}.`;
  }

  function finalButton() {
    const shown = (element) => element.getClientRects().length && element.getAttribute('aria-disabled') !== 'true';
    const inApp = views.has(S.view) ? [...$('apg').querySelectorAll(FINAL_BUTTONS)].find(shown) : null;
    if (inApp) return { element: inApp, site: false };
    const onSite = S.view === 'browser' ? [...$('pg').querySelectorAll(FINAL_BUTTONS)].find(shown) : null;
    if (onSite) return { element: onSite, site: true };
    const onMail = S.view === 'email' ? [...$('apg').querySelectorAll('[data-t="send"]')].find(shown) : null;
    return onMail ? { element: onMail, site: false } : null;
  }

  function onlyYouCan(lower) {
    if (!DO_IT_FOR_ME.test(lower)) return null;
    const found = finalButton();
    if (!found) {
      const step = nextStepHere();
      queueMicrotask(() => pointAtStep(step));
      return `Only you can do that. ${step}`;
    }
    const label = found.element.textContent.replace(/\s+/g, ' ').trim();
    const verb = (FINAL_VERBS.find(([pattern]) => pattern.test(label)) || [null, 'do that'])[1];
    const target = found.element.dataset.t;
    queueMicrotask(() => {
      if (found.site) S.guide = { target, kind: 'instruction', title: `Tap ${label}`, detail: '', scrollUntil: Date.now() + 20000 };
      else if (target) X.guide = { target, kind: 'instruction', title: `Tap ${label}` };
      G.render();
    });
    return `Only you can ${verb}. Tap ${label}.`;
  }

  function deviceAnswer(lower) {
    const found = DEVICE_ASKS.find(({ asks }) => (typeof asks === 'function' ? asks(lower) : asks.test(lower)));
    return found ? found.run() : null;
  }

  function abilitiesAnswer(lower) {
    return ABILITIES.asks.test(lower) ? withChips(ABILITIES.say, ABILITIES.chips) : null;
  }

  function sendPhotoAnswer(lower) {
    if (!/\bsend\b/.test(lower) || !/\b(photo|picture)s?\b/.test(lower) || !views.has('photos')) return null;
    resetToFirstScreen('photos');
    X.files.view = null;
    open('photos');
    return 'Tap a photo, then tap Share.';
  }

  function goBack() {
    const back = $('ahdr').querySelector('[aria-label="Back"]');
    if (back && S.view !== 'home') back.click();
    else if (S.view !== 'home') {
      S.view = 'home';
      G.render();
    }
  }

  function viewTitle() {
    return (views.get(S.view) || {}).title || VIEW_TITLES[S.view] || S.view;
  }

  function nextStepHere() {
    if (S.view === 'home') return VIDEO_CALLING_ENABLED ? 'Tap a card to open it, or tell me what you need, for example “call Susan” or “my reminders”.' : 'Tap a card to open it, or tell me what you need, for example “my reminders” or “book a ride”.';
    if ($('apg').querySelector('[data-t="ask-setup"]')) return `You’re in ${viewTitle()}. It’s not set up yet. Tap ${ASK_SETUP}.`;
    const own = screenGreeting().text;
    if (/\btap\b/i.test(own)) return own;
    return `You’re in ${viewTitle()}. ${NEXT_STEPS[S.view] || 'Tell me what you’d like to do here.'}`;
  }

  function pointAtStep(text) {
    if (!views.has(S.view) || X.guide) return;
    const lower = text.toLowerCase();
    const labelOf = (element) => element.textContent.replace(/\s+/g, ' ').trim();
    const named = new Map();
    for (const element of [...$('apg').querySelectorAll('[data-t]'), ...$('ahdr').querySelectorAll('button[data-ax]')]) {
      const label = labelOf(element);
      if (!label || label.length > 60 || !element.getClientRects().length || !lower.includes(`tap ${label.toLowerCase()}`)) continue;
      named.set(label, [...(named.get(label) || []), element]);
    }
    const single = [...named].filter(([, elements]) => elements.length === 1);
    if (single.length !== 1) return;
    const [[label, [element]]] = single;
    if (!element.dataset.t) {
      pointAtChrome(`#ahdr [data-ax="${element.dataset.ax}"]`);
      return;
    }
    X.guide = { target: element.dataset.t, kind: 'instruction', title: `Tap ${label}` };
    G.render();
  }

  function pointAtChrome(selector) {
    Object.assign(pointed, { selector, until: Date.now() + POINTED_MS });
    paintPointed();
  }

  function paintPointed() {
    document.querySelectorAll('.gx-pointed').forEach((element) => element.classList.remove('gx-pointed'));
    if (!pointed.selector || Date.now() > pointed.until) return;
    const element = document.querySelector(pointed.selector);
    if (element) element.classList.add('gx-pointed');
  }

  function howToGoBack() {
    if (S.view === 'home') return 'You’re on Home. Tap a card to open it.';
    if (S.view === 'browser') {
      const back = document.querySelector('#bwin [data-b="back"]');
      pointAtChrome('#bwin [data-b="back"]');
      return `Tap ${(back && back.textContent.trim()) || 'Back'}, at the top.`;
    }
    const back = $('ahdr').querySelector('[aria-label="Back"]');
    if (back) {
      pointAtChrome('#ahdr [aria-label="Back"]');
      return `Tap ${back.textContent.trim() || 'Back'}, at the top left.`;
    }
    pointAtChrome('#ahdr .apx');
    return 'Tap the X, at the top right, to go back to Home.';
  }

  function undoneWords(key, value, title) {
    const own = provided.get(`undone:${key}`);
    const said = own ? guarded(`undone ${key}`, () => own(value), '') : '';
    if (said) return said;
    const [, offList] = /^(.+) (?:taken off|is off your list)\b/.exec(title) || [];
    if (offList) return `I’ve put ${offList} back on your list.`;
    const [, done] = /^(.+?) · Done at\b/.exec(title) || [];
    if (done) return `All right, I’ve marked ${done} as not done yet.`;
    const [, off] = /^Taken off · (.+)$/.exec(title) || [];
    if (off) return `I’ve put ${off} back.`;
    const [, forgot] = /^Grace forgot (.+)$/.exec(title) || [];
    if (forgot) return `All right, I’ll remember ${forgot} again.`;
    return 'All right, I’ve undone that.';
  }

  function takeOffLast() {
    const [key, value] = `${lastUndo.key}:`.split(/:(.*)/);
    const handler = acts.get(key);
    const { name, redo, title } = lastUndo;
    const plain = value.replace(/:$/, '');
    lastUndo.key = '';
    const said = name && redo ? `I took off ${name}. Say “put it back” if you want it.` : undoneWords(key, plain, title || '');
    queueMicrotask(() => {
      guarded('undo by voice', () => handler(plain));
      if (X.ntc && (X.ntc.b || []).some(([label]) => label === 'Undo')) X.ntc = null;
      if (name && redo) {
        Object.assign(takenOff, { name, redo, at: Date.now() });
        tell({ t: `Taken off · ${name.split(',')[0]}`, l: '', b: [['Undo', 'gx-voice-redo', 1]] }, UNDO_MS);
        Object.assign(lastUndo, { key: 'gx-voice-redo', at: Date.now(), name: '', redo: null, title: '' });
      }
      G.render();
    });
    return said;
  }

  function putBack() {
    const { name, redo } = takenOff;
    Object.assign(takenOff, { name: '', redo: null, at: 0 });
    guarded('put back', redo);
    if (X.ntc && (X.ntc.b || []).some(([, key]) => key === 'gx-voice-redo')) X.ntc = null;
    lastUndo.key = '';
    return `I’ve put back ${name}.`;
  }

  function neverMind() {
    const calling = provided.get('calling');
    const current = calling && calling.state().call;
    const ringing = current && CALL_RINGING.includes(current.phase);
    if (current && (ringing || current.phase === 'live')) {
      queueMicrotask(() => pointAtChrome('#screen [data-t="call-end"]'));
      return ringing ? `Your call to ${current.who || 'them'} is still ringing. To stop it, tap Cancel.` : `You’re still on the call with ${current.who || 'them'}. To hang up, tap End call.`;
    }
    const guiding = !!X.guide;
    X.guide = null;
    return guiding ? 'All right, I’ve stopped.' : 'All right.';
  }

  function putBackAnswer(lower) {
    if (!PUT_BACK.test(lower)) return null;
    if (takenOff.redo && Date.now() - takenOff.at < RECENT_ADD_MS) return putBack();
    const tapped = Date.now() - lastUndo.at < RECENT_ADD_MS && acts.has(lastUndo.key.split(':')[0]) && !lastUndo.redo;
    return tapped && /taken off|Taken off|off your list|^Grace forgot/.test(lastUndo.title) ? takeOffLast() : null;
  }

  function recoveryAnswer(lower) {
    if (STUCK_ASKS.test(lower)) {
      const step = nextStepHere();
      queueMicrotask(() => pointAtStep(step));
      return S.view === 'home' && !/^\W*what\b/.test(lower) ? `That’s all right. ${step}` : step;
    }
    if (HOW_BACK.test(lower)) return howToGoBack();
    if (NEVER_MIND.test(lower)) return neverMind();
    if (/^\W*(please )?(go back|back|take me back)( please)?\W*$/.test(lower)) {
      queueMicrotask(goBack);
      return S.view === 'home' ? 'You’re on Home.' : 'Going back.';
    }
    if (GO_HOME.test(lower)) {
      if (S.view === 'home') return 'You’re on Home.';
      queueMicrotask(() => showPage('home'));
      return 'Here’s Home.';
    }
    const asked = Date.now() - undoAsked < RECENT_ADD_MS;
    undoAsked = 0;
    const recent = Date.now() - lastUndo.at < RECENT_ADD_MS && acts.has(lastUndo.key.split(':')[0]);
    if (asked && /^\W*keep it\W*$/.test(lower)) return 'All right, I’ve kept it.';
    if (UNDO_SURE.test(lower) || (asked && /^\W*(yes|take it off)\W*$/.test(lower))) return recent ? takeOffLast() : 'That’s all right. Tell me what you’d like to change.';
    if (UNDO_VAGUE.test(lower)) {
      if (!recent || !lastUndo.name) return recent ? takeOffLast() : 'That’s all right. Tell me what you’d like to change.';
      undoAsked = Date.now();
      return withChips(`Do you want me to take off ${lastUndo.name.split(',')[0]}?`, ['Take it off', 'Keep it']);
    }
    if (/^\W*(not now|later|maybe later|remind me later)\W*$/.test(lower) && applies.has('reminder')) {
      const [said] = guarded('later by voice', () => applies.get('reminder')({ later: true }, {}), []) || [];
      if (said) return `All right. ${said.replace(/^Asks again/, 'I’ll ask again')}.`;
    }
    return null;
  }

  function passwordAnswer(lower) {
    const vault = provided.get('passwords');
    const id = /\bpasswords?\b/.test(lower) && vault && vault.siteIn ? vault.siteIn(lower) : null;
    if (!id || !acts.has('gx-pw-open')) return null;
    open('passwords');
    acts.get('gx-pw-open')(id);
    X.guide = { target: 'pw-show', kind: 'instruction', title: 'Tap the password' };
    return 'Tap the password to see it.';
  }

  function answerOfflineHere(event) {
    if (X.online) return;
    if (event.type === 'click' ? !event.target.closest('#sendB') : event.target !== $('field') || event.key !== 'Enter' || event.shiftKey) return;
    const asked = $('field').value.trim();
    const hazard = provided.get('hazard');
    const waiting = (S.queue || []).length > 0;
    const calendar = !waiting && CALENDAR_ASK.test(asked.toLowerCase()) && !CALENDAR_ADD.test(asked) ? cachedCalendar(asked) : null;
    const safety = hazard && hazard.kindOf(asked);
    if (!asked || (!calendar && (!safety || (safety === 'fixed' && waiting)))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    $('field').value = '';
    if (S.kb === 'grace') G.closeKb();
    S.lastUser = asked;
    if (!calendar) {
      hazard.answerTyped(asked);
      G.render();
      return;
    }
    S.log.push({ user: asked, note: null, text: calendar });
    S.liveIdx = S.log.length - 1;
    G.say(calendar, true);
  }

  function cachedCalendar(asked) {
    const said = guarded('cached calendar', () => calendarTruth(call.canned(asked)), '');
    return said && said.search(CANNED_FALLBACK) < 0 && !said.includes(FALLBACK_SAY) ? `Here’s your calendar from a few minutes ago. ${said}` : null;
  }

  function pointAtNamed(text) {
    const named = NAMED_BUTTON.exec(String(text || ''));
    if (!named || !views.has(S.view) || X.guide) return;
    const name = named[1].trim();
    const target = [...$('apg').querySelectorAll('[data-t]')].find((element) => element.textContent.replace(/\s+/g, ' ').trim() === name);
    if (!target) return;
    X.guide = { target: target.dataset.t, kind: 'instruction', title: `Tap ${name}` };
    G.render();
  }

  function keepGuideAboveDock() {
    const page = $('apg');
    page.style.paddingBottom = '';
    const dock = $('gwin');
    if (!X.guide || !S.open || S.expanded || dock.classList.contains('exp') || !(views.has(S.view) || X.guide.keepAboveDock) || dock.hidden) return;
    const target = page.querySelector(`[data-t="${X.guide.target}"]`);
    const dockBox = settledBox(dock);
    if (!target || !dockBox.height) return;
    const scale = page.getBoundingClientRect().height / page.offsetHeight || 1;
    const box = target.getBoundingClientRect();
    const headroom = (box.top - $('ahdr').getBoundingClientRect().bottom) / scale - DOCK_GAP;
    const over = Math.min((box.bottom - dockBox.top) / scale + DOCK_GAP, headroom);
    if (headroom < 0) {
      page.scrollTop += headroom;
      return;
    }
    if (over <= 0) return;
    const room = page.scrollHeight - page.clientHeight - page.scrollTop;
    if (room < over) page.style.paddingBottom = `${Math.ceil(over - room)}px`;
    page.scrollTop += over;
  }

  function frameSiteTarget() {
    const guide = S.guide;
    if (S.view !== 'browser' || !guide || guide.gxHerScroll || S.expanded || S.kb === 'grace') return;
    const target = $('pg').querySelector(`[data-t="${guide.target}"]`);
    if (!target) return;
    const page = $('pg').getBoundingClientRect();
    const dock = $('gwin');
    const floor = S.open && !dock.hidden ? Math.min(page.bottom, settledBox(dock).top) : page.bottom;
    const label = $('ov').querySelector('.glab');
    const box = target.getBoundingClientRect();
    const bottom = Math.max(box.bottom, label && label.style.visibility !== 'hidden' && label.offsetHeight ? label.getBoundingClientRect().bottom : 0);
    const scale = page.height / $('pg').offsetHeight || 1;
    if (bottom > floor) $('pg').scrollTop += (bottom - floor) / scale + DOCK_GAP;
    else if (box.top < page.top) $('pg').scrollTop -= (page.top - box.top) / scale + DOCK_GAP;
  }

  function herSiteScroll() {
    if (S.guide) S.guide.gxHerScroll = true;
  }

  function showNotice(shown, ms) {
    const withUndo = !!shown && (shown.b || []).some(([label]) => label === 'Undo');
    undo.notice = withUndo ? shown : null;
    undo.at = Date.now();
    if (withUndo) Object.assign(lastUndo, { key: String(shown.b.find(([label]) => label === 'Undo')[1]), at: undo.at, name: '', redo: null, title: [shown.t, shown.l].filter(Boolean).join(' · ') });
    plainNotice(shown, withUndo ? UNDO_MS : ms);
  }

  function interruptFromLayer(quiet) {
    const g = S.g;
    if (g && g.state === 'speaking' && g.record && g.idx < g.words.length) Object.assign(cutOff, { g, text: g.text, chips: g.chips, at: S.liveIdx });
    plainInterrupt(quiet);
  }

  function dropResumedCopy() {
    const last = S.log[S.log.length - 1];
    const before = S.log[S.log.length - 2];
    if (!last || !before || last.user || before.user || last.text !== `${RESUMED}${before.text}`) return;
    S.log.splice(S.log.length - 2, 1);
    S.liveIdx = S.log.length - 1;
  }

  function greetNewScreen() {
    const entry = S.log[S.log.length - 1];
    if (!S.open || S.expanded || !entry || entry.user || !S.g || S.g.text !== entry.text || S.g.state === 'thinking') return;
    const saidOn = screenGreetings.get(entry);
    if (saidOn === undefined) {
      if (/^Welcome back/.test(entry.text) || (entry.text === greeting() && entry.text)) screenGreetings.set(entry, S.view);
      return;
    }
    if (saidOn === S.view || $('field').value.trim()) return;
    screenGreetings.set(entry, S.view);
    const said = screenGreeting();
    const { text } = said;
    if (!text) {
      if (S.g.chips) S.g.chips = null;
      return;
    }
    entry.text = text;
    if (X.guide && !$('apg').querySelector(`[data-t="${X.guide.target}"]`)) X.guide = null;
    queueMicrotask(() => {
      G.say(text, false, said.chips);
      pointAtGreeting(said);
      pointAtNamed(text);
    });
  }

  function keepPointerOnScreen() {
    const page = $('apg');
    const label = page.querySelector('.glab.anch');
    if (!label) return;
    label.classList.remove('gx-flip', 'gx-above', 'gx-below');
    const room = page.getBoundingClientRect();
    if (label.getBoundingClientRect().right <= room.right) return;
    label.classList.add('gx-flip');
    if (label.getBoundingClientRect().left >= room.left) return;
    label.classList.replace('gx-flip', 'gx-below');
    const dock = $('gwin');
    const floor = S.open && !dock.hidden && !S.expanded ? Math.min(room.bottom, settledBox(dock).top) : room.bottom;
    if (label.getBoundingClientRect().bottom <= floor) return;
    label.classList.replace('gx-below', 'gx-above');
    if (label.getBoundingClientRect().top >= $('ahdr').getBoundingClientRect().bottom) return;
    label.classList.replace('gx-above', 'gx-below');
  }

  function sayAgainAfterInterruption() {
    if (!cutOff.g) return;
    const calling = provided.get('calling');
    if (calling && calling.state().call) return;
    const { g, text, chips, at } = cutOff;
    cutOff.g = null;
    if (S.g !== g || g.state !== 'stopped' || !S.open || S.user || at !== S.log.length - 1) return;
    if (S.log[at]) delete S.log[at].heard;
    queueMicrotask(() => G.say(text, true, chips));
  }

  function holdUndo(event) {
    if (!undo.notice || X.ntc !== undo.notice || !event.target.closest('#axBan .ntc')) return;
    clearTimeout(X._tt);
    undo.held = true;
  }

  function releaseUndo(event) {
    if (!undo.held || (event.pointerType === 'mouse') !== (event.type === 'pointerout')) return;
    if (event.type === 'pointerout' && event.relatedTarget && event.relatedTarget.closest && event.relatedTarget.closest('#axBan .ntc')) return;
    undo.held = false;
    if (X.ntc !== undo.notice) return;
    undo.at = Date.now() - (UNDO_MS - UNDO_HELD_MS);
    clearTimeout(X._tt);
    const held = undo.notice;
    X._tt = setTimeout(() => {
      if (X.ntc !== held) return;
      X.ntc = null;
      X.mail.undo = null;
      G.render();
    }, UNDO_HELD_MS);
  }

  function dropUndoAfterTap(event) {
    if (!undo.notice || X.ntc !== undo.notice || Date.now() - undo.at < UNDO_MS || event.target.closest('#axBan')) return;
    undo.notice = null;
    X.ntc = null;
    G.render();
  }

  function screenNow() {
    const current = views.get(S.view);
    return { view: S.view, guide: X.guide, state: current && current.state ? guarded(`state ${S.view}`, () => current.state(), '') : '' };
  }

  function compactWhenShowing(before) {
    const after = screenNow();
    const changed = !before || after.view !== before.view || after.state !== before.state || (after.guide && after.guide !== before.guide);
    if (S.open && S.expanded && views.has(S.view) && changed) G.setExpanded(false);
  }

  function isProtected() {
    const current = views.get(S.view);
    const protectedView = current && (typeof current.protected === 'function' ? guarded(`protected ${S.view}`, () => current.protected(), true) : !!current.protected);
    return !!protectedView || protections.some((test) => guarded('protect', () => test(), true));
  }

  function activeSheet() {
    return firstShown(sheets, 'sheet');
  }

  function grace(text, chips, { local = false } = {}) {
    if (!X.online && !local) return;
    if (!S.open) {
      G.openGrace();
      if (S.view !== 'home') G.setExpanded(false, true);
      if (/^Welcome back/.test((S.log[S.log.length - 1] || {}).text || '')) S.log.pop();
    }
    const entry = { user: null, note: null, text };
    if (askRowTapped) screenGreetings.set(entry, S.view);
    S.log.push(entry);
    S.liveIdx = S.log.length - 1;
    S.history.push({ role: 'assistant', content: JSON.stringify({ say: text, chips: chips || [] }) });
    G.say(text, true, chips || null);
  }

  function wrapDialog(id, html) {
    return `<div class="a-scrim gx-scrim" data-gx-dialog="${esc(id)}"><div class="a-dlg" role="dialog" aria-modal="true">${html}</div></div>`;
  }

  function nameDialogs(container) {
    container.querySelectorAll('[role="dialog"]:not([aria-labelledby])').forEach((dialog, index) => {
      const heading = dialog.querySelector('.a-h, h1, h2, h3');
      if (!heading) return;
      heading.id = heading.id || `gx-dialog-title-${index}`;
      dialog.setAttribute('aria-labelledby', heading.id);
    });
  }

  function wake() {
    if (!X.sleep) return;
    X.sleep = false;
    call.drawSleep();
  }

  function paintDialog() {
    const scrim = $('axScrim');
    if (scrim.innerHTML.trim()) return;
    const shown = firstShown(dialogs, 'dialog');
    if (!shown) return;
    scrim.innerHTML = wrapDialog(shown.entry.id, shown.html);
    nameDialogs(scrim);
  }

  function sheetGrace(shown = activeSheet()) {
    return shown && shown.entry.grace ? guarded(`sheet grace ${shown.entry.id}`, () => shown.entry.grace(), null) : null;
  }

  function askAboutSheet(event) {
    if (!event.target.closest('#askB')) return;
    const said = sheetGrace();
    if (!said) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    grace(said.text);
    G.setExpanded(false, true);
    G.render();
    if (said.point) pointAtChrome(`#gxSheet [data-t="${said.point}"]`);
  }

  function paintSheet() {
    const shown = activeSheet();
    const container = $('gxSheet');
    $('screen').classList.toggle('gx-sheet-ask', !!sheetGrace(shown));
    if (!shown) {
      setHtml(container, '');
      return;
    }
    wake();
    setHtml(container, wrapDialog(shown.entry.id, shown.html));
    nameDialogs(container);
  }

  function paintOverlays() {
    const shown = overlays.map((entry) => ({ entry, html: guarded(`overlay ${entry.id}`, () => entry.render(), '') })).filter((item) => item.html);
    if (shown.length) wake();
    setHtml($('gxOverlay'), shown.map(({ entry, html }) => `<div class="gx-part" style="display:contents" data-gx-overlay="${esc(entry.id)}">${html}</div>`).join(''));
  }

  function paintRailTile() {
    const shown = firstShown(railTiles, 'rail tile');
    setHtml($('gxRailTile'), shown ? shown.html : '');
  }

  function paintScenarioRow() {
    const row = document.querySelector('.gx-newbar');
    if (!row) return;
    const largest = row.querySelector('.gx-switch');
    largest.setAttribute('aria-checked', String(X.ts === 'Largest'));
  }

  function paintStateRows() {
    const holder = $('gxStates');
    if (!holder) return;
    const rows = stateGroups.map((group) => ({ group, buttons: guarded(`states ${group.name}`, () => group.buttons(), []) })).filter((row) => row.buttons.length);
    holder.__gxRows = rows;
    setHtml(holder, rows.map(({ group, buttons }, rowIndex) => `<div class="netbar gx-states" aria-label="Prototype controls: ${esc(group.name)}"><b>${esc(group.name)}</b>${buttons.map((entry, index) => `<button class="sbtn" data-gx-state="${rowIndex}:${index}">${esc(entry.label)}</button>`).join('')}</div>`).join(''));
  }

  function paintCompanion() {
    if (!companionScreens.size) return;
    let screen = document.getElementById('gxPhoneScreen');
    if (!screen) {
      document.querySelector('.layout').insertAdjacentHTML('beforeend', '<div class="gx-phone-col" aria-label="Susan’s phone, the Companion"><div class="gx-phone-label">Susan’s phone · Companion</div><div class="gx-phone-box"><div class="gx-phone"><div class="gx-phone-screen" id="gxPhoneScreen"></div></div></div></div>');
      screen = document.getElementById('gxPhoneScreen');
    }
    const id = companionScreens.has(companion.current) ? companion.current : companionScreens.keys().next().value;
    companion.current = id;
    setHtml(screen, guarded(`companion ${id}`, () => companionScreens.get(id)(), ''));
  }

  const fitShown = (container) => [...container.children].filter((child) => !child.hasAttribute('data-gx-fit-hidden'));

  function hideOverflowingChildren(container) {
    while (container.scrollHeight > container.clientHeight + 1 && fitShown(container).length > 1) {
      const shown = fitShown(container);
      (shown.find((child) => child.getAttribute('aria-hidden') === 'true') || shown.filter((child) => !child.matches('.gx-setup-row')).pop() || shown.pop()).setAttribute('data-gx-fit-hidden', '');
    }
  }

  function dropCamillaFit(records) {
    for (const { target } of records) if (target.classList.contains('fitoff') && target.closest('.gx-card')) target.classList.remove('fitoff');
  }

  function fitLayerCards() {
    document.querySelectorAll('#home .hgrid > .gx-card').forEach((element) => {
      element.querySelectorAll('.lpanel.fitoff').forEach((panel) => panel.classList.remove('fitoff'));
      const head = element.querySelector('.gx-head');
      const body = element.querySelector('.gx-body');
      if (!head || !body) return;
      body.querySelectorAll('[data-gx-fit-hidden]').forEach((part) => part.removeAttribute('data-gx-fit-hidden'));
      body.dataset.gxTop = body.dataset.gxTop || parseFloat(body.style.top) || 0;
      body.style.top = `${Math.max(Number(body.dataset.gxTop), head.offsetTop + head.offsetHeight + 16)}px`;
      hideOverflowingChildren(body);
      const [only] = fitShown(body);
      if (fitShown(body).length !== 1 || body.scrollHeight <= body.clientHeight + 1) return;
      only.style.maxHeight = `${body.clientHeight}px`;
      only.style.overflow = 'hidden';
      hideOverflowingChildren(only);
      only.style.maxHeight = '';
      only.style.overflow = '';
    });
  }

  function paintHeader() {
    $('ahdr').classList.toggle('gx-solid', views.has(S.view) || $('apg').scrollTop > 0);
    paintPointed();
  }

  function paintLayer() {
    fitLayerCards();
    paintDialog();
    paintSheet();
    paintOverlays();
    paintRailTile();
    paintScenarioRow();
    paintStateRows();
    paintCompanion();
    liftNotice();
  }

  function appointmentsOnly(run) {
    const all = X.cal.events;
    X.cal.events = all.filter((event) => event.kind !== 'Reminder' && !event.rideKey);
    try {
      return run();
    } finally {
      X.cal.events = all;
    }
  }

  function paintCards() {
    for (const [id, entry] of cards) {
      const element = cardElement(id);
      if (!element) continue;
      const tall = !!entry.camillaApp || element.classList.contains('gx-tall');
      const glance = guarded(`card ${id}`, () => entry.glance({ online: X.online, tall, compact: !!HM.cmp }) || {}, null);
      if (!glance) continue;
      const notSetUp = glance.off && glance.status === 'Not set up';
      const status = notSetUp ? 'Not set up' : !X.online && !entry.local ? glance.offline || entry.offline || 'Last updated a few minutes ago' : glance.status || 'Not set up';
      if (entry.camillaApp) {
        element.querySelectorAll('.ttl').forEach((title) => setText(title, entry.title));
        element.querySelectorAll('.hfdoc').forEach((row) => row.remove());
      }
      setText(element.querySelector('.st'), status);
      if (glance.body !== undefined) setHtml(element.querySelector(entry.camillaApp ? '.hfin' : '.gx-body'), glance.body);
      if (glance.art !== undefined) setHtml(element.querySelector('.gx-art'), glance.art);
      element.classList.toggle('gx-off', !!glance.off);
      element.setAttribute('aria-label', glance.label || `${entry.title}: ${status}`);
    }
  }

  function boxOf(columnIndex, rowIndex, rowsInColumn, geometry) {
    const left = columnIndex * geometry.pitch;
    if (geometry === COMPACT) {
      const width = (geometry.width - 20 * (rowsInColumn - 1)) / rowsInColumn;
      return { left: left + rowIndex * (width + 20), top: 0, width, height: '100%' };
    }
    const [top, height] = rowsInColumn === 1 ? TALL_ROW : STACKED_ROWS[rowIndex];
    return { left, top, width: geometry.width, height };
  }

  function eachHomeCard(place) {
    homeColumns.forEach((ids, column) => ids.forEach((id, row) => place(id, column, row, ids.length)));
  }

  function stepHome(direction) {
    const shifts = G.hmp();
    const target = clamp(HM.page + direction, 0, shifts.length - 1);
    const from = HM.shift;
    const to = shifts[target];
    if (target === HM.page) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return G.hmGo(target, true);
    cancelAnimationFrame(HM.raf);
    HM.page = target;
    const start = performance.now();
    const frame = (now) => {
      const t = clamp((now - start) / SLIDE_MS, 0, 1);
      window.__hmApply(from + (to - from) * t * t * (3 - 2 * t));
      if (t < 1) HM.raf = requestAnimationFrame(frame);
    };
    HM.raf = requestAnimationFrame(frame);
  }

  function setBox(element, box, important) {
    if (!element) return;
    for (const [property, value] of Object.entries(box)) element.style.setProperty(property, typeof value === 'number' ? `${value}px` : value, important ? 'important' : '');
  }

  function syncShortcutClusters() {
    const grid = document.querySelector('#home .hgrid');
    if (!grid) return;
    activeHomePages = computeHomePages();
    grid.querySelectorAll('.gx-cluster').forEach((node) => node.remove());
    const shortcuts = provided.get('shortcuts');
    eachHomeCard((id, columnIndex, rowIndex, rows) => {
      if (!isShortcutCluster(id)) return;
      const chunkIndex = clusterIndexOf(id);
      const box = boxOf(columnIndex, rowIndex, rows, DRUM);
      const style = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`;
      const chunkItems = shortcuts && shortcuts.chunk ? shortcuts.chunk(chunkIndex) : [];
      const inner = shortcuts && shortcuts.renderCluster ? shortcuts.renderCluster(chunkIndex) : '';
      grid.insertAdjacentHTML('beforeend', `<div class="lc gx-cluster" role="group" aria-label="${esc(titleOfCard(id))}" data-app="${esc(id)}" data-count="${chunkItems.length}" style="${style}">${inner}</div>`);
      const element = cardElement(id);
      if (element) element.dataset.base = element.getAttribute('style');
    });
    if (window.LAYER) {
      window.LAYER.pages = activeHomePages.map((page, index) => ({ name: page.name, cards: page.columns.flat(), label: pageLabel(index) }));
    }
  }

  function reflowHome() {
    const right = activeHomePages[HM.page]?.columns[1][0];
    syncShortcutClusters();
    if (!started) return;
    const shifts = call.hmGeom();
    G.setHmp(shifts);
    const position = activeHomePages.findIndex((page) => page.columns[1][0] === right);
    HM.page = position >= 0 ? position : clamp(HM.page, 0, shifts.length - 1);
    cancelAnimationFrame(HM.raf);
    window.__hmApply(shifts[HM.page]);
    paintHomeChrome();
    fitLayerCards();
  }

  function placeCards() {
    const geometry = HM.cmp ? COMPACT : 'BDEFG'.includes(HM.mode) ? DRUM : FLAT;
    eachHomeCard((id, column, row, rows) => {
      const element = cardElement(id);
      if (!element) return;
      element.toggleAttribute('data-gx-page-end', row === rows - 1 && column > 0);
      setBox(element, boxOf(column, row, rows, geometry), HM.cmp);
    });
    return activeHomePages.map((_, index) => index * geometry.pitch);
  }

  function showCardsInView() {
    document.querySelectorAll('#home .hgrid > .lc').forEach((element) => {
      const left = parseFloat(element.style.left) - HM.shift;
      const right = left + parseFloat(element.style.width);
      if (element.classList.contains('gx-cluster')) {
        element.dataset.column = left < (right - left) / 2 ? '0' : '1';
        element.querySelectorAll(':scope > .hlay ~ .hlay').forEach((layer) => { layer.inert = true; });
      }
      if (element.classList.contains('gx-cluster') || element.dataset.app === 'passwords') {
        element.inert = left < -1 || right > VIEW_WIDTH + 1;
        element.setAttribute('aria-hidden', String(element.inert));
      }
      element.style.visibility = left < VIEW_WIDTH && right > 0 ? '' : 'hidden';
    });
  }

  function paintPager(count, page) {
    const pager = $('hPager');
    const labels = activeHomePages.map((_, index) => pageLabel(index)).join('|');
    if (pager.querySelectorAll('.gx-dot').length !== count || pager.dataset.gxLabels !== labels) {
      pager.dataset.gxLabels = labels;
      pager.innerHTML = activeHomePages.map((entry, index) => `<button class="gx-dot" data-story='${HOME_STORY}' data-quint="chooseHomePage" data-hp="${index}" aria-label="Page ${index + 1} of ${count}: ${esc(pageLabel(index))}"></button>`).join('');
    }
    pager.querySelectorAll('button').forEach((dot, index) => {
      dot.classList.toggle('on', index === page);
      if (index === page) dot.setAttribute('aria-current', 'page');
      else dot.removeAttribute('aria-current');
    });
  }

  function paintHomeChrome() {
    const shifts = G.hmp();
    const last = shifts.length - 1;
    const page = nearestPage(HM.shift, shifts);
    const arrowsShown = HM.cmp || 'CDEFGH'.includes(HM.mode);
    $('hArrowR').hidden = !arrowsShown || HM.shift >= shifts[last] - 4;
    $('hArrowL').hidden = !arrowsShown || HM.shift <= shifts[0] + 4;
    $('hArrowR').setAttribute('aria-label', page < last ? `Next page: ${pageLabel(page + 1)}` : 'Last page');
    $('hArrowL').setAttribute('aria-label', page <= 1 ? 'Back to the first page' : `Previous page: ${pageLabel(page - 1)}`);
    paintPager(shifts.length, page);
    placeLeftArrow();
    showCardsInView();
  }

  function placeLeftArrow() {
    const homeBox = $('home').getBoundingClientRect();
    const scale = homeBox.width / $('home').offsetWidth || 1;
    const inHome = (x) => (x - homeBox.left) / scale;
    const cardLeft = inHome(document.querySelector('#home .hgrid').getBoundingClientRect().left);
    const railRight = inHome($('rail').getBoundingClientRect().right);
    const arrow = $('hArrowL');
    arrow.style.setProperty('left', `${Math.max(railRight + 4, cardLeft - 28 - arrow.offsetWidth / 2)}px`, 'important');
  }

  function cardMarkup(id, columnIndex, rowIndex, rowsInColumn) {
    const tall = rowsInColumn === 1;
    const box = boxOf(columnIndex, rowIndex, rowsInColumn, DRUM);
    const style = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`;
    const title = esc(titleOfCard(id));
    return `<button class="lc gx-card${tall ? ' gx-tall' : ''}" data-app="${id}" style="${style}" aria-label="${title}"><span class="sheen"><i></i></span><span class="spec"><i></i></span><span class="gx-art"></span><span class="gx-head"><span class="ttl">${title}</span><span class="st">Not set up</span></span><span class="gx-body" style="top:${tall ? 116 : 100}px"></span></button>`;
  }

  function buildCards() {
    const grid = document.querySelector('#home .hgrid');
    activeHomePages = computeHomePages();
    eachHomeCard((id, columnIndex, rowIndex, rows) => {
      if (!CARD_TITLES[id] || cardElement(id)) return;
      grid.insertAdjacentHTML('beforeend', cardMarkup(id, columnIndex, rowIndex, rows));
      const element = cardElement(id);
      element.dataset.story = HOME_STORY;
      element.dataset.quint = 'openSurface';
      element.dataset.base = element.getAttribute('style');
    });
    syncShortcutClusters();
  }

  function buildScreenParts() {
    const screen = $('screen');
    screen.insertAdjacentHTML('beforeend', '<div id="gxSheet"></div><div id="gxOverlay"></div>');
    const spacer = [...$('rail').children].find((child) => child.getAttribute('style') === 'flex:1');
    if (spacer) spacer.insertAdjacentHTML('beforeend', '<div id="gxRailTile"></div>');
  }

  function buildScenarioRow() {
    if (scenarios.length > MAX_SCENARIOS) report('scenario', Error(`the New row holds at most ${MAX_SCENARIOS} buttons; ${scenarios.length} were registered`));
    const anchor = $('ntOut').closest('.netbar');
    const rank = (entry) => (SCENARIO_ORDER.indexOf(entry.label) + SCENARIO_ORDER.length + 1) % (SCENARIO_ORDER.length + 1);
    scenarios.sort((a, b) => rank(a) - rank(b));
    const buttons = scenarios.slice(0, MAX_SCENARIOS).map((entry, index) => `<button class="sbtn" data-gx-scenario="${index}">${esc(entry.label)}</button>`).join('');
    anchor.insertAdjacentHTML('afterend', `<div class="netbar gx-newbar" aria-label="Prototype controls: new"><b>New</b>${buttons}<button class="sbtn gx-switch" role="switch" aria-checked="false" data-gx-largest>Largest text</button></div>`);
    let textSizeBefore = 'Normal';
    anchor.nextElementSibling.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.hasAttribute('data-gx-largest')) {
        if (X.ts === 'Largest') X.ts = textSizeBefore;
        else {
          textSizeBefore = X.ts;
          X.ts = 'Largest';
        }
        G.render();
        return;
      }
      const entry = scenarios[Number(button.dataset.gxScenario)];
      if (entry) guarded(`scenario ${entry.label}`, () => entry.run());
      G.render();
    });
    anchor.nextElementSibling.insertAdjacentHTML('afterend', '<div id="gxStates"></div>');
    $('gxStates').addEventListener('click', (event) => {
      const button = event.target.closest('button[data-gx-state]');
      if (!button) return;
      const [rowIndex, index] = button.dataset.gxState.split(':').map(Number);
      const row = ($('gxStates').__gxRows || [])[rowIndex];
      const entry = row && row.buttons[index];
      if (entry) guarded(`state ${entry.label}`, () => entry.run());
      G.render();
      if (entry) showStateScreen(entry.label);
    });
  }

  function showStateScreen(label) {
    const [, id, section] = STATE_SCREENS.find(([pattern]) => pattern.test(label)) || [];
    if (!id || !views.has(id)) return;
    resetToFirstScreen(id);
    open(id);
    const part = section && [...$('apg').querySelectorAll('h2, h3, .a-ttl, .a-row, [data-t]')].find((element) => element.textContent.includes(section));
    if (part) part.scrollIntoView({ block: 'center' });
  }

  function refocusScaledMessages() {
    new MutationObserver(() => {
      if (!S.open || S.expanded || S._userScrolled || X.ts === 'Normal') return;
      $('gwin').dispatchEvent(new TransitionEvent('transitionend', { propertyName: 'height' }));
    }).observe($('msgs'), { childList: true });
  }

  function keepLayerCardsOwnFit() {
    new MutationObserver(dropCamillaFit).observe($('home'), { attributes: true, attributeFilter: ['class'], subtree: true });
  }

  function relabelAttachMenu() {
    const item = document.querySelector('#addpop [data-add="file"], [data-add="file"]');
    const words = item && [...item.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && /Choose a file/.test(node.textContent));
    if (words) words.textContent = 'Choose a paper';
  }

  function installTakeovers() {
    let drag = null;
    let swallowClick = false;
    const homeScale = () => $('home').getBoundingClientRect().width / $('home').offsetWidth || 1;
    addEventListener('pointerdown', (event) => {
      swallowClick = false;
      if (S.view !== 'home' || event.button !== 0 || !event.target.closest('#home') || event.target.closest('.harrow,.hpager')) return;
      drag = { x: event.clientX, from: HM.shift, moved: false };
    }, true);
    addEventListener('pointermove', (event) => {
      if (!drag) return;
      event.stopPropagation();
      const dx = (event.clientX - drag.x) / homeScale();
      if (Math.abs(dx) > 12) drag.moved = true;
      if (!drag.moved) return;
      cancelAnimationFrame(HM.raf);
      const shifts = G.hmp();
      window.__hmApply(clamp(drag.from - dx, shifts[0] - 60, shifts[shifts.length - 1] + 60));
    }, true);
    const endDrag = () => {
      if (!drag) return;
      const ended = drag;
      drag = null;
      if (!ended.moved) return;
      swallowClick = true;
      const shifts = G.hmp();
      const travelled = HM.shift - ended.from;
      const start = nearestPage(ended.from, shifts);
      G.hmGo(Math.abs(travelled) > 120 ? clamp(start + Math.sign(travelled), 0, shifts.length - 1) : nearestPage(HM.shift, shifts));
    };
    addEventListener('pointerup', endDrag, true);
    addEventListener('pointercancel', endDrag, true);
    addEventListener('click', (event) => {
      if (swallowClick) {
        swallowClick = false;
        event.stopPropagation();
        event.preventDefault();
        return;
      }
      for (const entry of takeovers) {
        const element = event.target.closest(entry.selector);
        if (!element) continue;
        event.stopPropagation();
        event.preventDefault();
        guarded(`takeover ${entry.selector}`, () => entry.handle(element, event));
        return;
      }
    }, true);
  }

  function installActions() {
    document.addEventListener('click', (event) => {
      const element = event.target.closest('[data-ax^="gx-"]');
      if (!element) return;
      event.stopPropagation();
      if (element.getAttribute('aria-disabled') === 'true') return;
      const [key, rest] = `${element.dataset.ax}:`.split(/:(.*)/);
      const value = (rest || '').replace(/:$/, '');
      const handler = acts.get(key);
      if (!handler) {
        report('action', Error(`no handler for data-ax="${key}"`));
        return;
      }
      if (guarded(`action ${key}`, () => handler(value, element, event), undefined) !== false) G.render();
    }, true);
  }

  function rulesText() {
    const apps = [...views.values()].map((entry) => `${entry.title} ("${entry.id}")`);
    const shared = rules.filter((entry) => entry.scope === '*').map((entry) => entry.text);
    const onScreen = rules.filter((entry) => entry.scope === S.view).map((entry) => entry.text);
    return [
      '',
      '',
      'MORE APPS ON THIS TABLET',
      `Margaret’s Home also has ${listWords(apps)}. Open one with "app" only when she asks.`,
      '- You never book, order, hire, pay, submit or apply for Margaret. You draft it, read it back, and point at the button; only her own tap does it.',
      '- An app that says “Not set up” is not connected yet. Say only “Not set up. Ask Susan to set this up.” and point at its Ask Susan to set this up button. Never pretend it works.',
      '- Say a thing is done only once the app shows it is done. Until then, say you are waiting for it.',
      ...shared.map((text) => `- ${text}`),
      ...(onScreen.length ? [`ON SCREEN NOW (${(views.get(S.view) || {}).title || S.view})`, ...onScreen.map((text) => `- ${text}`)] : []),
    ].join('\n');
  }

  function graceWaitingOnHer() {
    return S.open && !!((S.g && S.g.chips && S.g.chips.length) || X.guide);
  }

  function inLiveCall() {
    const calling = provided.get('calling');
    const current = calling && calling.state().call;
    return !!current && current.phase === 'live' && !current.minimised;
  }

  function waitingNotice() {
    const waiting = graceWaitingOnHer();
    if (!waiting) urgentSaid.clear();
    let strip = null;
    for (const entry of notices) {
      if (entry.owner && isShowing(entry.owner)) continue;
      if (waiting && !entry.urgent) {
        const quiet = strip ? null : guarded(`notice ${entry.id}`, () => entry.when(), null);
        if (quiet && quiet.waiting) strip = { t: quiet.waiting, i: quiet.i, strip: true, x: 'none' };
        continue;
      }
      const shown = guarded(`notice ${entry.id}`, () => entry.when(), null);
      if (!shown || closedNotices.has(`${entry.id}|${shown.t}`)) continue;
      if (waiting) sayOverQuestion(entry.id, shown.say || shown.t);
      return { ...shown, x: shown.x || `gx-notice-close:${entry.id}|${shown.t}` };
    }
    return strip;
  }

  function sayOverQuestion(id, title) {
    if (urgentSaid.has(id)) return;
    urgentSaid.add(id);
    const browser = provided.get('browserPages');
    const app = S.view === 'browser' && browser && browser.opener() ? browser.opener() : S.view;
    interrupted = { app, text: S.g ? S.g.text : '' };
    lastView = S.view;
    const undone = NOT_DONE_YET[app] ? ` ${NOT_DONE_YET[app]}` : '';
    queueMicrotask(() => grace(`${title}.${undone} We can finish it after.`));
  }

  function resumeInterrupted() {
    const arrived = S.view !== lastView;
    lastView = S.view;
    if (!interrupted || !arrived || S.view !== interrupted.app || !views.has(S.view) || inLiveCall()) return;
    const { app, text } = interrupted;
    interrupted = null;
    const labelOf = (element) => element.textContent.replace(/\s+/g, ' ').trim();
    const steps = `${screenGreeting().text} ${NEXT_STEPS[app] || ''}`.toLowerCase();
    const buttons = [...$('apg').querySelectorAll('[data-t]')].filter((element) => element.getClientRects().length && labelOf(element));
    const target = buttons.find((element) => steps.includes(`tap ${labelOf(element).toLowerCase()}`)) || (finalButton() || {}).element || buttons.find((element) => element.matches('.a-btn.prom'));
    const button = target && labelOf(target);
    const said = NOT_DONE_YET[app] && target && target.dataset.t ? `${NOT_DONE_YET[app]} Tap ${button} to finish.` : text ? `${RESUMED}${text}` : '';
    if (!said) return;
    queueMicrotask(() => {
      grace(said);
      if (target) X.guide = { target: target.dataset.t, kind: 'instruction', title: `Tap ${button}` };
      G.render();
    });
  }

  function viewSaysOffline() {
    const offlineNotice = ['No internet right now', 'Connected, but no internet'].includes(X._nk);
    return offlineNotice && !X.ntc && !S.open && views.has(S.view) && !!document.querySelector('#apg .gx-webnote');
  }

  function noticeHtml(shown, still) {
    if (shown.strip) return `<div class="ntc gx-slim${still ? ' still' : ''}" role="status" style="bottom:24px"><span class="ni">${shown.i || axi('bell', 30, 2.2)}</span><span class="nt"><b>${esc(shown.t)}</b></span></div>`;
    if (inLiveCall() && shown.l) return `<div class="ntc gx-slim gx-call-strip${still ? ' still' : ''}" role="status" style="bottom:24px"><span class="ni">${shown.i || axi('bell', 30, 2.2)}</span><span class="nt"><b>${esc(shown.say || shown.t)}</b></span></div>`;
    const buttons = (shown.b || []).map(([label, key, primary]) => `<button class="nb${primary ? ' p' : ''}" data-ax="${esc(key)}">${esc(label)}</button>`).join('');
    return `<div class="ntc gx-ntc${still ? ' still' : ''}" role="${shown.c === 'err' ? 'alert' : 'status'}" style="bottom:24px"><span class="ni ${shown.c || ''}">${shown.i || axi('bell', 30, 2.2)}</span><span class="nt"><b>${esc(shown.t)}</b>${shown.l ? `<span>${esc(shown.l)}</span>` : ''}</span>${buttons}${shown.x === 'none' ? '' : `<button class="nx" data-ax="${esc(shown.x || 'gx-notice-close')}" aria-label="Close">${axi('x', 26, 2.2)}</button>`}</div>`;
  }

  function installHooks() {
    hook('homeCards', (original) => () => {
      appointmentsOnly(original);
      paintCards();
    });
    hook('hmGeom', (original) => () => {
      original();
      return placeCards();
    });
    hook('hmChrome', (original) => () => {
      original();
      paintHomeChrome();
      fitLayerCards();
    });
    hook('hmReset', (original) => () => {
      const compactChanged = lastCompact !== null && lastCompact !== HM.cmp;
      const keep = compactChanged ? nearestPage(HM.shift, G.hmp()) : HM.page;
      if (lastCompact !== HM.cmp) paintCards();
      lastCompact = HM.cmp;
      original();
      const shifts = G.hmp();
      HM.page = Math.min(keep, shifts.length - 1);
      cancelAnimationFrame(HM.raf);
      window.__hmApply(shifts[HM.page]);
    });
    hook('axHome', (original) => (app) => {
      if (isShortcutCluster(app)) return true;
      const id = app === 'Files' ? 'photos' : app;
      if (!views.has(id)) return original(app);
      resetToFirstScreen(id);
      open(id);
      return true;
    });
    hook('setView', (original) => () => {
      const current = views.get(S.view);
      if (current) {
        const header = current.header ? guarded(`header ${S.view}`, () => current.header(), {}) : {};
        G.hdr(header.title || current.title, { icon: current.icon, ...header });
        $('ahdr').querySelector('.apx')?.setAttribute('aria-label', `Close ${header.closeName || current.title}`);
        if (!X.online && current.needsInternet) return ui.needsInternet(current.needsInternet);
        return guarded(`view ${S.view}`, () => current.render(), ui.notSetUpPage(current.icon));
      }
      return settingsHtml(original());
    });
    hook('axRender', (original) => () => {
      releaseHeldTell();
      original();
      paintHeader();
      paintLayer();
      keepPointerOnScreen();
      dropResumedCopy();
      sayAgainAfterInterruption();
      greetNewScreen();
      resumeInterrupted();
    });
    hook('drawBanner', (original) => () => {
      const previousKey = X._nk;
      if (!X.online && X.ntc && X.ntc.l === 'Grace can talk again.') X.ntc = /Outbox/.test(X.ntc.t) ? { i: axi('send', 30, 2.2), c: '', t: 'Waiting in Outbox', l: 'It goes by itself when the internet is back.', b: [] } : { ...X.ntc, i: axi('check', 30, 2.8), c: 'ok', l: '' };
      original();
      const banner = $('axBan');
      const offlineLine = banner.querySelector('.ntc .nt span');
      if (offlineLine && offlineLine.textContent === 'Grace and email need it.') offlineLine.textContent = 'Grace, calls and email need it.';
      if (!X.sleep && (activeSheet() || (banner.innerHTML && viewSaysOffline()))) {
        banner.innerHTML = '';
        X._nk = '';
      }
      const shown = !X.sleep && !activeSheet() && !banner.innerHTML && waitingNotice();
      if (shown) {
        banner.innerHTML = noticeHtml(shown, previousKey === shown.t);
        X._nk = shown.t;
      }
      liftNotice();
    });
    hook('drawSleep', (original) => () => {
      appointmentsOnly(original);
      if (!X.sleep) return;
      const line = sleepLines.map((entry) => guarded('sleep line', () => entry.line(), null)).find(Boolean);
      if (!line) return;
      const sleep = $('axSleep');
      const markup = `<div class="n">${axi(line.icon || 'bell', 28, 2)}${esc(line.text)}</div>`;
      const existing = sleep.querySelector('.n');
      if (existing) existing.outerHTML = markup;
      else sleep.querySelector('.d').insertAdjacentHTML('afterend', markup);
    });
    hook('axRules', (original) => () => original() + rulesText());
    hook('axState', (original) => function () {
      const camillaState = original.apply(this, arguments);
      const current = views.get(S.view);
      const description = current && current.state ? guarded(`state ${S.view}`, () => current.state(), '') : '';
      return description ? `${description}\n${camillaState}` : camillaState;
    });
    hook('axApply', (original) => (out) => {
      const before = { ...screenNow(), guide: null };
      const done = original(out);
      if (answerIsRetry) return done;
      for (const [field, apply] of applies) {
        if (out[field] == null) continue;
        const said = guarded(`apply ${field}`, () => apply(out[field], out), []);
        done.push(...(said || []));
      }
      compactWhenShowing(before);
      return done;
    });
    hook('ask', (original) => (text, isEvent) => {
      answerIsRetry = !!S._retry;
      return original(text, isEvent);
    });
    hook('siteEvent', (original) => (forGrace, line, interrupting = true) => {
      if (S.task && (S.paid || S.page === 'newtab')) {
        S.task = false;
        original(forGrace, '', false);
        return;
      }
      original(forGrace, line, interrupting);
    });
    hook('canned', (original) => (text) => {
      const asked = saidAs(String(text));
      const event = /^\s*\[/.test(asked) || /^\s*You tapped /.test(asked);
      for (const { answer, events } of cannedAnswers) {
        if (event && !events) continue;
        const said = guarded('canned', () => answer(asked.toLowerCase(), asked), null);
        if (!said) continue;
        compactWhenShowing(null);
        queueMicrotask(() => {
          pointAtNamed(said);
          if (STUCK_ASKS.test(asked.toLowerCase())) pointAtStep(said);
        });
        return followUp(said);
      }
      const plain = calendarTruth(original(text));
      if (event && plain.search(CANNED_FALLBACK) >= 0) return greeting() || nextStepHere();
      const recovered = plain.search(CANNED_FALLBACK) >= 0 ? recoveryAnswer(asked.toLowerCase()) || onlyYouCan(asked.toLowerCase()) || (sheetGrace() || {}).text : null;
      return recovered || plain.replace(CANNED_FALLBACK, FALLBACK_SAY);
    });
  }

  function settingsHtml(html) {
    const page = X.set.page;
    const own = settingsPages.find((entry) => entry.name === page);
    const aboutRow = html.indexOf('data-ax="spage:About this tablet"');
    const navAnchor = aboutRow < 0 ? -1 : html.lastIndexOf('<div class="a-ni', aboutRow);
    let out = html;
    if (navAnchor >= 0 && settingsPages.length) {
      const rows = settingsPages.map((entry) => `<div class="a-ni${entry.name === page ? ' sel' : ''}" data-ax="spage:${esc(entry.name)}" data-t="nav-${esc(entry.name)}">${axi(entry.icon, 26, 2)}${esc(entry.nav || entry.name)}</div>`).join('');
      out = out.slice(0, navAnchor) + rows + out.slice(navAnchor);
    }
    const additions = settingsAdditions.filter((entry) => entry.page === page).map((entry) => guarded(`settings ${page}`, () => entry.render(), '')).join('');
    if (own) {
      G.hdr(own.name, { icon: own.icon, ...(own.header ? own.header() : {}) });
    }
    const content = (own ? guarded(`settings ${page}`, () => own.render(), '') : '') + additions;
    if (!content) return out;
    const closing = '</div></div>';
    return out.slice(0, out.length - closing.length) + content + closing;
  }

  function registerCoreActions() {
    for (const answer of [putBackAnswer, deviceAnswer, abilitiesAnswer, sendPhotoAnswer, passwordAnswer]) cannedAnswers.push({ answer, events: false });
    act('notice-close', (key) => {
      closedNotices.add(key);
    });
    act('voice-redo', () => {
      if (takenOff.redo) putBack();
    });
    act('ask-setup', (rest) => {
      const [area, icon] = rest.split(':');
      askSetup(area, icon || 'gear');
    });
  }

  function act(name, handler) {
    acts.set(name.startsWith('gx-') ? name : `gx-${name}`, handler);
  }

  function start() {
    const coreStyle = document.createElement('style');
    coreStyle.id = 'gx-core';
    coreStyle.textContent = '#home .gx-card .gx-body .lwait:not(:has(.lspin)),#home .lc[data-app="Files"] .lwait:not(:has(.lspin)){padding:0 2px;background:none;box-shadow:none;border-radius:0;color:var(--gx-muted-foreground)}#home .gx-card .gx-body .lwait .gx-grace-mark,#home .gx-card .gx-body .lwait .gx-quiet-mark,#home .lc[data-app="Files"] .lwait .gx-quiet-mark{color:var(--gx-muted-foreground)}#home .gx-card .gx-body .lwait .gx-grace-mark svg,#home .gx-card .gx-body .lwait .gx-quiet-mark svg{width:22px;height:22px}.glab.anch.gx-flip{left:auto!important;right:calc(100% + 22px)}.glab.anch.gx-flip .lbo{transform:none;left:0!important}.glab.anch.gx-above{left:0!important;right:0!important;margin-inline:auto;width:max-content;top:auto!important;bottom:calc(100% + 18px)!important}.glab.anch.gx-below{left:0!important;right:0!important;margin-inline:auto;width:max-content;bottom:auto!important;top:calc(100% + 18px)!important}.glab.anch.gx-below .lbo{transform:scale(-1,-1)}#home .gx-card .st{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#home .gx-card.gx-off .gx-art{opacity:.4}#home .gx-card .gx-off-pic{position:absolute;top:0;right:0;opacity:.4}#home .gx-card .gx-setup-row{flex:none}#home .gx-card .gx-body>.gx-setup-row{order:1;margin-top:auto}#home.gx-noticed #hPager{visibility:hidden}#axBan .ntc.gx-ntc .nb{min-height:64px}#axBan .ntc.gx-slim{padding:6px 20px 6px 8px;min-height:0}#axBan .ntc.gx-slim .ni{width:40px;height:40px}#axBan .ntc.gx-slim .ni svg{width:22px;height:22px}#axBan .ntc.gx-slim .nt b{font-size:20px}#axBan .ntc.gx-slim.gx-call-strip .nt b{font-size:24px;line-height:30px}#apg .gx-empty{padding-top:120px}#apg .gx-empty .gx-empty-line{margin:0;max-width:560px}#apg .gx-empty .gx-empty-act{display:flex;flex-direction:column;align-items:center;gap:12px;margin-top:16px;width:100%}#apg .gx-empty .gx-empty-act>.a-btn{width:var(--gx-action-w);max-width:100%;justify-content:center;margin:0}#awin #ahdr.gx-solid{background:var(--gx-background)!important}.gx-pointed{outline:4px solid var(--gx-lavender)!important;outline-offset:4px;border-radius:999px}#gwin .sedge i{-webkit-backdrop-filter:none;backdrop-filter:none}#gwin:not(.exp) #msgs{-webkit-mask-image:linear-gradient(to bottom,transparent 0,transparent 88px,#000 104px);mask-image:linear-gradient(to bottom,transparent 0,transparent 88px,#000 104px)}';
    document.head.appendChild(coreStyle);
    S.log.forEach((entry) => {
      entry.text = calendarTruth(entry.text);
    });
    buildCards();
    buildScreenParts();
    buildScenarioRow();
    relabelAttachMenu();
    keepLayerCardsOwnFit();
    refocusScaledMessages();
    installTakeovers();
    installActions();
    G.notice = showNotice;
    G.interrupt = interruptFromLayer;
    $('gwin').addEventListener('transitionend', (event) => {
      if (event.target !== $('gwin')) return;
      keepGuideAboveDock();
      frameSiteTarget();
    });
    document.addEventListener('pointerdown', dropUndoAfterTap, true);
    document.addEventListener('pointerdown', holdUndo, true);
    document.addEventListener('pointerover', holdUndo, true);
    document.addEventListener('pointerup', releaseUndo, true);
    document.addEventListener('pointercancel', releaseUndo, true);
    document.addEventListener('pointerout', releaseUndo, true);
    document.addEventListener('animationend', liftNotice, true);
    document.addEventListener('transitionend', liftNotice, true);
    $('apg').addEventListener('scroll', paintHeader, { passive: true });
    document.addEventListener('click', answerOfflineHere, true);
    document.addEventListener('click', askAboutSheet, true);
    document.addEventListener('keydown', answerOfflineHere, true);
    document.addEventListener('click', (event) => {
      if (!event.target.closest('.gx-ask-row')) return;
      askRowTapped = true;
      setTimeout(() => { askRowTapped = false; });
    }, true);
    hook('axRender', (original) => () => {
      original();
      keepGuideAboveDock();
      frameSiteTarget();
    });
    new MutationObserver(frameSiteTarget).observe($('ov'), { childList: true });
    $('pg').addEventListener('wheel', herSiteScroll, { passive: true });
    $('pg').addEventListener('touchmove', herSiteScroll, { passive: true });
    started = true;
    $('home').append(homeNavigation);
    for (const id of ['hArrowL', 'hArrowR', 'hPager']) {
      const control = $(id);
      control.dataset.story = HOME_STORY;
      control.dataset.quint = homeNavigation.dataset.quint;
      homeNavigation.append(control);
    }
    takeovers.unshift(
      { selector: '#hArrowR', handle: () => stepHome(1) },
      { selector: '#hArrowL', handle: () => stepHome(-1) },
    );
    call.hmReset();
    G.render();
  }

  installHooks();

  window.LAYER = {
    flags: {
      videoCalling: VIDEO_CALLING_ENABLED,
      remoteControl: REMOTE_CONTROL_ENABLED,
      remoteControlRequested: REMOTE_CONTROL_REQUESTED,
    },
    G,
    ui,
    call,
    cast,
    person,
    avatar,
    home: HOME,
    problems,
    companion: {
      screen: (id, render) => companionScreens.set(id, render),
      go: (id) => {
        companion.current = id;
        G.render();
      },
      current: () => companion.current,
    },
    card,
    view,
    open,
    showPage,
    isShowing,
    isProtected,
    protect: (test) => protections.push(test),
    act,
    run: (name, value) => {
      const handler = acts.get(name.startsWith('gx-') ? name : `gx-${name}`);
      if (handler && guarded(`run ${name}`, () => handler(value || ''), undefined) !== false) G.render();
    },
    dialog: (id, render) => dialogs.push({ id, render }),
    sheet: (id, spec) => {
      if (spec.grace && typeof spec.grace !== 'function') throw Error(`LAYER.sheet: "${id}" grace must be a function`);
      sheets.push({ id, rank: 0, ...spec });
      sheets.sort((a, b) => a.rank - b.rank);
    },
    overlay: (id, render) => overlays.push({ id, render }),
    railTile: (id, render) => railTiles.push({ id, render }),
    notice: (id, spec) => {
      notices.push({ id, order: 0, ...spec });
      notices.sort((a, b) => a.order - b.order);
    },
    tell,
    dropHeld,
    greeting,
    greetingChips,
    pointAtGreeting: () => pointAtGreeting(screenGreeting()),
    point: (selector) => pointAtChrome(selector),
    pointAtNamed,
    nextStepHere,
    nextStepViews: () => Object.keys(NEXT_STEPS),
    withChips,
    rule: (scope, text) => rules.push({ scope, text }),
    apply: (field, handler) => applies.set(field, handler),
    canned: (answer, { events = false } = {}) => cannedAnswers.push({ answer, events }),
    justAdded: (key, { name = '', redo = null } = {}) => Object.assign(lastUndo, { key, at: Date.now(), name, redo }),
    notSetUpSaid,
    grace,
    scenario: (label, run) => scenarios.push({ label, run }),
    states: (name, buttons) => stateGroups.push({ name, buttons }),
    takeover: (selector, handle) => takeovers.push({ selector, handle }),
    wake,
    sleepLine: (order, line) => {
      sleepLines.push({ order, line });
      sleepLines.sort((a, b) => a.order - b.order);
    },
    settings: (name, spec) => settingsPages.push({ name, icon: 'gear', ...spec }),
    settingsAddition: (page, render) => settingsAdditions.push({ page, render }),
    setupAsked: (area) => setupAsks.get(area) === 'delivered',
    provide: (name, api) => provided.set(name, api),
    need: (name) => provided.get(name),
    hook,
    reflowHome,
    pages: activeHomePages.map((page, index) => ({ name: page.name, cards: page.columns.flat(), label: pageLabel(index) })),
    start,
  };
  registerCoreActions();
})();
