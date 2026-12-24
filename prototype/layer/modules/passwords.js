const { S, X, $, esc, axi } = G;

Object.assign(G.AXP, {
  eye: '<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>',
  key: '<path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4"/><path d="m21 2-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
});

const SAVED = [
  { id: 'chase', site: 'Chase', address: 'chase.com', user: 'margaret.h', secret: 'Tulips&Tea44' },
  { id: 'youtube', site: 'YouTube', address: 'youtube.com', user: 'margaret@example.test', secret: 'demo' },
  { id: 'spotify', site: 'Spotify', address: 'open.spotify.com', user: 'margaret@example.test', secret: 'demo' },
  { id: 'instacart', site: 'Instacart', address: 'instacart.com', user: 'margaret@example.test', secret: 'demo' },
  { id: 'uber', site: 'Uber', address: 'm.uber.com', user: 'margaret@example.test', secret: 'demo' },
  { id: 'taskrabbit', site: 'TaskRabbit', address: 'taskrabbit.com', user: 'margaret@example.test', secret: 'demo' },
  { id: 'facebook', site: 'Facebook', address: 'facebook.com', user: 'margaret@example.test', secret: 'demo' },
  { id: 'instagram', site: 'Instagram', address: 'instagram.com', user: 'margaret@example.test', secret: 'demo' },
  { id: 'wikipedia', site: 'Wikipedia', address: 'en.wikipedia.org', user: 'margaret@example.test', secret: 'demo' },
  { id: 'medicare', site: 'Medicare', address: 'medicare.gov', user: 'mhill41', secret: 'Garden-Gate-1952' },
  { id: 'pharmacy', site: 'Main St Pharmacy', address: 'mainstpharmacy.com', user: 'margaret.h@gmail.com', secret: 'Whiskers2019' },
  { id: 'clinic', site: 'Main St Clinic', address: 'mainstclinic.org', user: 'mhill', secret: 'Lily-Recital-7' },
  { id: 'netflix', site: 'Netflix', address: 'netflix.com', user: 'margaret.h@gmail.com', secret: 'BigBand&Swing9' },
];
const VAULT_WORDS = {
  vaultClosed: { title: 'These passwords were saved by someone else', text: 'Susan can sort this out.', button: LAYER.flags && LAYER.flags.videoCalling ? 'Video call Susan' : 'Ask Susan for help', icon: LAYER.flags && LAYER.flags.videoCalling ? 'video' : 'users', key: LAYER.flags && LAYER.flags.videoCalling ? 'gx-ds-call-susan' : 'gx-ask-setup:passwords:lock', target: 'pw-call-susan' },
  unlinked: { title: 'Saved before you signed in', text: 'Link these passwords to your Grace account to open them.', button: 'Link saved passwords', icon: 'key', key: 'gx-pw-link', target: 'pw-link', story: 'spec/app/setup.md, "Story: Keep my passwords private when the tablet account changes"', quint: 'mayBindPasswords' },
  legacy: { title: 'Passwords from your old tablet', text: 'Move them to this tablet to keep using them.', button: 'Move them here', key: 'gx-pw-unlock', target: 'pw-open' },
  lostKey: { title: 'Can’t open these passwords', text: 'Grace can help you make a new one for each website.', button: 'Ask Grace to help', icon: 'sparkle', key: 'gx-pw-ask-grace', target: 'pw-ask-grace', tone: 'warn' },
};
const CLOSED_ANSWERS = {
  vaultClosed: 'These passwords were saved by someone else, so I can’t open them. Susan can sort this out.',
  unlinked: 'These passwords were saved before you signed in. Tap Link saved passwords to open them.',
  legacy: 'Your passwords from your old tablet aren’t on this one yet. Tap Move them here to keep using them.',
  lostKey: 'These passwords can’t be opened. I can help you make a new one for each website. Which website?',
  opening: 'Passwords is opening. One moment.',
};
const SITE_COLORS = ['--gx-avatar-2', '--gx-avatar-1', '--gx-avatar-3', '--gx-avatar-6', '--gx-avatar-5', '--gx-avatar-4'];

const paymentCards = [{ last: '4242', expires: '09/30' }];
const vault = { phase: 'ready', problem: null, items: SAVED.map((item) => ({ ...item })), page: { kind: 'list' }, confirmDelete: null, confirmLink: false, fill: true, backedUp: true, backupDown: false, active: false, nextId: 1 };
let openTimer = null;

