const { S, X, $, esc, axi } = G;

const PAGE = 'What Grace remembers';
const DETAILS = [
  { id: 'name', label: 'Your name', value: 'Margaret' },
  { id: 'daughter', label: 'Your daughter', value: 'Susan' },
  { id: 'son', label: 'Your son', value: 'David' },
  { id: 'doctor', label: 'Your doctor', value: 'Dr. Patel at Main St Clinic' },
  { id: 'pharmacy', label: 'Your pharmacy', value: 'Main St Pharmacy' },
];

const memory = { details: DETAILS.map((detail) => ({ ...detail })), draft: null, confirm: null, open: null, removed: null, nextId: 1 };
const recentSites = () => (LAYER.need('recentSites') ? LAYER.need('recentSites').list() : []);

const forgetsName = () => !memory.details.some((detail) => detail.id === 'name');
const lowerFirst = (text) => text.charAt(0).toLowerCase() + text.slice(1);

const moduleStyle = document.createElement('style');
moduleStyle.id = 'gx-style-remembers';
moduleStyle.textContent = `
.gx-rem .a-row .a-btn{margin-left:auto;flex:none}
.gx-rem-row{cursor:pointer}
.gx-rem-quiet{background:none;box-shadow:none;color:var(--gx-muted-foreground);text-decoration:underline;padding:0 8px}
.gx-rem .a-row>div{min-width:0}
.gx-rem-list{display:flex;flex-direction:column;gap:12px;margin-top:22px}
.gx-rem-list .a-row+.a-row{margin-top:0}
.gx-rem-group{margin-top:40px}
.gx-rem-after{margin-top:16px}
.gx-remember-draft .a-btns{margin-left:auto;flex:none}
`;
document.head.append(moduleStyle);

function detailRow(detail) {
  return `<div class="a-row gx-rem-row" role="button" tabindex="0" data-ax="gx-remember-open:${esc(detail.id)}" data-t="remember-${esc(detail.id)}" data-story='spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"' data-quint="detailAt"><div><div class="a-ttl">${esc(detail.label)}</div><div class="a-sub">${esc(detail.value)}</div></div><span class="chev">${axi('chevR', 26, 2.4)}</span></div>`;
}

const savedNow = (draft) => {
  const saved = memory.details.find((detail) => detail.label.toLowerCase() === draft.label.toLowerCase() && detail.value !== draft.value);
  return saved ? `<div class="a-sub">${esc(`Saved now: ${saved.value}`)}</div>` : '';
};

function draftRow(draft) {
  return `<div class="a-row a-new gx-remember-draft" data-t="remember-draft"><div><div class="a-ttl">${esc(draft.label)}</div><div class="a-sub">${esc(draft.value)}</div>${savedNow(draft)}</div><span class="a-btns"><button class="a-btn" data-ax="gx-remember-draft-no" data-story='spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"' data-quint="declineDetail">Not now</button><button class="a-btn prom" data-ax="gx-remember-keep" data-t="remember-keep" data-story='spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"' data-quint="rememberDetail">Keep</button></span></div>`;
}

function siteRow(site) {
  return `<div class="a-row" data-t="site-${esc(site.id)}"><div><div class="a-ttl">${esc(site.name)}</div><div class="a-sub">${esc(site.host)}</div></div><button class="a-btn" data-ax="gx-remember-site:${esc(site.id)}" aria-label="Forget ${esc(site.name)}">Forget</button></div>`;
}

