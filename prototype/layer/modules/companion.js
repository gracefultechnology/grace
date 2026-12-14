const { S, X, $, esc, axi, addD, sameD, dLong, D0 } = G;
const CALLING_ON = !!(LAYER.flags && LAYER.flags.videoCalling);
const REMOTE_CONTROL_ON = !!(LAYER.flags && LAYER.flags.remoteControl);
const tLab = (minute) => G.tLab(minute).replace(/ (am|pm)\b/g, '\u00a0$1');

Object.assign(G.AXP, {
  home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  hand: '<path d="M18 11V6a2 2 0 0 0-4 0v5"/><path d="M14 10V4a2 2 0 0 0-4 0v2"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>',
  mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>',
  micOff: '<path d="M2 2l20 20"/><path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2"/><path d="M5 10v2a7 7 0 0 0 12 5"/><path d="M15 9.34V5a3 3 0 0 0-5.68-1.33"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12"/><path d="M12 19v3"/>',
  videoOff: '<path d="M10.66 6H14a2 2 0 0 1 2 2v2.5l5.248-3.062A.5.5 0 0 1 22 7.87v8.196"/><path d="M16 16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2"/><path d="m2 2 20 20"/>',
  monitor: '<rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>',
  faceId: '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><path d="M9 9h.01"/><path d="M15 9h.01"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  userPlus: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6"/><path d="M22 11h-6"/>',
  activity: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  wifiOff: '<path d="M12 20h.01"/><path d="M8.5 16.43a5 5 0 0 1 7 0"/><path d="M5 12.86a10 10 0 0 1 5.17-2.69"/><path d="M19 12.86a10 10 0 0 0-2-1.43"/><path d="M2 8.82a15 15 0 0 1 4.17-2.65"/><path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76"/><path d="m2 2 20 20"/>',
  minimize: '<path d="m14 10 7-7"/><path d="M20 10h-6V4"/><path d="m3 21 7-7"/><path d="M4 14h6v6"/>',
  maximize: '<path d="M15 3h6v6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/><path d="M9 21H3v-6"/>',
  phoneOff: '<path d="M10.1 13.9a14 14 0 0 0 3.732 2.668 1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 4.629 12.08"/><path d="M22 2 2 22"/><path d="M4.76 13.582A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 .244.473"/>',
  pointer: '<path d="M4.037 4.688a.495.495 0 0 1 .651-.651l16 6.5a.5.5 0 0 1-.063.947l-6.124 1.58a2 2 0 0 0-1.438 1.435l-1.579 6.126a.5.5 0 0 1-.947.063z"/>',
  share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="m16 6-4-4-4 4"/><path d="M12 2v13"/>',
});


const ME = 'Susan';
const HER_FULL_NAME = 'Margaret Hill';
const HER_FIRST_NAME = 'Margaret';
const HER_PHONE = '(555) 201-4442';
const NAME_CHOICES = ['Mom', 'Margaret', 'Grandma'];
const CIRCLE = [
  { name: 'Susan', relation: 'daughter', app: true, calendar: true, alerts: true },
  { name: 'David', relation: 'son', app: true, calendar: true, alerts: true },
  { name: 'Lily', relation: 'granddaughter', app: true, calendar: false, alerts: false },
];
const RELATIONS = ['Son', 'Daughter', 'Grandchild', 'Sibling', 'Friend', 'Other'];
const PLANS = [
  { id: 'Independent', label: 'On her own', meaning: (name) => `${name} says yes to everything herself, except spending over your limits.` },
  { id: 'Together', label: 'With her OK', ask: (name) => `Ask ${name} to let you help with her OK`, meaning: (name) => `You can help when ${name} says yes.` },
  { id: 'Managed', label: 'Without waiting', ask: (name) => `Ask ${name} to let you help without waiting`, meaning: (name) => `You can help on ${name}’s screen 6 seconds after you ask, unless she taps Not now.` },
];
const planLabel = (id) => (PLANS.find((entry) => entry.id === id) || { label: id }).label;
const PLAN_RANK = { Independent: 0, Together: 1, Managed: 2 };
const PLAN_ASKS = {
  Independent: { tablet: `You say yes to everything yourself, except spending over ${ME}’s limits` },
  Together: { title: `${ME} wants to help when you say yes`, tablet: 'She asks each time. You tap Share my screen or Not now.' },
  Managed: { title: `${ME} wants to help on your screen without asking each time`, tablet: 'Her help starts by itself after 6 seconds unless you tap Not now.', limits: true },
};
const REMOVE_REASONS = ['It was cancelled', 'It moved to another day', 'It was added by mistake'];
const NEED_RANK = { hazard: 0, asked: 1, 'missed-call': 2, stuck: 3, 'unknown-payment': 4, 'missed-reminder': 5, deadline: 5.5, cosign: 6, setup: 7, told: 8 };
const NEED_ICON = { hazard: 'alert', asked: 'hand', 'missed-call': 'video', stuck: 'monitor', 'unknown-payment': 'alert', 'missed-reminder': 'bell', deadline: 'cal', cosign: 'check', setup: 'gear', told: 'car' };
const NEED_SOURCES = [
  'needs:hazard',
  ...(CALLING_ON ? ['needs:calling'] : []),
  'needs:rides', 'needs:drive', 'needs:delivery', 'needs:services', 'needs:billPay', 'needs:internet', 'needs:photos', 'needs:documents',
];
const SERVICE_VISIT_EVENT = 'gx-sv-visit';
const NOW_SOURCES = ['now:delivery', 'now:services', 'now:rides', 'now:reminders', 'now:drive'];
const LIVE_NOW = (line) => ['delivery', 'services', 'rides', 'drive'].includes(line.area) || String(line.area).startsWith('ride-');
const concierge = () => LAYER.need('concierge');
const SERVICES = [
  ...(CALLING_ON ? [{ id: 'video', label: 'Video calling', icon: 'video', hers: true, providers: ['Grace video calling'], signIn: false, address: false, isOn: () => callState().setUp, turn: (on) => callingApi() && callingApi().setSetUp(on) }] : []),
  { id: 'rides', label: 'Rides', icon: 'car', providers: ['Uber', 'Lyft'], signIn: true, address: true, isOn: () => !!ridesApi() && ridesApi().isSetUp(), turn: (on) => ridesApi() && ridesApi().setUp(on) },
  { id: 'delivery', label: 'Delivery', detail: 'Groceries', icon: 'basket', providers: ['Hillside Market'], signIn: true, address: true, parts: [
    { id: 'groceries', label: 'Groceries', provider: 'Hillside Market' },
  ], partOn: (part) => !!concierge() && !!concierge().setup.delivery[part], turnPart: (part, on) => {
    if (concierge()) concierge().setup.delivery[part] = on;
  }, isOn: () => !!concierge() && !!concierge().setup.delivery.groceries, turn: (on) => {
    if (concierge()) concierge().setup.delivery.groceries = on;
  } },
  { id: 'services', label: 'Services', detail: 'Plumbers, cleaners and helpers', icon: 'wrench', providers: ['Grace’s team'], signIn: true, address: true, isOn: () => !!concierge() && concierge().setup.services, turn: (on) => {
    if (on) dispatch('gx-cmp-setup:services');
    else if (concierge()) concierge().setup.services = false;
  } },
  { id: 'calendar', label: 'Calendar sync', icon: 'cal', mine: true, providers: ['Google'], signIn: true, address: false, isOn: () => phone.calendarSync, turn: (on) => { phone.calendarSync = on; } },
];
const serviceOf = (id) => SERVICES.find((entry) => entry.id === (id === 'calling' ? 'video' : id)) || null;
const SETUP_MS = 1200;
const LIMIT_KINDS = [['rides', 'Rides'], ['delivery', 'Delivery'], ['services', 'Services']];
const GRANTS = [
  ...(CALLING_ON ? [['video', 'Can video call me', (name) => `Can video call ${name}`]] : []),
  ...(REMOTE_CONTROL_ON ? [['monitor', 'Can see my screen when I share it (default off)', (name) => `Can see ${name}’s screen`]] : []),
  ...(REMOTE_CONTROL_ON ? [['hand', 'Can control my screen when I allow it (default off)', (name) => `Can control ${name}’s screen`]] : []),
  ['cal', 'Can see and change my calendar', (name) => `Can see and change ${name}’s calendar`],
  ['bell', 'Gets alerts when I need her', (name) => `Gets alerts when ${name} needs you`],
];
const COMPANION_ROLES = [
  ['admin', 'Admin'],
  ['nurse', 'Nurse / Caregiver'],
  ['family', 'Family'],
];
const GETTING_THERE = [['car', 'Book a ride'], ['caregiver', 'I’ll drive her'], ['self', 'She gets there herself']];
const GETTING_THERE_LOGGED = { car: 'a ride', caregiver: 'you’re driving', self: 'she gets there herself' };
const VIEW_PLACES = { home: 'on Home', calendar: 'in Calendar', email: 'in Email', settings: 'in Settings', files: 'in Photos', photos: 'in Photos', browser: 'on a website' };
const FACE_ID_MS = 1100;
const TOOK_OVER_MS = 3000;

const callHerPhone = () => `Call ${herPossessive()} phone`;
const minutesNow = () => {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
};
const clockText = () => {
  const now = new Date();
  return `${((now.getHours() + 11) % 12) + 1}:${String(now.getMinutes()).padStart(2, '0')}`;
};

const phone = {
  tab: 'home',
  role: 'admin',
  pwShown: null,
  pwDraft: null,
  page: null,
  sheet: null,
  callsHer: 'Mom',
  pairing: null,
  calendarDay: 0,
  monthOpen: false,
  draft: null,
  circle: CIRCLE.map((entry) => ({ ...entry })),
  invites: [],
  invite: null,
  plan: 'Together',
  planAsk: null,
  calendarSync: true,
  mirrorBig: false,
  rcMode: 'tap',
  rcZoom: 'fit',
  rcTypeDraft: '',
  shareNote: null,
  callLiveSince: null,
  photoWaiting: false,
  lastShare: null,
  takenOff: [],
  notifications: { allowed: true, missedReminders: true, rideUpdates: false },
  quiet: { from: 22 * 60, to: 7 * 60 },
  limits: { rides: 50, delivery: 120, services: 150, everyTime: false },
  told: new Map(),
  needs: [],
  approvals: [],
  dismissed: new Set(),
  log: [],
  talkedAt: minutesNow() - 20,
  offlineSince: null,
  knownReminders: new Map(),
  face: null,
  callView: 'faces',
  callMinimised: false,
  muted: false,
  cameraOff: false,
  joining: false,
  tookOver: false,
  hadControl: false,
  taps: [],
  othersCall: null,
  givingBack: false,
  heroSaid: '',
  ridesAskedAt: null,
  planNote: null,
  ownRequests: new Set(),
  addressConfirmed: new Set(),
  undoRemove: null,
  hidden: new Set(),
  answersLogged: new Set(),
  offlineNote: null,
};

let nextNeedId = 1;
let nextEventId = 9000;

const callingApi = () => LAYER.need('calling') || null;
const ridesApi = () => LAYER.need('rides') || null;
const remindersApi = () => LAYER.need('reminders') || null;
const her = () => phone.callsHer;
const herPossessive = () => `${phone.callsHer}’s`;
Object.assign(LAYER, { her, herPossessive });
const helper = (name) => phone.circle.find((entry) => entry.name === name);
const isAdminRole = () => phone.role === 'admin';
const roleLabel = () => (COMPANION_ROLES.find(([id]) => id === phone.role) || [, 'Admin'])[1];
const canSeeOf = (name) => {
  const api = callingApi();
  return !!(REMOTE_CONTROL_ON && api && api.canSeeScreen && api.canSeeScreen(name));
};
const canControlOf = (name) => {
  const api = callingApi();
  return !!(REMOTE_CONTROL_ON && api && api.canControlScreen && api.canControlScreen(name));
};
const levelOf = (name) => {
  const api = callingApi();
  if (api) return api.levelOf(name).id;
  return 'call';
};
const dayOf = (offset) => addD(D0, offset);
const offsetOf = (date) => Math.round((date - D0) / 864e5);
const shiftMonth = (date, by) => {
  const first = new Date(date.getFullYear(), date.getMonth() + by, 1);
  return new Date(first.getFullYear(), first.getMonth(), Math.min(date.getDate(), new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()));
};
const shortDay = (date) => {
  const offset = offsetOf(date);
  if (offset === 0) return 'Today';
  if (offset === 1) return 'Tomorrow';
  if (offset > 1 && offset < 7) return dLong(date).split(',')[0];
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
};
const whenText = (date, start) => `${shortDay(date)} at ${tLab(start)}`;
const lowerFirst = (text) => `${String(text).charAt(0).toLowerCase()}${String(text).slice(1)}`;
const addedWords = (title, date, start) => {
  const day = shortDay(date);
  return `You added ${lowerFirst(String(title).replace(new RegExp(` with (${ME}|you)$`), ''))} ${['Today', 'Tomorrow'].includes(day) ? day.toLowerCase() : `on ${day}`} at ${tLab(start)}`;
};
const ago = (minute) => {
  const gap = minutesNow() - minute;
  if (gap < 2) return 'just now';
  if (gap < 60) return `${gap} min ago`;
  return `at ${tLab(minute)}`;
};
const money = (amount) => `$${amount.toFixed(2).replace(/\.00$/, '')}`;
const keepTogether = (text) => String(text).replace(/ (am|pm)\b/g, '\u00a0$1').replace(/(\d)–(\d)/g, '$1\u2060–\u2060$2').replace(/\((\d{3})\) (\d{3})-(\d{4})/g, '($1)\u00a0$2\u2011$3');
const limitsLine = () => (phone.limits.everyTime ? 'every purchase' : `rides over ${money(phone.limits.rides)}, delivery over ${money(phone.limits.delivery)} and services over ${money(phone.limits.services)}`);
const eventTitle = (event) => String(event.title).replace(new RegExp(`\\bwith ${ME}\\b`), 'with you');
const eventWhere = (event) => (event.video === ME ? 'You call her tablet' : /pick you up/i.test(String(event.where || '')) ? '' : String(event.where || '').replace(/Main (Street|St) clinic/g, 'Main St Clinic'));

const portrait = (() => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EFE4F6"/><stop offset="1" stop-color="#D3C3EA"/></linearGradient></defs><rect width="200" height="200" fill="url(#b)"/><path d="M54 94c0-38 21-60 46-60s46 22 46 60c0 20-5 36-11 44H65c-6-8-11-24-11-44z" fill="#DEDBE3"/><path d="M26 200c6-38 36-58 74-58s68 20 74 58z" fill="#7C68AE"/><path d="M78 146l22 24 22-24z" fill="#F4EFF8"/><rect x="87" y="118" width="26" height="32" rx="11" fill="#E6B693"/><ellipse cx="100" cy="96" rx="33" ry="39" fill="#F2C8A7"/><path d="M65 92c2-29 17-46 36-46 21 0 35 17 34 42-11-15-27-21-43-19-12 2-20 10-27 23z" fill="#DEDBE3"/><circle cx="87" cy="99" r="3.2" fill="#3A2E38"/><circle cx="113" cy="99" r="3.2" fill="#3A2E38"/><g fill="none" stroke="#8B6C9C" stroke-width="2.4"><circle cx="87" cy="99" r="10.5"/><circle cx="113" cy="99" r="10.5"/><path d="M97.5 99h5"/></g><path d="M89 116q11 9 22 0" stroke="#A4584E" stroke-width="3.2" fill="none" stroke-linecap="round"/></svg>';
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
})();
const herPhoto = (size, ring) => {
  const api = callingApi();
  const inner = api && api.photo() === 'portrait' ? api.margaretPhoto(size).replace(/^<span class="a-av"/, '<span class="a-av gx-cp-inner"') : `<span class="a-av" style="width:${size}px;height:${size}px"><img src="${portrait}" alt=""></span>`;
  return `<span class="gx-cp-her${ring ? ` gx-cp-${ring}` : ''}" role="img" aria-label="${esc(HER_FIRST_NAME)}">${inner}</span>`;
};
const face = (name, size) => (name === HER_FIRST_NAME ? herPhoto(size) : LAYER.avatar(name, size));
const companionStyle = document.createElement('style');
companionStyle.id = 'gx-companion';
companionStyle.textContent = `
.layout .gx-phone-col{display:grid;grid-template-columns:312px minmax(0,300px);grid-template-rows:auto auto;column-gap:40px;row-gap:12px;justify-content:center;align-items:start}
.layout .gx-phone-col>.gx-phone-label{grid-column:1}
.layout .gx-phone-col>.gx-phone-box{grid-column:1;grid-row:2}
.gx-cp-controls{grid-column:2;grid-row:2;display:flex;flex-direction:column;gap:10px;font:600 15px var(--gx-font-sans);color:var(--gx-foreground)}
.gx-cp-controls b{font:600 15px var(--gx-font-sans);letter-spacing:.06em;text-transform:uppercase;color:var(--gx-subtle);margin-top:8px}
.gx-cp-controls div{display:flex;flex-wrap:wrap;gap:8px}
@media (max-width:1000px){.layout .gx-phone-col{grid-template-columns:312px}.gx-cp-controls{grid-column:1;grid-row:3}}
@media (min-width:1200px){.layout{grid-template-columns:minmax(0,1fr) 312px!important;column-gap:24px}.layout>*{grid-column:1/-1}.layout>#frameWrap{grid-column:1;grid-row:1}.layout>.gx-phone-col{grid-column:2;grid-row:1;grid-template-columns:312px;padding:0}.layout .gx-phone-col .gx-cp-controls{grid-column:1;grid-row:3}}
.gx-cp{position:absolute;inset:0;display:flex;flex-direction:column;background:var(--gx-background);color:var(--gx-foreground);font-family:Figtree,Arial,sans-serif}
.gx-cp-status{height:44px;flex:none;display:flex;align-items:center;justify-content:space-between;padding:0 28px;font:700 16px/1 Figtree,Arial,sans-serif}
.gx-cp-status span{display:flex;gap:6px;align-items:center}
.gx-cp-body{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;padding:8px 16px 28px;display:flex;flex-direction:column;gap:20px;scrollbar-width:none}
.gx-cp-body::-webkit-scrollbar{display:none}
.gx-cp-undo{flex:none;display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 12px 8px;padding:8px 8px 8px 16px;border-radius:16px;background:var(--gx-sleep);color:var(--gx-sleep-ink);font:600 16px/22px Figtree,Arial,sans-serif}
.gx-cp-undo span{display:flex;align-items:center;gap:8px}
.gx-cp-undo button{min-height:44px;padding:0 16px;border:0;border-radius:12px;background:var(--gx-lavender);color:var(--gx-primary);font:700 16px Figtree,Arial,sans-serif;cursor:pointer}
.gx-cp-tabs{flex:none;display:flex;border-top:1px solid var(--gx-border);padding:6px 8px 22px;background:var(--gx-background)}
.gx-cp-tab{flex:1;height:58px;border:0;background:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font:700 14px/1 Figtree,Arial,sans-serif;color:var(--gx-muted-foreground);cursor:pointer;border-radius:var(--gx-r-tile)}
.gx-cp-tab[aria-current="page"]{color:var(--gx-primary)}
.gx-cp-title{font:700 30px/36px Figtree,Arial,sans-serif;margin:6px 0 0;display:flex;align-items:center;gap:12px}
.gx-cp-h{font:700 20px/26px Figtree,Arial,sans-serif;margin:0;color:var(--gx-foreground)}
.gx-cp-section{display:flex;flex-direction:column;gap:8px}
.gx-cp-row{display:flex;align-items:center;gap:14px;min-height:72px;padding:12px 14px;box-sizing:border-box;border:0;border-radius:var(--gx-r-row);background:var(--gx-panel);text-align:left;width:100%;font:inherit;color:inherit}
button.gx-cp-row,label.gx-cp-row{cursor:pointer}
.gx-cp-row .gx-cp-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.gx-cp-row .gx-cp-text b{font:700 20px/25px Figtree,Arial,sans-serif;color:var(--gx-foreground)}
.gx-cp-row .gx-cp-text span{font:500 18px/23px Figtree,Arial,sans-serif;color:var(--gx-muted-foreground)}
.gx-cp-row .gx-cp-text span.gx-cp-warn{color:var(--gx-destructive)}
.gx-cp-row .gx-cp-chev{color:var(--gx-chevron);display:flex;flex:none}
.gx-cp-row .gx-cp-value{font:600 16px/1 Figtree,Arial,sans-serif;color:var(--gx-muted-foreground);white-space:nowrap}
.gx-cp-need{display:flex;flex-direction:column;border-radius:var(--gx-r-row);background:var(--gx-panel)}
.gx-cp-need>.gx-cp-row{background:transparent}
.gx-cp-row-action{padding:0 14px 14px}
.gx-cp-tile{width:44px;height:44px;flex:none;border-radius:var(--gx-r-tile);background:var(--gx-background);color:var(--gx-primary);display:flex;align-items:center;justify-content:center}
.gx-cp-tile.gx-cp-alert{background:var(--gx-destructive-soft);color:var(--gx-destructive)}
.gx-cp-tile.gx-cp-good{background:var(--gx-ok-soft);color:var(--gx-ok)}
.gx-cp-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:56px;padding:0 22px;border:0;border-radius:999px;font:700 18px/1 Figtree,Arial,sans-serif;color:var(--gx-primary);background:var(--gx-accent);cursor:pointer;white-space:nowrap;flex:none}
.gx-cp-btn.gx-cp-prom{background:var(--gx-primary);color:var(--gx-primary-foreground)}
.gx-cp-btn.gx-cp-plain{background:transparent}
.gx-cp-btn.gx-cp-danger{background:transparent;color:var(--gx-destructive)}
.gx-cp-btn.gx-cp-small{height:48px;padding:0 18px;font-size:17px}
.gx-cp-btn.gx-cp-wide{width:100%}
.gx-cp-btn[aria-disabled="true"]{opacity:.45;cursor:default}
.gx-cp-dim{opacity:.45}
.gx-cp-step button[aria-disabled="true"]{cursor:default}
.gx-cp-btns{display:flex;flex-direction:column;gap:8px}
.gx-cp-pair{display:flex;gap:10px}
.gx-cp-pair>.gx-cp-btn{flex:1;padding:0 12px}
.gx-cp-hero .gx-cp-pair{display:flex;flex-direction:column;gap:12px}
.gx-cp-hero .gx-cp-pair>.gx-cp-btn{flex:none;width:100%;height:56px;padding:0 16px;white-space:nowrap}
.gx-cp-hero{display:flex;flex-direction:column;gap:16px;padding:8px 2px 0}
.gx-cp-hero-top{display:flex;align-items:center;gap:16px}
.gx-cp-hero h1{font:700 30px/36px Figtree,Arial,sans-serif;margin:0}
.gx-cp-hero p{font:500 17px/22px Figtree,Arial,sans-serif;margin:2px 0 0;color:var(--gx-muted-foreground)}
.gx-cp-hero p.gx-cp-warn{color:var(--gx-destructive)}
.gx-cp-her{display:inline-flex;flex:none;border-radius:50%}
.gx-cp-her>.a-av{width:100%;height:100%}
.gx-cp-hero .gx-cp-her{box-shadow:0 0 0 3px var(--gx-background),0 0 0 6px var(--gx-ok)}
.gx-cp-hero .gx-cp-her.gx-cp-gone{filter:grayscale(1);opacity:.7;box-shadow:0 0 0 3px var(--gx-background),0 0 0 6px var(--gx-switch-off)}
.gx-cp-hero .gx-cp-her.gx-cp-busy{box-shadow:0 0 0 3px var(--gx-background),0 0 0 6px var(--gx-lavender)}
.gx-cp-calm{display:flex;align-items:center;gap:12px;min-height:64px;padding:0 16px;border-radius:var(--gx-r-row);background:var(--gx-panel);font:600 18px/1 Figtree,Arial,sans-serif;color:var(--gx-muted-foreground)}
.gx-cp-calm i{display:flex;width:32px;height:32px;border-radius:50%;background:var(--gx-ok-soft);color:var(--gx-ok);align-items:center;justify-content:center}
.gx-cp-now{display:flex;flex-direction:column;padding:0 16px;border-radius:var(--gx-r-row);background:var(--gx-accent)}
.gx-cp-now-line{display:flex;align-items:center;gap:12px;min-height:72px;padding:12px 0;border:0;background:none;text-align:left;font:inherit;color:inherit;width:100%;cursor:pointer}
.gx-cp-now-line+.gx-cp-now-line{border-top:1px solid var(--gx-border)}
.gx-cp-now-line .gx-cp-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.gx-cp-now-line b{font:700 18px/23px Figtree,Arial,sans-serif}
.gx-cp-now-line .gx-cp-text span{font:600 16px/21px Figtree,Arial,sans-serif;color:var(--gx-primary)}
.gx-cp-cal-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
.gx-cp-month-btn{display:flex;align-items:center;gap:8px;border:0;background:none;padding:0;font:700 30px/36px Figtree,Arial,sans-serif;color:var(--gx-foreground);cursor:pointer;min-height:48px}
.gx-cp-month-btn svg{transition:transform var(--gx-duration-base)}
.gx-cp-month-btn[aria-expanded="true"] svg{transform:rotate(90deg)}
.gx-cp-cal-title{display:flex;align-items:center;gap:6px;min-width:0}
.gx-cp-chev-btn{width:44px;height:44px;border:0;border-radius:50%;background:var(--gx-panel);color:var(--gx-primary);display:flex;align-items:center;justify-content:center;cursor:pointer;flex:none}
.gx-cp-pick-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}
.gx-cp-pick-head h3{margin:0;font:700 22px/28px Figtree,Arial,sans-serif}
.gx-cp-pick-head span{display:flex;gap:8px}
.gx-cp-times{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
.gx-cp-times .gx-cp-pick.gx-cp-chiplike{height:44px;padding:0 4px;justify-content:center;font-size:15px;white-space:nowrap}
.gx-cp-step .gx-cp-step-pick{width:auto;min-width:92px;height:48px;padding:0 10px;border-radius:999px;font:700 16px/1 Figtree,Arial,sans-serif;color:var(--gx-foreground);background:var(--gx-background);text-decoration:underline;text-underline-offset:3px}
.gx-cp-day[aria-disabled="true"]{opacity:.3;cursor:default}
.gx-cp-round{width:52px;height:52px;border-radius:50%;border:0;background:var(--gx-primary);color:var(--gx-primary-foreground);display:flex;align-items:center;justify-content:center;cursor:pointer;flex:none}
.gx-cp-week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}
.gx-cp-day{height:72px;border:0;border-radius:18px;background:var(--gx-panel);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;position:relative;cursor:pointer;font:inherit;color:inherit;padding:0}
.gx-cp-day b{font:700 14px/16px Figtree,Arial,sans-serif;letter-spacing:.06em;color:var(--gx-muted-foreground);text-transform:uppercase}
.gx-cp-day span{font:700 20px/24px Figtree,Arial,sans-serif}
.gx-cp-day.gx-cp-today b{color:var(--gx-destructive)}
.gx-cp-day[aria-pressed="true"]{background:var(--gx-primary);color:var(--gx-primary-foreground)}
.gx-cp-day[aria-pressed="true"] b{color:var(--gx-primary-foreground)}
.gx-cp-day i{position:absolute;bottom:8px;width:6px;height:6px;border-radius:50%;background:var(--gx-lavender)}
.gx-cp-day.gx-cp-out{opacity:.45}
.gx-cp-month{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}
.gx-cp-month .gx-cp-day{height:48px;border-radius:14px}
.gx-cp-month .gx-cp-day i{bottom:5px}
.gx-cp-when{width:74px;flex:none;font:700 16px/20px Figtree,Arial,sans-serif;color:var(--gx-foreground)}
.gx-cp-when.gx-cp-warn{color:var(--gx-destructive)}
.gx-cp-when small{display:block;font:700 13px/16px Figtree,Arial,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--gx-muted-foreground)}
.gx-cp-bar{width:4px;align-self:stretch;flex:none;border-radius:2px;background:var(--gx-lavender);margin-left:-6px}
.gx-cp-scrim{position:absolute;inset:0;background:var(--gx-scrim);opacity:.4;z-index:5;border:0;padding:0;cursor:pointer}
.gx-cp-sheet{position:absolute;left:0;right:0;bottom:0;max-height:88%;z-index:6;background:var(--gx-background);border-radius:32px 32px 0 0;box-shadow:0 -12px 40px color-mix(in oklch,var(--gx-scrim) 25%,transparent);display:flex;flex-direction:column}
.gx-cp-sheet-head{display:flex;align-items:center;gap:12px;padding:22px 20px 8px}
.gx-cp-sheet-head h2{flex:1;margin:0;font:700 24px/30px Figtree,Arial,sans-serif}
.gx-cp-x{width:48px;height:48px;border:0;border-radius:50%;background:var(--gx-panel);color:var(--gx-foreground);display:flex;align-items:center;justify-content:center;cursor:pointer;flex:none}
.gx-cp-sheet-body{overflow-y:auto;padding:8px 20px 34px;display:flex;flex-direction:column;gap:16px;scrollbar-width:none}
.gx-cp-sheet-body::-webkit-scrollbar{display:none}
.gx-cp-total{font:700 48px/54px Figtree,Arial,sans-serif;letter-spacing:-.01em}
.gx-cp-lines{display:flex;flex-direction:column;gap:6px;padding:14px 16px;border-radius:var(--gx-r-row);background:var(--gx-panel)}
.gx-cp-lines div{display:flex;justify-content:space-between;gap:12px;font:500 17px/24px Figtree,Arial,sans-serif}
.gx-cp-lines div b{font-weight:700;white-space:nowrap}
.gx-cp-state{display:flex;align-items:center;gap:10px;font:700 18px/24px Figtree,Arial,sans-serif;color:var(--gx-primary)}
.gx-cp-state.gx-cp-warn{color:var(--gx-destructive)}
.gx-cp-state.gx-cp-done{color:var(--gx-ok)}
.gx-cp-note{font:500 16px/22px Figtree,Arial,sans-serif;color:var(--gx-muted-foreground);margin:0}
.gx-cp-note.gx-cp-clash{padding:12px 14px;border-radius:var(--gx-r-row);background:var(--gx-caution);color:var(--gx-destructive);font-weight:700}
.gx-cp-field{width:100%;box-sizing:border-box;height:56px;flex:none;min-height:52px;padding:0 16px;border:0;border-radius:var(--gx-r-tile);background:var(--gx-panel);box-shadow:inset 0 0 0 1.5px var(--gx-border);font:500 18px Figtree,Arial,sans-serif;color:var(--gx-foreground)}
.gx-cp-field::placeholder{color:var(--gx-field-placeholder)}
.gx-cp-seg{display:flex;gap:6px;padding:6px;border-radius:var(--gx-r-segment);background:var(--gx-panel)}
.gx-cp-seg button{flex:1;height:48px;border:0;border-radius:999px;background:transparent;font:700 16px/1 Figtree,Arial,sans-serif;color:var(--gx-foreground);cursor:pointer;padding:0 6px}
.gx-cp-seg button[aria-pressed="true"]{background:var(--gx-background);color:var(--gx-primary);box-shadow:0 1px 2px color-mix(in oklch,var(--gx-primary) 8%,transparent),0 4px 14px color-mix(in oklch,var(--gx-primary) 12%,transparent)}
.gx-cp-step{display:flex;align-items:center;gap:4px;margin-left:auto;padding-left:16px;flex:none}
.gx-cp-step button{width:48px;height:48px;border:0;border-radius:50%;background:var(--gx-background);color:var(--gx-primary);display:flex;align-items:center;justify-content:center;cursor:pointer}
.gx-cp-step b{min-width:92px;text-align:center;font:700 16px/1 Figtree,Arial,sans-serif}
.gx-cp-switch{border:0;background:none;padding:0;margin-left:auto;cursor:pointer;display:flex;flex:none;min-width:56px;min-height:48px;align-items:center;justify-content:flex-end}
.gx-cp-faces{display:flex;gap:12px;flex-wrap:wrap}
.gx-cp-pick{border:0;background:none;padding:6px;border-radius:20px;display:flex;flex-direction:column;align-items:center;gap:6px;font:700 15px/1 Figtree,Arial,sans-serif;color:var(--gx-foreground);cursor:pointer}
.gx-cp-pick[aria-checked="true"]{background:var(--gx-accent);color:var(--gx-primary)}
.gx-cp-radio{width:24px;height:24px;border-radius:50%;box-shadow:inset 0 0 0 2px var(--gx-input);flex:none}
[aria-checked="true"]>.gx-cp-radio{box-shadow:inset 0 0 0 7px var(--gx-primary)}
.gx-cp-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.gx-cp-person{border:0;background:var(--gx-panel);border-radius:var(--gx-r-row);padding:14px 6px 12px;display:flex;flex-direction:column;align-items:center;gap:8px;font:700 16px/20px Figtree,Arial,sans-serif;color:var(--gx-foreground);cursor:pointer;position:relative;min-height:128px}
.gx-cp-person.gx-cp-waiting{color:var(--gx-muted-foreground)}
.gx-cp-person.gx-cp-waiting .a-av{opacity:.55}
.gx-cp-person .gx-cp-add{width:64px;height:64px;border-radius:50%;background:var(--gx-background);color:var(--gx-primary);display:flex;align-items:center;justify-content:center}
.gx-cp-person small{font:500 14px/18px Figtree,Arial,sans-serif;color:var(--gx-muted-foreground)}
.gx-cp-back{display:flex;align-items:center;gap:6px;height:48px;min-height:48px;flex:none;padding:0 16px 0 10px;border:0;border-radius:999px;background:var(--gx-panel);font:700 16px/1 Figtree,Arial,sans-serif;color:var(--gx-foreground);cursor:pointer;align-self:flex-start}
.gx-cp-profile{display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center}
.gx-cp-profile h1{margin:6px 0 0;font:700 28px/34px Figtree,Arial,sans-serif}
.gx-cp-profile p{margin:0;font:500 17px/22px Figtree,Arial,sans-serif;color:var(--gx-muted-foreground)}
.gx-cp-center{display:flex;flex-direction:column;align-items:center;text-align:center;gap:14px}
.gx-cp-center h1{margin:0;font:700 26px/32px Figtree,Arial,sans-serif}
.gx-cp-center p{margin:0;font:500 17px/23px Figtree,Arial,sans-serif;color:var(--gx-muted-foreground)}
.gx-cp-pairing{flex:1;display:flex;flex-direction:column;justify-content:space-between;padding:24px 20px 36px;gap:20px;overflow-y:auto}
.gx-cp-dots{display:flex;gap:6px;justify-content:center}
.gx-cp-dots i{width:28px;height:6px;border-radius:3px;background:var(--gx-border)}
.gx-cp-dots i.gx-cp-on{background:var(--gx-primary)}
.gx-cp-grants{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:12px;text-align:left;width:100%}
.gx-cp-grants li{display:flex;align-items:center;gap:14px;font:600 17px/22px Figtree,Arial,sans-serif}
.gx-cp-camera{width:220px;height:220px;border-radius:50%;overflow:hidden;background:var(--gx-scrim);display:flex;align-items:center;justify-content:center;color:var(--gx-primary-foreground)}
.gx-cp-camera img{width:100%;height:100%;object-fit:cover}
.gx-cp-camera.gx-cp-live img{filter:brightness(.8) saturate(.8)}
.gx-cp-pulse{border-radius:50%;animation:gxCpPulse 1.6s var(--gx-ease-standard) infinite}
@keyframes gxCpPulse{0%{box-shadow:0 0 0 0 var(--gx-lavender-soft)}100%{box-shadow:0 0 0 28px transparent}}
@media (prefers-reduced-motion:reduce){.gx-cp-pulse{animation:none}}
.gx-cp-face{display:flex;flex-direction:column;align-items:center;gap:12px;padding:20px 0;font:700 20px/1 Figtree,Arial,sans-serif;color:var(--gx-primary)}
.gx-cp-code{font:700 32px/1 var(--gx-font-mono);letter-spacing:.12em}
.gx-cp-callwrap{position:absolute;inset:0;background:var(--gx-sleep);color:var(--gx-sleep-ink);display:flex;flex-direction:column}
.gx-cp-callwrap .gx-cp-status{color:var(--gx-sleep-ink)}
.gx-cp-call-top{display:flex;align-items:center;gap:10px;padding:4px 16px 10px}
.gx-cp-call-top b{flex:1;font:700 18px/22px Figtree,Arial,sans-serif}
.gx-cp-call-top span{font:600 15px/1 Figtree,Arial,sans-serif;color:var(--gx-sleep-hint)}
.gx-cp-ghost{width:48px;height:48px;border:0;border-radius:50%;background:color-mix(in oklch,var(--gx-sleep-ink) 14%,transparent);color:var(--gx-sleep-ink);display:flex;align-items:center;justify-content:center;cursor:pointer}
.gx-cp-callseg{display:flex;gap:4px;margin:0 16px 10px;padding:4px;border-radius:999px;background:color-mix(in oklch,var(--gx-sleep-ink) 12%,transparent)}
.gx-cp-callseg button{flex:1;height:48px;border:0;border-radius:999px;background:transparent;color:var(--gx-sleep-ink);font:700 16px/1 Figtree,Arial,sans-serif;cursor:pointer}
.gx-cp-callseg button[aria-pressed="true"]{background:var(--gx-sleep-ink);color:var(--gx-sleep)}
.gx-cp-stage{flex:1;min-height:0;position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:0 16px}
.gx-cp-stage h1{margin:0;font:700 28px/34px Figtree,Arial,sans-serif}
.gx-cp-stage p{margin:0;font:600 17px/22px Figtree,Arial,sans-serif;color:var(--gx-sleep-hint)}
.gx-cp-self{position:absolute;right:16px;bottom:12px;width:96px;height:128px;border-radius:18px;overflow:hidden;box-shadow:0 0 0 2px color-mix(in oklch,var(--gx-sleep-ink) 30%,transparent)}
.gx-cp-self img{width:100%;height:100%;object-fit:cover}
.gx-cp-mirror-box{position:relative;width:100%;aspect-ratio:1280/800;overflow:hidden;background:var(--gx-screen)}
.gx-cp-mirror{position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none;font-family:Figtree,Arial,sans-serif}
.gx-cp-stage.gx-cp-on-screen{padding:0;justify-content:center}
.gx-cp-bigger{position:absolute;right:6px;bottom:6px;width:48px;height:48px;border:0;border-radius:50%;background:color-mix(in oklch,var(--gx-sleep) 78%,transparent);color:var(--gx-sleep-ink);display:flex;align-items:center;justify-content:center;cursor:pointer}
.gx-cp-big{position:absolute;inset:0;z-index:7;background:var(--gx-sleep);overflow:hidden}
.gx-cp-big-turn{position:absolute;left:100%;top:0;transform-origin:0 0;transform:rotate(90deg);display:flex;align-items:center;gap:12px;padding:8px 12px;box-sizing:border-box}
.gx-cp-big-turn .gx-cp-mirror-box{flex:none;height:100%;width:auto;border-radius:12px}
.gx-cp-big-bar{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:12px}
.gx-cp-big-bar .gx-cp-said{text-align:left}
.gx-cp-big-bar .gx-cp-take{justify-content:center;padding:0 14px}
.gx-cp-row.gx-cp-gone{opacity:.5}
.gx-cp-mirror *{animation:none!important;transition:none!important}
.gx-cp-touch{position:absolute;inset:0;border:0;background:transparent;cursor:crosshair;padding:0}
.gx-cp-dot{position:absolute;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;background:var(--gx-lavender);box-shadow:0 0 0 6px var(--gx-lavender-soft);pointer-events:none}
.gx-cp-private{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:var(--gx-sleep-glow);color:var(--gx-sleep-ink);font:700 17px/22px Figtree,Arial,sans-serif}
.gx-cp-said{font:700 17px/22px Figtree,Arial,sans-serif;color:var(--gx-sleep-ink);text-align:center;min-height:22px}
.gx-cp-callbar{flex:none;display:flex;justify-content:center;gap:8px;padding:14px 12px 30px}
.gx-cp-video.gx-cp-frozen{filter:grayscale(.6) brightness(.7)}
.gx-cp-dropped{padding:14px 16px 30px}
.gx-cp-dropped .gx-cp-btn.gx-cp-plain{color:var(--gx-sleep-ink)}
.gx-cp-cb{width:64px;display:flex;flex-direction:column;align-items:center;gap:6px;border:0;background:none;color:var(--gx-sleep-ink);font:600 15px/1 Figtree,Arial,sans-serif;cursor:pointer;padding:0}
.gx-cp-cb i{width:56px;height:56px;border-radius:50%;background:color-mix(in oklch,var(--gx-sleep-ink) 14%,transparent);display:flex;align-items:center;justify-content:center}
.gx-cp-cb.gx-cp-end i{background:var(--gx-destructive)}
.gx-cp-cb.gx-cp-answer i{background:var(--gx-ok)}
.gx-cp-cb[aria-pressed="true"] i,.gx-cp-cam.gx-cp-off i{background:var(--gx-sleep-ink);color:var(--gx-sleep)}
.gx-cp-take{height:56px;flex:none;padding:0 22px;border:0;border-radius:999px;background:var(--gx-primary);color:var(--gx-primary-foreground);font:700 17px/1 var(--gx-font-sans);cursor:pointer;display:inline-flex;align-items:center;gap:8px}
.gx-cp-take.gx-cp-giving{background:var(--gx-sleep-ink);color:var(--gx-sleep)}
.gx-cp-rc-bar{width:100%;display:flex;flex-direction:column;gap:8px;padding:8px 10px;border-radius:18px;background:color-mix(in oklch,var(--gx-sleep-ink) 10%,transparent)}
.gx-cp-rc-row{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;align-items:center}
.gx-cp-rc-btn{min-height:36px;padding:0 12px;border:0;border-radius:999px;background:color-mix(in oklch,var(--gx-sleep-ink) 16%,transparent);color:var(--gx-sleep-ink);font:600 13px/1 var(--gx-font-sans);cursor:pointer;display:inline-flex;align-items:center;gap:4px}
.gx-cp-rc-btn[aria-pressed="true"]{background:var(--gx-sleep-ink);color:var(--gx-sleep)}
.gx-cp-rc-btn.gx-cp-rc-kill{background:var(--gx-destructive);color:var(--gx-destructive-foreground)}
.gx-cp-rc-input{flex:1;min-width:110px;height:36px;padding:0 12px;border:1px solid color-mix(in oklch,var(--gx-sleep-ink) 28%,transparent);border-radius:999px;background:var(--gx-sleep);color:var(--gx-sleep-ink);font:500 13px/1 var(--gx-font-sans)}
.gx-cp-others{display:flex;gap:14px;justify-content:center}
.gx-cp-video{position:absolute;inset:0;overflow:hidden}
.gx-cp-video .gx-cp-her,.gx-cp-video .gx-cp-her>.a-av{width:100%!important;height:100%!important;border-radius:0!important}
.gx-cp-video svg,.gx-cp-video img{width:100%;height:100%;object-fit:cover}
.gx-cp-stage>.gx-cp-others{position:absolute;top:12px;left:12px;z-index:1;justify-content:flex-start}
.gx-cp-stage>.gx-cp-others .gx-cp-other{text-shadow:0 1px 3px rgb(0 0 0 / .6)}
.gx-cp-stage>.gx-cp-others .a-av{box-shadow:0 0 0 2px var(--gx-sleep-ink)}
.gx-cp-video-foot{position:absolute;left:16px;right:120px;bottom:12px;z-index:1;display:flex;flex-direction:column;align-items:flex-start;gap:8px}
.gx-cp-video-foot p{color:var(--gx-sleep-ink)!important;text-shadow:0 1px 3px rgb(0 0 0 / .6);text-align:left}
.gx-cp-stage>.gx-cp-self{z-index:1}
.gx-cp-other{display:flex;flex-direction:column;align-items:center;gap:6px;font:700 15px/1 Figtree,Arial,sans-serif;color:var(--gx-sleep-ink)}
.gx-cp-minibar{flex:none;margin:0 10px 6px;display:flex;align-items:center;gap:10px;padding:8px 8px 8px 12px;border-radius:22px;background:var(--gx-sleep);color:var(--gx-sleep-ink)}
.gx-cp-minibar>button:first-child{flex:1;display:flex;align-items:center;gap:10px;border:0;background:none;color:inherit;font:700 16px/1 Figtree,Arial,sans-serif;cursor:pointer;padding:0;text-align:left;min-height:48px}
.gx-cp-minibar>button:first-child span{font-weight:600;color:var(--gx-sleep-hint)}
.gx-cp-minibar .gx-cp-mini-words{display:flex;flex-direction:column;gap:4px;color:inherit}
.gx-cp-minibar .gx-cp-mini-words b{font-weight:700}
.gx-cp-minibar .gx-cp-mini-words b span{color:inherit;font-weight:700}
.gx-cp-minibar .gx-cp-ghost.gx-cp-end{background:var(--gx-destructive)}
.gx-cp-result{display:flex;align-items:center;gap:10px;padding:12px 16px;border-radius:var(--gx-r-row);background:var(--gx-ok-soft);color:var(--gx-ok);font:700 17px/22px Figtree,Arial,sans-serif}
.gx-cp-result button{margin-left:auto}
.gx-cp-result.gx-cp-plain{background:var(--gx-panel);color:var(--gx-foreground)}
.gx-cp-link-h{display:flex;align-items:center;gap:4px;border:0;background:none;padding:0 8px 0 0;min-height:56px;align-self:flex-start;font:700 20px/26px Figtree,Arial,sans-serif;color:var(--gx-foreground);cursor:pointer}
.gx-cp-month-heads{display:contents}
.gx-cp-section.gx-cp-today{gap:10px}
.gx-cp-month-heads span{text-align:center;font:700 14px/20px Figtree,Arial,sans-serif;color:var(--gx-muted-foreground)}
.gx-cp-photos{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.gx-cp-photo{aspect-ratio:1;border:0;padding:0;border-radius:var(--gx-r-tile);overflow:hidden;cursor:pointer;position:relative;background:var(--gx-panel)}
.gx-cp-photo img,.gx-cp-photo svg{width:100%;height:100%;object-fit:cover;display:block}
.gx-cp-photo[aria-checked="true"]{box-shadow:0 0 0 4px var(--gx-primary)}
.gx-cp-photo[aria-checked="true"]::after{content:"";position:absolute;right:6px;top:6px;width:22px;height:22px;border-radius:50%;background:var(--gx-primary);box-shadow:0 0 0 3px var(--gx-background)}
.gx-cp-fill{width:100%!important;height:100%!important;border-radius:0!important}
.gx-cp-pick.gx-cp-chiplike{height:48px;padding:0 16px;border-radius:999px;background:var(--gx-panel);font-size:16px;flex-direction:row}
.gx-cp-pick.gx-cp-chiplike[aria-checked="true"]{background:var(--gx-primary);color:var(--gx-primary-foreground)}
.gx-cp-c{text-align:center}
.gx-cp-pairing-top{display:flex;flex-direction:column;gap:18px}
.gx-cp-empty-art{width:104px;height:104px;border-radius:32px;background:var(--gx-accent);color:var(--gx-primary);display:flex;align-items:center;justify-content:center}
.gx-cp-hero-said{margin:0;font:500 16px/22px Figtree,Arial,sans-serif;color:var(--gx-muted-foreground)}
.gx-cp-join{display:flex;flex-direction:column;align-items:center;text-align:center}
.gx-cp-join-lines{list-style:none;margin:20px 0 0;padding:0;display:flex;flex-direction:column;gap:12px;align-self:stretch;text-align:left}
.gx-cp-join-lines li{display:flex;align-items:center;gap:16px;font:500 21px/28px Figtree,Arial,sans-serif;color:var(--gx-foreground)}
.gx-cp-join-lines svg{color:var(--gx-primary);flex:none}
`;
document.head.appendChild(companionStyle);