const itemById = (id) => vault.items.find((item) => item.id === id) || null;
const siteAvatar = (item, size) => {
  const color = SITE_COLORS[vault.items.indexOf(item) % SITE_COLORS.length] || SITE_COLORS[0];
  return `<span class="a-av" style="width:${size}px;height:${size}px;background:var(${color});color:var(--gx-primary-foreground);font:700 ${Math.round(size * 0.42)}px/1 Figtree,Arial,sans-serif" aria-hidden="true">${esc(item.site[0])}</span>`;
};
const formReady = () => {
  const draft = vault.page.draft || {};
  return vault.page.kind === 'change' ? !!draft.secret : !!(draft.site && draft.user && draft.secret);
};

const moduleStyle = document.createElement('style');
moduleStyle.id = 'gx-style-passwords';
moduleStyle.textContent = `
#awin .gx-pw .a-btn:not(.prom):not(.warn){background:var(--gx-accent)!important;color:var(--gx-primary)!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
#awin .gx-pw .fv .a-btn{height:64px!important;margin:-10px 0}
#awin .gx-pw .a-btn.warn{background:var(--gx-destructive-soft)!important;color:var(--gx-destructive)!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
.gx-pw .a-row{cursor:pointer}
.gx-pw .a-row .a-sub{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gx-pw-list{display:flex;flex-direction:column;gap:12px}
.gx-pw-list .a-row+.a-row{margin-top:0}
.gx-pw-foot{margin-top:34px;padding-bottom:96px;display:flex;flex-direction:column;gap:12px}
.gx-pw-foot .a-row+.a-row{margin-top:0}
.gx-pw-mark{display:flex;color:var(--gx-primary)}
.gx-pw-facts{display:flex;flex-direction:column;gap:12px}
.gx-pw-facts .a-row{cursor:default}
.gx-pw-facts .a-row+.a-row{margin-top:0}
.gx-pw-value{font:700 24px/30px Figtree,Arial,sans-serif;color:var(--gx-foreground);margin-left:auto;text-align:right;overflow-wrap:anywhere}
.gx-pw-secret{font-weight:600;letter-spacing:.04em}
.gx-pw-actions{margin-top:26px;display:flex;align-items:center;gap:16px}
#awin .gx-pw .gx-pw-actions .a-btn{margin:0}
.gx-pw-facts .a-row.gx-pw-reveal{cursor:pointer}
.gx-pw-tap{display:inline-flex;align-items:center;gap:10px}
#pg .sbtn2.gx-pw-fill-inline{display:flex;align-items:center;gap:8px;margin-top:12px;background:transparent;color:var(--gx-site-brand);box-shadow:inset 0 0 0 1px var(--gx-site-brand)}
.gx-pw-faded{opacity:.45;display:block}
.gx-pw-home-lock{display:grid;place-items:center;flex:1;min-height:0}
.gx-pw-home-lock svg{width:min(52%,200px);height:auto;max-height:100%}
.gx-pw-msg{max-width:560px}
`;
document.head.append(moduleStyle);

function lockArt(size) {
  return `<svg width="${size}" height="${Math.round(size * 1.08)}" viewBox="0 0 230 250" role="img" aria-label="Lock"><path d="M60 112V78a55 55 0 0 1 110 0v34" fill="none" style="stroke:var(--gx-primary)" stroke-width="22" stroke-linecap="round"/><rect x="22" y="104" width="186" height="140" rx="34" style="fill:var(--gx-primary)"/><rect x="22" y="104" width="186" height="70" rx="34" style="fill:var(--gx-lavender);opacity:.35"/><circle cx="115" cy="162" r="17" style="fill:var(--gx-primary-foreground)"/><rect x="108" y="170" width="14" height="36" rx="7" style="fill:var(--gx-primary-foreground)"/></svg>`;
}

const homeLock = () => `<span aria-hidden="true" class="gx-pw-home-lock">${lockArt(200)}</span>`;

const PROBLEM_GLANCE = {
  vaultClosed: ['Saved by someone else', 'Susan can sort this out.'],
  unlinked: ['Saved before you signed in', 'Open Passwords to link them.'],
  legacy: ['From your old tablet', 'Move them here to keep using them.'],
  lostKey: ['Can’t be opened', 'Grace can help you make new ones.'],
};
const fadedLock = () => `<span class="gx-pw-faded">${lockArt(110)}</span>`;

LAYER.card('passwords', {
  glance: () => vault.problem && PROBLEM_GLANCE[vault.problem]
    ? { status: PROBLEM_GLANCE[vault.problem][0], art: fadedLock(), body: LAYER.ui.ghost(false, 1) + LAYER.ui.quietLine(PROBLEM_GLANCE[vault.problem][1], 'lock') }
    : vault.items.length
    ? { status: 'Kept on this tablet', art: '', body: homeLock() }
    : { status: 'None saved yet', art: '', body: homeLock() + LAYER.ui.graceLine('Grace can save them when you sign in.') }
});