function rememberPage() {
  const details = memory.details.length || memory.draft
    ? `<div class="gx-rem-list">${memory.draft ? draftRow(memory.draft) : ''}${memory.details.map(detailRow).join('')}</div>`
    : `<div class="a-panel" style="margin-top:22px;display:flex;align-items:center;gap:14px"><span style="display:flex;color:var(--gx-lavender)">${axi('sparkle', 28, 2)}</span><div class="a-b">Tell Grace something to remember, like your pharmacy.</div></div>`;
  const sites = recentSites().length
    ? `<div class="gx-rem-list" style="margin-top:12px">${recentSites().map(siteRow).join('')}</div>`
    : '<div class="a-s" style="margin-top:12px">No websites yet.</div>';
  return `<div class="gx-rem"><div class="a-s">Grace uses these to help you.</div>${details}
    <div class="gx-rem-group"><h3 class="a-h2">Websites you’ve visited</h3>${sites}<div class="gx-rem-after"><button class="a-btn" data-ax="gx-remember-signout" data-t="remember-signout" data-story='spec/app/websiteRequests.md, "Story: Stay signed in to my websites"' data-quint="stopAsking">Sign out of all websites</button></div></div>
    <div class="gx-rem-group"><div class="a-row" role="button" tabindex="0" data-ax="gx-remember-passwords" data-t="remember-passwords" data-story='spec/app/index.md, "Story: Manage my saved passwords privately"' data-quint="openPasswords"><span style="display:flex;color:var(--gx-primary)">${axi('lock', 28, 2)}</span><div style="min-width:0"><div class="a-ttl">Open Passwords</div><div class="a-sub">Your passwords are kept there, not here.</div></div><span class="chev">${axi('chevR', 28, 2.2)}</span></div></div>
    ${memory.details.length ? `<div class="gx-rem-after" style="padding-bottom:96px"><button class="a-btn gx-rem-quiet" data-ax="gx-remember-forget-all" data-t="remember-forget-all" data-story='spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"' data-quint="forgetAll">Forget everything</button></div>` : ''}</div>`;
}

LAYER.act('remember-passwords', () => {
  const passwords = LAYER.need('passwords');
  if (passwords && passwords.openFrom) passwords.openFrom(['Memory', 'gx-remember-back']);
});

LAYER.act('remember-back', () => {
  S.view = 'settings';
  X.set.page = PAGE;
  X._key = null;
});

queueMicrotask(function registerAfterPeopleWhoHelp() {
  LAYER.settings(PAGE, { icon: 'sparkle', nav: 'Memory', render: rememberPage });
});

LAYER.dialog('remembers-detail', () => {
  if (S.view !== 'settings' || X.set.page !== PAGE || memory.confirm || !memory.open) return '';
  const detail = memory.details.find((entry) => entry.id === memory.open);
  if (!detail) return '';
  return `<div class="a-h">${esc(detail.label)}</div><div class="a-b" style="margin-top:12px">${esc(detail.value)}</div><div class="a-btns"><button class="a-btn warn" data-ax="gx-remember-delete:${esc(detail.id)}" data-t="remember-delete-${esc(detail.id)}" data-story='spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"' data-quint="forgetDetail">Forget this</button><button class="a-btn" data-ax="gx-remember-close" data-t="remember-close">Close</button></div>`;
});

LAYER.dialog('remembers-confirm', () => {
  if (S.view !== 'settings' || X.set.page !== PAGE || !memory.confirm) return '';
  if (memory.confirm === 'forget') return `<div class="a-h">Forget everything?</div><div class="a-b" style="margin-top:12px">Grace will forget your name and everything here.</div><div class="a-btns"><button class="a-btn warn" data-ax="gx-remember-forget-yes" data-t="remember-forget-yes">Forget everything</button><button class="a-btn" data-ax="gx-remember-confirm-no">Cancel</button></div>`;
  return `<div class="a-h">Sign out of all websites?</div><div class="a-b" style="margin-top:12px">You’ll sign in again the next time you visit. Your passwords stay in Passwords.</div><div class="a-btns"><button class="a-btn warn" data-ax="gx-remember-signout-yes" data-t="remember-signout-yes">Sign out of all websites</button><button class="a-btn" data-ax="gx-remember-confirm-no">Cancel</button></div>`;
});

function closeDialog() {
  memory.confirm = null;
  $('axScrim').innerHTML = '';
}

function forgetDetail(id) {
  const at = memory.details.findIndex((entry) => entry.id === id);
  if (at < 0) return;
  const [entry] = memory.details.splice(at, 1);
  memory.removed = { at, entry };
  LAYER.tell({ t: `Grace forgot ${lowerFirst(entry.label)}`, b: [['Undo', 'gx-remember-undo', true]] }, 10000);
}