const button = (label, key, options) => {
  const settings = options || {};
  const kind = settings.kind ? ` gx-cp-${settings.kind}` : '';
  const width = settings.wide ? ' gx-cp-wide' : '';
  const small = settings.small ? ' gx-cp-small' : '';
  const final = settings.final ? ` data-final data-t="${esc(settings.final)}"` : '';
  const disabled = settings.disabled ? ' aria-disabled="true"' : '';
  const icon = settings.icon ? axi(settings.icon, 22, 2.2) : '';
  const action = key.startsWith('gx-') ? key : `gx-${key}`;
  return `<button class="gx-cp-btn${kind}${width}${small}" data-ax="${esc(action)}"${final}${disabled}>${icon}${esc(label)}</button>`;
};
const tile = (icon, tone) => `<span class="gx-cp-tile${tone ? ` gx-cp-${tone}` : ''}">${axi(icon, 24, 2.2)}</span>`;
const row = (settings) => {
  const tag = settings.key ? 'button' : 'div';
  const action = settings.key ? ` data-ax="gx-${settings.key}"` : '';
  const label = settings.label ? ` aria-label="${esc(settings.label)}"` : '';
  const detail = settings.detail ? `<span${settings.warn ? ' class="gx-cp-warn"' : ''}>${esc(keepTogether(settings.detail))}</span>` : '';
  const chevron = settings.key && settings.chevron !== false ? `<span class="gx-cp-chev">${axi('chevR', 20, 2.2)}</span>` : '';
  return `<${tag} class="gx-cp-row"${action}${label}>${settings.lead || ''}<span class="gx-cp-text"><b>${esc(keepTogether(settings.title))}</b>${detail}</span>${settings.side || ''}${chevron}</${tag}>`;
};
const value = (text) => `<span class="gx-cp-value">${esc(text)}</span>`;
const toggle = (on, key, label) => `<button class="gx-cp-switch" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" data-ax="gx-${key}"><span class="a-sw${on ? '' : ' off'}"></span></button>`;
const section = (title, html) => `<section class="gx-cp-section">${title ? `<h2 class="gx-cp-h">${esc(title)}</h2>` : ''}${html}</section>`;
const segment = (label, choices, current, key) => `<div class="gx-cp-seg" role="group" aria-label="${esc(label)}">${choices.map(([id, text]) => `<button aria-pressed="${id === current}" data-ax="gx-${key}:${esc(id)}">${esc(text)}</button>`).join('')}</div>`;
const sheetFrame = (title, body) => `<button class="gx-cp-scrim" data-ax="gx-cp-close" aria-label="Close" tabindex="-1"></button><div class="gx-cp-sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="gx-cp-sheet-head"><h2>${esc(title)}</h2><button class="gx-cp-x" data-ax="gx-cp-close" aria-label="Close">${axi('x', 22, 2.4)}</button></div><div class="gx-cp-sheet-body">${body}</div></div>`;
const backButton = (label, key) => `<button class="gx-cp-back" data-ax="gx-${key}">${axi('chevL', 20, 2.4)}${esc(label)}</button>`;
const stepper = (label, shown, key, options) => {
  const disabled = options && options.disabled ? ' aria-disabled="true"' : '';
  const middle = options && options.pick ? `<button class="gx-cp-step-pick" data-ax="gx-${options.pick}" aria-label="${esc(`${label}: ${shown}. Choose`)}">${esc(shown)}</button>` : `<b>${esc(shown)}</b>`;
  return `<span class="gx-cp-step" role="group" aria-label="${esc(`${label}, ${shown}`)}"><button data-ax="gx-${key}:-1" aria-label="${esc(`${label}: less`)}"${disabled}>${axi('minus', 18, 2.6)}</button>${middle}<button data-ax="gx-${key}:1" aria-label="${esc(`${label}: more`)}"${disabled}>${axi('plus', 18, 2.6)}</button></span>`;
};

function dispatch(key) {
  const trigger = document.createElement('button');
  trigger.dataset.ax = key;
  trigger.hidden = true;
  const screen = document.getElementById('gxPhoneScreen');
  screen.appendChild(trigger);
  trigger.click();
  trigger.remove();
}

const appTitle = (id) => ((document.querySelector(`#home .lc[data-app="${id}"] .ttl`) || {}).textContent || '').trim();
const callState = () => {
  const api = callingApi();
  return api ? api.state() : { call: null, share: null, missed: null, setUp: false };
};
const inOrJoining = (call) => call.members.includes(ME) || (call.joining || []).includes(ME);
const myCall = () => {
  const { call } = callState();
  if (!call || ['unanswered', 'offline', 'dropped'].includes(call.phase)) return null;
  if (call.phase === 'live' ? !inOrJoining(call) : call.who !== ME && !inOrJoining(call)) return null;
  return call;
};
const droppedCall = () => {
  const { call } = callState();
  if (!call || phone.droppedClosed === call) return null;
  if (call.phase === 'dropped' && call.dropped === ME) return call;
  return call.phase === 'live' && phone.inCall === call && phone.leftCall !== call && !inOrJoining(call) ? call : null;
};
const myShare = () => {
  const { share } = callState();
  return share && share.by === ME && myCall() ? share : null;
};
const othersCall = () => {
  const { call } = callState();
  if (call && call.phase === 'live' && !call.members.includes(ME) && call.members.length) return { who: call.members[0], about: null };
  return phone.othersCall;
};
const tabletOffline = () => !X.online;
const hiddenScreen = () => {
  const screenHidden = LAYER.need('screenHidden');
  return typeof screenHidden === 'function' ? screenHidden() : LAYER.isProtected();
};
const siteHost = () => ((document.getElementById('addrT') || {}).textContent || '').trim().split('/')[0];
const securePage = () => {
  const kind = LAYER.need('screenKindOf');
  return S.view === 'browser' && typeof kind === 'function' && ['PasswordsScreen', 'PaymentScreen'].includes(kind());
};
const callOnStage = () => {
  const { call } = callState();
  return !!call && call.phase === 'live' && !call.minimised && !S.open;
};
const herPlace = () => {
  if (hiddenScreen()) return `${her()} is on a private screen`;
  if (callOnStage()) return `${her()} is on the call screen`;
  if (securePage()) return `${her()} is on ${siteHost() || 'a website'} · fields hidden`;
  const scrim = $('axScrim');
  const sheet = $('gxSheet');
  if ((scrim && scrim.innerHTML.trim()) || (sheet && sheet.innerHTML.trim())) return `${her()} is choosing`;
  if (X.sleep) return `${herPossessive()} tablet is asleep`;
  const title = appTitle(S.view);
  return `${her()} is ${VIEW_PLACES[S.view] || (title ? `in ${title}` : 'on Home')}`;
};

function observeTablet() {
  if (!phone.lunchAdded) phone.lunchAdded = X.cal.events.find((event) => /^Lunch\b/.test(event.title)) || null;
  if (tabletOffline() && phone.offlineSince === null) phone.offlineSince = minutesNow();
  if (!tabletOffline()) {
    phone.offlineSince = null;
    phone.offlineNote = null;
    tabletChanges.filter((change) => change.queued).forEach(applyChange);
    const reminders = remindersApi();
    phone.knownReminders = new Map((reminders ? reminders.today() : []).map((entry) => [entry.id, { state: entry.state, word: entry.companion }]));
  }
  const { call: tabletCall } = callState();
  if (tabletCall && tabletCall.phase === 'unanswered' && tabletCall.who === ME && phone.lastUnanswered !== tabletCall) {
    phone.lastUnanswered = tabletCall;
    missedCallNeed();
  }
  const api = callingApi();
  if (api && api.setPlan && api.state().plan !== phone.plan) api.setPlan(phone.plan);
  if (tabletCall && tabletCall.phase === 'live' && tabletCall.members.includes(ME)) phone.inCall = tabletCall;
  const share = myShare();
  if (share && share.phase === 'on' && phone.managedCountdown && !share.control && api) api.helper.takesControl();
  phone.managedCountdown = !!(share && share.phase === 'countdown' && share.asked === 'help');
  const control = !!(share && share.control);
  if (phone.hadControl && !control && share && !phone.givingBack) {
    phone.tookOver = Date.now();
    setTimeout(() => G.render(), TOOK_OVER_MS + 100);
  }
  if (control) phone.tookOver = false;
  if (!share) phone.tookOver = false;
  if (control !== phone.hadControl && !phone.givingBack) phone.shareNote = null;
  phone.hadControl = control;
  phone.givingBack = false;
  const liveCall = myCall() && myCall().phase === 'live' ? myCall() : null;
  if (liveCall && !phone.callLiveSince) phone.callLiveSince = Date.now();
  if (!liveCall && phone.callLiveSince) {
    const minutes = Math.max(1, Math.round((Date.now() - phone.callLiveSince) / 60000));
    logActivity('video', `Video call with you · ${minutes === 1 ? '1 minute' : `${minutes} minutes`}`);
    phone.callLiveSince = null;
    if (callState().call && callState().call.phase === 'offline') phone.heroSaid = `Call ended · ${herPossessive()} tablet lost the internet`;
  }
  const photo = callState();
  if (photo.proposedPhoto) phone.photoWaiting = true;
  else if (phone.photoWaiting) {
    phone.photoWaiting = false;
    logActivity('camera', phone.photoWithdrawn ? 'You took back your photo suggestion' : photo.photo === 'portrait' ? `${her()} is using your photo` : `${her()} said not now to your photo`);
    phone.photoWithdrawn = false;
  }
  if (!myCall()) phone.callMinimised = false;
  if (myCall() || !othersCall()) phone.joining = false;
  const call = myCall();
  const shareKey = share ? (helpPending(share) ? 'help' : share.phase) : null;
  const helpRefused = phone.lastShare === 'help' && shareKey === 'on' && !control;
  if (call && call.phase === 'live' && ((phone.lastShare && !share) || helpRefused)) {
    const text = helpRefused ? `${her()} said not now to your help · ${tLab(minutesNow())}` : phone.lastShare === 'on' ? `${her()} stopped sharing` : `${her()} said not now · ${tLab(minutesNow())}`;
    phone.shareNote = { text, until: Date.now() + 8000 };
    if (!helpRefused) {
      phone.callView = 'faces';
      phone.mirrorBig = false;
    }
    logActivity('monitor', helpRefused ? `${her()} said not now to your help` : phone.lastShare === 'on' ? `${her()} stopped sharing her screen` : `${her()} said not now to sharing her screen`);
    setTimeout(() => G.render(), 8100);
  }
  if (share && share.phase === 'on' && !['on', 'help'].includes(phone.lastShare) && call && call.phase === 'live') phone.callView = 'screen';
  phone.lastShare = shareKey;
  if (!share) phone.mirrorBig = false;
  if (S.open) phone.talkedAt = minutesNow();
  fromSource('now:reminders').forEach((line) => {
    const key = `${line.title}:${line.detail}`;
    if (phone.answersLogged.has(key)) return;
    phone.answersLogged.add(key);
    logActivity('bell', `${line.title} · ${line.detail.replace(/ · [^·]+$/, '')}`);
  });
  followNowSheet();
}

function followNowSheet() {
  const sheet = phone.sheet;
  if (!sheet || sheet.kind !== 'now') return;
  if (sheet.area === 'photo') {
    if (!callState().proposedPhoto) phone.sheet = null;
    return;
  }
  const lines = nowLines().filter((line) => !sheet.area || line.area === sheet.area);
  if (lines.length) {
    sheet.sources = [...new Set(lines.map((line) => line.source))];
    return;
  }
  const replaced = needsYou().find((need) => (sheet.sources || []).some((source) => need.id.startsWith(`${source}:`)));
  phone.sheet = replaced ? { kind: 'need', id: replaced.id } : null;
}

const plainWhen = (when) => {
  return String(when || '').replace(/ at /, ' ').replace(/^(Today|Tomorrow)\b/, (day) => day.toLowerCase());
};

function carWhen(when) {
  const text = String(when || '');
  if (text === 'Now') return 'car coming now';
  const today = /^Today(?: at)? (.+)$/.exec(text);
  return today ? `car at ${today[1]}` : plainWhen(text);
}

const myHouse = new RegExp(`\\b${ME}’s house\\b`, 'g');
const forMe = (text) => (typeof text === 'string' ? text.replace(myHouse, 'your house') : Array.isArray(text) ? text.map(forMe) : text);

function cosignFromRide(ride) {
  const rides = ridesApi();
  return {
    id: `ride:${ride.id}`,
    kind: 'cosign',
    icon: 'car',
    title: forMe(ride.title),
    total: ride.total,
    vendor: (rides.list().find((entry) => entry.id === ride.id) || {}).vendor || null,
    pending: 'Booking the ride…',
    lines: ride.lines.filter((line) => !/\$\d[\d,.]*–/.test(String(line))).map(forMe),
    limitKind: 'rides',
    words: 'booked',
    approve: () => rides.approve(ride.id),
    notNow: () => rides.notNow(ride.id),
    observe: () => {
      const found = rides.list().find((entry) => entry.id === ride.id);
      if (!found) return null;
      if (found.phase === 'asking') return { text: 'Needs your OK' };
      if (found.phase === 'booking') return { text: 'Booking the ride…' };
      if (found.phase === 'refused') return { text: 'Didn’t go through · Try again', warn: true };
      if (found.phase === 'notNow') return { text: 'You said not now' };
      if (found.ref) return { text: `Booked · ${carWhen(found.when)}`, done: true, ref: `${found.vendor} trip ${String(found.ref).replace(/^#/, '')}` };
      return { text: 'Booking the ride…' };
    },
  };
}

const setupKey = (key) => {
  const found = /^gx-(?:cmp-setup:|cp-setup-)(\w+)$/.exec(key);
  return found ? `gx-cp-setup:${found[1]}` : key;
};

function servicesObserver(services, name) {
  return () => {
    const job = services.job();
    if (!job) return null;
    if (job.stage === 'asking') return { text: 'Needs your OK' };
    if (job.stage === 'booking') return { text: tabletOffline() ? `You said yes · waiting for ${herPossessive()} tablet` : job.opensAt ? `You said yes · Grace calls them at ${job.opensAt}` : `Booking ${name}…` };
    if (job.stage === 'booked') return { text: `Booked · ${plainWhen(job.when)}`, done: true, ref: job.ref ? `Confirmation ${job.ref.replace('#', '')}` : '' };
    if (job.stage === 'arrived') return { text: services.status(), done: true };
    if (job.stage === 'fixed') return { text: 'Done', done: true };
    if (job.stage === 'prices' && job.note) return { text: job.note, warn: true };
    if (job.stage === 'cancelled') return { text: 'Cancelled' };
    return null;
  };
}