function startOpening() {
  vault.active = true;
  vault.page = { kind: 'list' };
  vault.confirmDelete = null;
  if (vault.problem) {
    vault.phase = vault.problem;
    return;
  }
  vault.phase = 'opening';
  clearTimeout(openTimer);
  openTimer = setTimeout(() => {
    if (vault.phase === 'opening') vault.phase = 'ready';
    G.render();
    offerAfterOpening();
  }, 700);
}

function offerAfterOpening() {
  const entry = S.log[S.log.length - 1];
  if (!S.open || S.view !== 'passwords' || !entry || entry.user || entry.text !== CLOSED_ANSWERS.opening) return;
  const offer = LAYER.greeting();
  if (!offer) return;
  entry.text = offer;
  G.say(offer, false, LAYER.greetingChips());
  LAYER.pointAtGreeting();
}

LAYER.hook('axRender', (original) => () => {
  if (S.view === 'passwords' && !vault.active) startOpening();
  if (S.view !== 'passwords' && vault.active) {
    vault.active = false;
    vault.from = null;
    vault.page = { kind: 'list' };
    vault.confirmDelete = null;
  }
  original();
});

function vaultMessage() {
  const words = VAULT_WORDS[vault.phase];
  return `<div class="gx-pw">${LAYER.ui.empty({ icon: 'lock', tone: words.tone, title: words.title, line: words.text, action: `<button class="a-btn prom" data-ax="${words.key}" data-t="${words.target}"${words.story ? ` data-story='${words.story}' data-quint="${words.quint}"` : ''}>${words.icon ? axi(words.icon, 24, 2.2) : ''}${esc(words.button)}</button>` })}</div>`;
}

const paymentEntry = `<button class="a-btn" data-ax="gx-pw-page:cards" data-story='spec/app/index.md, "Story: Manage my saved passwords privately"' data-quint="mayManagePaymentCards">Payment cards</button>`;

function cardPage() {
  const { selected, deleting } = vault.page;
  const card = paymentCards[selected];
  const rows = paymentCards.map(({ last }, i) =>
    `<button class="a-btn" data-ax="gx-pw-card:${i}">Card ending in ${last}</button>`
  ).join('');
  return `<div class="gx-pw gx-pw-list">
    <p class="a-s">Only on this tablet. Enter card details on the website yourself.</p>
    ${rows}
    ${!card ? '' : deleting
      ? `<p class="a-b">Delete card ending in ${card.last}?</p><button class="a-btn warn" data-ax="gx-pw-card-delete">Delete card</button><button class="a-btn" data-ax="gx-pw-page:cards">Keep card</button>`
      : `<p class="a-b">Demo card ending in ${card.last}, expires ${card.expires}</p><button class="a-btn" data-ax="gx-pw-card-change">Change expiration</button><button class="a-btn warn" data-ax="gx-pw-card-confirm">Delete</button>`}
    <button class="a-btn prom" data-ax="gx-pw-card-add">Add a demo card</button>
  </div>`;
}

LAYER.act('pw-card', (id) => {
  vault.page = { kind: 'cards', selected: Number(id) };
  X._key = null;
});
LAYER.act('pw-card-add', () => {
  const last = String(5000 + vault.nextId++).slice(-4);
  paymentCards.push({ last, expires: '12/32' });
  vault.page = { kind: 'cards', selected: paymentCards.length - 1 };
  X._key = null;
});
LAYER.act('pw-card-change', () => {
  const card = paymentCards[vault.page.selected];
  if (!card || vault.page.kind !== 'cards') return false;
  card.expires = card.expires === '12/34' ? '12/36' : '12/34';
  X._key = null;
});
LAYER.act('pw-card-confirm', () => {
  vault.page.deleting = true;
  X._key = null;
});
LAYER.act('pw-card-delete', () => {
  if (vault.page.kind !== 'cards' || !vault.page.deleting || !paymentCards[vault.page.selected]) return false;
  paymentCards.splice(vault.page.selected, 1);
  vault.page = { kind: 'cards' };
  X._key = null;
});

function listPage() {
  if (!vault.items.length) {
    return `<div class="gx-pw">${paymentEntry}${LAYER.ui.empty({ icon: 'lock', title: 'No passwords yet', line: 'Grace can save them when you sign in.', action: `<button class="a-btn prom" data-ax="gx-pw-add" data-t="pw-add">${axi('plus', 22, 2.4)}Add a password</button>` })}</div>`;
  }
  const rows = vault.items.map((item) => `<div class="a-row" role="button" tabindex="0" data-ax="gx-pw-open:${item.id}" data-t="pw-${item.id}">${siteAvatar(item, 56)}<div style="min-width:0"><div class="a-ttl">${esc(item.site)}</div><div class="a-sub">${esc(item.user)}</div></div><span class="chev">${axi('chevR', 28, 2.2)}</span></div>`).join('');
  return `<div class="gx-pw"><div class="gx-pw-list">${paymentEntry}${rows}</div>${footRows()}</div>`;
}