LAYER.act('remember-open', (id) => {
  memory.open = id;
  X.guide = null;
});
LAYER.act('remember-close', () => {
  memory.open = null;
});
LAYER.act('remember-delete', (id) => {
  memory.open = null;
  forgetDetail(id);
});
LAYER.act('remember-site', (id) => {
  const site = recentSites().find((entry) => entry.id === id);
  if (!site) return;
  LAYER.need('recentSites').remove(id);
  LAYER.tell({ t: `Forgot ${site.name}` });
});
LAYER.act('remember-undo', () => {
  const removed = memory.removed;
  if (!removed) return;
  memory.details.splice(removed.at, 0, removed.entry);
  memory.removed = null;
  X.ntc = null;
});
LAYER.act('remember-forget-all', () => {
  memory.confirm = 'forget';
});
LAYER.act('remember-signout', () => {
  memory.confirm = 'signout';
});
LAYER.act('remember-confirm-no', () => closeDialog());
LAYER.act('remember-forget-yes', () => {
  closeDialog();
  memory.details = [];
  memory.draft = null;
  memory.removed = null;
  LAYER.tell({ t: 'Grace forgot everything' });
});
LAYER.act('remember-signout-yes', () => {
  closeDialog();
  LAYER.tell({ t: 'Signed out of all websites' });
});
LAYER.act('remember-keep', () => {
  const draft = memory.draft;
  if (!draft) return;
  const kept = { id: `kept-${memory.nextId++}`, label: draft.label, value: draft.value };
  const at = memory.details.findIndex((detail) => detail.label.toLowerCase() === draft.label.toLowerCase());
  if (at < 0) memory.details.push(kept);
  else memory.details.splice(at, 1, kept);
  memory.draft = null;
  X.guide = null;
  LAYER.tell({ t: `Grace will remember ${lowerFirst(draft.label)}` });
});
LAYER.act('remember-draft-no', () => {
  memory.draft = null;
  X.guide = null;
});

new MutationObserver(() => {
  const greeting = $('homeHi');
  if (forgetsName() && greeting.querySelector('b')) greeting.textContent = greeting.textContent.replace(/,\s*Margaret$/, '');
}).observe($('homeHi'), { childList: true, subtree: true });

LAYER.hook('axState', (original) => function describeRemembered() {
  const camillaState = original.apply(this, arguments);
  if (S.view !== 'settings' || X.set.page !== PAGE) return camillaState;
  const kept = memory.details.map((detail) => `${detail.label}: ${detail.value} (row remember-${detail.id}; it opens Forget this, remember-delete-${detail.id})`).join('; ') || 'nothing';
  const draft = memory.draft ? ` Waiting for her Keep (remember-keep): ${memory.draft.label}: ${memory.draft.value}.` : '';
  return `Settings › What Grace remembers: ${kept}.${draft} Recent websites: ${recentSites().map((site) => site.name).join(', ') || 'none'}. Forget everything: remember-forget-all. Sign out of all websites: remember-signout.\n${camillaState}`;
});

LAYER.rule('*', 'What Grace remembers (Settings): when Margaret asks you to remember a fact about her, send "remember": {"label": "Your pharmacy", "value": "Main St Pharmacy"} with "app": "settings:What Grace remembers", and ask "Shall I keep it?". It shows as a draft; only her tap on Keep saves it. To forget one, send "remember": {"forget": "Your pharmacy"}: you point at its row, and she taps it and then Forget this. Never say you remember something until she has tapped Keep.');

LAYER.apply('remember', (value) => {
  if (!value) return [];
  if (value.forget) {
    const detail = memory.details.find((entry) => entry.label.toLowerCase().includes(String(value.forget).toLowerCase()) || String(value.forget).toLowerCase().includes(entry.label.toLowerCase().replace(/^your /, '')));
    if (detail && S.view === 'settings' && X.set.page === PAGE) X.guide = memory.open === detail.id ? { target: `remember-delete-${detail.id}`, kind: 'instruction', title: 'Tap Forget this' } : { target: `remember-${detail.id}`, kind: 'instruction', title: `Tap ${detail.label}` };
    return [];
  }
  if (!value.label || !value.value) return [];
  memory.draft = { label: String(value.label), value: String(value.value) };
  if (S.view === 'settings' && X.set.page === PAGE) X.guide = { target: 'remember-keep', kind: 'instruction', title: 'Tap Keep' };
  return [];
});

LAYER.canned((text) => {
  if (!/\bremember\b|\bforget\b/.test(text) || /\bremind\b/.test(text)) return null;
  S.view = 'settings';
  S.expanded = false;
  if (X.set.page !== PAGE) X.guide = { target: `nav-${PAGE}`, kind: 'instruction', title: 'Tap Memory' };
  return 'You can see it in Settings, under Memory.';
});