function deliveryObserver(id) {
  return () => {
    if (fromSource('needs:delivery').some((entry) => `needs:delivery:${entry.id}` === id)) return { text: 'Needs your OK' };
    const now = fromSource('now:delivery')[0];
    if (!now) return { text: 'Not ordered yet' };
    if (/^Ordered/.test(now.detail)) return { text: now.detail.split(' · ').slice(0, 2).join(' · '), done: true };
    if (/says it was delivered/.test(now.detail)) return { text: now.detail.split(' · ')[0], done: true };
    return { text: `You said yes · ${her()} hasn’t placed the order yet` };
  };
}

const firstSeen = new Map();

function needFromRow(source, entry) {
  const hazard = source === 'needs:hazard' || entry.urgent;
  const own = (entry.action && !hazard ? [[entry.action[0], entry.action[1].startsWith('gx-') ? entry.action[1] : `gx-${entry.action[1]}`, 1]] : []).filter(([label]) => !(entry.buttons || []).some(([other]) => other === label));
  const buttons = [...own, ...(entry.buttons || [])].map(([label, key, primary]) => [label, setupKey(key), primary]);
  const approve = buttons.find(([label]) => label === 'Approve');
  const notNow = buttons.find(([label]) => label === 'Not now');
  const kind = NEED_RANK[entry.kind] !== undefined ? entry.kind : hazard ? 'hazard' : approve ? 'cosign' : /asked/i.test(entry.title) && /set up/i.test(entry.title) ? 'setup' : 'deadline';
  const lines = entry.lines ? String(entry.lines).split(/, | and (?=\d)/) : [];
  const id = `${source}:${entry.id}`;
  const vendorName = entry.vendor || String(entry.title || '').replace(/ for .*$/, '');
  const area = entry.area || (kind === 'setup' && serviceOf(source.slice(6)) ? source.slice(6) : null);
  if (kind === 'setup' && area) {
    if (!firstSeen.has(id)) firstSeen.set(id, minutesNow());
    return setupAsk({ id, icon: entry.icon, area, at: firstSeen.get(id), buttons });
  }
  return {
    id,
    kind,
    icon: entry.icon,
    title: entry.title,
    detail: entry.detail,
    at: entry.at,
    total: entry.amount,
    lines: Array.isArray(entry.lines) ? entry.lines : lines,
    buttons: approve ? [] : buttons,
    approve: approve ? () => dispatch(approve[1]) : null,
    notNow: notNow ? () => dispatch(notNow[1]) : null,
    words: source === 'needs:services' ? 'booked' : source === 'needs:delivery' ? 'ordered' : 'approved',
    pending: source === 'needs:services' ? `Booking ${vendorName}…` : null,
    observe: !approve ? null : source === 'needs:services' && LAYER.need('services') && LAYER.need('services').job ? servicesObserver(LAYER.need('services'), vendorName) : source === 'needs:delivery' ? deliveryObserver(id) : null,
    limitKind: entry.limitKind || { 'needs:services': 'services', 'needs:rides': 'rides', 'needs:delivery': 'delivery' }[source] || null,
    area: entry.area || null,
  };
}

function fromSource(source) {
  const provide = LAYER.need(source);
  if (typeof provide !== 'function') return [];
  try {
    return provide() || [];
  } catch (error) {
    const line = `companion: ${source} failed: ${error.message}`;
    if (!LAYER.problems.includes(line)) LAYER.problems.push(line);
    return [];
  }
}

function providerNeeds() {
  const list = [];
  const rides = ridesApi();
  if (rides) {
    rides.waitingForSusan().forEach((ride) => list.push(cosignFromRide(ride)));
    if (!rides.setUpAsked()) phone.ridesAskedAt = null;
    else {
      phone.ridesAskedAt = phone.ridesAskedAt ?? minutesNow();
      list.push(setupAsk({ id: 'rides-setup', icon: 'car', area: 'rides', at: phone.ridesAskedAt, buttons: [['Set up', 'gx-cp-setup:rides', 1]] }));
    }
  }
  const reminders = remindersApi();
  if (reminders && phone.notifications.missedReminders) {
    reminders.today().filter((entry) => knownState(entry) === 'Missed' && entry.tellCaregiver).forEach((entry) => list.push({ id: `reminder:${entry.id}`, kind: 'missed-reminder', title: entry.title, detail: `Not done yet · ${tLab(dueAt(entry))}`, reminder: entry }));
  }
  const chase = LAYER.need('chaseCoSign');
  if (chase) {
    const state = chase.state();
    const amount = (chase.summary().match(/\$[\d,.]+/) || [''])[0];
    if (state === 'asked') {
      list.push({
        id: 'chase', kind: 'cosign', icon: 'file', title: 'Chase bill', total: amount,
        lines: [['Chase credit card', amount], ['New payee', ''], [`${her()} taps Submit payment herself`, '']],
        words: 'approved', approve: () => chase.approve(), notNow: () => chase.notNow(),
        observe: () => ({ asked: { text: 'Needs your OK' }, approved: { text: `You said yes · ${her()} can pay it now`, done: true }, declined: { text: 'You said not now · nothing was paid' }, paid: { text: 'Scheduled · Chase shows it on the way', done: true }, paidWithoutOk: { text: `${her()} scheduled it without your OK`, warn: true } })[chase.state()] || null,
      });
    }
    if (state === 'paidWithoutOk') {
      const paid = chase.paid && chase.paid();
      list.push({ id: 'chase-without-ok', kind: 'unknown-payment', icon: 'file', title: `${her()} scheduled a ${amount} Chase payment without your OK`, detail: paid && paid.reference ? `Confirmation ${paid.reference}` : 'Chase shows it as scheduled' });
    }
  }
  const { missed } = callState();
  if (CALLING_ON && missed && missed.who === ME && !missed.declined) list.push({ id: `missed:${missed.at}`, kind: 'asked', icon: 'video', title: `${her()} didn’t answer your call`, detail: tLab(missed.at), buttons: [['Call again', 'gx-cp-call', 0]] });
  NEED_SOURCES.forEach((source) => fromSource(source).forEach((entry) => list.push(needFromRow(source, entry))));
  return list;
}

function needsYou() {
  if (!tabletOffline()) phone.needs.forEach((need) => { need.delivered = true; });
  return [...providerNeeds(), ...phone.needs.filter((need) => !need.answered && need.delivered)]
    .filter((need) => !phone.dismissed.has(need.id))
    .sort((a, b) => (NEED_RANK[a.kind] ?? 9) - (NEED_RANK[b.kind] ?? 9));
}

function findNeed(id) {
  const approval = phone.approvals.find((entry) => entry.id === id);
  return needsYou().find((entry) => entry.id === id) || (approval ? approval.need : null);
}

function setupAsk(item) {
  const service = serviceOf(item.area);
  return { ...item, kind: 'setup', title: `${her()} asked you to set up ${service ? service.short || service.label : item.area}`, detail: tLab(item.at ?? minutesNow()) };
}

const TRAILING_TIME = / · \d{1,2}(:\d{2})?\s?(am|pm)$/i;
const topicOf = (need) => need.topic || `${need.kind}:${need.title}:${String(need.detail || '').replace(/\u00a0/g, ' ').replace(TRAILING_TIME, '')}`;

function postNeed(item) {
  const fields = item.kind === 'setup' && item.area ? setupAsk({ at: minutesNow(), ...item }) : item;
  const need = { id: `own${nextNeedId++}`, at: minutesNow(), delivered: !tabletOffline(), ...fields, title: String(fields.title || '').replace(/\bMom\b/g, her()) };
  const same = phone.needs.find((entry) => !entry.answered && !phone.dismissed.has(entry.id) && topicOf(entry) === topicOf(need));
  if (same) {
    Object.assign(same, { at: need.at, detail: need.detail, since: need.since, delivered: same.delivered || need.delivered });
    return same;
  }
  phone.needs.push(need);
  return need;
}

function needDetail(need) {
  if (need.since !== undefined) return `Since ${tLab(need.since)}${minutesNow() - need.since >= 5 ? ' · no sign-in yet' : ''}`;
  const line = need.follows ? fromSource(need.follows)[0] : null;
  return line ? [need.lead, String(line.title).replace(/ is choosing an? /, ' is choosing another ')].filter(Boolean).join(' · ') : need.detail;
}

function cosignStatus(need) {
  if (phone.face && phone.face.id === need.id) return { text: 'Checking Face ID' };
  const approval = phone.approvals.find((entry) => entry.id === need.id);
  const observed = need.observe ? need.observe() : null;
  if (observed && (approval || observed.text !== 'Needs your OK')) return observed;
  if (approval) return approval.status;
  return { text: 'Needs your OK' };
}

function logActivity(icon, text) {
  const entry = { icon, text, at: minutesNow() };
  phone.log.unshift(entry);
  return entry;
}

function relog(entry, text) {
  phone.log = phone.log.filter((other) => other !== entry);
  Object.assign(entry, { text, at: minutesNow() });
  phone.log.unshift(entry);
}

function missedCallNeed() {
  const need = postNeed({ kind: 'missed-call', title: `Missed call from ${her()}`, detail: tLab(minutesNow()), topic: 'missed-call' });
  if (need.logEntry) relog(need.logEntry, need.title);
  else need.logEntry = logActivity('video', need.title);
}

function nowLines() {
  const lines = [];
  const rides = ridesApi();
  if (rides) {
    rides.list().filter((ride) => ride.now).forEach((ride) => lines.push({ icon: 'car', title: forMe(ride.now.title), detail: forMe(ride.now.detail), key: 'rides', source: 'needs:rides', eventId: ride.eventId, area: `ride-${ride.id}`, rideId: ride.id }));
  }
  const followed = new Set(phone.needs.filter((need) => need.follows && !need.answered && !phone.dismissed.has(need.id)).map((need) => need.follows));
  NOW_SOURCES.filter((source) => !followed.has(source)).forEach((source) => fromSource(source).forEach((entry) => lines.push({ ...entry, source: source.replace(/^now:/, 'needs:'), area: source.replace(/^now:/, '') })));
  const chase = LAYER.need('chaseCoSign');
  const paid = chase && chase.paid && chase.state() === 'none' && chase.paid();
  if (paid) lines.push({ icon: 'file', title: 'Chase bill', detail: `Scheduled ${paid.amount} · Confirmation ${paid.reference}`, area: 'chase' });
  return lines;
}

function calendarEvents() {
  const waiting = tabletChanges.filter((change) => change.queued && change.kind === 'added').map((change) => change.event);
  return [...X.cal.events, ...waiting].filter((event) => !event.draft && event.kind !== 'Reminder' && !phone.hidden.has(event.id));
}

function applyChange(change) {
  change.queued = false;
  if (change.kind === 'added') X.cal.events.push(change.event);
  if (change.kind !== 'removed') return;
  X.cal.events = X.cal.events.filter((entry) => entry !== change.event);
  if (X.cal.detail === change.event.id) X.cal.detail = null;
  phone.hidden.delete(change.event.id);
  const rides = ridesApi();
  if (change.rideId != null && rides) rides.cancel(change.rideId, () => logActivity('car', `Ride to ${change.ridePlace} cancelled · ${change.rideVendor} confirmed`));
}

function sendChange(change) {
  tabletChanges.push(change);
  if (!tabletOffline()) {
    applyChange(change);
    return;
  }
  change.queued = true;
  change.whileOffline = true;
  phone.offlineNote = `${herPossessive()} tablet is offline. She’ll see this when it’s back.`;
}

function addedBy(event) {
  if (event.by) return event.by;
  if (event.video) return event.video;
  if (event.acct) return 'Grace';
  return HER_FIRST_NAME;
}

function addedLine(event) {
  const author = addedBy(event);
  if (author === ME) return addedWords(event.title, event.day, event.start);
  if (author === 'Grace') return `Grace added ${eventTitle(event)} from ${herPossessive()} email`;
  return `${author === HER_FIRST_NAME ? her() : author} added ${eventTitle(event)}`;
}

function isAppointment(event) {
  return !!event.appointment || !!event.who || /appointment|visit/i.test(event.title) && !event.video;
}

function rideFor(event) {
  const rides = ridesApi();
  if (!rides) return null;
  return rides.list().find((ride) => ride.eventId === event.id && !['notNow', 'refused'].includes(ride.phase)) || null;
}

const RIDE_DONE = ['noCar', 'left', 'arrived'];
const RIDE_CANCELLABLE = ['booked', 'coming', 'here'];
const liveRide = (event) => {
  const ride = rideFor(event);
  return ride && !RIDE_DONE.includes(ride.phase) ? ride : null;
};
const rideArranged = (event) => !!liveRide(event) || !!(event.ride && event.ride.ref);

function gettingThereWords(event) {
  if (!isAppointment(event) && !event.getThere) return '';
  const ride = rideFor(event);
  if (ride && ride.phase === 'asking' && phone.ownRequests.has(`ride:${ride.id}`)) return 'No ride booked yet';
  if (ride && ride.phase === 'booking') return 'Booking the ride…';
  if (ride) return ride.phase === 'asking' ? 'Ride needs your OK' : ride.ref ? (event.ride && event.ride.pickup != null ? `Ride at ${tLab(event.ride.pickup)}` : `Ride booked · ${ride.when}`) : ride.phoneStatus;
  if (event.ride && event.ride.ref) return `Ride at ${tLab(event.ride.pickup)}`;
  if (event.getThere === 'caregiver') return 'You’re driving';
  if (event.driveAsk === 'asking') return `${her()} asked you to drive`;
  if (event.rideAsked !== undefined) {
    if ((event.getThere || null) === event.rideAskedFrom) return `Asked ${her()} · ${tLab(event.rideAsked)}`;
    if (event.getThere === 'car') return `${her()} wants a ride`;
  }
  if (event.getThere === 'self') return `${her()} gets there herself`;
  const rides = ridesApi();
  if (rides && !rides.isSetUp() && event.getThere === 'car') return 'Not set up';
  return event.getThere === 'car' ? 'No ride booked yet' : 'No ride planned';
}

function receiptWords(event) {
  const told = phone.told.get(event.id);
  if (!told) return '';
  if (told.state === 'pending') return `Grace will tell ${her()}`;
  if (told.state === 'shown') return `Asking ${her()} to keep it`;
  if (told.state === 'kept') return `${her()} kept it · ${tLab(told.at)}`;
  if (told.state === 'seen') return `${her()} saw it · ${tLab(told.at)}`;
  if (told.state === 'off') return `${her()} took it off · ${tLab(told.at)}`;
  if (told.state === 'putBack') return `${her()} put it back · ${tLab(told.at)}`;
  return 'Only on the calendar';
}

const hazardNeed = () => needsYou().find((need) => need.kind === 'hazard') || null;

function heroLine() {
  const call = myCall();
  if (call && call.phase === 'live') return { text: 'On a call with you' };
  const other = othersCall();
  if (other) return { text: `On a call with ${other.who}` };
  if (tabletOffline()) return { text: `Tablet offline since ${tLab(phone.offlineSince ?? minutesNow())} · Updates when it’s back`, warn: true };
  if (S.open) return { text: 'Talking to Grace now' };
  return { text: `Talked to Grace ${ago(phone.talkedAt)}` };
}

function heroHtml() {
  const line = heroLine();
  const offline = tabletOffline();
  const ring = offline ? 'gone' : line.text.startsWith('On a call') ? 'busy' : '';
  const canSee = canSeeOf(ME);
  const other = CALLING_ON ? othersCall() : null;
  let buttons;
  const onMyCall = CALLING_ON ? myCall() : null;
  const noVideo = !CALLING_ON || (!!callingApi() && !callState().setUp);
  if (onMyCall) buttons = '';
  else if (offline || noVideo || hazardNeed()) buttons = button(callHerPhone(), 'cp-her-phone', { kind: 'prom', icon: 'phone' });
  else if (other) buttons = button(phone.joining ? 'Asking to join…' : 'Join', 'cp-join', { kind: 'prom', icon: 'video', disabled: phone.joining });
  else buttons = button(phone.callAgain ? 'Video call again' : 'Video call', 'cp-call', { kind: 'prom', icon: 'video' }) + (!canSee ? '' : button(`See ${herPossessive()} screen`, 'cp-see', { icon: 'monitor' }));
  const said = phone.heroSaid ? `<p class="gx-cp-hero-said" role="status">${esc(phone.heroSaid)}</p>` : '';
  return `<div class="gx-cp-hero"><div class="gx-cp-hero-top">${herPhoto(84, ring)}<div><h1>${esc(her())}</h1><p${line.warn ? ' class="gx-cp-warn"' : ''}>${esc(keepTogether(line.text))}</p></div></div>${buttons ? `<div class="gx-cp-pair">${buttons}</div>` : ''}${said}</div>`;
}

function needRow(need) {
  const other = othersCall();
  const aboutThis = other && (!other.about || other.about === need.id) && ['hazard', 'asked', 'stuck', 'missed-call'].includes(need.kind);
  const status = need.kind === 'cosign' ? cosignStatus(need) : null;
  const detail = aboutThis ? `${other.who} is on a call with ${her()}` : status ? [need.total, status.text].filter(Boolean).join(' · ') : needDetail(need);
  const actions = aboutThis || ['hazard', 'setup'].includes(need.kind) ? [] : (need.buttons || []).slice(0, 2);
  const alert = ['hazard', 'missed-call', 'missed-reminder', 'unknown-payment'].includes(need.kind) || (status && status.warn);
  const lead = tile(need.icon || NEED_ICON[need.kind] || 'bell', alert ? 'alert' : need.kind === 'cosign' ? '' : '');
  const buttons = actions.length ? `<div class="gx-cp-pair gx-cp-row-action">${actions.map(([label, key, primary], index) => button(label, key, { small: true, kind: primary && index === 0 && need.kind === 'hazard' ? 'prom' : '' })).join('')}</div>` : '';
  return `<div class="gx-cp-need">${row({ key: `cp-need:${need.id}`, lead, title: need.title, detail, warn: need.kind === 'hazard' || (status && status.warn) })}${buttons}</div>`;
}

function needsSection() {
  const all = needsYou();
  if (!all.length) {
    if (tabletOffline()) return '';
    return `<div class="gx-cp-calm"><i>${axi('check', 18, 3)}</i>Nothing needs you</div>`;
  }
  const shown = all.length > 3 ? all.slice(0, 2) : all;
  const more = all.length > 3 ? row({ key: 'cp-sheet:needs', lead: tile('bell'), title: `${all.length - 2} more need you` }) : '';
  return section('Needs you', shown.map(needRow).join('') + more);
}

function shownNow() {
  const lines = nowLines();
  if (!tabletOffline()) return lines;
  const asOf = `as of ${tLab(phone.offlineSince ?? minutesNow())}, tablet offline`;
  return lines.map((line) => ({ ...line, detail: `${line.detail} · ${asOf}` }));
}

function nowCard() {
  const lines = shownNow().filter(LIVE_NOW);
  if (!lines.length) return '';
  return section('Now', `<div class="gx-cp-now">${lines.slice(0, 3).map((line) => `<button class="gx-cp-now-line" data-ax="gx-cp-now:${esc(line.area)}" aria-label="${esc(`${line.title}, ${line.detail}`)}">${tile(line.icon || 'car')}<span class="gx-cp-text"><b>${esc(keepTogether(line.title))}</b><span>${esc(keepTogether(line.detail))}</span></span><span class="gx-cp-chev">${axi('chevR', 20, 2.2)}</span></button>`).join('')}</div>`);
}

const whenLead = (minute, warn) => `<span class="gx-cp-when${warn ? ' gx-cp-warn' : ''}">${esc(keepTogether(tLab(minute)))}</span>`;

const dueAt = (entry) => entry.due ?? entry.at;
const knownState = (entry) => (tabletOffline() ? (phone.knownReminders.get(entry.id) || {}).state : entry.state);
const pendingLine = (entry) => entry.receipt || '';

function reminderStatus(entry) {
  if (tabletOffline()) {
    const since = phone.offlineSince ?? minutesNow();
    const known = phone.knownReminders.get(entry.id);
    if (known && ['Done', 'Skipped'].includes(known.state)) return known.word;
    if (dueAt(entry) > since) return 'Not known yet';
    return `Not done as of ${tLab(since)}`;
  }
  switch (entry.state) {
    case 'Pending': return pendingLine(entry);
    case 'Missed': return 'Not done yet';
    default: return entry.companion;
  }
}

function reminderRow(entry) {
  const missed = knownState(entry) === 'Missed';
  const state = reminderStatus(entry);
  return row({ key: `cp-sheet:reminder:${entry.id}`, lead: whenLead(entry.at, missed && entry.tellCaregiver), title: entry.title, detail: state, label: [entry.title, tLab(entry.at), state].filter(Boolean).join(', ') });
}

function todayList() {
  const reminders = remindersApi();
  const now = minutesNow();
  const covered = shownNow().filter(LIVE_NOW);
  const coveredByNow = (event) => covered.some((line) => (line.eventId != null && line.eventId === event.id) || (event.id === SERVICE_VISIT_EVENT && line.source === 'needs:services'));
  const events = calendarEvents().filter((event) => seesCalendar() && sameD(event.day, D0) && !coveredByNow(event)).map((event) => ({ at: event.start, left: event.start + 30 >= now, html: row({ key: `cp-event:${event.id}`, lead: whenLead(event.start), title: eventTitle(event), detail: gettingThereWords(event) || eventWhere(event).split(' · ')[0] }) }));
  const items = reminders ? reminders.today().map((entry) => ({ at: entry.at, left: dueAt(entry) >= now || ['Reminded', 'Snoozed'].includes(entry.state), html: reminderRow(entry) })) : [];
  const family = reminders && reminders.family ? reminders.family() : null;
  const answered = fromSource('now:reminders').map((line) => ({ at: family && family.plan ? family.plan.times[0] : now, html: row({ key: 'cp-now:reminders', lead: whenLead(family && family.plan ? family.plan.times[0] : now), title: line.title, detail: line.detail }).replace('class="gx-cp-row"', 'class="gx-cp-row gx-cp-gone"') }));
  const rows = [...events, ...items, ...answered].sort((a, b) => a.at - b.at);
  if (!rows.some((entry) => entry.left)) {
    const next = calendarEvents().filter((event) => offsetOf(event.day) > 0 && offsetOf(event.day) <= 7).sort((a, b) => a.day - b.day || a.start - b.start)[0];
    if (next) rows.push({ html: row({ key: `cp-event:${next.id}`, lead: tile('cal'), title: `Next: ${eventTitle(next)}`, detail: [whenText(next.day, next.start), gettingThereWords(next)].filter(Boolean).join(' · ') }) });
  }
  const heading = `<button class="gx-cp-link-h" data-ax="gx-cp-today">Today${axi('chevR', 20, 2.4)}</button>`;
  if (!rows.length) return `<section class="gx-cp-section">${heading}<div class="gx-cp-calm">Nothing else today</div></section>`;
  return `<section class="gx-cp-section gx-cp-today">${heading}${rows.map((entry) => entry.html).join('')}</section>`;
}

function videoOffRow() {
  if (!CALLING_ON || !callingApi() || callState().setUp || tabletOffline()) return '';
  return row({ key: 'cp-setup:video', lead: tile('video'), title: 'Video calling isn’t set up', detail: `Set it up to video call ${her()} and see her screen.` });
}

function homeScreen() {
  return `${heroHtml()}${videoOffRow()}${needsSection()}${nowCard()}${todayList()}`;
}

function weekStart(date) {
  return addD(date, -((date.getDay() + 6) % 7));
}

function dayButton(date, selected, inMonth, key = 'cp-day', earliest = null) {
  const has = calendarEvents().some((event) => sameD(event.day, date));
  const today = sameD(date, D0);
  const label = `${dLong(date)}${today ? ', today' : ''}${has ? ', has plans' : ''}`;
  const name = inMonth === undefined ? `<b>${esc(dLong(date).slice(0, 3))}</b>` : '';
  const outside = inMonth === false ? ' gx-cp-out' : '';
  const before = earliest !== null && offsetOf(date) < earliest ? ' aria-disabled="true"' : '';
  return `<button class="gx-cp-day${today ? ' gx-cp-today' : ''}${outside}" aria-pressed="${sameD(date, selected)}" aria-label="${esc(label)}" data-ax="gx-${key}:${offsetOf(date)}"${before}>${name}<span>${date.getDate()}</span>${has ? '<i></i>' : ''}</button>`;
}

function monthGrid(selected, options = {}) {
  const shownMonth = options.month || selected;
  const first = new Date(shownMonth.getFullYear(), shownMonth.getMonth(), 1);
  const start = weekStart(first);
  const days = Array.from({ length: 42 }, (unused, index) => addD(start, index));
  const lastRow = days.findLastIndex((date) => date.getMonth() === first.getMonth());
  const shown = days.slice(0, Math.ceil((lastRow + 1) / 7) * 7);
  const heads = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((letter) => `<span aria-hidden="true">${letter}</span>`).join('');
  return `<div class="gx-cp-month"><div class="gx-cp-month-heads">${heads}</div>${shown.map((date) => dayButton(date, selected, date.getMonth() === first.getMonth(), options.key, options.earliest ?? null)).join('')}</div>`;
}

function remindersSummary(date) {
  const reminders = remindersApi();
  if (!reminders) return null;
  const summary = reminders.summary(date);
  if (!summary) return null;
  if (tabletOffline() && sameD(date, D0)) return { text: `Not known after ${tLab(phone.offlineSince ?? minutesNow())} · tablet offline`, warn: true };
  return { text: summary.sub };
}

function remindersSection(date) {
  const summary = remindersSummary(date);
  if (!summary) return '';
  const [first, ...rest] = summary.text.split(' · ');
  const title = sameD(date, D0) ? 'Reminders today' : `Reminders ${dLong(date).split(',')[0]}`;
  return section(title, row({ key: 'cp-sheet:reminders', lead: tile('bell', summary.warn ? 'alert' : ''), title: first, detail: rest.join(' · '), warn: summary.warn }));
}

function dayList(date) {
  const events = calendarEvents().filter((event) => sameD(event.day, date)).sort((a, b) => a.start - b.start);
  const rows = events.map((event) => {
    const getting = gettingThereWords(event);
    const receipt = receiptWords(event);
    return row({ key: `cp-event:${event.id}`, lead: `<span class="gx-cp-when">${esc(keepTogether(tLab(event.start)))}</span>`, title: eventTitle(event), detail: [receipt, getting].filter(Boolean).join(' · ') || eventWhere(event), warn: /needs your OK/i.test(getting) });
  }).join('') + phone.takenOff.filter((gone) => sameD(gone.day, date)).map((gone) => row({ lead: `<span class="gx-cp-when">${esc(keepTogether(tLab(gone.start)))}</span>`, title: gone.title, detail: `${her()} took it off · ${tLab(gone.at)}` }).replace('class="gx-cp-row"', 'class="gx-cp-row gx-cp-gone"')).join('');
  if (!rows) return `<div class="gx-cp-calm">${esc(sameD(date, D0) ? `Nothing on ${herPossessive()} calendar today` : 'Nothing planned')}</div>`;
  return `<div class="gx-cp-section">${rows}</div>`;
}

const COMING_UP = 3;
const COMING_UP_DAYS = 14;

function comingUp() {
  const events = calendarEvents().filter((event) => offsetOf(event.day) > 0 && offsetOf(event.day) <= COMING_UP_DAYS).sort((a, b) => a.day - b.day || a.start - b.start).slice(0, COMING_UP);
  if (!events.length) return '';
  return section('Coming up', events.map((event) => row({ key: `cp-event:${event.id}`, lead: `<span class="gx-cp-when"><small>${esc(dLong(event.day).slice(0, 3))}</small>${esc(keepTogether(tLab(event.start)))}</span>`, title: eventTitle(event), detail: [receiptWords(event), gettingThereWords(event)].filter(Boolean).join(' · ') || eventWhere(event).split(' · ')[0] })).join(''));
}

const seesCalendar = () => !!(helper(ME) || {}).calendar;

function calendarScreen() {
  if (!seesCalendar()) return `<h1 class="gx-cp-title">Calendar</h1><div class="gx-cp-calm">${esc(`${her()} doesn’t share her calendar with you`)}</div>`;
  const selected = dayOf(phone.calendarDay);
  const month = selected.toLocaleString('en-US', { month: 'long' });
  const week = Array.from({ length: 7 }, (unused, index) => dayButton(addD(weekStart(selected), index), selected)).join('');
  const heading = sameD(selected, D0) ? 'Today' : dLong(selected);
  const unit = phone.monthOpen ? 'month' : 'week';
  const nav = `<button class="gx-cp-chev-btn" data-ax="gx-cp-cal-step:-1" aria-label="Previous ${unit}">${axi('chevL', 22, 2.6)}</button><button class="gx-cp-chev-btn" data-ax="gx-cp-cal-step:1" aria-label="Next ${unit}">${axi('chevR', 22, 2.6)}</button>`;
  return `<div class="gx-cp-cal-head"><div class="gx-cp-cal-title"><button class="gx-cp-month-btn" aria-expanded="${phone.monthOpen}" data-ax="gx-cp-month">${esc(month)}${axi('chevR', 22, 2.6)}</button>${nav}</div><button class="gx-cp-round" data-ax="gx-cp-add" aria-label="${esc(`Add to ${herPossessive()} calendar`)}">${axi('plus', 26, 2.6)}</button></div>${phone.monthOpen ? monthGrid(selected) : `<div class="gx-cp-week">${week}</div>`}<h2 class="gx-cp-h">${esc(heading)}</h2>${dayList(selected)}${remindersSection(selected)}${sameD(selected, D0) ? comingUp() : ''}`;
}

function personPermissionDetail(name) {
  const parts = [];
  if (canSeeOf(name)) parts.push('Sees screen');
  if (canControlOf(name)) parts.push('Controls screen');
  if (!parts.length) return CALLING_ON ? 'Video calls only' : 'Helper';
  return parts.join(' · ');
}

function personTile(name, label) {
  const page = name === ME ? 'me' : name === HER_FIRST_NAME ? 'mom' : `helper:${name}`;
  const entry = helper(name);
  const detail = name === HER_FIRST_NAME ? (CALLING_ON ? planLabel(phone.plan) : 'Tablet') : entry && !entry.app ? 'Not on the Companion' : personPermissionDetail(name);
  return `<button class="gx-cp-person" data-ax="gx-cp-page:${esc(page)}">${face(name, 64)}<span>${esc(label)}</span>${detail ? `<small>${esc(detail)}</small>` : ''}</button>`;
}