const BACKUP_STORY = `data-story='spec/app/setup.md, "Story: Back up and recover my saved passwords"' data-quint="passwordRecoveryOffered"`;

function footRows() {
  const backup = vault.backupDown
    ? `<p class="a-s" ${BACKUP_STORY}>Grace can’t back up these passwords right now. They are saved on this tablet.</p>`
    : `<div class="a-row" role="button" tabindex="0" ${BACKUP_STORY} data-ax="gx-pw-page:backup" data-t="pw-backup"><span class="gx-pw-mark">${axi('cloud', 28, 2)}</span><div style="min-width:0"><div class="a-ttl">${esc(backupTitle())}</div><div class="a-sub">${esc(backupWords())}</div></div><span class="chev">${axi('chevR', 28, 2.2)}</span></div>`;
  return `<div class="gx-pw-foot gx-pw"><div class="a-row" role="button" tabindex="0" data-ax="gx-pw-page:autofill" data-t="pw-autofill"><span class="gx-pw-mark">${axi('key', 28, 2)}</span><div class="a-ttl">Let Grace fill passwords</div><span class="chev">${axi('chevR', 28, 2.2)}</span></div>${backup}</div>`;
}

function detailPage(item, shown) {
  const secret = shown ? `<span class="gx-pw-value gx-pw-secret">${esc(item.secret)}</span>` : `<span class="gx-pw-value gx-pw-tap">${axi('eye', 26, 2.2)}Tap to show</span>`;
  return `<div class="gx-pw"><div class="gx-pw-facts">
    <div class="a-row"><div class="a-sub">Website</div><span class="gx-pw-value">${esc(item.address)}</span></div>
    <div class="a-row"><div class="a-sub">Username</div><span class="gx-pw-value">${esc(item.user)}</span></div>
    <div class="a-row gx-pw-reveal" role="button" tabindex="0" aria-label="${shown ? 'Password shown. Tap to hide' : 'Password. Tap to show'}" data-ax="gx-pw-show" data-t="pw-show"><div class="a-sub">Password</div>${secret}</div>
  </div>
  <div class="gx-pw-actions a-btns"><button class="a-btn" data-ax="gx-pw-change" data-t="pw-change">${axi('pencil', 22, 2.2)}Change</button><button class="a-btn warn" data-ax="gx-pw-delete" data-t="pw-delete">${axi('trash', 22, 2.2)}Delete</button></div></div>`;
}

function field(label, key, value, { secret, placeholder, last }) {
  const type = secret && !vault.page.show ? 'password' : 'text';
  const reveal = secret ? `<button class="a-btn" data-ax="gx-pw-reveal">${vault.page.show ? 'Hide' : 'Show'}</button>` : '';
  return `<div class="frow"><span class="l">${esc(label)}</span><span class="fv"><input class="axin" type="${type}" data-gx-pw="${key}" data-gx-pw-last="${last ? 1 : 0}" value="${esc(value || '')}" placeholder="${esc(placeholder)}" autocomplete="off" aria-label="${esc(label)}">${reveal}</span></div>`;
}

function formPage() {
  const draft = vault.page.draft;
  if (vault.page.kind === 'change') {
    const item = itemById(vault.page.id);
    return `<div class="gx-pw fcol"><p class="a-s" style="margin:0 0 18px">Change it on ${esc(item.site)}’s website first, then type the new one here.</p><div class="fgrp">${field('New password', 'secret', draft.secret, { secret: true, placeholder: 'Type the new password', last: true })}</div></div>`;
  }
  return `<div class="gx-pw fcol"><div class="fgrp">${field('Website', 'site', draft.site, { placeholder: 'For example: chase.com' })}${field('Username', 'user', draft.user, { placeholder: 'Your username or email' })}${field('Password', 'secret', draft.secret, { secret: true, placeholder: 'Type the password', last: true })}</div></div>`;
}

function autofillPage() {
  return `<div class="gx-pw"><div class="a-row" role="switch" aria-checked="${vault.fill}" aria-label="Let Grace fill passwords" tabindex="0" data-ax="gx-pw-fill" data-t="pw-fill"><div class="a-b" style="min-width:0">Grace fills your saved password when a website asks. You still tap Sign in yourself.</div><span class="a-sw${vault.fill ? '' : ' off'}"></span></div></div>`;
}

const BACKED_UP_AT = 362;
const backupDay = () => {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes() >= BACKED_UP_AT ? 'today' : 'yesterday';
};
const backedUp = () => !!vault.items.length && vault.backedUp;
const backupTitle = () => (backedUp() ? 'Backed up to Google' : 'Google backup');
const backupWords = () => {
  if (!vault.items.length) return 'Nothing to back up yet';
  return vault.backedUp ? `Last backup ${backupDay()} at ${G.tLab(BACKED_UP_AT)}` : 'Not backed up yet';
};