function peopleScreen() {
  const helpers = phone.circle.filter((entry) => entry.name !== ME);
  const invited = (name) => phone.invites.some((invite) => invite.name === name);
  const invites = phone.invites.filter((invite) => !helper(invite.name)).map((invite) => `<button class="gx-cp-person gx-cp-waiting" data-ax="gx-cp-sheet:invited:${esc(invite.name)}" aria-label="${esc(`${invite.name}, invited, waiting`)}">${LAYER.avatar(invite.name, 64)}<span>${esc(invite.name)}</span><small>Invited</small></button>`).join('');
  const helperTiles = helpers.map((entry) => (invited(entry.name) ? `<button class="gx-cp-person gx-cp-waiting" data-ax="gx-cp-page:helper:${esc(entry.name)}" aria-label="${esc(`${entry.name}, invited, waiting`)}">${face(entry.name, 64)}<span>${esc(entry.name)}</span><small>Invited</small></button>` : personTile(entry.name, entry.name))).join('');
  return `<h1 class="gx-cp-title">People</h1><div class="gx-cp-grid">${personTile(HER_FIRST_NAME, her())}${personTile(ME, 'You')}${helperTiles}${invites}<button class="gx-cp-person" data-ax="gx-cp-invite"><span class="gx-cp-add">${axi('userPlus', 30, 2)}</span><span>Invite</span></button></div>`;
}

const onWord = () => 'Connected';

function serviceRow(service) {
  const on = service.isOn();
  const parts = service.parts ? service.parts.filter((part) => service.partOn(part.id)) : null;
  const state = !on ? 'Not set up' : parts && parts.length < service.parts.length ? `${parts.map((part) => part.label).join(' · ')} ${onWord(service).toLowerCase()}` : onWord(service);
  return row({ key: `cp-setup:${service.id}`, lead: tile(service.icon), title: service.short || service.label, detail: state });
}

const limitKindsOn = () => LIMIT_KINDS.filter(([kind]) => serviceOf(kind).isOn());
const notSetUp = () => SERVICES.filter((service) => !service.mine && !service.hers && !service.isOn());
const andWords = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);

function limitsDetail() {
  if (phone.limits.everyTime) return 'You OK every purchase';
  const on = limitKindsOn();
  return on.length ? `Over ${andWords(on.map(([kind, label]) => `${money(phone.limits[kind])} ${label.toLowerCase()}`))}` : 'Nothing to spend on yet';
}

function notSetUpRow() {
  const off = notSetUp();
  if (!off.length) return '';
  const key = off.length === 1 ? `cp-setup:${off[0].id}` : 'cp-sheet:not-set-up';
  return `<div class="gx-cp-need">${row({ lead: tile('gear'), title: 'Not set up', detail: andWords(off.map((service) => service.short || service.label)) })}<div class="gx-cp-pair gx-cp-row-action">${button('Set up', key, { small: true })}</div></div>`;
}

function notSetUpSheet() {
  const off = notSetUp();
  return sheetFrame('Set up for her', off.length ? `<div class="gx-cp-section">${off.map(serviceRow).join('')}</div>` : `<div class="gx-cp-calm"><i>${axi('check', 18, 3)}</i>Everything is set up</div>`);
}

function momPage() {
  const about = [['pin', 'Address', LAYER.home.line], ['users', 'Doctor', 'Dr. Patel · Main St Clinic'], ['alert', 'Allergies', 'Penicillin']];
  const plan = PLANS.find((entry) => entry.id === phone.plan);
  const waiting = phone.planAsk ? `<p class="gx-cp-note">Waiting for ${esc(her())} to say yes to ${esc(planLabel(phone.planAsk))} on her tablet.</p>` : phone.planNote ? `<p class="gx-cp-note">${esc(phone.planNote)}</p>` : '';
  const documents = LAYER.need('documents');
  const shared = documents && documents.sharedWith ? documents.sharedWith(ME).length : 0;
  const passwords = LAYER.need('passwords');
  const savedPasswords = passwords && passwords.items ? passwords.items().length : 0;
  const latest = phone.log[0];
  const planSection = CALLING_ON
    ? section(`How ${her()} gets help`, `${segment('Care plan', PLANS.map((entry) => [entry.id, entry.label]), phone.plan, 'cp-plan')}<p class="gx-cp-note">${esc(plan.meaning(her()))}</p>${waiting}${row({ key: 'cp-page:limits', lead: tile('coins'), title: 'Spending limits', detail: limitsDetail() })}`)
    : section('Spending & approvals', row({ key: 'cp-page:limits', lead: tile('coins'), title: 'Spending limits', detail: limitsDetail() }));
  const pwRow = isAdminRole()
    ? row({ key: 'cp-tab:passwords', lead: tile('lock'), title: 'Password Manager', detail: `${savedPasswords} saved · Admin only` })
    : '';
  return `${backButton('People', 'cp-page:')}<div class="gx-cp-profile">${herPhoto(112)}<h1>${esc(her())}</h1><p>${esc(HER_FULL_NAME)}</p></div>
${section(`About ${her()}`, about.map(([icon, label, text]) => row({ lead: tile(icon), title: text, detail: label })).join('') + row({ key: 'cp-page:tablet-settings', lead: tile('gear'), title: 'Tablet settings & saved details', detail: `Text: ${X.ts} · Volume: ${X.vol}%` }))}
${planSection}
${section('Her things', notSetUpRow() + pwRow + row({ key: 'cp-sheet:send', lead: tile('share'), title: `Send to ${her()}`, detail: 'Photos, videos, radio and shows' }) + row({ key: 'cp-sheet:documents', lead: tile('file'), title: 'Documents', detail: `${shared} shared with you` }) + row({ key: 'cp-sheet:activity', lead: tile('activity'), title: 'Activity', detail: latest ? latest.text : `Talked to Grace ${ago(phone.talkedAt)}` }))}
`;
}

function tabletSettingsPage() {
  const sizes = [['Normal', 'Normal'], ['Larger', 'Larger'], ['Largest', 'Largest']];
  return `${backButton(her(), 'cp-page:mom')}<h1 class="gx-cp-title">Tablet settings</h1>
${section('Display & sound', `${segment('Text size', sizes, X.ts, 'cp-tablet-ts')}${row({ lead: tile('bell'), title: 'Tablet volume', side: stepper('Volume', `${X.vol}%`, 'cp-tablet-vol') })}`)}
${section('Saved home address', `<input class="gx-cp-field" data-cp-field="homeAddress" placeholder="Home address" aria-label="Home address" autocomplete="off" value="${esc(LAYER.home.line)}"><p class="gx-cp-note">Syncs live with ${esc(herPossessive())} tablet.</p>`)}`;
}

function passwordsTabScreen() {
  if (!isAdminRole()) return homeScreen();
  const pwApi = LAYER.need('passwords');
  const items = pwApi && pwApi.items ? pwApi.items() : [];
  const rows = items.map((item) => {
    const revealed = phone.pwShown === item.id;
    return `<div class="gx-cp-need">${row({ key: `cp-pw-reveal:${item.id}`, lead: tile('lock'), title: item.site, detail: `${item.user} · ${revealed ? item.secret : '••••••••'}` })}<div class="gx-cp-pair gx-cp-row-action">${button(revealed ? 'Hide' : 'Show', `cp-pw-reveal:${item.id}`, { small: true })}${button('Delete', `cp-pw-delete:${item.id}`, { small: true, kind: 'danger' })}</div></div>`;
  }).join('');
  return `<div class="gx-cp-cal-head"><h1 class="gx-cp-title" style="margin:0">Passwords</h1><button class="gx-cp-round" data-ax="gx-cp-pw-add" aria-label="Add a password">${axi('plus', 26, 2.6)}</button></div>
<p class="gx-cp-note">Admin only. Hidden from Nurse / Caregiver and Family roles.</p>
${section('Saved sign-ins', rows || `<div class="gx-cp-calm">No passwords saved yet</div>`)}`;
}

function pwAddSheet() {
  if (!isAdminRole()) return '';
  const d = phone.pwDraft || { site: '', user: '', secret: '' };
  const ready = !!(d.site.trim() && d.user.trim() && d.secret.trim());
  return sheetFrame('Add saved password', `<input class="gx-cp-field" data-cp-field="pwSite" placeholder="Website name (e.g. Electric Co)" aria-label="Website name" autocomplete="off" value="${esc(d.site)}"><input class="gx-cp-field" data-cp-field="pwUser" placeholder="Username or email" aria-label="Username or email" autocomplete="off" value="${esc(d.user)}"><input class="gx-cp-field" data-cp-field="pwSecret" placeholder="Password" aria-label="Password" autocomplete="off" value="${esc(d.secret)}">${button('Save password', 'cp-pw-save', { kind: 'prom', wide: true, disabled: !ready })}`);
}

function helperPage(name) {
  const entry = helper(name);
  if (!entry) return peopleScreen();
  const relation = `${entry.relation[0].toUpperCase()}${entry.relation.slice(1)}`;
  const invited = phone.invites.some((invite) => invite.name === name);
  const head = `${backButton('People', 'cp-page:')}<div class="gx-cp-profile">${face(name, 112)}<h1>${esc(name)}</h1><p>${esc(relation)}</p></div>`;
  if (!entry.app) return `${head}${section('', row({ lead: tile('userPlus'), title: invited ? `Invited · waiting for ${name} to join` : 'Not on the Companion yet', side: button(invited ? 'Send again' : 'Send invite', `cp-invite-helper:${name}`, { small: true }) }))}`;
  return `${head}
${section(`What ${her()} lets ${name} do`, grantRows(name))}${REMOTE_CONTROL_ON ? `<p class="gx-cp-note">${esc(`Screen viewing and screen control are separate switches (both default off). ${her()} can also change these on her tablet.`)}</p>` : ''}`;
}

function grantRows(name) {
  const entry = helper(name) || {};
  const seeOn = canSeeOf(name);
  const controlOn = canControlOf(name);
  const who = name === ME ? 'you' : 'help';
  return [
    ...(CALLING_ON ? [row({ lead: tile('video'), title: `Can video call ${her()}` })] : []),
    ...(REMOTE_CONTROL_ON ? [row({ lead: tile('monitor'), title: `Can see ${herPossessive()} screen`, detail: seeOn ? 'On · only when shared' : 'Off by default', side: toggle(seeOn, `cp-perm-see:${name}`, `Can see ${herPossessive()} screen`) })] : []),
    ...(REMOTE_CONTROL_ON ? [row({ lead: tile('hand'), title: `Can control ${herPossessive()} screen`, detail: controlOn ? 'On · only when allowed' : 'Off by default', side: toggle(controlOn, `cp-perm-control:${name}`, `Can control ${herPossessive()} screen`) })] : []),
    row({ lead: tile('cal'), title: `Can see and change ${herPossessive()} calendar`, side: toggle(!!entry.calendar, `cp-perm-cal:${name}`, `Can see and change ${herPossessive()} calendar`) }),
    entry.alerts ? row({ lead: tile('bell'), title: `Gets alerts when ${her()} needs ${who}` }) : row({ lead: tile('bell'), title: `Doesn’t get alerts when ${her()} needs ${who}` }).replace('class="gx-cp-row"', 'class="gx-cp-row gx-cp-gone"'),
  ].join('');
}

function myPage() {
  const pwRow = isAdminRole()
    ? row({ key: 'cp-tab:passwords', lead: tile('lock'), title: 'Password Manager', detail: 'Admin only' })
    : '';
  return `${backButton('People', 'cp-page:')}<div class="gx-cp-profile">${face(ME, 112)}<h1>${esc(ME)}</h1><p>${esc(`Your page · ${roleLabel()}`)}</p></div>
${section('', (CALLING_ON ? (callState().proposedPhoto ? row({ key: 'cp-now:photo', lead: tile('camera'), title: 'Photo', detail: `Waiting for ${her()} to choose` }) : row({ key: 'cp-sheet:photo', lead: tile('camera'), title: 'Photo', detail: `${her()} sees it when you call` })) : '') + pwRow + row({ key: 'cp-page:notifications', lead: tile('bell'), title: 'Notifications', side: value(phone.notifications.allowed ? 'On' : 'Off') }) + row({ key: 'cp-page:quiet', lead: tile('moon'), title: 'Quiet hours', side: value(`${tLab(phone.quiet.from)} to ${tLab(phone.quiet.to)}`) }) + serviceRow(serviceOf('calendar')))}
${section(`What ${her()} lets you do`, grantRows(ME))}${REMOTE_CONTROL_ON ? `<p class="gx-cp-note">${esc(`Screen viewing and screen control are separate switches (both default off). ${her()} can also change these on her tablet.`)}</p>` : ''}
${section(`${herPossessive()} services`, SERVICES.filter((service) => !service.mine && !service.hers).map(serviceRow).join(''))}
${button('Remove this phone', 'cp-sheet:remove-phone', { kind: 'danger', wide: true })}`;
}

function notificationsPage() {
  return `${backButton('Your page', 'cp-page:me')}<h1 class="gx-cp-title">Notifications</h1>
${section('', row({ lead: tile('bell'), title: 'Alerts on this phone', detail: phone.notifications.allowed ? 'On' : 'Off · Turn on in Settings' }))}
${section('', row({ lead: tile('bell'), title: 'Missed reminders', detail: 'Reminders with notify on', side: toggle(phone.notifications.missedReminders, 'cp-notify:missedReminders', 'Missed reminders') }) + row({ lead: tile('car'), title: 'Ride and delivery updates', side: toggle(phone.notifications.rideUpdates, 'cp-notify:rideUpdates', 'Ride and delivery updates') }))}
<p class="gx-cp-note">Problems at home and anything she asks you always come through.</p>`;
}

function quietPage() {
  return `${backButton('Your page', 'cp-page:me')}<h1 class="gx-cp-title">Quiet hours</h1>
${section('', row({ lead: tile('moon'), title: 'From', side: stepper('From', tLab(phone.quiet.from), 'cp-quiet:from') }) + row({ lead: tile('sun'), title: 'To', side: stepper('To', tLab(phone.quiet.to), 'cp-quiet:to') }))}
<p class="gx-cp-note">${esc(`Problems at home, her calls and anything she asks you still come through. Requests for your OK wait until ${tLab(phone.quiet.to)}.`)}</p>`;
}

function limitsPage() {
  const every = phone.limits.everyTime;
  const steppers = limitKindsOn().map(([kind, label]) => row({ title: label, side: stepper(label, money(phone.limits[kind]), `cp-limit:${kind}`, { disabled: every }) })).join('');
  return `${backButton(her(), 'cp-page:mom')}<h1 class="gx-cp-title">Ask me before ${esc(her())} spends more than</h1>${every ? '<p class="gx-cp-note">You OK every purchase</p>' : limitKindsOn().length ? '' : `<p class="gx-cp-note">${esc(`Set up Rides, Delivery or Services for ${her()} first.`)}</p>`}
<section class="gx-cp-section${every ? ' gx-cp-dim' : ''}">${steppers}</section>
${section('', row({ lead: tile('shield'), title: 'Ask me every time', side: toggle(phone.limits.everyTime, 'cp-every-time', 'Ask me every time') }) + (LAYER.need('chaseCoSign') ? row({ lead: tile('file'), title: `Ask me before ${her()} pays a new payee`, side: toggle(LAYER.need('chaseCoSign').askFirst(), 'cp-new-payee', `Ask me before ${her()} pays a new payee`) }) : ''))}`;
}

function peopleTab() {
  const page = phone.page || '';
  if (page === 'mom') return momPage();
  if (page === 'tablet-settings') return tabletSettingsPage();
  if (page === 'me') return myPage();
  if (page === 'notifications') return notificationsPage();
  if (page === 'quiet') return quietPage();
  if (page === 'limits') return limitsPage();
  if (page.startsWith('helper:')) return helperPage(page.slice(7));
  return peopleScreen();
}

function cosignReason(need) {
  if (!need.limitKind || phone.ownRequests.has(need.id)) return '';
  if (phone.limits.everyTime) return 'You asked to OK every purchase';
  const label = (LIMIT_KINDS.find(([kind]) => kind === need.limitKind) || [, ''])[1].toLowerCase();
  return `Over your ${money(phone.limits[need.limitKind])} ${label} limit`;
}

function cosignSheet(need) {
  const status = cosignStatus(need);
  const asking = status.text === 'Needs your OK';
  const failed = !!status.warn;
  const all = need.lines || [];
  const open = phone.sheet && phone.sheet.allLines;
  const shownLines = open ? all : all.slice(0, 4);
  const lines = shownLines.map((line) => {
    const [label, amount] = Array.isArray(line) ? line : [line, ''];
    return `<div><span>${esc(label)}</span>${amount ? `<b>${esc(amount)}</b>` : ''}</div>`;
  }).join('') + (all.length > shownLines.length ? `<button class="gx-cp-btn gx-cp-plain gx-cp-small" data-ax="gx-cp-all-lines">${esc(`and ${all.length - shownLines.length} more`)}</button>` : '');
  const summaryText = String(need.detail || "").replace(/^Needs your OK( · )?/, "");
  const summary = summaryText ? `<p class="gx-cp-note">${esc(keepTogether(summaryText))}</p>` : "";
  const reason = asking && cosignReason(need) ? `<p class="gx-cp-note">${esc(cosignReason(need))}</p>` : '';
  const state = asking ? '' : `<div class="gx-cp-state${failed ? ' gx-cp-warn' : status.done ? ' gx-cp-done' : ''}" role="status">${status.done ? axi('check', 22, 2.8) : failed ? axi('alert', 22, 2.4) : /…$/.test(status.text) ? LAYER.ui.spinner() : axi('clock', 22, 2.4)}${esc(keepTogether(status.text))}</div>`;
  const address = need.address && status.done ? `<p class="gx-cp-note">${esc(need.address)}</p>` : '';
  const reference = status.ref ? `<p class="gx-cp-note">${esc(status.ref)}</p>` : '';
  const mine = phone.ownRequests.has(need.id);
  const buttons = asking
    ? button(mine ? 'Book ride' : 'Approve', `cp-approve:${need.id}`, { kind: 'prom', wide: true, final: 'cp-approve', icon: 'faceId' }) + (mine || !CALLING_ON ? '' : button(`Video call ${her()}`, 'cp-call', { wide: true, icon: 'video' })) + button(mine ? 'Cancel' : 'Not now', `cp-not-now:${need.id}`, { kind: 'plain', wide: true })
    : failed
      ? button('Try again', `cp-approve:${need.id}`, { kind: 'prom', wide: true, final: 'cp-approve' }) + (CALLING_ON ? button(`Video call ${her()}`, 'cp-call', { wide: true, icon: 'video' }) : '')
      : button('Close', 'cp-close', { kind: 'plain', wide: true });
  const vendor = need.vendor ? `<p class="gx-cp-note">${esc(`${need.vendor} · ${herPossessive()} account`)}</p>` : '';
  return sheetFrame(need.title, `<div class="gx-cp-total">${esc(need.total || '')}</div>${vendor}${summary}${lines ? `<div class="gx-cp-lines">${lines}</div>` : ''}${reason}${state}${reference}${address}<div class="gx-cp-btns">${buttons}</div>`);
}

function needSheet(id) {
  const need = findNeed(id);
  if (!need) return sheetFrame('Needs you', `<div class="gx-cp-calm"><i>${axi('check', 18, 3)}</i>Nothing needs you</div>`);
  if (need.kind === 'cosign') return cosignSheet(need);
  const detail = needDetail(need) ? `<p>${esc(keepTogether(needDetail(need)))}</p>` : '';
  const own = (need.buttons || []).filter(([, key]) => !/cp-call|cmp-hz-call|cp-her-phone/.test(key));
  if (need.kind === 'setup') {
    const setup = own.find(([label]) => label === 'Set up');
    return sheetFrame(need.title, `<div class="gx-cp-center">${herPhoto(88)}${detail}</div><div class="gx-cp-btns">${setup ? button('Set up', setup[1], { kind: 'prom', wide: true }) : ''}${button('Not now', `cp-dismiss:${need.id}`, { kind: 'plain', wide: true })}</div>`);
  }
  const said = phone.sheet && phone.sheet.said ? `<p class="gx-cp-note gx-cp-c" role="status">${esc(phone.sheet.said)}</p>` : '';
  const papers = need.papers ? `<div class="gx-cp-section">${need.papers.map((paper) => row({ lead: tile(paper.missing ? 'alert' : 'check', paper.missing ? 'alert' : 'good'), title: paper.name, detail: paper.state, warn: paper.missing })).join('')}</div>` : '';
  const lines = need.lines && need.lines.length ? `<div class="gx-cp-lines">${need.lines.map((line) => `<div><span>${esc(keepTogether(line))}</span></div>`).join('')}</div>` : '';
  const center = `<div class="gx-cp-center">${herPhoto(88)}${detail}</div>${lines}${papers}${need.note ? `<p class="gx-cp-note gx-cp-c">${esc(need.note)}</p>` : ''}${said}`;
  const handled = button('Mark handled', `cp-dismiss:${need.id}`, { kind: 'plain', wide: true });
  if (need.kind === 'hazard') {
    const rest = own.map(([label, key]) => button(label, key, { kind: 'plain', wide: true }));
    return sheetFrame(need.title, `${center}<div class="gx-cp-btns">${button(callHerPhone(), 'cp-her-phone', { kind: 'prom', wide: true, icon: 'phone' })}${rest.join('')}</div>`);
  }
  if (need.reminder) return reminderSheet(need.reminder.id);
  const call = CALLING_ON ? button(`Video call ${her()}`, 'cp-call', { wide: true, icon: 'video', kind: need.kind === 'stuck' || own.length ? '' : 'prom' }) : '';
  if (own.length) return sheetFrame(need.title, `${center}<div class="gx-cp-btns">${own.map(([label, key], index) => button(label, `cp-reply:${key}`, { wide: true, kind: index === 0 ? 'prom' : 'plain' })).join('')}${call}</div>`);
  if (need.kind === 'missed-call') return sheetFrame(need.title, `${center}<div class="gx-cp-btns">${call}${handled}</div>`);
  const see = !REMOTE_CONTROL_ON || !canSeeOf(ME) ? '' : button(`See ${herPossessive()} screen`, 'cp-see', { wide: true, icon: 'monitor', kind: need.kind === 'stuck' ? 'prom' : '' });
  return sheetFrame(need.title, `${center}<div class="gx-cp-btns">${need.kind === 'stuck' ? see + call : call + see}${handled}</div>`);
}

function rideSheet(event, ride) {
  const done = button('Done', 'cp-event-back', { kind: 'plain', wide: true });
  const trip = ride.ref ? `${ride.vendor} trip ${String(ride.ref).replace(/^#/, '')}` : '';
  if (ride.phase === 'asking') return sheetFrame('Getting there', `${row({ lead: tile('car', 'alert'), title: `Ride to ${ride.place}`, detail: `Needs your OK · ${ride.when}`, warn: true })}<div class="gx-cp-btns">${button('See the request', `cp-need:ride:${ride.id}`, { kind: 'prom', wide: true })}${done}</div>`);
  if (/^Cancelling/.test(ride.status)) return sheetFrame('Getting there', `${row({ lead: tile('car'), title: `Ride to ${ride.place}`, detail: `Cancelling · waiting for ${ride.vendor}` })}${done}`);
  if (!ride.ref) return sheetFrame('Getting there', `${row({ lead: tile('car'), title: `Ride to ${ride.place}`, detail: ride.phoneStatus })}${done}`);
  const cancellable = RIDE_CANCELLABLE.includes(ride.phase);
  const booked = row({ lead: tile('car', 'good'), title: ride.phase === 'booked' ? `Ride booked · ${ride.vendor}` : `Ride to ${ride.place}`, detail: [ride.phase === 'booked' ? `Pickup ${ride.when}` : ride.phoneStatus, trip].filter(Boolean).join(' · ') });
  const note = cancellable ? `<p class="gx-cp-note">To drive her yourself, cancel the ride first.</p>` : '';
  return sheetFrame('Getting there', `<div class="gx-cp-section">${booked}</div>${note}<div class="gx-cp-btns">${cancellable ? button('Cancel ride', 'cp-ride-cancel-ask', { kind: 'danger', wide: true }) : ''}${done}</div>`);
}

function gettingSheet(event) {
  const ride = liveRide(event);
  if (ride) return rideSheet(event, ride);
  const rides = ridesApi();
  const ridesReady = rides && rides.isSetUp();
  const cancelled = phone.rideCancelled && phone.rideCancelled.eventId === event.id ? `<div class="gx-cp-result" role="status">${axi('check', 22, 2.8)}${esc(`Ride cancelled · ${phone.rideCancelled.vendor} confirmed`)}</div>` : '';
  const choices = GETTING_THERE.map(([kind, label]) => {
    const off = kind === 'car' && !ridesReady;
    return `<button class="gx-cp-row" role="radio" aria-checked="${event.getThere === kind}" data-ax="gx-cp-getting:${event.id}:${kind}"${off ? ' aria-disabled="true"' : ''}><span class="gx-cp-radio"></span><span class="gx-cp-text"><b>${esc(label)}</b>${off ? '<span>Not set up</span>' : kind === 'car' ? `<span>${esc(`You or ${her()} can book it`)}</span>` : ''}</span></button>`;
  }).join('');
  const wantsRide = event.getThere === 'car';
  const askable = event.driveAsk !== 'asking' && (!event.getThere || wantsRide);
  const askLabel = wantsRide ? `Ask ${her()} to book a ride` : `Ask ${her()} how she’s getting there`;
  const ask = !askable ? '' : event.rideAsked !== undefined && (event.getThere || null) === event.rideAskedFrom ? `<p class="gx-cp-note">${esc(`Asked ${her()} · ${tLab(event.rideAsked)}`)}</p>` : button(askLabel, `cp-ask-ride:${event.id}`, { wide: true, icon: 'hand' });
  const book = wantsRide && ridesReady && rides.requestFor ? button(`Book it for ${her()}`, `cp-book-ride:${event.id}`, { kind: 'prom', wide: true, icon: 'car' }) : '';
  return sheetFrame('Getting there', `${cancelled}<div class="gx-cp-section" role="radiogroup" aria-label="Getting there">${choices}</div>${book}${ask}${ridesReady ? '' : button('Set up Rides', 'cp-setup:rides', { wide: true, icon: 'car' })}${button('Done', 'cp-event-back', { kind: 'plain', wide: true })}`);
}

function eventSheet(id) {
  const event = X.cal.events.find((entry) => String(entry.id) === String(id));
  if (!event) return '';
  const sheet = phone.sheet;
  const author = addedBy(event);
  if (sheet.step === 'remove') {
    const reasons = REMOVE_REASONS.map((reason) => `<button class="gx-cp-row" role="radio" aria-checked="${sheet.reason === reason}" data-ax="gx-cp-reason:${esc(reason)}"><span class="gx-cp-radio"></span><span class="gx-cp-text"><b>${esc(reason)}</b></span></button>`).join('');
    const ride = rideFor(event);
    const rideNote = ride ? `<p class="gx-cp-note">${esc(`Her ride to ${ride.place} is ${ride.ref ? 'still booked' : 'waiting'}${ride.ref ? ` · ${ride.vendor} ${ride.ref}` : ''}`)}</p>` : '';
    const takeOff = ride
      ? button('Take it off and cancel the ride', `cp-remove:${event.id}:cancel`, { kind: 'danger', wide: true, disabled: !sheet.reason }) + button('Take it off, keep the ride', `cp-remove:${event.id}:keep`, { wide: true, disabled: !sheet.reason })
      : button('Take it off', `cp-remove:${event.id}`, { kind: 'danger', wide: true, disabled: !sheet.reason });
    return sheetFrame('Why take it off?', `<p class="gx-cp-note">${esc(`${event.title} · added by ${author === HER_FIRST_NAME ? her() : author}. Her tablet shows why.`)}</p>${rideNote}<div class="gx-cp-section" role="radiogroup" aria-label="Why">${reasons}</div><div class="gx-cp-btns">${takeOff}${button('Keep it', 'cp-keep', { kind: 'plain', wide: true })}</div>`);
  }
  if (sheet.step === 'ride-cancel') {
    const ride = liveRide(event);
    if (!ride) return gettingSheet(event);
    return sheetFrame(`Cancel the ride to ${ride.place}?`, `<p class="gx-cp-note">${esc(`${ride.vendor} may charge a fee if it’s close to pickup.`)}</p><div class="gx-cp-btns">${button('Cancel ride', `cp-ride-cancel:${event.id}`, { kind: 'danger', wide: true })}${button('Keep the ride', 'cp-event-getting', { kind: 'plain', wide: true })}</div>`);
  }
  if (sheet.step === 'getting') return gettingSheet(event);
  const getting = gettingThereWords(event);
  const receipt = receiptWords(event);
  const rows = [
    row({ lead: tile('clock'), title: dLong(event.day), detail: `${tLab(event.start)}${event.end ? ` to ${tLab(event.end)}` : ''}` }),
    eventWhere(event) ? row({ lead: tile('pin'), title: eventWhere(event).split(' · ')[0], detail: eventWhere(event).split(' · ')[1] || '' }) : '',
    getting ? row({ key: 'cp-event-getting', lead: tile('car', /needs your OK/i.test(getting) ? 'alert' : ''), title: 'Getting there', detail: getting, warn: /needs your OK/i.test(getting) }) : '',
    row({ lead: author === 'Grace' ? tile('sparkle') : face(author, 44), title: author === ME ? 'Added by you' : `Added by ${author === HER_FIRST_NAME ? her() : author}`, detail: author === 'Grace' ? 'From her email' : '' }),
    receipt ? row({ lead: tile('bell', /took it off/.test(receipt) ? 'alert' : /kept it/.test(receipt) ? 'good' : ''), title: receipt }) : '',
  ].join('');
  const rides = ridesApi();
  const canBook = !!rides && rides.isSetUp() && !!rides.requestFor && !rideFor(event);
  const wantsRide = event.getThere === 'car' && canBook;
  const drive = button('Yes, I’ll drive', `gx-cal-drive-answer:${event.id}:yes`, { kind: 'prom', wide: true, icon: 'car' }) + button('Not now', `gx-cal-drive-answer:${event.id}:no`, { kind: 'plain', wide: true });
  const deciding = event.driveAsk === 'asking'
    ? `<div class="gx-cp-btns">${drive}</div>`
    : liveRide(event) ? `<div class="gx-cp-btns">${button('See the ride', 'cp-event-getting', { kind: 'prom', wide: true, icon: 'car' })}</div>`
      : wantsRide ? `<div class="gx-cp-btns">${button('Book a ride', `cp-book-ride:${event.id}`, { kind: 'prom', wide: true, icon: 'car' })}</div>` : '';
  return sheetFrame(eventTitle(event), `<div class="gx-cp-section">${rows}</div>${deciding}<div class="gx-cp-btns">${button('Edit appointment', `cp-event-edit:${event.id}`, { wide: true, icon: 'pencil' })}${button(`Take it off ${herPossessive()} calendar`, `cp-remove-ask:${event.id}`, { kind: 'danger', wide: true, icon: 'trash' })}</div>`);
}

function addSheet() {
  const draft = phone.draft;
  const editing = !!draft.editId;
  const reminders = remindersApi();
  const kinds = [['appointment', 'Appointment'], ...(CALLING_ON ? [['visit', 'Video visit']] : []), ...(reminders ? [['reminder', 'Reminder']] : [])];
  const kindPicker = editing ? '' : segment('What to add', kinds, draft.kind, 'cp-draft-kind');
  const tell = row({ lead: tile('bell'), title: draft.kind === 'reminder' ? 'Tell me if it’s not done' : `Grace tells ${her()}`, detail: draft.kind === 'reminder' ? 'Off by default' : 'She sees it on her tablet', side: toggle(draft.tell, 'cp-draft-tell', draft.kind === 'reminder' ? 'Tell me if it’s not done' : `Grace tells ${her()}`) });
  if (draft.picking === 'day') return dayPicker(draft);
  if (draft.picking === 'time') return timePicker(draft);
  const time = row({ lead: tile('clock'), title: 'Time', side: stepper('Time', tLab(draft.start), 'cp-draft-time', { pick: 'cp-draft-pick:time' }) });
  const titleField = `<input class="gx-cp-field" data-cp-field="title" placeholder="${draft.kind === 'reminder' ? 'For example: Water the plants' : 'What is it?'}" aria-label="What is it?" autocomplete="off" value="${esc(draft.title)}">`;
  if (draft.kind === 'reminder') {
    const repeats = segment('Repeats', [['Daily', 'Every day'], ['Weekdays', 'Weekdays'], ['Once', 'Once']], draft.repeat, 'cp-draft-repeat');
    const ready = !!draft.title.trim();
    const onceDay = draft.repeat === 'Once' ? row({ lead: tile('cal'), title: 'Day', side: stepper('Day', shortDay(dayOf(draft.day)), 'cp-draft-day', { pick: 'cp-draft-pick:day' }) }) : '';
    return sheetFrame(editing ? 'Edit reminder' : `Add a reminder for ${her()}`, `${kindPicker}${titleField}<h3 class="gx-cp-h">Repeats</h3>${repeats}<div class="gx-cp-section">${onceDay}${time}</div><div class="gx-cp-section">${tell}</div>${button('Save', 'cp-draft-save', { kind: 'prom', wide: true, disabled: !ready })}`);
  }
  const who = draft.kind === 'visit'
    ? `<div class="gx-cp-faces" role="radiogroup" aria-label="Who visits">${phone.circle.map((entry) => `<button class="gx-cp-pick" role="radio" aria-checked="${draft.who === entry.name}" data-ax="gx-cp-draft-who:${esc(entry.name)}">${face(entry.name, 56)}<span>${esc(entry.name === ME ? 'You' : entry.name)}</span></button>`).join('')}</div>`
    : titleField;
  const where = draft.kind === 'appointment' ? `<input class="gx-cp-field" data-cp-field="where" placeholder="Where" aria-label="Where" autocomplete="off" value="${esc(draft.where)}">` : '';
  const rides = ridesApi();
  const gettingRows = GETTING_THERE.filter(([kind]) => kind !== 'car' || (rides && rides.isSetUp())).map(([kind, label]) => `<button class="gx-cp-row" role="radio" aria-checked="${draft.getThere === kind}" data-ax="gx-cp-draft-getting:${kind}"><span class="gx-cp-radio"></span><span class="gx-cp-text"><b>${esc(label)}</b></span></button>`).join('');
  const getting = draft.kind === 'appointment' ? `<h3 class="gx-cp-h">Getting there</h3><div class="gx-cp-section" role="radiogroup" aria-label="Getting there">${gettingRows}</div>` : '';
  const day = row({ lead: tile('cal'), title: 'Day', side: stepper('Day', shortDay(dayOf(draft.day)), 'cp-draft-day', { pick: 'cp-draft-pick:day' }) });
  const ready = draft.kind === 'visit' ? !!draft.who : !!draft.title.trim();
  const clash = editing ? null : calendarEvents().find((event) => sameD(event.day, dayOf(draft.day)) && event.start < draft.start + 60 && (event.end || event.start + 60) > draft.start);
  const clashLine = clash ? `<p class="gx-cp-note gx-cp-clash" role="alert">${esc(`${her()} already has ${eventTitle(clash)} at ${tLab(clash.start)}. Pick another time?`)}</p>` : '';
  return sheetFrame(editing ? 'Edit appointment' : `Add to ${herPossessive()} calendar`, `${kindPicker}${who}${where}<div class="gx-cp-section">${day}${time}</div>${getting}${editing ? '' : `<div class="gx-cp-section">${tell}</div>`}${clashLine}${button('Save', 'cp-draft-save', { kind: 'prom', wide: true, disabled: !ready })}`);
}

const DRAFT_DAYS = 365;
const DRAFT_TIMES = Array.from({ length: (21 - 6) * 4 + 1 }, (unused, index) => 6 * 60 + index * 15);

function dayPicker(draft) {
  const month = draft.pickMonth || dayOf(draft.day);
  const nav = `<span><button class="gx-cp-chev-btn" data-ax="gx-cp-draft-pick-month:-1" aria-label="Previous month">${axi('chevL', 22, 2.6)}</button><button class="gx-cp-chev-btn" data-ax="gx-cp-draft-pick-month:1" aria-label="Next month">${axi('chevR', 22, 2.6)}</button></span>`;
  return sheetFrame('Choose a day', `<div class="gx-cp-pick-head"><h3>${esc(month.toLocaleString('en-US', { month: 'long', year: 'numeric' }))}</h3>${nav}</div>${monthGrid(dayOf(draft.day), { month, key: 'cp-draft-pick-day', earliest: 0 })}${button('Back', 'cp-draft-pick:', { kind: 'plain', wide: true })}`);
}

function timePicker(draft) {
  const times = DRAFT_TIMES.map((start) => `<button class="gx-cp-pick gx-cp-chiplike" role="radio" aria-checked="${draft.start === start}" data-ax="gx-cp-draft-pick-time:${start}">${esc(tLab(start))}</button>`).join('');
  return sheetFrame('Choose a time', `<div class="gx-cp-times" role="radiogroup" aria-label="Time">${times}</div>${button('Back', 'cp-draft-pick:', { kind: 'plain', wide: true })}`);
}

function remindersSheet() {
  const reminders = remindersApi();
  const list = reminders ? reminders.today() : [];
  const rows = list.map(reminderRow).join('');
  return sheetFrame('Reminders today', `${rows ? `<div class="gx-cp-section">${rows}</div>` : `<div class="gx-cp-calm">No reminders today</div>`}${button('Add reminder', 'cp-add-reminder', { kind: 'prom', wide: true, icon: 'plus' })}`);
}

function reminderSheet(id) {
  const reminders = remindersApi();
  const entry = reminders && reminders.today().find((item) => item.id === id);
  if (!entry) return sheetFrame('Reminder', `<div class="gx-cp-calm">${esc(`It’s no longer on ${herPossessive()} reminders today`)}</div>`);
  const plan = reminders.plans().find((item) => item.id === entry.planId);
  const sheet = phone.sheet;
  const title = entry.title;
  if (sheet.step === 'time') return sheetFrame(title, `<div class="gx-cp-section">${row({ lead: tile('clock'), title: 'Time', side: stepper('Time', tLab(sheet.time), 'cp-reminder-time-step') })}</div><div class="gx-cp-btns">${button('Save', 'cp-reminder-retime', { kind: 'prom', wide: true })}${button('Cancel', 'cp-reminder-time-cancel', { kind: 'plain', wide: true })}</div>`);
  const offline = tabletOffline();
  const state = knownState(entry);
  const status = state === 'Pending' && !offline ? entry.receipt || '' : reminderStatus(entry);
  const missed = state === 'Missed' && !offline;
  const openOrPending = !offline && ['Pending', 'Reminded', 'Snoozed', 'Missed'].includes(state);
  const canSnooze = !offline && ['Reminded', 'Missed'].includes(state);
  const done = /^Done/.test(status);
  const mine = !!plan && plan.addedBy === ME;
  const alarm = missed && entry.tellCaregiver;
  const rows = [
    row({ lead: tile(alarm ? 'alert' : done ? 'check' : 'bell', alarm ? 'alert' : done ? 'good' : ''), title: [tLab(entry.at), status].filter(Boolean).join(' · '), warn: alarm }),
    plan ? row({ lead: tile('clock'), title: plan.schedule }) : '',
    plan && plan.tellCaregiver ? row({ lead: tile('users'), title: 'Tells you if not done' }) : '',
    mine ? row({ lead: face(ME, 44), title: 'Added by you' }) : '',
  ].join('');
  const actions = [
    ...(missed && CALLING_ON ? [button(`Video call ${her()}`, 'cp-call', { kind: 'prom', wide: true, icon: 'video' })] : []),
    ...(openOrPending ? [button('Mark done', `cp-reminder-done:${entry.id}`, { kind: missed && !CALLING_ON ? 'prom' : '', wide: true, icon: 'check' })] : []),
    ...(canSnooze ? [button('Snooze 15m', `cp-reminder-snooze:${entry.id}`, { wide: true, icon: 'clock' })] : []),
    ...(openOrPending && plan ? [button('Skip today', `cp-reminder-skip:${plan.id}`, { wide: true, icon: 'x' })] : []),
    ...(plan ? [button('Edit reminder', `cp-reminder-edit:${plan.id}`, { wide: true, icon: 'pencil', disabled: offline })] : []),
    ...(plan ? [button('Delete reminder', `cp-reminder-off:${plan.id}`, { kind: 'danger', wide: true, icon: 'trash', disabled: offline })] : []),
  ].join('');
  const offlineNote = offline ? `<p class="gx-cp-note">${esc(`${herPossessive()} tablet is offline. You can change this when it’s back.`)}</p>` : '';
  return sheetFrame(title, `<div class="gx-cp-section">${rows}</div>${offlineNote}${actions ? `<div class="gx-cp-btns">${actions}</div>` : ''}`);
}

const inviteReady = (invite) => !!invite.name.trim() && !!invite.relation && (invite.relation !== 'Other' || !!(invite.other || '').trim());

function inviteSheet() {
  const invite = phone.invite;
  if (invite.step === 'code') {
    return sheetFrame(`Invite ${invite.name}`, `<div class="gx-cp-center"><span role="img" aria-label="Invite code">${qrCode()}</span><p>${esc(`${invite.name} scans this with their phone, or types`)}</p><div class="gx-cp-code">4KM-29Q</div>${invite.copied ? '<p class="gx-cp-state gx-cp-done" role="status">Link copied</p>' : ''}<p>${esc(`${her()} says yes on her tablet before ${invite.name} can see anything.`)}</p></div>${button('Share link', 'cp-invite-share', { kind: 'prom', wide: true, icon: 'share', disabled: !!invite.copied })}`);
  }
  const relations = `<div class="gx-cp-faces" role="radiogroup" aria-label="Who are they to ${esc(her())}?">${RELATIONS.map((relation) => `<button class="gx-cp-pick gx-cp-chiplike" role="radio" aria-checked="${invite.relation === relation}" data-ax="gx-cp-invite-relation:${esc(relation)}">${esc(relation)}</button>`).join('')}</div>`;
  const other = invite.relation === 'Other' ? `<input class="gx-cp-field" data-cp-field="inviteOther" placeholder="Who are they?" aria-label="Who are they?" autocomplete="off" value="${esc(invite.other || '')}">` : '';
  return sheetFrame('Invite someone', `<input class="gx-cp-field" data-cp-field="invite" placeholder="Their first name" aria-label="Their first name" autocomplete="off" value="${esc(invite.name)}"><h3 class="gx-cp-h">${esc(`Who are they to ${her()}?`)}</h3>${relations}${other}${button('Next', 'cp-invite-next', { kind: 'prom', wide: true, disabled: !inviteReady(invite) })}`);
}

function invitedSheet(name) {
  const invite = phone.invites.find((entry) => entry.name === name);
  if (!invite) return '';
  const line = invite.notNow ? `${her()} said not now` : invite.joinAsked ? `${her()} is choosing on her tablet` : `${invite.relation} · invited, hasn’t joined yet`;
  return sheetFrame(name, `<div class="gx-cp-center">${LAYER.avatar(name, 88)}<p>${esc(line)}</p></div><div class="gx-cp-btns">${button('Resend', `cp-invite-resend:${name}`, { kind: 'prom', wide: true })}${button('Cancel invite', `cp-invite-cancel:${name}`, { kind: 'danger', wide: true })}</div>`);
}

function documentsSheet() {
  const documents = LAYER.need('documents');
  const shared = documents && documents.sharedWith ? documents.sharedWith(ME) : [];
  const rows = shared.map((entry, index) => row({ key: `cp-sheet:document:${index}`, lead: tile('file'), title: entry.title, detail: entry.from === ME ? 'From you' : `${her()} shared it with you` })).join('');
  return sheetFrame(`${herPossessive()} documents`, `${rows ? `<div class="gx-cp-section">${rows}</div>` : `<div class="gx-cp-calm">Nothing shared with you yet</div>`}<p class="gx-cp-note">${esc(`${her()} keeps the rest private.`)}</p>`);
}

function documentSheet(index) {
  const documents = LAYER.need('documents');
  const entry = (documents && documents.sharedWith ? documents.sharedWith(ME) : [])[Number(index)];
  if (!entry) return documentsSheet();
  const rows = [entry.gist ? row({ lead: tile('file'), title: entry.gist }) : '', row({ lead: tile('users'), title: entry.from === ME ? 'You shared it' : `${her()} shared it with you` })].join('');
  return sheetFrame(entry.title, `<div class="gx-cp-section">${rows}</div>${entry.from === ME ? '' : `<p class="gx-cp-note">${esc(`You can read it. Only ${her()} can change it.`)}</p>`}${button('Close', 'cp-close', { kind: 'plain', wide: true })}`);
}

function setupSheet() {
  const sheet = phone.sheet;
  const service = serviceOf(sheet.id);
  if (!service) return '';
  const step = sheet.step || (service.parts ? 'parts' : service.isOn() ? 'connected' : 'provider');
  const about = service.detail ? `<p class="gx-cp-note">${esc(service.detail)}</p>` : '';
  if (sheet.confirmOff) {
    const part = service.parts && service.parts.find((entry) => entry.id === sheet.confirmOff);
    const name = part ? part.label : service.short || service.label;
    const line = service.offLine ? service.offLine() : `${her()} can’t use ${name} until you set it up again.`;
    return sheetFrame(`Turn off ${name}?`, `<p class="gx-cp-note">${esc(line)}</p><div class="gx-cp-btns">${button(`Turn off ${name}`, `cp-setup-off:${part ? `${service.id}/${part.id}` : service.id}`, { kind: 'danger', wide: true })}${button('Keep it', 'cp-setup-keep', { kind: 'plain', wide: true })}</div>`);
  }
  const shownPart = step === 'part' && service.parts && service.parts.find((entry) => entry.id === sheet.part);
  if (shownPart) {
    return sheetFrame(shownPart.label, `${row({ lead: tile(service.icon, 'good'), title: onWord(service), detail: shownPart.provider })}<div class="gx-cp-btns">${button(`Turn off ${shownPart.label}`, `cp-setup-off-ask:${shownPart.id}`, { kind: 'danger', wide: true })}${button('Back', 'cp-setup-step:parts', { kind: 'plain', wide: true })}</div>`);
  }
  if (step === 'parts') {
    const rows = service.parts.map((part) => {
      const on = service.partOn(part.id);
      return row({ lead: tile(on ? 'check' : service.icon, on ? 'good' : ''), title: part.provider, detail: `${part.label} · ${on ? onWord(service) : 'Not set up'}`, key: on ? `cp-setup-part-open:${part.id}` : `cp-setup-part:${part.id}` });
    }).join('');
    const anyOn = service.parts.some((part) => service.partOn(part.id));
    return sheetFrame(`Set up ${service.label}`, `<div class="gx-cp-section">${rows}</div><div class="gx-cp-btns">${anyOn ? button(`Turn off ${service.label}`, `cp-setup-off-ask:${service.id}`, { kind: 'danger', wide: true }) : ''}${button('Close', 'cp-close', { kind: 'plain', wide: true })}</div>`);
  }
  if (step === 'done') {
    return sheetFrame(service.label, `<div class="gx-cp-result">${axi('check', 22, 2.8)}${esc(`${onWord(service)} · ${sheet.provider}`)}</div>${button('Close', 'cp-close', { kind: 'plain', wide: true })}`);
  }
  if (step === 'connected') {
    const off = service.hers ? '' : button(`Turn off ${service.short || service.label}`, `cp-setup-off-ask:${service.id}`, { kind: 'danger', wide: true });
    return sheetFrame(service.label, `${about}${row({ lead: tile(service.icon, 'good'), title: onWord(service), detail: sheet.provider || service.providers[0] })}<div class="gx-cp-btns">${service.providers.length > 1 ? button('Change', 'cp-setup-step:provider', { wide: true }) : ''}${off}</div>`);
  }
  if (step === 'provider') {
    const choices = service.providers.map((name) => `<button class="gx-cp-row" role="radio" aria-checked="${sheet.provider === name}" data-ax="gx-cp-setup-provider:${esc(name)}"><span class="gx-cp-radio"></span><span class="gx-cp-text"><b>${esc(name)}</b></span></button>`).join('');
    return sheetFrame(`Set up ${service.label}`, `${about}<h3 class="gx-cp-h">Choose who ${esc(her())} uses</h3><div class="gx-cp-section" role="radiogroup" aria-label="Provider">${choices}</div>${button('Next', 'cp-setup-next', { kind: 'prom', wide: true, disabled: !sheet.provider })}`);
  }
  if (step === 'signin') {
    return sheetFrame(`Set up ${service.label}`, `<p class="gx-cp-note">${esc(`Sign in to ${sheet.provider} with ${herPossessive()} account. Grace never sees the password.`)}</p>${button(`Sign in to ${sheet.provider}`, 'cp-setup-signin', { kind: 'prom', wide: true })}`);
  }
  if (step === 'address') {
    return sheetFrame(`Set up ${service.label}`, `<h3 class="gx-cp-h">${esc(`Is this where ${her()} lives?`)}</h3>${row({ lead: tile('pin'), title: LAYER.home.line })}${button('Confirm address', 'cp-setup-confirm', { kind: 'prom', wide: true })}`);
  }
  if (step === 'failed') {
    return sheetFrame(`Set up ${service.label}`, `<div class="gx-cp-state gx-cp-warn" role="status">${axi('alert', 22, 2.4)}${esc(sheet.failure)}</div>${button('Try again', 'cp-setup-confirm', { kind: 'prom', wide: true })}`);
  }
  const waiting = step === 'checking' ? `Checking with ${sheet.provider}…` : `Connecting ${herPossessive()} tablet…`;
  return sheetFrame(service.id === 'video' ? 'Set up video calling' : `Set up ${service.label}`, `<div class="gx-cp-state" role="status">${LAYER.ui.spinner()}${esc(waiting)}</div>`);
}

function finishSetup(service) {
  const sheet = phone.sheet;
  if (!sheet || sheet.kind !== 'setup' || sheet.id !== service.id) return;
  if (tabletOffline() && !service.mine) {
    sheet.step = 'failed';
    sheet.failure = `${herPossessive()} tablet is offline. Nothing was set up.`;
    return;
  }
  const part = service.parts && service.parts.find((entry) => entry.id === sheet.part);
  if (part) service.turnPart(part.id, true);
  else service.turn(true);
  if (part ? !service.partOn(part.id) : !service.isOn()) {
    sheet.step = 'failed';
    sheet.failure = `${sheet.provider} didn’t confirm. Nothing was set up.`;
    return;
  }
  phone.needs.filter((need) => need.area === service.id || (service.id === 'video' && need.area === 'calling')).forEach((need) => {
    need.answered = true;
  });
  const label = part ? `${part.label} · ${part.provider}` : service.label;
  logActivity(service.icon, `You set up ${label}${part ? '' : ` · ${sheet.provider}`}`);
  if (!service.mine) LAYER.tell({ t: `${ME} set up ${part ? part.label : service.label}`, l: sheet.provider, i: G.av('susan', 56), c: 'ok' });
  sheet.step = part ? 'parts' : 'done';
  sheet.part = null;
}

function activitySheet() {
  const items = [...phone.log, { icon: 'sparkle', text: 'Talked to Grace', at: phone.talkedAt }].sort((a, b) => b.at - a.at);
  const rows = items.map((entry) => row({ lead: tile(entry.icon), title: entry.text, detail: tLab(entry.at) })).join('');
  const yesterday = [row({ lead: tile('video'), title: 'Video call with David · 12 minutes', detail: tLab(16 * 60 + 10) }), phone.lunchAdded ? row({ lead: tile('cal'), title: addedLine(phone.lunchAdded), detail: tLab(9 * 60) }) : ''].join('');
  return sheetFrame('Activity', `<h3 class="gx-cp-h">Today</h3><div class="gx-cp-section">${rows}</div><h3 class="gx-cp-h">Yesterday</h3><div class="gx-cp-section">${yesterday}</div>`);
}

const SEND_KINDS = [['photos', 'Photos', 'image'], ['clip', 'Videos', 'film'], ['station', 'Radio stations', 'radio'], ['show', 'Shows', 'video']];
const SEND_CLIPS = [
  { id: 'lily-lesson', kind: 'clip', title: 'Lily’s piano lesson', photo: 'stage', seconds: 72 },
  { id: 'garden-bloom', kind: 'clip', title: 'The garden in bloom', photo: 'garden', seconds: 48 },
];
const SEND_SHOWS = [
  { id: 'victory-garden', kind: 'show', title: 'The Victory Garden', seconds: 1680, art: { from: '--gx-ok', to: '--gx-shade', icon: 'image' } },
  { id: 'holiday-concert', kind: 'show', title: 'A holiday concert', seconds: 3300, art: { from: '--gx-rose', to: '--gx-primary', icon: 'music' } },
];
const sound = () => LAYER.need('sound') || null;
const sendable = (kind) => (kind === 'clip' ? SEND_CLIPS : kind === 'show' ? SEND_SHOWS : kind === 'station' && sound() ? sound().stationsToAdd().map((entry) => ({ ...entry, kind: 'station', title: entry.name })) : []).filter((item) => !sound() || !sound().has(item) || (phone.sheet.change && phone.sheet.change.item && phone.sheet.change.item.id === item.id));
const lengthWords = (seconds) => (seconds < 60 ? `${seconds} seconds` : `${Math.round(seconds / 60)} min`);

function sendSheet() {
  const sheet = phone.sheet;
  const change = sheet.change;
  const kind = sheet.sendKind || 'photos';
  const arrived = !!change && (change.item ? !!sound() && sound().has(change.item) : !!change.delivered);
  if (arrived && !change.logged) {
    change.logged = true;
    logActivity(change.item ? 'share' : 'image', change.item ? `You sent ${change.item.title}` : `You sent ${change.count === 1 ? 'a photo' : `${change.count} photos`}`);
  }
  const kinds = `<div class="gx-cp-faces" role="radiogroup" aria-label="What to send">${SEND_KINDS.map(([id, label]) => `<button class="gx-cp-pick gx-cp-chiplike" role="radio" aria-checked="${kind === id}" data-ax="gx-cp-send-kind:${id}" data-story='spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"' data-quint="sendWords">${esc(label)}</button>`).join('')}</div>`;
  const picked = sheet.picked || [];
  let choices;
  let ready;
  if (kind === 'photos') {
    choices = `<div class="gx-cp-photos">${['garden', 'flowers', 'stage'].filter((key) => G.PHOTO[key]).map((key) => `<button class="gx-cp-photo" role="checkbox" aria-checked="${picked.includes(key)}" aria-label="${esc(`Photo ${key}`)}" data-ax="gx-cp-pick-photo:${key}">${G.PHOTO[key]}</button>`).join('')}</div>`;
    ready = picked.length > 0;
  } else {
    const items = sendable(kind);
    const icon = SEND_KINDS.find(([id]) => id === kind)[2];
    choices = items.length
      ? `<div class="gx-cp-section" role="radiogroup" aria-label="${esc(SEND_KINDS.find(([id]) => id === kind)[1])}">${items.map((item) => `<button class="gx-cp-row" role="radio" aria-checked="${sheet.item === item.id}" data-ax="gx-cp-send-item:${esc(item.id)}"><span class="gx-cp-radio"></span>${tile(icon)}<span class="gx-cp-text"><b>${esc(item.title)}</b>${item.seconds ? `<span>${esc(lengthWords(item.seconds))}</span>` : ''}</span></button>`).join('')}</div>${kind === 'clip' ? '<p class="gx-cp-note">Videos up to 3 minutes.</p>' : ''}`
      : `<div class="gx-cp-calm">${esc(`${her()} has all of these`)}</div>`;
    ready = items.some((item) => item.id === sheet.item);
  }
  const state = !change ? '' : arrived ? `<div class="gx-cp-state gx-cp-done" role="status">${axi('check', 22, 2.8)}${esc(`Sent to ${her()}`)}</div>` : `<div class="gx-cp-state" role="status">${LAYER.ui.spinner()}Sending to ${esc(her())}…</div>`;
  const action = arrived ? button('Send something else', 'cp-send-again', { wide: true }) : button(`Send to ${her()}`, 'cp-send', { kind: 'prom', wide: true, disabled: !ready || !!change });
  return sheetFrame(`Send to ${her()}`, `${change ? '' : kinds}${choices}${state}${action}`);
}

const cameraCircle = (live) => `<span class="gx-cp-camera${live ? ' gx-cp-live' : ''}" role="img" aria-label="${live ? 'Front camera' : 'Your photo'}">${LAYER.avatar(ME, 220).replace(/^<span class="a-av"/, '<span class="a-av gx-cp-fill"')}</span>`;

function photoSheet() {
  const step = phone.sheet.step;
  if (step === 'sent') return sheetFrame('Your photo', `<div class="gx-cp-center">${cameraCircle(false)}</div><div class="gx-cp-state gx-cp-done" role="status">${axi('check', 22, 2.8)}${esc(`${herPossessive()} tablet has your new photo`)}</div>${button('Close', 'cp-close', { kind: 'plain', wide: true })}`);
  const said = phone.sheet.said ? `<div class="gx-cp-state gx-cp-warn" role="status">${axi('alert', 22, 2.4)}${esc(phone.sheet.said)}</div>` : '';
  if (step === 'shot') return sheetFrame('Your photo', `<div class="gx-cp-center">${cameraCircle(false)}</div>${said}<div class="gx-cp-btns">${button('Use photo', 'cp-photo-use', { kind: 'prom', wide: true })}${button('Retake', 'cp-photo-step:', { wide: true })}</div>`);
  return sheetFrame('Your photo', `<div class="gx-cp-center">${cameraCircle(true)}<p>${esc(`${her()} sees it when you call and when you ask to join.`)}</p></div><div class="gx-cp-btns">${button('Take photo', 'cp-photo-step:shot', { kind: 'prom', wide: true, icon: 'camera' })}${button('Choose from Photos', 'cp-photo-step:shot', { wide: true, icon: 'image' })}</div>`);
}

function planAskSheet() {
  const plan = PLANS.find((entry) => entry.id === phone.sheet.plan);
  return sheetFrame(plan.ask(her()), `<p class="gx-cp-note">${esc(plan.meaning(her()))}</p><p class="gx-cp-note">${esc(`${her()} says yes or not now on her tablet.`)}</p>${button('Send request', `cp-plan-send:${plan.id}`, { kind: 'prom', wide: true })}${button('Cancel', 'cp-close', { kind: 'plain', wide: true })}`);
}

function removePhoneSheet() {
  return sheetFrame('Remove this phone?', `<p class="gx-cp-note">You’ll need a new invite to come back.</p><div class="gx-cp-btns">${button('Remove this phone', 'cp-remove-phone', { kind: 'danger', wide: true })}${button('Cancel', 'cp-close', { kind: 'plain', wide: true })}</div>`);
}

function faceSheet() {
  return `<div class="gx-cp-scrim" aria-hidden="true"></div><div class="gx-cp-sheet" role="dialog" aria-modal="true" aria-label="Face ID"><div class="gx-cp-face" role="status">${axi('faceId', 72, 1.6)}<span>Face ID</span></div></div>`;
}

function needsListSheet() {
  return sheetFrame('Needs you', `<div class="gx-cp-section">${needsYou().map(needRow).join('')}</div>`);
}

function photoNowSheet() {
  const api = callingApi();
  const photo = api && api.helper.suggestedPhoto ? api.helper.suggestedPhoto(160) : '';
  return sheetFrame(`Photo for ${herPossessive()} calls`, `<div class="gx-cp-center">${photo}<p>${esc(`${her()} hasn’t chosen yet`)}</p></div><div class="gx-cp-btns">${button('Take back the suggestion', 'cp-photo-withdraw', { wide: true })}${button('Close', 'cp-close', { kind: 'plain', wide: true })}</div>`);
}

const STILL_HOME = ['refused'];

function nowSheet() {
  const area = phone.sheet.area;
  if (area === 'photo') return photoNowSheet();
  const lines = shownNow().filter((line) => !area || line.area === area);
  const rides = ridesApi();
  const ridesHere = rides ? rides.list().filter((entry) => lines.some((line) => line.rideId === entry.id)) : [];
  const ride = ridesHere.find((entry) => ['coming', 'here', 'onWay'].includes(entry.phase));
  const car = ride && ride.driver ? row({ lead: tile('car'), title: [ride.driver, ride.car].filter(Boolean).join(' · ') }) + row({ lead: tile('pin'), title: `From ${LAYER.home.street} · to ${ride.place}` }) : '';
  const items = lines.filter((line) => line.basket).map((line) => row({ lead: tile('basket'), title: line.basket.title, detail: line.basket.detail })).join('') + lines.flatMap((line) => line.papers || []).map((paper) => row({ lead: tile(paper.missing ? 'clock' : 'check', paper.missing ? '' : 'good'), title: paper.name, detail: paper.state })).join('');
  const notes = lines.filter((line) => line.note).map((line) => `<p class="gx-cp-note">${esc(line.note)}</p>`).join('');
  const worker = lines.map((line) => line.worker).find(Boolean);
  const visitor = worker ? row({ lead: tile('wrench'), title: `${worker.name} · ${worker.business}`, detail: worker.vehicle }) + `<p class="gx-cp-note">${esc(`${herPossessive()} tablet tells her to ask for their ${worker.short} ID`)}</p>` : '';
  const stuck = ridesHere.find((entry) => entry.now && entry.now.stuck);
  const atHome = stuck && STILL_HOME.includes(stuck.phase);
  const wantsVideo = CALLING_ON && (lines.some((line) => line.callHer) || !!worker || atHome);
  const callHer = wantsVideo ? button(`Video call ${her()}`, 'cp-call', { kind: 'prom', wide: true, icon: 'video' }) : '';
  const phoneHer = stuck && !atHome ? button(callHerPhone(), 'cp-her-phone', { kind: 'prom', wide: true, icon: 'phone' }) : '';
  const contact = lines.map((line) => line.contact).find(Boolean);
  const vendor = contact ? row({ lead: tile('phone'), title: contact.name, detail: contact.phone }) + button(`Call ${contact.short}`, `cp-driver:${contact.short}`, { wide: true, icon: 'phone' }) : '';
  const driver = ride && ride.driver ? button(`Call ${ride.driver}`, `cp-driver:${ride.driver}`, { wide: true, icon: 'phone' }) + (phone.sheet.said ? `<p class="gx-cp-note" role="status">${esc(phone.sheet.said)}</p>` : '') : '';
  const actions = lines.flatMap((line) => line.actions || []).map(([label, key]) => button(label, `cp-reply:${key}`, { wide: true })).join('');
  const single = lines.length === 1;
  const rows = lines.map((line) => (single ? row({ lead: tile(line.icon || 'car'), title: line.detail, detail: line.ref || '' }) : row({ lead: tile(line.icon || 'car'), title: line.title, detail: [line.detail, line.ref].filter(Boolean).join(' · ') }))).join('');
  return sheetFrame(single ? lines[0].title : 'Now', `<div class="gx-cp-section">${rows}${car}${visitor}${items}</div>${notes}${phoneHer}${callHer}${actions}${vendor}${driver}${contact && phone.sheet.said ? `<p class="gx-cp-note" role="status">${esc(phone.sheet.said)}</p>` : ''}`);
}