function backupPage() {
  return `<div class="gx-pw" style="max-width:760px"><div class="a-row"><span class="gx-pw-mark">${axi(backedUp() ? 'check' : 'cloud', 30, 2.6)}</span><div><div class="a-ttl">${esc(backupWords())}</div><div class="a-sub">So your passwords are safe if this tablet breaks. Payment cards are not in the backup. They stay only on this tablet.</div></div></div></div>`;
}

LAYER.view('passwords', {
  title: 'Passwords',
  icon: 'lock',
  protected: true,
  header: () => {
    const page = vault.page;
    const from = vault.from ? { back: vault.from } : {};
    if (vault.phase !== 'ready') return from;
    if (page.kind === 'detail') return { title: itemById(page.id).site, back: ['Passwords', 'gx-pw-back'] };
    if (page.kind === 'add') return { title: 'Add a password', back: ['Passwords', 'gx-pw-back'], actions: [{ t: 'Save', k: 'gx-pw-save', prom: true, dis: !formReady() }] };
    if (page.kind === 'change') return { title: `Change ${itemById(page.id).site} password`, back: [itemById(page.id).site, 'gx-pw-back:detail'], actions: [{ t: 'Save', k: 'gx-pw-save', prom: true, dis: !formReady() }] };
    if (page.kind === 'cards') return { title: 'Payment cards', back: ['Passwords', 'gx-pw-back'] };
    if (page.kind === 'autofill') return { title: 'Let Grace fill passwords', back: ['Passwords', 'gx-pw-back'] };
    if (page.kind === 'backup') return { title: backupTitle(), back: ['Passwords', 'gx-pw-back'] };
    return vault.items.length ? { ...from, actions: [{ t: 'Add a password', ic: 'plus', prom: 1, k: 'gx-pw-add' }] } : from;
  },
  greeting: () => {
    if (vault.phase !== 'ready') return CLOSED_ANSWERS[vault.phase] || '';
    if (!vault.items.length && vault.page.kind === 'list') return { text: 'You have no saved passwords yet. Tap Add a password to save one.', point: 'pw-add' };
    return vault.page.kind === 'detail' ? `This is your ${itemById(vault.page.id).site} sign-in. Tap the password to see it.` : '';
  },
  render: () => {
    if (vault.phase === 'opening') return `<div class="gx-empty">${LAYER.ui.spinner()}<p class="a-s">Opening Passwords…</p></div>`;
    if (vault.phase !== 'ready') return vaultMessage();
    const page = vault.page;
    if (page.kind === 'detail') return detailPage(itemById(page.id), page.shown);
    if (page.kind === 'add' || page.kind === 'change') return formPage();
    if (page.kind === 'cards') return cardPage();
    if (page.kind === 'autofill') return autofillPage();
    if (page.kind === 'backup') return backupPage();
    return listPage();
  },
  state: () => {
    const page = vault.page;
    if (vault.phase !== 'ready') return 'Passwords: a private screen. Grace cannot see what is on it.';
    if (page.kind === 'detail') return 'Passwords: a private screen showing one saved password. Tap the password row to show it (pw-show). Buttons: Change (pw-change), Delete (pw-delete).';
    if (page.kind === 'add' || page.kind === 'change') return 'Passwords: a private form. Margaret types here herself; Save is at the top right.';
    return `Passwords: a private screen. ${vault.items.length ? 'Add a password is at the top right.' : 'No passwords yet; Add a password (pw-add).'}`;
  },
});

LAYER.dialog('passwords-delete', () => {
  const item = vault.confirmDelete && S.view === 'passwords' && itemById(vault.confirmDelete);
  if (!item) return '';
  return `<div class="a-h">Delete your ${esc(item.site)} password?</div><div class="a-b" style="margin-top:12px">You’ll need to type it the next time you sign in to ${esc(item.site)}.</div><div class="a-btns"><button class="a-btn warn" data-ax="gx-pw-delete-yes" data-t="pw-delete-yes">Delete it</button><button class="a-btn" data-ax="gx-pw-delete-no">Keep it</button></div>`;
});

LAYER.dialog('passwords-link', () => vault.confirmLink && S.view === 'passwords'
  ? '<div class="a-h">Link saved passwords to your account?</div><div class="a-b" style="margin-top:12px">This tablet already has saved passwords. Link them to the Grace account you just confirmed.</div><div class="a-btns"><button class="a-btn prom" data-ax="gx-pw-link-yes" data-t="pw-link-yes">Link saved passwords</button><button class="a-btn" data-ax="gx-pw-link-no">Cancel</button></div>'
  : '');

function setDisabled(disabled) {
  const save = $('ahdr').querySelector('[data-ax="gx-pw-save"]');
  if (!save) return;
  if (disabled) save.setAttribute('aria-disabled', 'true');
  else save.removeAttribute('aria-disabled');
}

document.addEventListener('input', (event) => {
  const input = event.target.closest && event.target.closest('[data-gx-pw]');
  if (!input || !vault.page.draft) return;
  vault.page.draft[input.dataset.gxPw] = input.value.trim() ? input.value : '';
  setDisabled(!formReady());
});

document.addEventListener('keydown', (event) => {
  const input = event.key === 'Enter' && event.target.closest && event.target.closest('[data-gx-pw]');
  if (!input) return;
  event.preventDefault();
  const fields = [...document.querySelectorAll('#apg [data-gx-pw]')];
  const next = fields[fields.indexOf(input) + 1];
  if (next) next.focus();
  else if (formReady()) $('ahdr').querySelector('[data-ax="gx-pw-save"]').click();
});

document.addEventListener('keydown', (event) => {
  if ((event.key === 'Enter' || event.key === ' ') && event.target.matches && event.target.matches('.gx-pw [role="button"], .gx-pw [role="switch"]')) {
    event.preventDefault();
    event.target.click();
  }
});

function focusFirstField() {
  requestAnimationFrame(() => {
    const first = document.querySelector('#apg [data-gx-pw]');
    if (first) first.focus();
  });
}

LAYER.act('pw-open', (id) => {
  vault.page = { kind: 'detail', id, shown: false };
  X._key = null;
});
LAYER.act('pw-back', (to) => {
  vault.page = to === 'detail' ? { kind: 'detail', id: vault.page.id, shown: false } : { kind: 'list' };
  X._key = null;
});
LAYER.act('pw-page', (kind) => {
  vault.page = { kind };
  X._key = null;
});
LAYER.act('pw-show', () => {
  vault.page.shown = !vault.page.shown;
});
LAYER.act('pw-change', () => {
  vault.page = { kind: 'change', id: vault.page.id, draft: { secret: '' }, show: false };
  X._key = null;
  focusFirstField();
});
LAYER.act('pw-add', () => {
  vault.page = { kind: 'add', draft: { site: '', user: '', secret: '' }, show: false };
  X._key = null;
  focusFirstField();
});
LAYER.act('pw-reveal', () => {
  vault.page.show = !vault.page.show;
});
LAYER.act('pw-save', () => {
  if (!formReady()) return false;
  const draft = vault.page.draft;
  if (vault.page.kind === 'change') {
    const item = itemById(vault.page.id);
    item.secret = draft.secret;
    vault.page = { kind: 'detail', id: item.id, shown: false };
    LAYER.tell({ t: `${item.site} password changed` });
  } else {
    const address = draft.site.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
    const item = { id: `added-${vault.nextId++}`, site: address, address, user: draft.user.trim(), secret: draft.secret };
    vault.items.push(item);
    vault.page = { kind: 'list' };
    LAYER.tell({ t: `${item.site} password saved` });
  }
  X._key = null;
});
LAYER.act('pw-delete', () => {
  vault.confirmDelete = vault.page.id;
});
LAYER.act('pw-delete-no', () => {
  vault.confirmDelete = null;
  $('axScrim').innerHTML = '';
});
LAYER.act('pw-delete-yes', () => {
  const item = itemById(vault.confirmDelete);
  vault.items = vault.items.filter((entry) => entry !== item);
  vault.confirmDelete = null;
  vault.page = { kind: 'list' };
  $('axScrim').innerHTML = '';
  X._key = null;
  LAYER.tell({ t: `${item.site} password deleted` });
});
LAYER.act('pw-fill', () => {
  vault.fill = !vault.fill;
});
LAYER.act('pw-ask-grace', () => {
  LAYER.grace('Tell me which website it’s for, and I’ll help you reset that password there.');
});

LAYER.act('pw-link', () => {
  vault.confirmLink = true;
});
LAYER.act('pw-link-no', () => {
  vault.confirmLink = false;
  $('axScrim').innerHTML = '';
});
LAYER.act('pw-link-yes', () => {
  vault.confirmLink = false;
  $('axScrim').innerHTML = '';
  vault.problem = null;
  startOpening();
  LAYER.tell({ t: 'Your saved passwords are linked' });
});

LAYER.act('pw-unlock', () => {
  vault.problem = null;
  startOpening();
});

const ABOUT_VAULT = /\b(passwords?|usernames?|sign(ed|ing)?[ -]?in|log(ged|ging)?[ -]?in|websites?)\b/;
const VAULT_ACTION = /^\s*(please\s+)?(add|save|change|reset|update|delete|remove|show|see|copy)\b[^.?!]{0,24}$/;