function sheetHtml() {
  if (phone.face) return faceSheet();
  const sheet = phone.sheet;
  if (!sheet) return '';
  switch (sheet.kind) {
    case 'needs': return needsListSheet();
    case 'need': return needSheet(sheet.id);
    case 'now': return nowSheet();
    case 'event': return eventSheet(sheet.id);
    case 'add': return addSheet();
    case 'reminders': return remindersSheet();
    case 'reminder': return reminderSheet(sheet.id);
    case 'invite': return inviteSheet();
    case 'invited': return invitedSheet(sheet.id);
    case 'documents': return documentsSheet();
    case 'document': return documentSheet(sheet.id);
    case 'setup': return setupSheet();
    case 'activity': return activitySheet();
    case 'send': return sendSheet();
    case 'photo': return photoSheet();
    case 'plan': return planAskSheet();
    case 'remove-phone': return removePhoneSheet();
    case 'add-person': return addPersonSheet();
    case 'not-set-up': return notSetUpSheet();
    case 'pw-add': return pwAddSheet();
    default: return '';
  }
}

function qrCode() {
  let cells = '';
  let seed = 7;
  for (let y = 0; y < 21; y += 1) {
    for (let x = 0; x < 21; x += 1) {
      const fx = x < 7 ? x : x > 13 ? x - 14 : -1;
      const fy = y < 7 ? y : y > 13 ? y - 14 : -1;
      const finder = fx >= 0 && fy >= 0 && !(x > 13 && y > 13);
      seed = (seed * 37 + x * 11 + y * 7) % 101;
      const on = finder ? fx === 0 || fx === 6 || fy === 0 || fy === 6 || (fx > 1 && fx < 5 && fy > 1 && fy < 5) : seed % 3 === 0;
      if (on) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
    }
  }
  return `<svg viewBox="-1 -1 23 23" width="176" height="176" fill="var(--gx-foreground)" shape-rendering="crispEdges" aria-hidden="true">${cells}</svg>`;
}

function pairingGrants() {
  const chosen = phone.pairing && phone.pairing.callsHer;
  const name = chosen && chosen !== 'Other' && chosen.trim() ? chosen.trim() : HER_FIRST_NAME;
  const grants = GRANTS.map(([icon, , phoneText]) => [icon, phoneText(name)]);
  return `<ul class="gx-cp-grants">${grants.map(([icon, text]) => `<li>${tile(icon)}${esc(text)}</li>`).join('')}</ul>`;
}

function pairingScreen() {
  const pairing = phone.pairing;
  const steps = ['invite', 'photo', 'waiting', 'alerts'];
  const at = { notnow: 2, cancelled: 2 }[pairing.step] ?? steps.indexOf(pairing.step);
  const dots = `<div class="gx-cp-dots" role="img" aria-label="${esc(`Step ${at + 1} of 4`)}">${steps.map((step, index) => `<i class="${index <= at ? 'gx-cp-on' : ''}"></i>`).join('')}</div>`;
  let top = '';
  let actions = '';
  if (pairing.step === 'invite') {
    const other = !NAME_CHOICES.includes(pairing.callsHer);
    top = `<div class="gx-cp-center">${herPhoto(112)}<h1>Margaret invited you to help her</h1><p>${esc(`${HER_FIRST_NAME} says yes on her tablet before you join, and again each time you help on her screen. You confirm with Face ID.`)}</p></div>${pairingGrants()}<h3 class="gx-cp-h">What do you call her?</h3>${segment('What do you call her?', [...NAME_CHOICES.map((name) => [name, name]), ['Other', 'Other']], other ? 'Other' : pairing.callsHer, 'cp-calls-her')}${other ? `<input class="gx-cp-field" data-cp-field="callsHer" placeholder="Her name" aria-label="What do you call her?" autocomplete="off" value="${esc(pairing.callsHer === 'Other' ? '' : pairing.callsHer)}">` : ''}`;
    actions = button('Join', 'cp-pair-join', { kind: 'prom', wide: true });
  } else if (pairing.step === 'photo') {
    top = `<div class="gx-cp-center">${cameraCircle(!pairing.shot)}<h1>Your photo</h1><p>${esc(`${her()} sees it when you ask to join and when you call.`)}</p></div>`;
    actions = pairing.shot
      ? button('Use photo', 'cp-pair-ask', { kind: 'prom', wide: true }) + button('Retake', 'cp-pair-shot:0', { wide: true })
      : button('Take photo', 'cp-pair-shot:1', { kind: 'prom', wide: true, icon: 'camera' }) + button('Choose from Photos', 'cp-pair-shot:1', { wide: true, icon: 'image' }) + button('Later', 'cp-pair-ask', { kind: 'plain', wide: true });
  } else if (pairing.step === 'waiting') {
    top = `<div class="gx-cp-center"><span class="gx-cp-pulse">${herPhoto(140)}</span><h1>${esc(`Waiting for ${her()}`)}</h1><p>Her tablet is asking her now.</p></div>`;
    actions = button('Cancel', 'cp-pair-cancel', { kind: 'plain', wide: true });
  } else if (pairing.step === 'notnow') {
    top = `<div class="gx-cp-center">${herPhoto(140)}<h1>${esc(`${her()} said not now`)}</h1>${pairing.asks >= 2 ? '<p>You can ask again tomorrow.</p>' : ''}</div>`;
    actions = button(callHerPhone(), 'cp-her-phone', { kind: 'prom', wide: true, icon: 'phone' }) + (pairing.asks < 2 ? button('Ask again', 'cp-pair-ask', { wide: true }) : '') + button('Close', 'cp-pair-close', { kind: 'plain', wide: true });
  } else if (pairing.step === 'cancelled') {
    top = `<div class="gx-cp-center">${herPhoto(140)}<h1>Request cancelled</h1><p>${esc(`${herPossessive()} tablet no longer asks.`)}</p></div>`;
    actions = button(`Ask ${her()} again`, 'cp-pair-ask', { kind: 'prom', wide: true }) + button('Close', 'cp-pair-close', { kind: 'plain', wide: true });
  } else {
    top = `<div class="gx-cp-center"><span class="gx-cp-empty-art">${axi('bell', 56, 2)}</span><h1>${esc(`Get ${herPossessive()} alerts`)}</h1><p>A missed call, a missed reminder, a request for your OK, or when she asks for you. Problems at home always come through.</p></div>`;
    actions = button('Turn on', 'cp-pair-alerts:1', { kind: 'prom', wide: true }) + button('Not now', 'cp-pair-alerts:0', { kind: 'plain', wide: true });
  }
  const said = pairing.said ? `<p class="gx-cp-note gx-cp-c">${esc(pairing.said)}</p>` : '';
  return `<div class="gx-cp-pairing">${dots}<div class="gx-cp-pairing-top">${top}</div><div class="gx-cp-btns">${said}${actions}</div></div>`;
}

const statusLine = (line) => (line ? `<p class="gx-cp-said" role="status"${line === herPlace() ? ' data-cp-place' : ''}>${esc(line)}</p>` : '');

function mirrorBox(share, big) {
  const hidden = hiddenScreen();
  const taps = phone.taps.map((tap) => `<span class="gx-cp-dot" style="left:${tap.x}%;top:${tap.y}%"></span>`).join('');
  const blank = hidden ? `<div class="gx-cp-private">${axi('lock', 34, 2.2)}<span>${esc(`${her()} is on a private screen`)}</span></div>` : '';
  const label = share.control ? `${herPossessive()} screen. Tap to help.` : `${herPossessive()} screen. Tap to point.`;
  const size = big ? '' : `<button class="gx-cp-bigger" data-ax="gx-cp-bigger" aria-label="Bigger">${axi('maximize', 22, 2.2)}</button>`;
  return `<div class="gx-cp-mirror-box"><div class="gx-cp-mirror" id="gxCpMirror" aria-hidden="true"></div>${blank}<button class="gx-cp-touch" data-ax="gx-cp-touch" aria-label="${esc(label)}"${hidden ? ' aria-disabled="true"' : ''}></button>${taps}${size}</div>`;
}