function aboutVault(lower) {
  return ABOUT_VAULT.test(lower) || vault.items.some((item) => lower.includes(item.site.toLowerCase())) && !/\b(bill|pay|statement|appointment|refill)\b/.test(lower) || VAULT_ACTION.test(lower);
}

function localAnswer(text) {
  const page = vault.page;
  const lower = text.toLowerCase();
  if (!aboutVault(lower)) return null;
  if (vault.phase !== 'ready') return { say: CLOSED_ANSWERS[vault.phase] };
  if (!vault.items.length && !/\b(add|new|save)\b/.test(lower)) return { say: 'You have no saved passwords yet. When you sign in to a website, I can save the password for you.' };
  if (/\b(add|new|save)\b/.test(lower)) return { say: 'Tap Add a password at the top. Then type the website, your username and the password.', guide: page.kind === 'list' && vault.items.length ? null : { target: 'pw-add', kind: 'instruction', title: 'Tap Add a password' } };
  if (/\b(change|reset|update)\b/.test(lower)) return page.kind === 'detail' ? { say: 'Tap Change. Change it on the website first, then type the new one here.', guide: { target: 'pw-change', kind: 'instruction', title: 'Tap Change' } } : { say: 'Tap the website’s name, then Change.' };
  if (/\b(delete|remove|forget)\b/.test(lower)) return page.kind === 'detail' ? { say: 'Tap Delete. Passwords asks you before it deletes anything.', guide: { target: 'pw-delete', kind: 'point' } } : { say: 'Tap the website’s name, then Delete.' };
  if (/\b(show|see|what|forgot|forget|copy)\b/.test(lower)) return page.kind === 'detail' ? { say: 'Tap the password to see it. I can’t see it myself.', guide: { target: 'pw-show', kind: 'instruction', title: 'Tap the password' } } : { say: 'Tap the website’s name, then tap the password. I can’t see your passwords.' };
  return { say: 'Tap a website to see its password. Only you can see them; I never do.' };
}

const STUCK_HERE = /\bwhat (do i do|now|next|should i do|to do)\b|\bi(?:'m|’m| am) (stuck|lost|confused)\b|\bi don(?:'|’)?t (understand|know what)\b|^\W*help( me)?\W*$/;
const GO_BACK = /^\W*(please )?(go back|back|take me back)( please)?\W*$/;
const GO_HOME = /^\W*(please )?((go|take me) home|(go to |show me )?(the )?home screen|close (this|it|the app|passwords))( please)?\W*$/;
const CLOSED_FOR_HELP = 'I’ve closed Passwords so I can help with that.';
let closedForHelp = null;

function stuckAnswer() {
  if (vault.phase !== 'ready') return { say: CLOSED_ANSWERS[vault.phase] };
  const page = vault.page;
  if (page.kind === 'detail') return { say: `You’re in your ${itemById(page.id).site} password. Tap the password to see it, or tap Passwords at the top to go back.`, guide: { target: 'pw-show', kind: 'point' } };
  if (page.kind === 'add' || page.kind === 'change') return { say: 'You’re in Passwords. Type in each box, then tap Save at the top.' };
  if (page.kind !== 'list') return { say: 'You’re in Passwords. Tap Passwords at the top to go back.' };
  if (!vault.items.length) return { say: 'You’re in Passwords. Tap Add a password.', guide: { target: 'pw-add', kind: 'point' } };
  return { say: 'You’re in Passwords. Tap a website to see its password, or tap Add a password.', guide: { target: `pw-${vault.items[0].id}`, kind: 'point' } };
}

function closePasswords() {
  X.guide = null;
  LAYER.showPage('passwords');
}

function navigationAnswer(lower) {
  if (STUCK_HERE.test(lower)) return stuckAnswer();
  if (GO_HOME.test(lower)) {
    closePasswords();
    return { say: 'Here’s Home.' };
  }
  if (!GO_BACK.test(lower)) return null;
  const back = $('ahdr').querySelector('[aria-label="Back"]');
  if (back) {
    back.click();
    return { say: 'Going back.' };
  }
  closePasswords();
  return { say: 'Here’s Home.' };
}

LAYER.hook('ask', (original) => (text, isEvent) => {
  if (S.view !== 'passwords' || isEvent) return original(text, isEvent);
  const answer = navigationAnswer(String(text).toLowerCase()) || localAnswer(String(text));
  if (!answer) {
    closePasswords();
    closedForHelp = text;
    return original(text, isEvent);
  }
  S.log.push({ user: S.lastUser, note: null, text: answer.say });
  S.liveIdx = S.log.length - 1;
  if (answer.guide) X.guide = answer.guide;
  G.say(answer.say, true);
  G.render();
  return undefined;
});

LAYER.hook('canned', (original) => (text) => {
  const reply = original(text);
  if (closedForHelp !== text) return reply;
  closedForHelp = null;
  queueMicrotask(() => {
    if (!S.g || S.g.text !== reply) return;
    const said = `${CLOSED_FOR_HELP} ${reply}`;
    const entry = S.log[S.liveIdx];
    if (entry && entry.text === reply) entry.text = said;
    G.say(said, true, S.g.chips);
  });
  return reply;
});

LAYER.rule('*', 'Passwords: Margaret’s passwords are kept only in the Passwords app on this tablet. You never see, ask for, read or say a password or a username. When she asks to open Passwords, send "app": "passwords". On that screen what she says stays on the tablet and you are not asked.');

LAYER.canned((text) => {
  if (!/\bpasswords?\b/.test(text) || /^\s*\[|^\s*margaret (tapped|typed)\b/.test(text)) return null;
  vault.page = { kind: 'list' };
  LAYER.open('passwords');
  return vault.items.length ? 'Here are your passwords. Only you can see them; I never do.' : 'You have no saved passwords yet. When you sign in to a website, I can save the password for you.';
});

const chaseFill = () => (vault.fill && vault.phase === 'ready' && !vault.problem ? itemById('chase') : null);
const fillOffered = () => !!chaseFill() && X.online && S.view === 'browser' && !S.browserClosed && S.page === 'signin' && !S.site.password && !(LAYER.need('browserPages') && LAYER.need('browserPages').active());

function paintFillButton() {
  const box = fillOffered() && $('pg').querySelector('[data-t="password"]');
  if (box && !$('pg').querySelector('[data-gx-pw-fill]')) box.insertAdjacentHTML('afterend', `<button class="sbtn2 gx-pw-fill-inline" data-gx-pw-fill data-t="pwfill">${axi('key', 22, 2.2)}Fill my saved password</button>`);
}

new MutationObserver(paintFillButton).observe($('pg'), { childList: true });

addEventListener('pointerdown', (event) => {
  if (!event.target.closest || !event.target.closest('[data-gx-pw-fill]') || !fillOffered()) return;
  event.preventDefault();
  event.stopPropagation();
  S.site.password = chaseFill().secret;
  G.closeKb();
  S.offer = null;
  S.guide = { target: 'signin', kind: 'instruction', title: 'Tap Sign in', detail: '', scrollUntil: Date.now() + 20000 };
  LAYER.need('browserPages').reply('[What Margaret just did on the page] Margaret tapped Fill my saved password. Passwords filled Chase’s password box; you can’t see it.', 'Your saved password is in. Tap Sign in.');
  G.render();
}, true);

LAYER.rule('browser', 'Chase sign-in: when Passwords has Chase and “Let Grace fill passwords” is on, a “Fill my saved password” button (target pwfill) sits under the password box: say “Here’s Chase’s sign-in page. Tap Fill my saved password.”, then “Tap Sign in.”: one step at a time. Only when Passwords has nothing for Chase or filling is off, say “Tap the password box, then type your password.”');

LAYER.states('Passwords', () => [
  ...(vault.items.length ? [{ label: 'No passwords yet', run: () => { vault.items = []; } }] : []),
  { label: vault.backupDown ? 'Password backup works' : 'Password backup is unavailable', run: () => { vault.backupDown = !vault.backupDown; } },
  ...Object.entries({ vaultClosed: 'Another account’s passwords', unlinked: 'Passwords saved before signing in', legacy: 'Passwords from the old tablet', lostKey: 'Passwords can’t be opened' }).filter(([problem]) => vault.problem !== problem).map(([problem, label]) => ({
    label,
    run: () => {
      vault.problem = problem;
      vault.active = false;
    },
  })),
]);

LAYER.provide('passwords', {
  openFrom: (back) => {
    vault.from = back;
    LAYER.open('passwords');
  },
  hasAny: () => vault.items.length > 0,
  siteIn: (text) => (vault.items.find((item) => text.includes(item.site.toLowerCase())) || {}).id || null,
  fillsChase: () => !!chaseFill(),
  lookupByHost: (host) => {
    if (!vault.fill || vault.phase !== 'ready' || vault.problem) return null;
    const item = vault.items.find((entry) => entry.address === String(host).toLowerCase());
    return item ? { user: item.user } : null;
  },
  autofillEnabled: () => vault.fill && vault.phase === 'ready' && !vault.problem,
  setProblem: (problem) => {
    vault.problem = VAULT_WORDS[problem] ? problem : null;
    vault.active = false;
    G.render();
  },
  clear: () => {
    vault.items = [];
    G.render();
  },
});