const elapsedText = (call) => {
  const seconds = Math.max(0, Math.floor((Date.now() - call.startedAt) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

const helpPending = (share) => !!share && share.wantsControl && !share.control;
const helpPendingLine = (share) => (share.phase === 'countdown' ? `Helping in ${share.left} s unless ${her()} says Not now` : `Asking ${her()} to let you help…`);

function mirrorControls(share) {
  if (!REMOTE_CONTROL_ON || !share || share.phase !== 'on' || hiddenScreen()) return '';
  const modeButtons = [['tap', 'Tap'], ['longpress', 'Long-press'], ['drag', 'Scroll/Drag']]
    .map(([id, text]) => `<button type="button" class="gx-cp-rc-btn" aria-pressed="${phone.rcMode === id}" data-ax="gx-cp-rc-mode:${id}" data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="sendScreenMsg">${esc(text)}</button>`).join('');
  const zoomBtn = `<button type="button" class="gx-cp-rc-btn" aria-pressed="${phone.rcZoom === 'zoom'}" data-ax="gx-cp-rc-zoom">${phone.rcZoom === 'zoom' ? 'Fit' : 'Zoom'}</button>`;
  const killBtn = `<button type="button" class="gx-cp-rc-btn gx-cp-rc-kill" data-ax="gx-cp-rc-kill" data-story='spec/shared/calling.md, "Story: Stop sharing at once and keep talking"' data-quint="stopSeeing">Stop sharing</button>`;
  if (!share.control) {
    return `<div class="gx-cp-rc-bar" role="toolbar" aria-label="Screen view controls"><div class="gx-cp-rc-row">${zoomBtn}${killBtn}</div></div>`;
  }
  const scrollBtns = `<button type="button" class="gx-cp-rc-btn" data-ax="gx-cp-rc-scroll:up" data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="sendScreenMsg">Scroll up</button><button type="button" class="gx-cp-rc-btn" data-ax="gx-cp-rc-scroll:down" data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="sendScreenMsg">Scroll down</button>`;
  const keyBtns = ['Back', 'Home', 'Enter', 'Backspace']
    .map((key) => `<button type="button" class="gx-cp-rc-btn" data-ax="gx-cp-rc-key:${key}" data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="sendScreenMsg">${esc(key)}</button>`).join('');
  const typeRow = `<div class="gx-cp-rc-row"><input class="gx-cp-rc-input" data-cp-field="rcType" placeholder="Type text to tablet…" aria-label="Type text to tablet" autocomplete="off" value="${esc(phone.rcTypeDraft)}"><button type="button" class="gx-cp-rc-btn" data-ax="gx-cp-rc-type" data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="sendScreenMsg">Type</button></div>`;
  return `<div class="gx-cp-rc-bar" role="toolbar" aria-label="Remote control actions"><div class="gx-cp-rc-row">${modeButtons}${zoomBtn}</div><div class="gx-cp-rc-row">${scrollBtns}${keyBtns}</div>${typeRow}<div class="gx-cp-rc-row">${killBtn}</div></div>`;
}

function controlButton(share) {
  if (!REMOTE_CONTROL_ON) return '';
  if (hiddenScreen()) return `<p class="gx-cp-said" role="status">${share.control ? 'You can help again when she leaves it.' : 'You’ll see her screen again when she leaves it.'}</p>`;
  if (helpPending(share)) return withdrawButton();
  if (share.level !== 'help') return '';
  return `<button class="gx-cp-take${share.control ? ' gx-cp-giving' : ''}" data-ax="gx-cp-${share.control ? 'give-back' : 'take'}" data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="${share.control ? 'giveBackControl' : 'takeControl'}">${axi(share.control ? 'hand' : 'pointer', 20, 2.2)}${share.control ? 'Give back control' : 'Take control'}</button>`;
}

const withdrawButton = () => `<button class="gx-cp-take gx-cp-giving" data-ax="gx-cp-withdraw">Cancel</button>`;

function bigMirror(share, line) {
  return `<div class="gx-cp-big" role="dialog" aria-modal="true" aria-label="${esc(`${herPossessive()} screen`)}"><div class="gx-cp-big-turn" style="width:820px;height:366px">${mirrorBox(share, true)}<div class="gx-cp-big-bar">${statusLine(line)}${controlButton(share)}${mirrorControls(share)}<button class="gx-cp-take gx-cp-giving" data-ax="gx-cp-smaller">${axi('minimize', 20, 2.2)}Smaller</button></div></div></div>`;
}

function callScreen(call) {
  const share = myShare();
  const sharing = !!share && (share.phase === 'on' || helpPending(share));
  const others = [...call.members, ...(call.joining || [])].filter((name) => name !== ME);
  const view = sharing ? phone.callView : 'faces';
  const reconnecting = call.reconnecting === ME;
  const herCalling = call.direction === 'out';
  const note = phone.shareNote && phone.shareNote.until > Date.now() ? phone.shareNote.text : '';
  let stage = '';
  let big = '';
  if (call.phase === 'incoming') {
    const ringing = call.quiet ? `${herPossessive()} tablet won’t ring · ${callingApi().quietCause()}` : 'Ringing';
    const ringAnyway = call.quiet ? `<button class="gx-cp-take" data-ax="gx-cp-ring-anyway">${axi('bell', 20, 2.2)}Ring anyway</button><p>${esc(`${herPossessive()} tablet will ring out loud.`)}</p>` : '';
    stage = `${herPhoto(150)}<h1>${esc(her())}</h1><p>${esc(call.wantsScreen === 'help' ? `Asking to help on ${herPossessive()} screen` : call.wantsScreen ? `Asking to see ${herPossessive()} screen` : ringing)}</p>${ringAnyway}`;
  } else if (herCalling && call.phase !== 'live') {
    stage = `<span class="gx-cp-pulse">${herPhoto(150)}</span><h1>${esc(her())}</h1><p>Video call</p>`;
  } else if (view === 'screen') {
    const refused = phone.shareNote && phone.shareNote.refused && note;
    const line = hiddenScreen() ? '' : helpPending(share) ? helpPendingLine(share) : share.control ? refused || 'You have control' : phone.tookOver && Date.now() - phone.tookOver < TOOK_OVER_MS ? `${her()} took over` : note || herPlace();
    if (phone.mirrorBig) big = bigMirror(share, line);
    else stage = `${mirrorBox(share, false)}${statusLine(line)}${!share.control && !phone.pointedOnce && !hiddenScreen() ? '<p class="gx-cp-said">Tap her screen to point</p>' : ''}${controlButton(share)}${mirrorControls(share)}`;
  } else {
    const asking = !!share && share.phase !== 'on';
    const joinAsk = call.joinAsk && call.joinAsk !== ME ? `${call.joinAsk} wants to join · ${her()} is choosing` : '';
    const status = reconnecting ? 'Reconnecting…' : share && helpPending(share) ? helpPendingLine(share) : asking ? (share.phase === 'countdown' ? `Starts in ${share.left} s unless ${her()} says Not now` : `Waiting for ${her()} to share her screen`) : joinAsk || note || (sharing ? `${her()} is sharing her screen` : '');
    const tiles = others.filter((name) => name !== HER_FIRST_NAME).map((name) => `<span class="gx-cp-other">${face(name, 56)}<b>${esc((call.joining || []).includes(name) ? `${name} · Calling…` : name)}</b></span>`).join('');
    const withdraw = asking || helpPending(share) ? withdrawButton() : '';
    const see = REMOTE_CONTROL_ON && !share && levelOf(ME) !== 'call' ? button(`See ${herPossessive()} screen`, 'cp-see', { icon: 'monitor' }) : '';
    const below = status || withdraw || see ? `<div class="gx-cp-video-foot">${status ? `<p role="status" class="gx-cp-c">${esc(keepTogether(status))}</p>` : ''}${withdraw}${see}</div>` : '';
    stage = `<span class="gx-cp-video${reconnecting ? ' gx-cp-frozen' : ''}" role="img" aria-label="${esc(reconnecting ? `${her()} on video, reconnecting` : `${her()} on video`)}">${herPhoto(400)}</span>${tiles ? `<div class="gx-cp-others" aria-label="${esc(`Also on the call: ${others.filter((name) => name !== HER_FIRST_NAME).join(' and ')}`)}">${tiles}</div>` : ''}${below}<span class="gx-cp-self" aria-label="You">${phone.cameraOff ? '' : LAYER.avatar(ME, 128).replace(/^<span class="a-av"/, '<span class="a-av gx-cp-fill"')}</span>`;
  }
  const switcher = sharing ? `<div class="gx-cp-callseg" role="group" aria-label="What you see">${[['faces', 'Video'], ['screen', `${herPossessive()} screen`]].map(([id, text]) => `<button aria-pressed="${view === id}" data-ax="gx-cp-call-view:${id}">${esc(text)}</button>`).join('')}</div>` : '';
  const live = call.phase === 'live';
  const endWord = others.length ? 'Leave' : 'End call';
  const addButton = live ? `<button class="gx-cp-cb" data-ax="gx-cp-sheet:add-person"><i>${axi('userPlus', 24, 2.2)}</i>Add someone</button>` : '';
  const bar = call.phase === 'incoming' || (herCalling && !live)
    ? (herCalling ? `<button class="gx-cp-cb" data-ax="gx-cp-decline"><i>${axi('x', 26, 2.4)}</i>Not now</button><button class="gx-cp-cb gx-cp-answer" data-ax="gx-cp-answer"><i>${axi('video', 26, 2.2)}</i>Answer</button>` : `<button class="gx-cp-cb gx-cp-end" data-ax="gx-cp-end"><i>${axi('phoneOff', 26, 2.2)}</i>Cancel</button>`)
    : `<button class="gx-cp-cb" aria-pressed="${phone.muted}" data-ax="gx-cp-mute"><i>${axi(phone.muted ? 'micOff' : 'mic', 24, 2.2)}</i>${phone.muted ? 'Unmute' : 'Mute'}</button><button class="gx-cp-cb gx-cp-cam${phone.cameraOff ? ' gx-cp-off' : ''}" data-ax="gx-cp-camera"><i>${axi(phone.cameraOff ? 'videoOff' : 'video', 24, 2.2)}</i>${phone.cameraOff ? 'Camera on' : 'Camera off'}</button>${addButton}<button class="gx-cp-cb" data-ax="gx-cp-minimise"><i>${axi('minimize', 24, 2.2)}</i>Minimize</button><button class="gx-cp-cb gx-cp-end" data-ax="gx-cp-end"${others.length ? ' aria-label="Leave the call"' : ''}><i>${axi('phoneOff', 24, 2.2)}</i>${endWord}</button>`;
  const heading = herCalling && !live ? `${her()} is calling` : call.phase === 'incoming' ? '' : her();
  const top = `<div class="gx-cp-call-top"><b>${esc(heading)}</b><span data-cp-timer="${live && call.startedAt ? call.startedAt : ''}">${esc(live && call.startedAt ? elapsedText(call) : '')}</span></div>`;
  return `<div class="gx-cp-callwrap">${statusBar()}${top}${switcher}<div class="gx-cp-stage${view === 'screen' ? ' gx-cp-on-screen' : ''}">${stage}</div><div class="gx-cp-callbar">${bar}</div>${big}</div>`;
}

function droppedScreen() {
  return `<div class="gx-cp-callwrap">${statusBar()}<div class="gx-cp-stage">${herPhoto(150)}<h1>Your connection dropped</h1><p>${esc(`The call with ${her()} ended.`)}</p></div><div class="gx-cp-btns gx-cp-dropped">${button(`Video call ${her()} again`, 'cp-call-again', { kind: 'prom', wide: true, icon: 'video' })}${button('Close', 'cp-dropped-close', { kind: 'plain', wide: true })}</div></div>`;
}

function addPersonSheet() {
  const api = callingApi();
  const { call } = callState();
  const there = call ? [...call.members, ...(call.joining || [])] : [];
  const people = (api ? api.family() : []).filter((name) => name !== ME && !there.includes(name));
  const rows = people.map((name) => row({ key: `cp-add-person:${name}`, lead: face(name, 44), title: name, chevron: false })).join('');
  return sheetFrame('Add someone', rows ? `<div class="gx-cp-section">${rows}</div><p class="gx-cp-note">${esc(`${her()} chose who can join her calls.`)}</p>` : `<div class="gx-cp-calm">Everyone who can join is already on the call</div>`);
}

function miniBar(call) {
  const share = myShare();
  const sharing = !!share && share.phase === 'on';
  const timer = `<span data-cp-timer="${call.startedAt || ''}">${call.startedAt ? elapsedText(call) : ''}</span>`;
  const words = `<span class="gx-cp-mini-words"><b>${esc(her())} · ${timer}</b>${sharing ? '<span>Sharing her screen</span>' : ''}</span>`;
  const others = [...call.members, ...(call.joining || [])].filter((name) => name !== ME);
  return `<div class="gx-cp-minibar"><button data-ax="gx-cp-restore" aria-label="${esc(sharing ? `Back to ${herPossessive()} screen` : `Back to the call with ${her()}`)}">${herPhoto(40)}${words}</button><button class="gx-cp-ghost" data-ax="gx-cp-mute" aria-label="${phone.muted ? 'Unmute' : 'Mute'}" aria-pressed="${phone.muted}">${axi(phone.muted ? 'micOff' : 'mic', 22, 2.2)}</button><button class="gx-cp-ghost gx-cp-end" data-ax="gx-cp-end" aria-label="${others.length ? 'Leave the call' : 'End call'}">${axi('phoneOff', 22, 2.2)}</button></div>`;
}

function statusBar() {
  return `<div class="gx-cp-status" aria-hidden="true"><span>${esc(clockText())}</span><span>${axi('wifi', 18, 2.4)}</span></div>`;
}

function roleSwitcherBar() {
  return `<div class="gx-cp-seg" role="group" aria-label="Companion role" style="margin:6px 14px 4px;padding:4px">${COMPANION_ROLES.map(([id, label]) => `<button data-ax="gx-cp-role:${id}" aria-pressed="${phone.role === id}" style="height:34px;font-size:13px">${esc(label)}</button>`).join('')}</div>`;
}

function tabBar() {
  const tabs = [
    ['home', 'Home', 'home'],
    ['calendar', 'Calendar', 'cal'],
    ...(isAdminRole() ? [['passwords', 'Passwords', 'lock']] : []),
    ['people', 'People', 'users'],
  ];
  return `<nav class="gx-cp-tabs" aria-label="Companion" data-story='spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"' data-quint="tabRoute">${tabs.map(([id, label, icon]) => `<button class="gx-cp-tab" data-ax="gx-cp-tab:${id}" data-story='spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"' data-quint="tabRoute"${phone.tab === id ? ' aria-current="page"' : ''}>${axi(icon, 26, 2.2)}${label}</button>`).join('')}</nav>`;
}

function phoneHtml() {
  observeTablet();
  const current = LAYER.companion.current();
  if (current === 'gx-needs' || current === 'gx-chase-ok') {
    phone.tab = 'home';
    phone.page = null;
  }
  if (!isAdminRole() && phone.tab === 'passwords') {
    phone.tab = 'home';
    phone.page = null;
  }
  if (phone.pairing) return `<div class="gx-cp" aria-label="Susan’s phone">${statusBar()}${pairingScreen()}</div>`;
  const dropped = CALLING_ON ? droppedCall() : null;
  if (dropped) return `<div class="gx-cp" aria-label="Susan’s phone">${droppedScreen()}</div>`;
  const call = CALLING_ON ? myCall() : null;
  if (call && !phone.callMinimised) return `<div class="gx-cp" aria-label="Susan’s phone">${callScreen(call)}${sheetHtml()}</div>`;
  const body = phone.tab === 'calendar' ? calendarScreen() : phone.tab === 'passwords' ? passwordsTabScreen() : phone.tab === 'people' ? peopleTab() : homeScreen();
  return `<div class="gx-cp" aria-label="Susan’s phone">${statusBar()}${roleSwitcherBar()}<div class="gx-cp-body" data-cp-scroll="${esc(phone.tab + (phone.page || ''))}">${body}</div>${undoBar()}${call ? miniBar(call) : ''}${tabBar()}${sheetHtml()}</div>`;
}

function openSheet(kind, fields) {
  phone.sheet = { kind, ...(fields || {}) };
}

function goTab(tab) {
  if (tab === 'passwords' && !isAdminRole()) return;
  phone.heroSaid = '';
  phone.callAgain = false;
  phone.tab = tab;
  phone.page = null;
  phone.sheet = null;
  LAYER.companion.go(tab === 'passwords' ? 'home' : tab);
  phone.tab = tab;
}

function startCall(wantsScreen) {
  if (!CALLING_ON) return;
  const api = callingApi();
  if (!api || tabletOffline()) return;
  phone.heroSaid = '';
  phone.callAgain = false;
  phone.needs.filter((need) => need.kind === 'missed-call').forEach((need) => {
    need.answered = true;
  });
  phone.sheet = null;
  phone.callMinimised = false;
  phone.callView = wantsScreen ? 'screen' : 'faces';
  const call = myCall();
  if (call && call.phase === 'live') {
    if (wantsScreen) api.helper.asks(ME);
    return;
  }
  api.helper.calls(ME, !!wantsScreen);
}

function finishApproval(need, approval) {
  if (need.observe) return;
  const words = { booked: { text: 'You said yes · booking now' }, ordered: { text: `You said yes · ${her()} hasn’t placed the order yet` } }[need.words] || { text: `You said yes · ${her()} can go ahead`, done: true };
  approval.status = words;
  logActivity('check', `You approved ${need.title}`);
}

function approve(id) {
  const need = findNeed(id);
  if (!need || !need.approve) return;
  phone.face = { id };
  setTimeout(() => {
    if (!phone.face || phone.face.id !== id) return;
    phone.face = null;
    const approval = { id, need, status: { text: need.pending || 'Saying yes…' } };
    phone.approvals = phone.approvals.filter((entry) => entry.id !== id).concat(approval);
    need.approve();
    if (need.observe) logActivity('check', `You approved ${need.title}`);
    else finishApproval(need, approval);
    G.render();
  }, FACE_ID_MS);
}

LAYER.act('cp-tab', (tab) => {
  giveBackOnLeaving();
  goTab(tab);
});
LAYER.act('cp-close', () => {
  const sheet = phone.sheet;
  if (sheet && sheet.kind === 'need') {
    const approval = phone.approvals.find((entry) => entry.id === sheet.id);
    if (approval && approval.status.done) phone.approvals = phone.approvals.filter((entry) => entry !== approval);
  }
  phone.sheet = null;
});
LAYER.act('cp-sheet', (rest) => {
  const [kind, id] = rest.split(/:(.*)/);
  openSheet(kind, { id });
});
LAYER.act('cp-noop', () => false);
LAYER.act('cp-reply', (key) => {
  phone.sheet = null;
  dispatch(key);
});
LAYER.act('cp-need', (id) => openSheet('need', { id }));
LAYER.act('cp-photo-withdraw', () => {
  const api = callingApi();
  if (!api || !api.helper.withdrawsPhoto) return;
  phone.photoWithdrawn = true;
  api.helper.withdrawsPhoto();
  phone.sheet = null;
});
LAYER.act('cp-now', (area) => openSheet('now', { area: area || null }));
LAYER.act('cp-approve', (id) => approve(id));
LAYER.act('cp-not-now', (id) => {
  const need = findNeed(id);
  if (!need) return;
  if (need.notNow) need.notNow();
  else LAYER.tell({ t: `${ME} said not now`, l: need.title, i: G.av('susan', 56), c: '' });
  const own = phone.needs.find((entry) => entry.id === id);
  if (own) own.answered = true;
  logActivity('x', `You said not now to ${need.title}`);
  phone.heroSaid = `You said not now · ${her()} sees it on her tablet`;
  phone.sheet = null;
});
LAYER.act('cp-dismiss', (id) => {
  const need = findNeed(id);
  phone.dismissed.add(id);
  const own = phone.needs.find((entry) => entry.id === id);
  if (own && own.logEntry) relog(own.logEntry, `${own.title} · You marked it handled`);
  else if (need && !['setup', 'told'].includes(need.kind)) logActivity('check', `${need.title} · You marked it handled`);
  phone.sheet = null;
});
LAYER.act('cp-all-lines', () => {
  if (phone.sheet) phone.sheet.allLines = true;
});
LAYER.act('cp-bigger', () => {
  phone.mirrorBig = true;
});
LAYER.act('cp-smaller', () => {
  phone.mirrorBig = false;
});
LAYER.act('cp-role', (role) => {
  if (!COMPANION_ROLES.some(([id]) => id === role)) return;
  phone.role = role;
  if (!isAdminRole()) {
    phone.pwShown = null;
    phone.pwDraft = null;
    if (phone.tab === 'passwords') phone.tab = 'home';
    if (phone.sheet && phone.sheet.kind === 'pw-add') phone.sheet = null;
  }
});
LAYER.act('cp-perm-see', (name) => {
  if (!REMOTE_CONTROL_ON) return;
  const api = callingApi();
  if (api && api.setCanSeeScreen) api.setCanSeeScreen(name, !api.canSeeScreen(name));
});
LAYER.act('cp-perm-control', (name) => {
  if (!REMOTE_CONTROL_ON) return;
  const api = callingApi();
  if (api && api.setCanControlScreen) api.setCanControlScreen(name, !api.canControlScreen(name));
});
LAYER.act('cp-perm-cal', (name) => {
  const entry = helper(name);
  if (entry) entry.calendar = !entry.calendar;
});
LAYER.act('cp-tablet-ts', (size) => {
  X.ts = size;
});
LAYER.act('cp-tablet-vol', (step) => {
  X.vol = Math.max(0, Math.min(100, (X.vol || 70) + 10 * Number(step)));
});
LAYER.act('cp-pw-reveal', (id) => {
  if (!isAdminRole()) return;
  phone.pwShown = phone.pwShown === id ? null : id;
});
LAYER.act('cp-pw-add', () => {
  if (!isAdminRole()) return;
  phone.pwDraft = { site: '', user: '', secret: '' };
  openSheet('pw-add');
});
LAYER.act('cp-pw-save', () => {
  if (!isAdminRole() || !phone.pwDraft) return;
  const pwApi = LAYER.need('passwords');
  if (pwApi && pwApi.addItem && pwApi.addItem(phone.pwDraft)) {
    logActivity('lock', `You saved a password for ${phone.pwDraft.site.trim()}`);
    phone.pwDraft = null;
    phone.sheet = null;
  }
});
LAYER.act('cp-pw-delete', (id) => {
  if (!isAdminRole()) return;
  const pwApi = LAYER.need('passwords');
  if (pwApi && pwApi.deleteItem && pwApi.deleteItem(id)) {
    if (phone.pwShown === id) phone.pwShown = null;
    logActivity('trash', 'You removed a saved password');
  }
});
LAYER.act('cp-reminder-done', (value) => {
  const [id] = value.split(':');
  const reminders = remindersApi();
  const entry = reminders && reminders.today().find((item) => item.id === id);
  if (!entry) return;
  reminders.doneByCaregiver(id);
  logActivity('check', `You marked ${entry.title.toLowerCase()} done for ${her()}`);
  phone.sheet = null;
});
LAYER.act('cp-reminder-skip', (planId) => {
  const reminders = remindersApi();
  const plan = reminders && reminders.plans().find((item) => item.id === planId);
  if (!plan || !reminders.skipByCaregiver(planId)) return;
  logActivity('x', `You skipped ${plan.title} today`);
  phone.sheet = null;
});
LAYER.act('cp-reminder-snooze', (id) => {
  const reminders = remindersApi();
  const entry = reminders && reminders.today().find((item) => item.id === id);
  if (!entry || !reminders.snoozeByCaregiver(id)) return;
  logActivity('clock', `You snoozed ${entry.title} for 15 minutes`);
  phone.sheet = null;
});
LAYER.act('cp-reminder-edit', (planId) => {
  const reminders = remindersApi();
  const plan = reminders && reminders.plans().find((item) => item.id === planId);
  if (!plan || tabletOffline()) return;
  const repeat = plan.repeat.kind === 'OnDays' ? 'Weekdays' : plan.repeat.kind === 'Once' ? 'Once' : 'Daily';
  const day = plan.repeat.kind === 'Once' ? offsetOf(new Date(plan.repeat.day)) : 0;
  phone.draft = { kind: 'reminder', editId: plan.id, title: plan.title, where: '', day: Math.max(0, day), start: plan.times[0] || 600, who: 'David', tell: !!plan.tellCaregiver, repeat, getThere: null, picking: null, pickMonth: null };
  openSheet('add');
});
LAYER.act('cp-add-reminder', () => {
  const nextHour = (Math.floor(minutesNow() / 60) + 1) * 60;
  phone.draft = { kind: 'reminder', editId: null, title: '', where: '', day: 0, start: Math.min(21 * 60, Math.max(8 * 60, nextHour)), who: 'David', tell: false, repeat: 'Daily', getThere: null, picking: null, pickMonth: null };
  openSheet('add');
});
LAYER.act('cp-event-edit', (id) => {
  const event = X.cal.events.find((entry) => String(entry.id) === String(id));
  if (!event) return;
  phone.draft = { kind: 'appointment', editId: event.id, title: event.title, where: event.where || '', day: Math.max(0, offsetOf(event.day)), start: event.start, who: 'David', tell: true, repeat: 'Once', getThere: event.getThere || null, picking: null, pickMonth: null };
  openSheet('add');
});
const sheetPlan = () => {
  const reminders = remindersApi();
  const entry = reminders && phone.sheet && reminders.today().find((item) => item.id === phone.sheet.id);
  return entry ? reminders.plans().find((plan) => plan.id === entry.planId) || null : null;
};
LAYER.act('cp-reminder-time', () => {
  const plan = sheetPlan();
  if (!plan || tabletOffline()) return;
  phone.sheet.step = 'time';
  phone.sheet.time = plan.times[0];
});
LAYER.act('cp-reminder-time-step', (step) => {
  phone.sheet.time = Math.max(5 * 60, Math.min(22 * 60, phone.sheet.time + 30 * Number(step)));
});
LAYER.act('cp-reminder-time-cancel', () => {
  phone.sheet.step = null;
});
LAYER.act('cp-reminder-retime', () => {
  const plan = sheetPlan();
  if (!plan || tabletOffline() || !remindersApi().retimeByCaregiver(plan.id, phone.sheet.time)) return;
  logActivity('bell', `You moved ${plan.title} to ${tLab(phone.sheet.time)}`);
  phone.sheet = null;
});
LAYER.act('cp-reminder-off', (planId) => {
  const plan = remindersApi() && remindersApi().plans().find((entry) => entry.id === planId);
  if (!plan || tabletOffline() || !remindersApi().takeOffByCaregiver(planId)) return;
  logActivity('trash', `You took off ${plan.title}`);
  phone.sheet = null;
});
LAYER.act('cp-call', () => startCall(false));
LAYER.act('cp-see', () => {
  if (!REMOTE_CONTROL_ON) return;
  if (phone.plan !== 'Managed' || levelOf(ME) !== 'help') {
    startCall(true);
    return;
  }
  if (!callingApi() || tabletOffline()) return;
  phone.face = { id: 'managed' };
  setTimeout(() => {
    if (!phone.face || phone.face.id !== 'managed') return;
    phone.face = null;
    startManaged();
    G.render();
  }, FACE_ID_MS);
});

function startManaged() {
  const api = callingApi();
  if (!api) return;
  phone.heroSaid = '';
  phone.sheet = null;
  phone.callMinimised = false;
  phone.callView = 'faces';
  const call = myCall();
  if (!call || call.phase !== 'live') {
    if (callState().call) return;
    api.helper.calls(ME, 'help');
    api.answer(false);
  }
  api.helper.startsManaged();
}
LAYER.act('cp-join', () => {
  const api = callingApi();
  const other = othersCall();
  if (!api || !other || phone.joining) return;
  const { call } = callState();
  if (call && call.phase === 'live') {
    api.helper.asksToJoin(ME);
    phone.joining = true;
  }
});
LAYER.act('cp-her-phone', () => {
  const said = keepTogether(`Your phone app opens to call ${HER_PHONE}.`);
  if (phone.pairing) phone.pairing.said = said;
  else if (phone.sheet) phone.sheet.said = said;
  else phone.heroSaid = said;
});
LAYER.act('cp-driver', (name) => {
  if (phone.sheet) phone.sheet.said = `Your phone app opens to call ${name}.`;
});
LAYER.act('cp-answer', () => {
  const api = callingApi();
  if (api) api.helper.answers();
});
LAYER.act('cp-decline', () => {
  const api = callingApi();
  if (api) api.helper.declines();
});
LAYER.act('cp-end', () => {
  const api = callingApi();
  const call = myCall();
  if (!api || !call) return;
  const others = call.members.filter((name) => name !== ME);
  if (call.phase === 'live' && others.length) {
    call.members = others;
    phone.leftCall = call;
  } else api.endCall();
  phone.taps = [];
});
LAYER.act('cp-add-person', (name) => {
  const api = callingApi();
  if (api) api.helper.adds(ME, name);
  phone.sheet = null;
});
LAYER.act('cp-dropped-close', () => {
  phone.droppedClosed = droppedCall();
});
LAYER.act('cp-call-again', () => {
  const call = droppedCall();
  const api = callingApi();
  if (!call || !api) return;
  phone.droppedClosed = call;
  if (call.phase === 'live') {
    api.helper.asksToJoin(ME);
    phone.joining = true;
    return;
  }
  api.endCall();
  startCall(false);
});
LAYER.act('cp-ring-anyway', () => {
  const api = callingApi();
  if (api) api.helper.ringsAnyway();
});
LAYER.act('cp-withdraw', () => {
  const share = myShare();
  const api = callingApi();
  if (!share || !api) return;
  if (helpPending(share)) {
    share.wantsControl = false;
    phone.lastShare = 'on';
  } else {
    api.helper.stopsSeeing();
    phone.lastShare = null;
    phone.callView = 'faces';
  }
});
LAYER.act('cp-mute', () => {
  phone.muted = !phone.muted;
});
LAYER.act('cp-camera', () => {
  phone.cameraOff = !phone.cameraOff;
});
function giveBackOnLeaving() {
  const share = myShare();
  const api = callingApi();
  if (!share || !share.control || !api) return;
  phone.givingBack = true;
  api.helper.givesBack();
  phone.shareNote = { text: 'You gave back control', until: Date.now() + 8000 };
  setTimeout(() => G.render(), 8100);
}
LAYER.act('cp-minimise', () => {
  giveBackOnLeaving();
  phone.callMinimised = true;
});
LAYER.act('cp-restore', () => {
  phone.callMinimised = false;
  const share = myShare();
  if (share && share.phase === 'on') phone.callView = 'screen';
});
LAYER.act('cp-call-view', (view) => {
  if (view !== 'screen') giveBackOnLeaving();
  phone.callView = view;
});
LAYER.act('cp-take', () => {
  const share = myShare();
  if (!REMOTE_CONTROL_ON || !share || share.level !== 'help' || hiddenScreen()) return;
  phone.face = { id: 'control' };
  setTimeout(() => {
    if (!phone.face || phone.face.id !== 'control') return;
    phone.face = null;
    const api = callingApi();
    if (api && myShare()) api.helper.takesControl();
    G.render();
  }, FACE_ID_MS);
});
LAYER.act('cp-give-back', () => giveBackOnLeaving());
LAYER.act('cp-rc-mode', (mode) => {
  if (!REMOTE_CONTROL_ON) return;
  if (['tap', 'longpress', 'drag'].includes(mode)) phone.rcMode = mode;
});
LAYER.act('cp-rc-zoom', () => {
  if (!REMOTE_CONTROL_ON) return;
  phone.rcZoom = phone.rcZoom === 'zoom' ? 'fit' : 'zoom';
});
LAYER.act('cp-rc-scroll', (direction) => {
  const share = myShare();
  const api = callingApi();
  if (!REMOTE_CONTROL_ON || !share || !share.control || !api || hiddenScreen()) return;
  api.helper.scroll(direction);
});
LAYER.act('cp-rc-key', (key) => {
  const share = myShare();
  const api = callingApi();
  if (!REMOTE_CONTROL_ON || !share || !share.control || !api || hiddenScreen()) return;
  api.helper.pressKey(key);
});
LAYER.act('cp-rc-type', () => {
  const share = myShare();
  const api = callingApi();
  if (!REMOTE_CONTROL_ON || !share || !share.control || !api || hiddenScreen() || !phone.rcTypeDraft.trim()) return;
  const typed = api.helper.typeText(phone.rcTypeDraft);
  if (typed) phone.rcTypeDraft = '';
  else phone.shareNote = { text: `Only ${her()} can type in private fields`, until: Date.now() + 6000, refused: true };
});
LAYER.act('cp-rc-kill', () => {
  const api = callingApi();
  if (api && api.helper && api.helper.stopsSeeing) api.helper.stopsSeeing();
  phone.mirrorBig = false;
  phone.callView = 'faces';
});
LAYER.act('cp-touch', (unused, element, event) => {
  const share = myShare();
  if (!REMOTE_CONTROL_ON || !share || hiddenScreen()) return false;
  const box = element.getBoundingClientRect();
  const turned = !!element.closest('.gx-cp-big');
  const across = turned ? (event.clientY - box.top) / box.height : (event.clientX - box.left) / box.width;
  const down = turned ? (box.right - event.clientX) / box.width : (event.clientY - box.top) / box.height;
  const tap = { x: Math.round(across * 100), y: Math.round(down * 100) };
  phone.taps = [tap];
  phone.pointedOnce = true;
  phone.tookOver = false;
  const api = callingApi();
  if (api) {
    if (share.control) {
      if (phone.rcMode === 'longpress') api.helper.longPress(tap);
      else if (phone.rcMode === 'drag') api.helper.scroll(tap.y < 50 ? 'up' : 'down');
      else api.helper.taps(tap);
    } else api.helper.points(tap);
    const pointer = api.state().pointer;
    if (share.control && pointer && pointer.refused && pointer.element) {
      const words = (pointer.element.closest('button, [role="button"], .a-row') || pointer.element).textContent.trim().replace(/\s+/g, ' ');
      phone.shareNote = { text: `Only ${her()} can tap ${words || 'that'}`, until: Date.now() + 8000, refused: true };
    }
  }
  setTimeout(() => {
    if (phone.taps[0] === tap) {
      phone.taps = [];
      G.render();
    }
  }, 3000);
});

LAYER.act('cp-today', () => {
  phone.calendarDay = 0;
  phone.monthOpen = false;
  goTab('calendar');
});
LAYER.act('cp-month', () => {
  phone.monthOpen = !phone.monthOpen;
});
LAYER.act('cp-cal-step', (step) => {
  const selected = dayOf(phone.calendarDay);
  phone.calendarDay = offsetOf(phone.monthOpen ? shiftMonth(selected, Number(step)) : addD(selected, 7 * Number(step)));
});
LAYER.act('cp-day', (offset) => {
  phone.calendarDay = Number(offset);
  phone.monthOpen = false;
});
LAYER.act('cp-event', (id) => openSheet('event', { id, step: null }));
LAYER.act('cp-event-getting', () => {
  phone.sheet.step = 'getting';
});
LAYER.act('cp-event-back', () => {
  phone.sheet.step = null;
});
LAYER.act('cp-getting', (rest) => {
  const [id, kind] = rest.split(':');
  const event = X.cal.events.find((entry) => String(entry.id) === id);
  if (!event || rideArranged(event)) return;
  const changed = event.getThere !== kind;
  event.getThere = kind;
  if (kind === 'caregiver') event.driveAsk = null;
  if (phone.rideCancelled && phone.rideCancelled.eventId === event.id) phone.rideCancelled = null;
  logActivity('car', `${event.title}: ${GETTING_THERE_LOGGED[kind]}`);
  if (changed && kind === 'caregiver' && LAYER.need('tellDrive')) LAYER.need('tellDrive')(event, true);
  phone.sheet.step = kind === 'car' ? 'getting' : null;
});
LAYER.act('cp-ride-cancel-ask', () => {
  phone.sheet.step = 'ride-cancel';
});
LAYER.act('cp-ride-cancel', (id) => {
  const event = X.cal.events.find((entry) => String(entry.id) === id);
  const ride = event && liveRide(event);
  const rides = ridesApi();
  if (!ride || !rides || !RIDE_CANCELLABLE.includes(ride.phase)) return;
  const asked = rides.cancel(ride.id, () => {
    phone.rideCancelled = { eventId: event.id, vendor: ride.vendor };
    logActivity('car', `Ride to ${ride.place} cancelled · ${ride.vendor} confirmed`);
  });
  if (asked) phone.sheet.step = 'getting';
});
LAYER.act('cp-book-ride', (id) => {
  const event = X.cal.events.find((entry) => String(entry.id) === id);
  const rides = ridesApi();
  const rideId = event && rides && rides.requestFor ? rides.requestFor(event.id) : null;
  if (rideId === null) return;
  phone.ownRequests.add(`ride:${rideId}`);
  logActivity('car', `You asked for a ride to ${event.who || event.title}`);
  openSheet('need', { id: `ride:${rideId}` });
});
LAYER.act('cp-ask-ride', (id) => {
  const event = X.cal.events.find((entry) => String(entry.id) === id);
  if (!event) return;
  event.rideAsked = minutesNow();
  event.rideAskedFrom = event.getThere || null;
  phone.sheet.step = null;
  logActivity('car', event.getThere === 'car' ? `You asked ${her()} to book a ride to ${event.who || event.title}` : `You asked ${her()} how she’ll get to ${event.who || event.title}`);
});
LAYER.act('cp-ride-choose', (id) => {
  const event = X.cal.events.find((entry) => String(entry.id) === id);
  if (!event) return;
  S.view = 'calendar';
  X.cal.form = null;
  X.cal.sel = event.day;
  X.cal.detail = event.id;
  X._key = null;
});
LAYER.act('cp-ride-book', (id) => {
  const event = X.cal.events.find((entry) => String(entry.id) === id);
  const rides = ridesApi();
  if (event && rides) rides.draftFor({ eventId: event.id });
});
LAYER.notice('cp-ride-question', {
  order: 30,
  when: () => {
    const event = X.cal.events.find((entry) => entry.rideAsked !== undefined && (!entry.getThere || (entry.getThere === 'car' && !rideFor(entry))) && entry.driveAsk !== 'asking');
    if (!event || (S.view === 'calendar' && X.cal.detail === event.id) || (event.getThere === 'car' && S.view === 'rides')) return null;
    const place = event.who || event.title;
    if (event.getThere === 'car') return { i: G.av('susan', 56), c: '', t: `${ME} asked you to book a ride to ${place}`, b: [['Book a ride', `gx-cp-ride-book:${event.id}`, 1]] };
    return { i: G.av('susan', 56), c: '', t: `${ME} asked: how will you get to ${place}?`, b: [['Choose', `gx-cp-ride-choose:${event.id}`, 1]] };
  },
});
LAYER.act('cp-remove-ask', (id) => {
  const event = X.cal.events.find((entry) => String(entry.id) === id);
  if (!event) return;
  if (addedBy(event) === ME && !rideFor(event)) {
    removeEvent(event, null);
    return;
  }
  phone.sheet.step = 'remove';
  phone.sheet.reason = null;
});
LAYER.act('cp-reason', (reason) => {
  phone.sheet.reason = reason;
});
LAYER.act('cp-keep', () => {
  phone.sheet.step = null;
});
LAYER.act('cp-remove', (value) => {
  const [id, rideChoice] = value.split(':');
  const event = X.cal.events.find((entry) => String(entry.id) === id);
  if (!event || !phone.sheet.reason) return;
  removeEvent(event, phone.sheet.reason, rideChoice);
});

const UNDO_REMOVE_MS = 8000;

function removeEvent(event, reason, rideChoice) {
  const ride = rideFor(event);
  const cancelRide = !!ride && rideChoice === 'cancel';
  const keptRideTo = ride && !cancelRide ? ride.place : null;
  const change = { id: `removed-${event.id}`, kind: 'removed', event, title: event.title, reason, keptRideTo, rideId: cancelRide ? ride.id : null, ridePlace: ride ? ride.place : null, rideVendor: ride ? ride.vendor : null, at: minutesNow() };
  const told = phone.told.get(event.id);
  phone.hidden.add(event.id);
  phone.told.delete(event.id);
  phone.sheet = null;
  if (tabletOffline()) phone.offlineNote = `${herPossessive()} tablet is offline. She’ll see this when it’s back.`;
  const finish = () => {
    phone.undoRemove = null;
    sendChange(change);
    logActivity('trash', `You took ${event.title} off her calendar${reason ? ` · ${reason.toLowerCase()}` : ''}${cancelRide ? ` · cancelling her ride to ${ride.place}` : ''}${keptRideTo ? ` · her ride to ${keptRideTo} is still booked` : ''}`);
    G.render();
  };
  if (phone.undoRemove) phone.undoRemove.finish();
  phone.undoRemove = { event, told, cancelRide, finish, timer: setTimeout(finish, UNDO_REMOVE_MS) };
}

LAYER.act('cp-undo-remove', () => {
  const pending = phone.undoRemove;
  if (!pending) return;
  clearTimeout(pending.timer);
  phone.undoRemove = null;
  phone.hidden.delete(pending.event.id);
  if (pending.told) phone.told.set(pending.event.id, pending.told);
  if (!tabletChanges.some((change) => change.queued)) phone.offlineNote = null;
});

const undoBar = () => {
  const note = phone.offlineNote ? `<div class="gx-cp-undo" role="status"><span>${axi('wifiOff', 20, 2.2)}${esc(phone.offlineNote)}</span></div>` : '';
  if (!phone.undoRemove) return note;
  return `${note}<div class="gx-cp-undo" role="status"><span>${axi('trash', 20, 2.2)}${phone.undoRemove.cancelRide ? 'Taken off · ride cancels too' : 'Taken off'}</span><button data-ax="gx-cp-undo-remove">Undo</button></div>`;
};

function freeHour(day, from) {
  const busy = (start) => calendarEvents().some((event) => sameD(event.day, dayOf(day)) && event.start < start + 60 && (event.end || event.start + 60) > start);
  for (let start = from; start <= 20 * 60; start += 60) if (!busy(start)) return start;
  return from;
}

LAYER.act('cp-add', () => {
  const nextHour = (Math.floor(minutesNow() / 60) + 1) * 60;
  const late = nextHour > 21 * 60;
  const day = Math.max(late ? 1 : 0, phone.calendarDay);
  phone.draft = { kind: 'appointment', editId: null, title: '', where: '', day, start: freeHour(day, day > 0 ? 10 * 60 : Math.max(10 * 60, nextHour)), who: 'David', tell: true, repeat: 'Daily', getThere: null, picking: null, pickMonth: null };
  openSheet('add');
});
LAYER.act('cp-draft-kind', (kind) => {
  phone.draft.kind = kind;
  if (kind === 'reminder') phone.draft.tell = false;
  else phone.draft.tell = true;
});
LAYER.act('cp-draft-who', (name) => {
  phone.draft.who = name;
});
LAYER.act('cp-draft-day', (step) => {
  phone.draft.day = Math.max(0, Math.min(DRAFT_DAYS, phone.draft.day + Number(step)));
});
LAYER.act('cp-draft-time', (step) => {
  phone.draft.start = Math.max(DRAFT_TIMES[0], Math.min(DRAFT_TIMES[DRAFT_TIMES.length - 1], phone.draft.start + 15 * Number(step)));
});
LAYER.act('cp-draft-pick', (what) => {
  phone.draft.picking = what || null;
  phone.draft.pickMonth = what === 'day' ? dayOf(phone.draft.day) : null;
});
LAYER.act('cp-draft-pick-month', (step) => {
  phone.draft.pickMonth = shiftMonth(phone.draft.pickMonth || dayOf(phone.draft.day), Number(step));
});
LAYER.act('cp-draft-pick-day', (offset) => {
  const day = Number(offset);
  if (day < 0 || day > DRAFT_DAYS) return;
  Object.assign(phone.draft, { day, picking: null, pickMonth: null });
});
LAYER.act('cp-draft-pick-time', (start) => {
  Object.assign(phone.draft, { start: Number(start), picking: null });
});
LAYER.act('cp-draft-tell', () => {
  phone.draft.tell = !phone.draft.tell;
});
LAYER.act('cp-draft-repeat', (repeat) => {
  phone.draft.repeat = repeat;
});
LAYER.act('cp-draft-med', (id) => {
  phone.draft.medId = id;
});
LAYER.act('cp-draft-getting', (kind) => {
  phone.draft.getThere = kind;
});
LAYER.act('cp-draft-save', () => {
  const draft = phone.draft;
  if (draft.kind === 'reminder') {
    const reminders = remindersApi();
    const title = draft.title.trim();
    if (!reminders || !title) return;
    const repeat = { Daily: { kind: 'Daily' }, Weekdays: { kind: 'OnDays', days: [1, 2, 3, 4, 5] }, Once: { kind: 'Once', day: dayOf(draft.day).getTime() } }[draft.repeat];
    if (draft.editId) {
      reminders.editByCaregiver(draft.editId, { title, time: draft.start, repeat, tellCaregiver: !!draft.tell });
      logActivity('bell', `You updated ${title}`);
    } else {
      reminders.addFromCaregiver({ title, time: draft.start, repeat, tellCaregiver: !!draft.tell });
      logActivity('bell', `You added ${title}`);
    }
    phone.sheet = null;
    phone.draft = null;
    return;
  }
  const visit = draft.kind === 'visit';
  if (visit ? !draft.who : !draft.title.trim()) return;
  const title = visit ? `Video visit with ${draft.who}` : draft.title.trim();
  if (draft.editId) {
    const existing = X.cal.events.find((entry) => entry.id === draft.editId);
    if (existing) {
      existing.title = title;
      existing.day = dayOf(draft.day);
      existing.start = draft.start;
      existing.end = draft.start + 60;
      existing.where = draft.where.trim();
      existing.getThere = draft.getThere || null;
      logActivity('cal', `You updated ${title}`);
      LAYER.tell({ t: `${ME} updated ${title}`, l: whenText(existing.day, existing.start), i: G.av('susan', 56), c: '' });
    }
    phone.calendarDay = draft.day;
    phone.draft = null;
    phone.sheet = null;
    return;
  }
  const event = { id: nextEventId++, title, day: dayOf(draft.day), start: draft.start, end: draft.start + (visit ? 30 : 60), where: visit ? `${draft.who} will video call you` : draft.where.trim(), remind: '1 hour before', repeat: 'Never', by: ME, ...(visit ? { video: draft.who } : {}) };
  if (!visit && draft.where.trim()) event.who = '';
  if (!visit) Object.assign(event, { getThere: draft.getThere || null, appointment: true });
  phone.told.set(event.id, { state: draft.tell ? 'pending' : 'none', at: minutesNow() });
  sendChange({ id: `added-${event.id}`, kind: 'added', event, eventId: event.id, title, at: minutesNow(), silent: !draft.tell });
  logActivity('cal', addedWords(title, event.day, event.start));
  phone.calendarDay = draft.day;
  phone.draft = null;
  phone.sheet = null;
});

LAYER.act('cp-page', (page) => {
  phone.page = page || null;
  phone.sheet = null;
  X._key = null;
});
LAYER.act('cp-plan', (plan) => {
  if (plan === phone.plan || phone.planAsk) return;
  phone.planNote = null;
  if (PLAN_RANK[plan] < PLAN_RANK[phone.plan]) {
    phone.plan = plan;
    LAYER.tell({ t: `${ME} changed how she helps you`, l: PLAN_ASKS[plan].tablet, i: G.av('susan', 56), c: '' });
    logActivity('shield', `You changed how ${her()} gets help to ${planLabel(plan)}`);
    phone.planNote = `${herPossessive()} tablet shows this`;
    return;
  }
  openSheet('plan', { plan });
});
LAYER.act('cp-plan-send', (plan) => {
  phone.planAsk = plan;
  phone.sheet = null;
});
LAYER.act('cp-notify', (field) => {
  phone.notifications[field] = !phone.notifications[field];
});
LAYER.act('cp-quiet', (rest) => {
  const [edge, step] = rest.split(':');
  phone.quiet[edge] = (phone.quiet[edge] + 30 * Number(step) + 1440) % 1440;
});
LAYER.act('cp-limit', (rest) => {
  const [kind, step] = rest.split(':');
  if (phone.limits.everyTime) return;
  phone.limits[kind] = Math.max(10, phone.limits[kind] + 10 * Number(step));
});
LAYER.act('cp-new-payee', () => {
  const chase = LAYER.need('chaseCoSign');
  if (chase) chase.setAskFirst(!chase.askFirst());
});
LAYER.act('cp-every-time', () => {
  phone.limits.everyTime = !phone.limits.everyTime;
});
LAYER.act('cp-setup', (id) => {
  const service = serviceOf(id);
  if (!service) return;
  const only = !service.isOn() && !service.parts && service.providers.length === 1;
  openSheet('setup', { id: service.id, step: null, provider: service.isOn() || only ? service.providers[0] : null });
  if (only) setupAfterProvider(phone.sheet, service);
});

function setupAfterProvider(sheet, service) {
  sheet.step = service.signIn ? 'signin' : service.address ? 'address' : 'connecting';
  if (sheet.step === 'connecting') setTimeout(() => {
    finishSetup(service);
    G.render();
  }, SETUP_MS);
}
LAYER.act('cp-setup-part', (id) => {
  const sheet = phone.sheet;
  const service = sheet && serviceOf(sheet.id);
  const part = service && service.parts && service.parts.find((entry) => entry.id === id);
  if (!part) return;
  sheet.part = part.id;
  sheet.provider = part.provider;
  sheet.step = service.signIn ? 'signin' : 'address';
});
LAYER.act('cp-setup-step', (step) => {
  phone.sheet.step = step;
  phone.sheet.provider = null;
});
LAYER.act('cp-setup-provider', (name) => {
  phone.sheet.provider = name;
});
LAYER.act('cp-setup-next', () => {
  const sheet = phone.sheet;
  const service = serviceOf(sheet.id);
  if (!sheet.provider || !service) return;
  setupAfterProvider(sheet, service);
});
LAYER.act('cp-setup-signin', () => {
  const sheet = phone.sheet;
  const service = serviceOf(sheet.id);
  sheet.step = 'checking';
  setTimeout(() => {
    if (phone.sheet !== sheet || sheet.step !== 'checking') return;
    sheet.step = service.address && !phone.addressConfirmed.has(service.id) ? 'address' : 'connecting';
    if (sheet.step === 'connecting') finishSetup(service);
    G.render();
  }, SETUP_MS);
});
LAYER.act('cp-setup-confirm', () => {
  const sheet = phone.sheet;
  const service = serviceOf(sheet.id);
  phone.addressConfirmed.add(service.id);
  sheet.step = 'connecting';
  setTimeout(() => {
    if (phone.sheet !== sheet || sheet.step !== 'connecting') return;
    finishSetup(service);
    G.render();
  }, SETUP_MS);
});
LAYER.act('cp-setup-off-ask', (id) => {
  phone.sheet.confirmOff = id;
});
LAYER.act('cp-setup-part-open', (id) => {
  phone.sheet.part = id;
  phone.sheet.step = 'part';
});
LAYER.act('cp-setup-keep', () => {
  phone.sheet.confirmOff = false;
});
LAYER.act('cp-setup-off', (value) => {
  const [id, partId] = value.split('/');
  const service = serviceOf(id);
  if (!service || service.hers) return;
  const part = partId && service.parts && service.parts.find((entry) => entry.id === partId);
  if (part) service.turnPart(part.id, false);
  else service.turn(false);
  const label = part ? part.label : service.label;
  logActivity(service.icon, `You turned off ${label}`);
  if (!service.mine) LAYER.tell({ t: `${ME} turned off ${label}`, i: G.av('susan', 56), c: '' });
  if (part && service.isOn()) Object.assign(phone.sheet, { confirmOff: false, step: 'parts', part: null });
  else phone.sheet = null;
});
LAYER.act('cp-invite-helper', (name) => {
  const entry = helper(name);
  if (!entry) return;
  phone.invite = { step: 'code', name, relation: entry.relation[0].toUpperCase() + entry.relation.slice(1) };
  markInvited(phone.invite);
  openSheet('invite');
});
LAYER.act('cp-invite', () => {
  phone.invite = { step: 'name', name: '', relation: null };
  openSheet('invite');
});
LAYER.act('cp-invite-relation', (relation) => {
  phone.invite.relation = relation;
});
LAYER.act('cp-invite-next', () => {
  if (!inviteReady(phone.invite)) return;
  phone.invite.name = phone.invite.name.trim();
  if (phone.invite.relation === 'Other') phone.invite.relation = phone.invite.other.trim();
  phone.invite.step = 'code';
  markInvited(phone.invite);
});

function markInvited(invite) {
  if (phone.invites.some((entry) => entry.name === invite.name)) return;
  phone.invites.push({ name: invite.name, relation: invite.relation });
  logActivity('userPlus', `You invited ${invite.name}`);
}
const LINK_COPIED_MS = 2000;
LAYER.act('cp-invite-share', () => {
  const invite = phone.invite;
  if (!invite || invite.copied) return;
  invite.copied = true;
  setTimeout(() => {
    if (phone.invite !== invite) return;
    phone.invite = null;
    if (phone.sheet && phone.sheet.kind === 'invite') phone.sheet = null;
    G.render();
  }, LINK_COPIED_MS);
});
LAYER.act('cp-invite-resend', (name) => {
  const invite = phone.invites.find((entry) => entry.name === name);
  if (!invite) return;
  Object.assign(invite, { notNow: false, joinAsked: false });
  phone.invite = { step: 'code', name, relation: invite.relation };
  openSheet('invite');
});
LAYER.act('cp-invite-cancel', (name) => {
  phone.invites = phone.invites.filter((entry) => entry.name !== name);
  phone.sheet = null;
});
LAYER.act('cp-pick-photo', (key) => {
  const picked = phone.sheet.picked || [];
  if (phone.sheet.change) return;
  phone.sheet.picked = picked.includes(key) ? picked.filter((entry) => entry !== key) : [...picked, key];
});
LAYER.act('cp-send-kind', (kind) => {
  if (phone.sheet.change) return;
  phone.sheet.sendKind = kind;
  phone.sheet.item = null;
});
LAYER.act('cp-send-item', (id) => {
  if (!phone.sheet.change) phone.sheet.item = id;
});
LAYER.act('cp-send-again', () => {
  openSheet('send', { sendKind: phone.sheet.sendKind });
});
LAYER.act('cp-send', () => {
  const sheet = phone.sheet;
  if (sheet.change || tabletOffline()) return;
  const kind = sheet.sendKind || 'photos';
  if (kind === 'photos') {
    if (!sheet.picked || !sheet.picked.length) return;
    sheet.change = { id: `photos-${Date.now()}`, kind: 'photos', count: sheet.picked.length, at: minutesNow() };
  } else {
    const item = sendable(kind).find((entry) => entry.id === sheet.item);
    if (!item) return;
    sheet.change = { id: `media-${Date.now()}`, kind: 'media', item: { ...item, from: ME, day: 'Today' }, at: minutesNow() };
  }
  tabletChanges.push(sheet.change);
});
LAYER.act('cp-photo-step', (step) => {
  if (phone.sheet && phone.sheet.kind === 'photo') phone.sheet.step = step || null;
});
LAYER.act('cp-photo-use', () => {
  if (!phone.sheet || phone.sheet.kind !== 'photo') return;
  if (tabletOffline()) {
    phone.sheet.said = `${herPossessive()} tablet is offline. Try again when it’s back.`;
    return;
  }
  LAYER.tell({ t: `${ME} has a new photo`, l: 'You see it when she calls', i: G.av('susan', 56), c: '' });
  logActivity('camera', 'You changed your photo');
  phone.sheet.step = 'sent';
});
LAYER.act('cp-remove-phone', () => {
  phone.sheet = null;
  phone.page = null;
  phone.tab = 'home';
  phone.pairing = { step: 'invite', callsHer: HER_FIRST_NAME, shot: false, asks: 0, said: '' };
});

LAYER.act('cp-calls-her', (name) => {
  phone.pairing.callsHer = name === 'Other' ? 'Other' : name;
});
LAYER.act('cp-pair-join', () => {
  const pairing = phone.pairing;
  if (pairing.callsHer === 'Other' || !pairing.callsHer.trim()) pairing.callsHer = HER_FIRST_NAME;
  phone.callsHer = pairing.callsHer.trim();
  pairing.step = 'photo';
});
LAYER.act('cp-pair-shot', (shot) => {
  phone.pairing.shot = shot === '1';
});
LAYER.act('cp-pair-ask', () => {
  const pairing = phone.pairing;
  pairing.asks += 1;
  pairing.step = 'waiting';
  pairing.said = '';
});
LAYER.act('cp-pair-cancel', () => {
  phone.pairing.step = 'cancelled';
});
LAYER.act('cp-pair-close', () => {
  phone.pairing.step = 'invite';
  phone.pairing.said = '';
});
LAYER.act('cp-pair-alerts', (on) => {
  phone.notifications.allowed = on === '1';
  phone.pairing = null;
  goTab('home');
});
LAYER.act('cp-tablet-join', (answer) => {
  if (!phone.pairing || phone.pairing.step !== 'waiting') return;
  if (answer === 'yes') {
    phone.pairing.step = 'alerts';
    LAYER.tell({ t: `${ME} joined your circle`, l: 'She can video call you, see your screen when you share it, help when you let her, and see and change your calendar.', i: G.av('susan', 56), c: 'ok' });
  } else phone.pairing.step = 'notnow';
});
LAYER.act('cp-tablet-plan', (answer) => {
  const plan = phone.planAsk;
  phone.planAsk = null;
  if (answer === 'yes' && plan) {
    phone.plan = plan;
    logActivity('shield', `${her()} said yes to ${planLabel(plan)}`);
  } else logActivity('shield', `${her()} said not now to ${planLabel(plan)}`);
});
LAYER.act('cp-tablet-seen', (id) => {
  const change = tabletChanges.find((entry) => entry.id === id);
  if (!change) return;
  change.done = true;
  if (change.kind === 'added') phone.told.set(change.eventId, { state: 'seen', at: minutesNow() });
});
LAYER.act('cp-tablet-keep', (id) => {
  const change = tabletChanges.find((entry) => entry.id === id);
  if (!change) return;
  change.done = true;
  phone.told.set(change.eventId, { state: 'kept', at: minutesNow() });
});
LAYER.act('cp-tablet-off', (id) => {
  const change = tabletChanges.find((entry) => entry.id === id);
  if (!change) return;
  change.done = true;
  const gone = X.cal.events.find((event) => event.id === change.eventId);
  if (gone) phone.takenOff.push({ title: eventTitle(gone), day: gone.day, start: gone.start, at: minutesNow() });
  X.cal.events = X.cal.events.filter((event) => event.id !== change.eventId);
  phone.told.set(change.eventId, { state: 'off', at: minutesNow() });
  logActivity('trash', `${her()} took ${change.title} off`);
});

LAYER.act('cp-tablet-put-back', (id) => {
  const change = tabletChanges.find((entry) => entry.id === id);
  if (!change || change.kind !== 'removed') return;
  change.done = true;
  if (!X.cal.events.includes(change.event)) X.cal.events.push(change.event);
  phone.hidden.delete(change.event.id);
  phone.told.set(change.event.id, { state: 'putBack', at: minutesNow() });
  logActivity('cal', `${her()} put ${change.title} back`);
  LAYER.tell({ t: `${change.title} is back on your calendar`, l: whenText(change.event.day, change.event.start), i: axi('cal', 30, 2.2), c: 'ok' });
});

const tabletChanges = [];

LAYER.notice('cp-calendar', {
  order: 20,
  when: () => {
    const change = tabletChanges.find((entry) => !entry.done && !entry.queued && !entry.silent);
    if (!change) return null;
    if (change.kind === 'photos') {
      if (!change.delivered) requestAnimationFrame(() => G.render());
      change.delivered = true;
      return { t: `${ME} sent you ${change.count === 1 ? 'a photo' : `${change.count} photos`}`, l: 'From her phone', i: G.av('susan', 56), b: [], x: `gx-cp-tablet-seen:${change.id}` };
    }
    if (change.kind === 'media') {
      if (!change.delivered && sound()) {
        sound().receive(change.item);
        requestAnimationFrame(() => G.render());
      }
      change.delivered = true;
      const what = { clip: 'a video', station: 'a radio station', show: 'a show' }[change.item.kind];
      return { t: `${ME} sent you ${what}`, l: change.item.title, i: G.av('susan', 56), b: [], x: `gx-cp-tablet-seen:${change.id}` };
    }
    if (change.kind === 'removed') {
      const what = `${ME} took ${change.title} off your calendar${change.rideId != null ? ' and cancelled the ride' : ''}`;
      const hers = addedBy(change.event) !== ME;
      return { t: change.whileOffline ? `While you were offline, ${what}.` : what, l: [change.reason, change.keptRideTo ? `Your ride to ${change.keptRideTo} is still booked.` : ''].filter(Boolean).join('. '), i: G.av('susan', 56), b: hers ? [['Put it back', `gx-cp-tablet-put-back:${change.id}`]] : [], x: `gx-cp-tablet-seen:${change.id}` };
    }
    const event = X.cal.events.find((entry) => entry.id === change.eventId);
    if (!event) {
      change.done = true;
      return null;
    }
    const told = phone.told.get(change.eventId);
    if (X.online && told && told.state === 'pending') {
      phone.told.set(change.eventId, { state: 'shown', at: minutesNow() });
      requestAnimationFrame(() => G.render());
    }
    return { t: `${ME} added ${event.title}`, l: whenText(event.day, event.start), i: G.av('susan', 56), b: [['Keep it', `gx-cp-tablet-keep:${change.id}`, true], ['Take it off', `gx-cp-tablet-off:${change.id}`]], x: `gx-cp-tablet-seen:${change.id}` };
  },
});

const joinAsk = () => phone.invites.find((invite) => invite.joinAsked) || null;

LAYER.dialog('cp-invite-join', () => {
  const invite = joinAsk();
  if (!invite || phone.pairing) return '';
  const relation = invite.relation.toLowerCase();
  return `<div class="gx-cp-join">${LAYER.avatar(invite.name, 140)}<h2 class="a-h" style="margin-top:16px">${esc(`${invite.name} wants to join`)}</h2><div class="a-s" style="margin-top:4px">${esc(`Your ${relation}, on their phone`)}</div><ul class="gx-cp-join-lines"><li>${axi('video', 28, 2.2)}<span>Can video call you</span></li></ul><p class="a-s" style="margin-top:12px">${esc(`${ME} invited them. You can change this later in Settings.`)}</p></div><div class="a-btns"><button class="a-btn prom" data-ax="gx-cp-invite-join:yes" data-t="cp-invite-join-yes">${axi('check', 22, 2.6)}Yes</button><button class="a-btn" data-ax="gx-cp-invite-join:no">Not now</button></div>`;
});

LAYER.act('cp-invite-join', (answer) => {
  const invite = joinAsk();
  if (!invite) return;
  invite.joinAsked = false;
  if (answer !== 'yes') {
    invite.notNow = true;
    logActivity('userPlus', `${her()} said not now to ${invite.name}`);
    return;
  }
  phone.invites = phone.invites.filter((entry) => entry !== invite);
  phone.circle.push({ name: invite.name, relation: invite.relation.toLowerCase(), app: true, calendar: false, alerts: false });
  const api = callingApi();
  if (api && api.joins) api.joins(invite.name, invite.relation);
  logActivity('userPlus', `${invite.name} joined · ${her()} said yes`);
  LAYER.tell({ t: `${invite.name} joined your circle`, l: 'They can video call you.', i: LAYER.avatar(invite.name, 56), c: 'ok' });
});

LAYER.dialog('cp-join', () => {
  if (!phone.pairing || phone.pairing.step !== 'waiting') return '';
  const lines = GRANTS.map(([icon, tabletText]) => [icon, tabletText]);
  return `<div class="gx-cp-join">${phone.pairing.shot ? G.av('susan', 140) : G.av('S:#8E7CC3', 140)}<h2 class="a-h" style="margin-top:16px">${ME} wants to join</h2><div class="a-s" style="margin-top:4px">Your daughter, on her phone</div><ul class="gx-cp-join-lines">${lines.map(([icon, text]) => `<li>${axi(icon, 28, 2.2)}<span>${esc(text)}</span></li>`).join('')}</ul></div><div class="a-btns"><button class="a-btn prom" data-ax="gx-cp-tablet-join:yes" data-t="cp-join-yes">${axi('check', 22, 2.6)}Yes</button><button class="a-btn" data-ax="gx-cp-tablet-join:no">Not now</button></div>`;
});

LAYER.dialog('cp-plan-ask', () => {
  if (!phone.planAsk || phone.pairing) return '';
  const ask = PLAN_ASKS[phone.planAsk];
  if (!ask || !ask.title) return '';
  return `<div class="gx-cp-join">${G.av('susan', 140)}<h2 class="a-h" style="margin-top:16px">${esc(ask.title)}</h2><div class="a-s" style="margin-top:8px">${esc(ask.tablet)}</div>${ask.limits ? `<div class="a-s" style="margin-top:4px">${esc(`${ME} OKs ${limitsLine()}.`)}</div>` : ''}</div><div class="a-btns"><button class="a-btn prom" data-ax="gx-cp-tablet-plan:yes" data-t="cp-plan-yes">Allow</button><button class="a-btn" data-ax="gx-cp-tablet-plan:no">Not now</button></div>`;
});

LAYER.protect(() => !!(phone.pairing && phone.pairing.step === 'waiting') || !!phone.planAsk || !!joinAsk());

LAYER.hook('ask', (original) => (text, isEvent) => {
  if (!isEvent) phone.talkedAt = minutesNow();
  return original(text, isEvent);
});

LAYER.hook('axRender', (original) => () => {
  original();
  refreshMirror();
  if (!timerFrame) timerFrame = requestAnimationFrame(tickTimers);
});

let shownMinute = $('clock').textContent;
new MutationObserver(() => {
  if ($('clock').textContent === shownMinute) return;
  shownMinute = $('clock').textContent;
  G.render();
}).observe($('clock'), { childList: true, characterData: true, subtree: true });

let timerFrame = 0;
function tickTimers() {
  timerFrame = 0;
  let running = false;
  document.querySelectorAll('#gxPhoneScreen [data-cp-timer]').forEach((element) => {
    const startedAt = Number(element.dataset.cpTimer);
    if (!startedAt) return;
    running = true;
    const text = elapsedText({ startedAt });
    if (element.textContent !== text) element.textContent = text;
  });
  if (running) timerFrame = requestAnimationFrame(tickTimers);
}

let mirrorSheet = null;
const MIRROR_ID = 'gx-cp-mirror-';
function mirrorIds(rules) {
  [...rules].forEach((rule) => {
    if (rule.selectorText) rule.selectorText = rule.selectorText.replace(/#(-?[A-Za-z_][\w-]*)/g, `#${MIRROR_ID}$1`);
    if (rule.cssRules) mirrorIds(rule.cssRules);
  });
}
function mirrorStyles() {
  if (!mirrorSheet) {
    mirrorSheet = new CSSStyleSheet();
    mirrorSheet.replaceSync([...document.querySelectorAll('style')].filter((element) => element.id !== 'gx-companion').map((element) => element.textContent).join('\n'));
    mirrorIds(mirrorSheet.cssRules);
  }
  return mirrorSheet;
}

const SECRET_FIELD = /password|account|card|routing|cvv|pin/i;

function maskSecrets(copy) {
  copy.querySelectorAll('input').forEach((field) => {
    if ((field.type === 'password' || SECRET_FIELD.test(`${field.name} ${field.id} ${field.getAttribute('aria-label') || ''}`)) && field.value) field.value = '••••';
  });
  copy.querySelectorAll('.sfield[data-f]').forEach((field) => {
    if (SECRET_FIELD.test(`${field.dataset.f} ${field.getAttribute('aria-label') || ''}`) && !field.querySelector('span')) field.textContent = '••••';
  });
  const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (/\d{4}[ -]?\d{4}[ -]?\d{4}|•{2,}\s*\d{3,4}|\b\d{8,17}\b/.test(node.nodeValue)) node.nodeValue = node.nodeValue.replace(/[\d][\d -]{6,}[\d]/g, '••••').replace(/•{2,}\s*\d{3,4}/g, '••••');
  }
}

function refreshMirror() {
  document.querySelectorAll('#gxPhoneScreen [data-cp-place]').forEach((line) => {
    const place = herPlace();
    if (line.textContent !== place) line.textContent = place;
  });
  const holder = document.getElementById('gxCpMirror');
  if (!holder) return;
  const root = holder.shadowRoot || holder.attachShadow({ mode: 'open' });
  const screen = $('screen');
  if (!screen || hiddenScreen()) {
    root.replaceChildren();
    return;
  }
  const copy = screen.cloneNode(true);
  [copy, ...copy.querySelectorAll('[id]')].forEach((element) => { element.id = `${MIRROR_ID}${element.id}`; });
  copy.querySelectorAll('[data-ax],[data-t]').forEach((element) => {
    element.removeAttribute('data-ax');
    element.removeAttribute('data-t');
  });
  copy.querySelectorAll('input,textarea,select,button,a').forEach((element) => element.setAttribute('tabindex', '-1'));
  copy.setAttribute('inert', '');
  if (S.view === 'browser') maskSecrets(copy);
  copy.style.width = `${screen.offsetWidth}px`;
  copy.style.height = `${screen.offsetHeight}px`;
  copy.style.position = 'relative';
  copy.style.overflow = 'hidden';
  root.adoptedStyleSheets = [mirrorStyles()];
  const box = holder.parentElement;
  const baseScale = Math.min(box.clientWidth / screen.offsetWidth, box.clientHeight / screen.offsetHeight);
  const scale = phone.rcZoom === 'zoom' ? baseScale * 1.45 : baseScale;
  holder.style.transform = `scale(${scale})`;
  holder.style.width = `${screen.offsetWidth}px`;
  holder.style.height = `${screen.offsetHeight}px`;
  holder.style.overflow = 'hidden';
  root.replaceChildren(copy);
  const live = screen.querySelectorAll('*');
  const copied = copy.querySelectorAll('*');
  live.forEach((element, index) => {
    if (element.scrollTop || element.scrollLeft) Object.assign(copied[index], { scrollTop: element.scrollTop, scrollLeft: element.scrollLeft });
  });
}

let mirrorFrame = 0;
const refreshMirrorSoon = () => {
  if (mirrorFrame || !document.getElementById('gxCpMirror')) return;
  mirrorFrame = requestAnimationFrame(() => {
    mirrorFrame = 0;
    refreshMirror();
  });
};
new MutationObserver(refreshMirrorSoon).observe($('screen'), { subtree: true, childList: true, attributes: true, characterData: true });
$('screen').addEventListener('scroll', refreshMirrorSoon, true);

const WEEK_SWIPE_PX = 40;
const weekSwipe = { from: null, swallowUntil: 0 };
document.addEventListener('pointerdown', (event) => {
  weekSwipe.from = event.target.closest && event.target.closest('#gxPhoneScreen .gx-cp-week') ? { x: event.clientX, y: event.clientY } : null;
}, true);
document.addEventListener('pointerup', (event) => {
  const from = weekSwipe.from;
  weekSwipe.from = null;
  if (!from) return;
  const dx = event.clientX - from.x;
  if (Math.abs(dx) < WEEK_SWIPE_PX || Math.abs(dx) < Math.abs(event.clientY - from.y)) return;
  weekSwipe.swallowUntil = event.timeStamp + 400;
  dispatch(`gx-cp-cal-step:${dx < 0 ? 1 : -1}`);
}, true);
window.addEventListener('click', (event) => {
  if (event.timeStamp > weekSwipe.swallowUntil || !event.isTrusted) return;
  weekSwipe.swallowUntil = 0;
  event.stopPropagation();
  event.preventDefault();
}, true);

document.addEventListener('input', (event) => {
  const field = event.target.closest && event.target.closest('[data-cp-field]');
  if (!field) return;
  const name = field.dataset.cpField;
  if (name === 'title' || name === 'where') phone.draft[name] = field.value;
  if (name === 'title') {
    const save = field.closest('.gx-cp-sheet').querySelector('[data-ax="gx-cp-draft-save"]');
    if (save) save.setAttribute('aria-disabled', String(!field.value.trim()));
  }
  if (name === 'invite') {
    phone.invite.name = field.value;
    const next = field.closest('.gx-cp-sheet').querySelector('[data-ax="gx-cp-invite-next"]');
    if (next) next.setAttribute('aria-disabled', String(!inviteReady(phone.invite)));
  }
  if (name === 'inviteOther') {
    phone.invite.other = field.value;
    const next = field.closest('.gx-cp-sheet').querySelector('[data-ax="gx-cp-invite-next"]');
    if (next) next.setAttribute('aria-disabled', String(!inviteReady(phone.invite)));
  }
  if (name === 'callsHer') {
    phone.pairing.callsHer = field.value || 'Other';
    const grants = document.querySelector('#gxPhoneScreen .gx-cp-grants');
    if (grants) grants.outerHTML = pairingGrants();
  }
  if (name === 'homeAddress') {
    LAYER.home.line = field.value;
    LAYER.home.street = field.value.split(',')[0].trim();
  }
  if (name === 'rcType') {
    phone.rcTypeDraft = field.value;
  }
  if (name === 'pwSite' || name === 'pwUser' || name === 'pwSecret') {
    if (!phone.pwDraft) phone.pwDraft = { site: '', user: '', secret: '' };
    const map = { pwSite: 'site', pwUser: 'user', pwSecret: 'secret' };
    phone.pwDraft[map[name]] = field.value;
    const save = field.closest('.gx-cp-sheet').querySelector('[data-ax="gx-cp-pw-save"]');
    if (save) save.setAttribute('aria-disabled', String(!(phone.pwDraft.site.trim() && phone.pwDraft.user.trim() && phone.pwDraft.secret.trim())));
  }
});

LAYER.rule('*', 'SUSAN’S PHONE: Susan, Margaret’s daughter, has the Companion on her phone. It shows her what needs her, Margaret’s calendar and video calls. When Margaret asks you to get Susan’s help with something, send "ask_susan": {"what": "<a few plain words from Margaret’s side, e.g. paying the Chase bill>"}; that only drafts it. Say exactly what the draft reads back, “Ask Susan for help with <what>? She’ll see it on her phone.”, and nothing reaches Susan until Margaret taps Ask Susan. Never say you have asked Susan, that Susan is coming or that she has seen it. When Susan asks to join or to see the screen without asking, Margaret answers with her own tap on Yes, Allow or Not now; never answer for her.');

const SEND_ASK = `Ask ${ME}`;
const OFFLINE_ASK = `I can’t reach ${ME}’s phone without the internet.`;
const ASK_DRAFT_MS = 120000;
const askDraft = { what: null, at: 0 };
const draftAsked = () => (askDraft.what && Date.now() - askDraft.at < ASK_DRAFT_MS ? askDraft.what : null);

function withChips(text, chips) {
  queueMicrotask(() => {
    if (!S.g || S.g.text !== text) return;
    S.g.chips = chips;
    G.render();
  });
  return text;
}

function askWhat(lower) {
  const found = /\b(?:help(?: me)?|ask(?: her)?) (?:with|for|about) (.+?)[.?!]*$/.exec(lower) || /\bto help(?: me)? (.+?)[.?!]*$/.exec(lower);
  const said = found ? found[1].trim() : '';
  const bill = LAYER.need('chaseBill');
  if (/\bbill\b/.test(said) && bill && !S.paid) return 'paying the Chase bill';
  return said || 'the tablet';
}

function draftAsk(what) {
  const spoken = what.replace(/\bmy\b/g, 'your').replace(/\bme\b/g, 'you');
  Object.assign(askDraft, { what, at: Date.now() });
  return withChips(`Ask ${ME} for help with ${spoken}? She’ll see it on her phone.`, [SEND_ASK, 'Not now']);
}

function sendAsk() {
  const what = askDraft.what.replace(/\b(my|me)\b/g, 'her');
  askDraft.what = null;
  if (!X.online) return OFFLINE_ASK;
  const before = phone.needs.filter((need) => !need.answered).length;
  postNeed({ kind: 'asked', title: `${her()} asked for help`, detail: `${what[0].toUpperCase()}${what.slice(1)} · ${tLab(minutesNow())}`, topic: `asked:${what}` });
  const repeated = phone.needs.filter((need) => !need.answered).length === before;
  logActivity('hand', `${her()} asked for help · ${what}`);
  return repeated ? `${ME} already has your message.` : `${ME}’s phone got your message.`;
}

LAYER.apply('ask_susan', (asked) => {
  const what = String((asked && asked.what) || asked || '').trim().toLowerCase();
  if (!what || !X.online) return [];
  Object.assign(askDraft, { what, at: Date.now() });
  queueMicrotask(() => {
    if (!S.g || askDraft.what !== what) return;
    S.g.chips = [SEND_ASK, 'Not now'];
    G.render();
  });
  return [];
});

LAYER.canned((lower) => {
  const drafted = draftAsked();
  if (drafted && lower.trim() === SEND_ASK.toLowerCase()) return sendAsk();
  if (drafted && /^\W*(no|no thanks|not now)\W*$/.test(lower)) {
    askDraft.what = null;
    return 'All right. I didn’t send it.';
  }
  if (!/\bsusan\b/.test(lower) || !/\b(help|ask)\b/.test(lower) || /\bcall\b/.test(lower) || /\bset (this|it) up\b/.test(lower)) return null;
  if (!G.isOnline()) return OFFLINE_ASK;
  return draftAsk(askWhat(lower));
});

LAYER.canned((lower) => {
  const found = /\bset ?up\b.*\b(delivery|groceries|rides?|video calling|services)\b/.exec(lower);
  if (!found) return null;
  const id = { groceries: 'delivery', ride: 'rides', 'video calling': 'video' }[found[1]] || found[1];
  const service = serviceOf(id);
  if (!service) return null;
  const name = service.short || service.label;
  if (service.isOn()) return `${name} is already set up.`;
  return LAYER.notSetUpSaid({ ride: 'rides', 'video calling': 'video' }[found[1]] || found[1]);
});

const CONTROLS = [
  ['Pairing', [
    ['Start pairing', () => {
      phone.pairing = { step: 'invite', callsHer: HER_FIRST_NAME, shot: false, asks: 0, said: '' };
    }],
    ['Ruth joins', () => {
      if (helper('Ruth')) return;
      if (!phone.invites.some((entry) => entry.name === 'Ruth')) markInvited({ name: 'Ruth', relation: 'Friend' });
      phone.invites.forEach((entry) => { entry.joinAsked = entry.name === 'Ruth'; });
      phone.invites.find((entry) => entry.name === 'Ruth').notNow = false;
    }],
  ]],
  ['Needs you', [
    [`Margaret asks for help`, () => {
      goTab('home');
      if (!X.online) {
        LAYER.grace(OFFLINE_ASK, null, { local: true });
        return;
      }
      const documents = LAYER.need('documents');
      if (documents) documents.open('Chase statement.pdf');
      const asked = `Can ${ME} help me pay this?`;
      const reply = `Ask ${ME} for help with paying the Chase bill? She’ll see it on her phone.`;
      Object.assign(askDraft, { what: 'paying the Chase bill', at: Date.now() });
      if (!S.open) G.openGrace();
      G.setExpanded(false, true);
      S.history.push({ role: 'user', content: asked }, { role: 'assistant', content: JSON.stringify({ say: reply, chips: [SEND_ASK, 'Not now'] }) });
      S.log.push({ user: asked, note: null, text: reply });
      S.liveIdx = S.log.length - 1;
      S.lastUser = asked;
      G.say(reply, true, [SEND_ASK, 'Not now']);
    }],
    ['Stuck on a sign-in page', () => {
      postNeed({ kind: 'stuck', title: 'Stuck on the Chase sign-in page', since: minutesNow(), topic: 'stuck:chase-sign-in' });
      dispatch('gx-site:chase');
      goTab('home');
    }],
    ['Payment not confirmed', () => {
      const tapped = minutesNow() - 15;
      const bill = LAYER.need('chaseBill');
      if (bill) bill.submitted(tapped);
      postNeed({ kind: 'unknown-payment', title: `Chase ${bill ? bill.bill.amount : '$84.20'} not confirmed`, detail: `Submitted ${tLab(tapped)} · Chase hasn’t confirmed`, note: `Chase hasn’t confirmed it. ${herPossessive()} tablet tells her not to pay again. Check with Chase before anyone pays.`, buttons: [] });
      goTab('home');
    }],
    ...(CALLING_ON ? [['Missed call from Margaret', () => {
      const api = callingApi();
      goTab('home');
      if (api && callState().setUp && !tabletOffline() && !callState().call) {
        api.place(ME);
        setTimeout(() => {
          const { call } = callState();
          if (call && call.direction === 'out' && call.phase !== 'live') api.helper.declines();
          G.render();
        }, 1500);
        return;
      }
      missedCallNeed();
    }]] : []),
  ]],
];

function paintControls() {
  const column = document.querySelector('.gx-phone-col');
  if (!column || column.querySelector('.gx-cp-controls')) return;
  column.insertAdjacentHTML('beforeend', `<div class="gx-cp-controls" aria-label="Prototype controls: Susan’s phone">${CONTROLS.map(([title, buttons], group) => `<b>${esc(title)}</b><div>${buttons.map(([label], index) => `<button class="sbtn" data-gx-cp-control="${group}:${index}">${esc(label)}</button>`).join('')}</div>`).join('')}</div>`);
  column.querySelector('.gx-cp-controls').addEventListener('click', (event) => {
    const control = event.target.closest('[data-gx-cp-control]');
    if (!control) return;
    const [group, index] = control.dataset.gxCpControl.split(':').map(Number);
    CONTROLS[group][1][index][1]();
    G.render();
  });
}

const PHONE_SCREENS = ['home', 'calendar', 'people'];
PHONE_SCREENS.forEach((id) => LAYER.companion.screen(id, () => {
  phone.tab = id;
  return phoneHtml();
}));

LAYER.start = ((start) => () => {
  LAYER.companion.screen('gx-needs', phoneHtml);
  LAYER.companion.screen('gx-chase-ok', phoneHtml);
  start();
  paintControls();
})(LAYER.start);

LAYER.provide('companion', {
  callsHer: her,
  tookOff: ({ title, day, start }) => phone.takenOff.push({ title: eventTitle({ title }), day, start, at: minutesNow() }),
  circle: () => phone.circle.map((entry) => entry.name),
  seesCalendar: (name) => !!(helper(name) || {}).calendar,
  setCalendar: (name, on) => {
    const entry = helper(name);
    if (entry && entry.app) entry.calendar = !!on;
  },
  invites: () => phone.invites.map((entry) => entry.name),
  paired: () => !phone.pairing,
  ask: (item) => postNeed({ kind: 'asked', ...item }).id,
  post: (item) => postNeed(item).id,
  answered: (id) => {
    const need = phone.needs.find((entry) => entry.id === id);
    return need ? !!need.answered : false;
  },
  resolve: (id) => {
    const need = phone.needs.find((entry) => entry.id === id);
    if (need) need.answered = true;
  },
  log: logActivity,
  limits: () => ({ ...phone.limits }),
  quietNow: () => {
    const now = minutesNow();
    return phone.quiet.from > phone.quiet.to ? now >= phone.quiet.from || now < phone.quiet.to : now >= phone.quiet.from && now < phone.quiet.to;
  },
  open: (tab) => goTab(tab || 'home'),
  callDeclined: () => {
    phone.sheet = null;
    phone.heroSaid = `${her()} said not now · ${tLab(minutesNow())}`;
    phone.callAgain = true;
    logActivity('video', `${her()} said not now to your call`);
  },
});
