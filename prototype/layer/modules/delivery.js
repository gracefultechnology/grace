const { S, X, $, esc, axi, tLab, D0, addD, dRel } = G;

Object.assign(G.AXP, {
  home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  pill: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>',
  store: '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/>',
});

const DEFAULT_LIMIT_DOLLARS = { rides: 50, delivery: 120, services: 150 };
const DELIVERY_FEE_CENTS = 799;
const COSIGN_TIMEOUT_MS = 25000;
const STORE = { name: 'Hillside Market', host: 'hillsidemarket.com', orderNumber: 'HM-48213', address: LAYER.home.street, card: 'Card ••7731' };
const CHECK_OUT = `Check out at ${STORE.name}`;
const TELL_STORE = `Tell ${STORE.name}`;
const PHARMACY = { name: 'Main St Pharmacy', count: 30, cents: 1000, offerDays: 7 };

const FOOD_ART = {
  milk: '<path d="M27 30 33 16h14l6 14z" fill="#6F97E8"/><rect x="27" y="29" width="26" height="38" rx="4" fill="#fff" stroke="#CDD5E6" stroke-width="2"/><rect x="32" y="40" width="16" height="13" rx="3" fill="#DCE6FA"/><rect x="34" y="12" width="12" height="6" rx="2" fill="#4D78CF"/>',
  eggs: '<rect x="14" y="42" width="52" height="20" rx="7" fill="#DDC6A6"/><ellipse cx="26" cy="40" rx="9" ry="11" fill="#FFF8EE" stroke="#E2CDAE" stroke-width="2"/><ellipse cx="40" cy="38" rx="9" ry="11" fill="#FFF8EE" stroke="#E2CDAE" stroke-width="2"/><ellipse cx="54" cy="40" rx="9" ry="11" fill="#FFF8EE" stroke="#E2CDAE" stroke-width="2"/>',
  bread: '<path d="M14 40c0-11 11-17 26-17s26 6 26 17c0 4-3 6-6 6v14a3 3 0 0 1-3 3H23a3 3 0 0 1-3-3V46c-3 0-6-2-6-6z" fill="#D89B52"/><path d="M28 30q5 6 0 13M40 28q5 6 0 13M52 30q5 6 0 13" stroke="#B5762F" stroke-width="2.6" fill="none" stroke-linecap="round"/>',
  apples: '<circle cx="30" cy="46" r="15" fill="#DE4E4B"/><circle cx="50" cy="44" r="15" fill="#E86A4A"/><path d="M50 30q0-6 4-9" stroke="#6B4A2B" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M53 25q8-4 11 2-7 4-11-2z" fill="#5BA35B"/>',
  coffee: '<path d="M24 22h32l-3 44H27z" fill="#7A4B2E"/><path d="M24 22l4-6h24l4 6z" fill="#5E3820"/><rect x="29" y="36" width="22" height="16" rx="3" fill="#F2E3CF"/><circle cx="40" cy="44" r="4" fill="#7A4B2E"/>',
  yogurt: '<path d="M24 30h32l-4 34H28z" fill="#F4F2F8" stroke="#DCD6E8" stroke-width="2"/><rect x="21" y="24" width="38" height="8" rx="3" fill="#EF8AAE"/><circle cx="40" cy="48" r="7" fill="#F7B6CC"/>',
  oats: '<rect x="24" y="22" width="32" height="44" rx="6" fill="#E8C077"/><ellipse cx="40" cy="22" rx="16" ry="5" fill="#C9483F"/><rect x="24" y="36" width="32" height="16" fill="#3F6FB8"/><circle cx="40" cy="44" r="5" fill="#fff"/>',
  juice: '<path d="M28 28 34 16h12l6 12z" fill="#F08A24"/><rect x="28" y="27" width="24" height="40" rx="4" fill="#F7A93B"/><circle cx="40" cy="47" r="8" fill="#FFCF6A"/>',
  soup: '<rect x="24" y="22" width="32" height="44" rx="5" fill="#fff" stroke="#DADAE4" stroke-width="2"/><rect x="24" y="22" width="32" height="18" rx="5" fill="#D64541"/><rect x="24" y="34" width="32" height="6" fill="#D64541"/><ellipse cx="40" cy="53" rx="9" ry="6" fill="#F4C542"/>',
  tea: '<rect x="20" y="28" width="40" height="34" rx="5" fill="#5E9E68"/><rect x="20" y="28" width="40" height="10" rx="5" fill="#4A8455"/><path d="M40 44c-6 0-8 6-8 10h16c0-4-2-10-8-10z" fill="#fff" opacity=".85"/>',
  tomatoes: '<circle cx="30" cy="46" r="14" fill="#E2473F"/><circle cx="52" cy="48" r="12" fill="#EE5B45"/><path d="M24 33l6 4 6-4-6-2z" fill="#4E9A4E"/><path d="M47 37l5 3 5-3-5-2z" fill="#4E9A4E"/>',
  cheese: '<path d="M16 50 58 26l8 14v18H16z" fill="#F3C443"/><path d="M16 50h50v8H16z" fill="#E3AE2C"/><circle cx="36" cy="44" r="3.5" fill="#E3AE2C"/><circle cx="52" cy="38" r="3" fill="#E3AE2C"/>',
  bananas: '<path d="M18 30c4 22 26 32 46 22-2 4-8 10-20 10C28 62 16 48 18 30z" fill="#F6CE3C"/><path d="M22 28c6 18 24 26 42 20-2 3-7 6-14 6C34 54 22 44 22 28z" fill="#FBDD62"/>',
  ham: '<ellipse cx="38" cy="46" rx="22" ry="17" fill="#E48F94"/><ellipse cx="36" cy="44" rx="13" ry="9" fill="#F2B4B4"/><rect x="56" y="24" width="7" height="20" rx="3.5" transform="rotate(35 59 34)" fill="#F7EFE4"/>',
  pie: '<ellipse cx="40" cy="48" rx="26" ry="14" fill="#C98A47"/><ellipse cx="40" cy="45" rx="22" ry="11" fill="#8E5326"/><path d="M24 41l32 9M24 49l32-9M32 36v18M48 36v18" stroke="#E3B06E" stroke-width="3" stroke-linecap="round"/>',
  pills: '<rect x="25" y="28" width="30" height="40" rx="6" fill="#E39A3B"/><rect x="23" y="16" width="34" height="13" rx="4" fill="#fff" stroke="#E1DCEA" stroke-width="2"/><rect x="29" y="38" width="22" height="18" rx="3" fill="#fff"/><path d="M33 44h14M33 50h9" stroke="#C8C2D6" stroke-width="2" stroke-linecap="round"/>',
};

const GROCERIES = [
  ['milk', 'Milk', 389, 'due'], ['eggs', 'Eggs', 429, 'due'], ['bread', 'Bread', 349, 'due'], ['apples', 'Apples', 499, 'due'],
  ['coffee', 'Coffee', 899, 'due'], ['yogurt', 'Yogurt', 549, 'due'], ['oats', 'Oatmeal', 419, 'usual'], ['juice', 'Orange juice', 479, 'usual'],
  ['soup', 'Chicken soup', 259, 'usual'], ['tea', 'Tea', 399, 'usual'], ['tomatoes', 'Tomatoes', 329, 'usual'], ['cheese', 'Cheese', 469, 'usual'],
  ['bananas', 'Bananas', 179, 'extra'], ['ham', 'Spiral ham', 6999, 'extra'], ['pie', 'Pecan pie', 1299, 'extra'],
].map(([id, name, cents, kind]) => ({ id, name, cents, kind }));

const minutesNow = () => { const now = new Date(); return now.getHours() * 60 + now.getMinutes(); };
const money = (cents) => '$' + (cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100));
const companionApi = () => LAYER.need('companion');
const herName = () => LAYER.her();
const isQuietHours = () => { const companion = companionApi(); if (companion && companion.quietNow) return companion.quietNow(); const now = minutesNow(); return now >= 22 * 60 || now < 7 * 60; };
const spendLimitCents = (kind) => {
  const companion = companionApi();
  const limits = companion && companion.limits ? companion.limits() : null;
  if (limits && limits.everyTime) return 0;
  return ((limits && limits[kind]) || DEFAULT_LIMIT_DOLLARS[kind]) * 100;
};
const dayOffset = (day) => Math.round((day - D0) / 864e5);
const dayWords = (day) => { const offset = dayOffset(day); return offset === 0 ? 'today' : offset === 1 ? 'tomorrow' : dRel(day); };
const whenWords = (slot) => `${dayWords(slot.day)} at ${tLab(slot.start)}`;
const whenTitle = (slot) => `${dRel(slot.day)} ${tLab(slot.start)}`;
const windowWords = (window) => `${tLab(window.start)} to ${tLab(window.end)}`;
const windowBetween = (window) => {
  const start = tLab(window.start), end = tLab(window.end);
  return `between ${start.slice(-2) === end.slice(-2) ? start.slice(0, -3) : start} and ${end}`;
};
const deliveryWindow = () => {
  const calendar = LAYER.need('calendar');
  let window = minutesNow() < 13 * 60 ? { day: D0, start: 14 * 60, end: 16 * 60 } : { day: addD(D0, 1), start: 10 * 60, end: 12 * 60 };
  for (let tries = 0; calendar && tries < 6; tries += 1) {
    const event = calendar.busyAt(window.day, window.start, window.end, 'gx-groceries');
    if (!event) break;
    window = { day: window.day, start: event.end + 60, end: event.end + 180, after: event.title };
  }
  return window;
};
const afterWords = (window) => (window.after ? `, after your ${window.after.replace(/^./, (first) => first.toLowerCase())}` : '');
const windowSpoken = (window) => `${dayWords(window.day)}, ${windowWords(window)}`;
const windowSaid = (window) => `${dayWords(window.day)} ${windowBetween(window)}`;
const susan = (size) => G.av('susan', size);
const withCapitalFirst = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const foodArt = (id, size) => `<svg width="${size}" height="${size}" viewBox="0 0 80 80" aria-hidden="true">${FOOD_ART[id] || ''}</svg>`;
const icon = (name, size) => `<span class="gx-c-ic" aria-hidden="true">${axi(name, size || 28, 2)}</span>`;
const graceLine = (text) => `<div class="gx-c-grace">${axi('sparkle', 26, 2)}<span>${esc(text)}</span></div>`;
const pendingLine = (text) => `<div class="gx-c-pending" role="status">${LAYER.ui.spinner()}<span>${esc(text)}</span></div>`;

function basketArt(width) {
  return `<svg width="${width}" height="${Math.round(width * 0.84)}" viewBox="0 0 200 168" aria-hidden="true" style="display:block;filter:drop-shadow(0 14px 18px rgba(59,47,99,.18))"><path d="M48 70c4-30 18-52 30-58" stroke="#B98549" stroke-width="9" fill="none" stroke-linecap="round"/><g transform="translate(46 12) rotate(-14)">${FOOD_ART.bread}</g><g transform="translate(92 6)">${FOOD_ART.milk}</g><g transform="translate(18 30) scale(.9)">${FOOD_ART.apples}</g><g transform="translate(112 34) scale(.85)">${FOOD_ART.bananas}</g><path d="M18 78h164l-16 74a14 14 0 0 1-14 11H48a14 14 0 0 1-14-11z" fill="#D9A15B"/><path d="M24 100h152M29 124h142M34 146h132" stroke="#B98549" stroke-width="5"/><path d="M62 80l6 82M100 80v82M138 80l-6 82" stroke="#B98549" stroke-width="5"/><rect x="10" y="68" width="180" height="18" rx="9" fill="#C68B45"/></svg>`;
}

const STYLE = `
.gx-c-ic{display:flex;color:var(--gx-primary)}
.gx-c-grace{display:flex;align-items:flex-start;gap:12px;padding:14px 20px;border-radius:22px;background:var(--gx-bubble);font:500 22px/30px Figtree,Arial,sans-serif;color:var(--gx-grace-ink)}
.gx-c-grace svg{color:var(--gx-primary);flex:none;margin-top:2px}
.gx-c-pending{display:flex;align-items:center;gap:14px;font:600 22px/28px Figtree,Arial,sans-serif;color:var(--gx-foreground)}
.gx-c-col{display:flex;flex-direction:column;gap:20px}
.gx-c-center{display:flex;flex-direction:column;align-items:center;text-align:center;gap:16px;padding-top:28px}
.gx-c-big{font:700 40px/48px Figtree,Arial,sans-serif;color:var(--gx-foreground)}
.gx-c-mark{width:96px;height:96px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--gx-accent);color:var(--gx-primary)}
.gx-c-mark.ok{background:var(--gx-panel);color:var(--gx-ok)}
.gx-c-mark.warn{background:var(--gx-caution);color:var(--gx-destructive)}
.gx-c-amt{margin-left:auto;font:700 24px/30px Figtree,Arial,sans-serif;color:var(--gx-foreground);white-space:nowrap}
.gx-c-row-art{width:72px;height:72px;flex:none;border-radius:20px;background:var(--gx-background);display:flex;align-items:center;justify-content:center;color:var(--gx-primary)}
.gx-c-photos{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
.gx-c-photos>span{width:64px;height:64px;border-radius:18px;background:var(--gx-panel);display:flex;align-items:center;justify-content:center}
.gx-c-btns{display:flex;gap:12px;flex-wrap:wrap;justify-content:center}
.gx-c-wait{display:flex;flex-direction:column;align-items:center;gap:18px;text-align:center;max-width:720px;margin:0 auto;padding-top:12px}
.gx-c-wait .a-row{width:100%;text-align:left}
.gx-c-card-row{display:flex;align-items:center;gap:16px;padding:14px 18px}
.gx-c-card-row b{display:block;font-size:22px;line-height:28px}
.gx-c-card-row span.s{display:block;font-size:20px;line-height:26px;color:var(--gx-muted-foreground)}
.gx-c-card-row .a-av,.gx-c-card-row .gx-c-row-art{flex:none}
.gx-ds-trio{display:flex;justify-content:space-around;gap:12px;padding:12px 16px}
.gx-ds-trio>span{display:flex;flex-direction:column;align-items:center;gap:4px;font-size:20px;line-height:26px;font-weight:700;color:var(--gx-foreground)}
#pg .gx-site-check{display:flex;align-items:center;justify-content:flex-start;gap:14px;width:100%;min-height:56px;border:0;background:none;text-align:left;font:inherit;font-size:18px;cursor:pointer}
#pg .gx-site-box{display:flex;align-items:center;justify-content:center;width:30px;height:30px;flex:none;border-radius:8px;border:2px solid var(--gx-site-ok, #2f7d4f);color:var(--gx-site-ok, #2f7d4f)}
#pg .gx-site-check[aria-checked="true"] .gx-site-box{background:var(--gx-ok-soft, #e3f3e8)}
#pg .gx-site-ask{margin:14px 0 6px;font-weight:700}
.gx-ds-trio i{width:64px;height:64px;border-radius:18px;background:var(--gx-accent);display:flex;align-items:center;justify-content:center}
.gx-ds-shop{display:grid;grid-template-columns:1fr 360px;gap:24px;align-items:start}
.gx-ds-groups{display:flex;flex-direction:column;gap:14px}
.gx-ds-groups>h3{margin:8px 0 0}
.gx-ds-items{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
.gx-ds-item{display:flex;flex-direction:column;align-items:center;gap:6px;padding:14px 8px 16px;border:0;border-radius:24px;background:var(--gx-panel);font:700 21px/26px Figtree,Arial,sans-serif;color:var(--gx-foreground);position:relative;min-height:150px;cursor:pointer}
.gx-ds-item[aria-pressed="true"]{background:var(--gx-accent)}
.gx-ds-item .gx-ds-tick{display:flex;align-items:center;gap:6px;text-align:center}
.gx-ds-item .gx-ds-tick svg{flex:none;color:var(--gx-primary)}
#awin .gx-ds-banner{width:100%;border:0;text-align:left;font:inherit;cursor:pointer;margin:0}
#awin div.gx-ds-banner{cursor:default}
.gx-ds-more{justify-content:center;color:var(--gx-primary)}
.gx-ds-head{display:flex;align-items:center;gap:22px;margin-top:22px}
.gx-ds-tile{width:120px;height:120px;flex:none;border-radius:28px;background:var(--gx-accent);display:flex;align-items:center;justify-content:center}
.gx-ds-ask{display:flex;flex-direction:column;gap:16px;margin-top:24px}
.gx-ds-ask .a-btn{width:100%;height:64px;justify-content:center;margin:0}
.gx-ds-ask .a-btn.gx-ds-quiet,.a-dlg .gx-ds-ask .a-btn.gx-ds-quiet:not(.prom){background:none!important;box-shadow:none!important;color:var(--gx-primary)!important}
.gx-ds-side{position:sticky;top:0;display:flex;flex-direction:column;gap:14px}
.gx-ds-shop.gx-ds-big{grid-template-columns:1fr 440px}
.gx-ds-big .gx-ds-sum .a-btn{white-space:nowrap;padding:14px 16px}
.gx-ds-sum{display:flex;flex-direction:column;gap:14px}
.gx-ds-sum .a-btn{justify-content:center;width:100%;height:auto;min-height:64px;padding:14px 22px;white-space:normal;text-align:center;line-height:26px}
.gx-c-wide{width:100%;height:64px;justify-content:center;margin:0}
.gx-c-main{flex-direction:column;align-items:center}
.gx-c-main .gx-c-wide{width:var(--gx-action-w);max-width:100%}
.gx-c-main>.a-row,.gx-c-main>p{align-self:stretch}
.gx-ds-total{font:700 44px/52px Figtree,Arial,sans-serif;color:var(--gx-foreground)}
#pg [data-gx-site="hillside"] .sbar{background:var(--gx-ok)}
#pg .gx-site-btn{background:var(--gx-ok)}
#pg .gx-site-card{width:560px}
#pg .gx-site-head{display:flex;align-items:center}
#pg .gx-site-title{font-size:22px;font-weight:700}
#pg .gx-site-action{margin:14px 0 10px}
#pg .gx-site-done{color:var(--gx-site-ok)}
`;
document.head.appendChild(Object.assign(document.createElement('style'), { id: 'gx-concierge-style', textContent: STYLE }));

function decision({ art, title, lines, primary, secondary }) {
  const button = (entry, prom) => (entry ? `<button class="a-btn${prom ? ' prom' : ''}" data-ax="${entry.key}"${entry.target ? ` data-t="${entry.target}"` : ''}>${entry.icon ? axi(entry.icon, 22, 2.4) : ''}${esc(entry.label)}</button>` : '');
  return `<div class="gx-empty gx-rides-centre">${art}<h2 class="a-h gx-rides-title">${esc(title)}</h2>${(lines || []).filter(Boolean).map((line) => `<p class="a-b gx-rides-line">${esc(line)}</p>`).join('')}<div class="a-btns gx-rides-btns">${button(primary, true)}${button(secondary, false)}</div></div>`;
}

function cosignPanel({ wait, art, title, sub, amount, cancelKey, changeKey, changeLabel, nothingYet }) {
  const canCall = !!LAYER.need('calling');
  const callSusan = canCall ? `<button class="a-btn prom" data-ax="gx-ds-call-susan">${axi('video', 22, 2.2)}Video call Susan</button>` : '';
  const row = `<div class="a-row">${art}<div style="min-width:0"><div class="a-ttl">${esc(title)}</div><div class="a-sub">${esc(sub)}</div></div><span class="gx-c-amt">${esc(amount)}</span></div>`;
  if (wait.answer === 'notNow') {
    const change = { label: changeLabel, key: changeKey };
    return decision({ art: susan(96), title: 'Susan said not now', lines: [`${title} · ${amount}`], primary: canCall ? { label: 'Video call Susan', key: 'gx-ds-call-susan', icon: 'video' } : change, secondary: canCall ? change : null });
  }
  const late = wait.timedOut;
  const heading = late ? 'Susan hasn’t answered' : 'Waiting for Susan’s OK';
  const buttons = late ? callSusan : '';
  const quietLine = !late && isQuietHours() ? `<p class="a-b">${esc(`It’s Susan’s quiet time, so her phone won’t ring. She may answer in the morning. ${nothingYet || 'Nothing is ordered yet.'}`)}</p>` : '';
  return `<div class="gx-c-wait">${susan(120)}<h2 class="a-h">${heading}</h2>${quietLine}${row}<div class="gx-c-btns">${buttons}<button class="a-btn warn" data-ax="${cancelKey}" data-t="cosign-cancel">Stop asking Susan</button></div></div>`;
}

let cosignCount = 0;
function startCosign(onTimeout) {
  const wait = { id: ++cosignCount, answer: null, timedOut: false };
  setTimeout(() => {
    if (wait.answer) return;
    wait.timedOut = true;
    if (onTimeout) onTimeout();
    G.render();
  }, COSIGN_TIMEOUT_MS);
  return wait;
}

const setup = { delivery: { groceries: true, pharmacy: true, meals: false }, services: true, asked: {} };

function notSetUpView(area, iconName) {
  return LAYER.ui.notSetUpPage(iconName);
}

const site = { page: 'review', pointer: null };
const browserPages = () => LAYER.need('browserPages');
const siteShowing = () => !!browserPages() && browserPages().active() === 'hillside';
const checkoutOnScreen = () => S.view === 'browser' && siteShowing() && site.page === 'review';

function siteSpec() {
  return {
    name: STORE.name,
    host: STORE.host,
    letter: STORE.name[0],
    color: 'var(--gx-ok)',
    brand: STORE.name,
    opener: 'delivery',
    isProtected: site.page === 'review',
    tab: () => HILLSIDE_PAGES[site.page].title,
    address: () => STORE.host + HILLSIDE_PAGES[site.page].path,
    describe: () => `${STORE.name}’s website (${STORE.host}${HILLSIDE_PAGES[site.page].path}). ${HILLSIDE_PAGES[site.page].describe()}`,
    render: () => HILLSIDE_PAGES[site.page].render(),
    guide: () => site.pointer,
    answer: answerOnSite,
    closed: () => {
      site.pointer = null;
    },
  };
}

function showSite(page, pointer) {
  site.page = page;
  site.pointer = pointer ? { kind: 'instruction', detail: '', ...pointer } : null;
  if (browserPages()) browserPages().open('hillside', siteSpec());
}

const READBACK_CHIPS = ['Yes, that’s right', 'No, something’s wrong'];

function graceSays(text, chips) {
  LAYER.grace(text, chips);
  if (S.expanded) G.setExpanded(false);
}

function graceAnswers(asked, reply) {
  S.history.push({ role: 'user', content: asked });
  S.history.push({ role: 'assistant', content: JSON.stringify({ say: reply, chips: [] }) });
  S.log.push({ user: asked, note: null, text: reply });
  S.liveIdx = S.log.length - 1;
  G.say(reply, true, null);
}

function answerOnSite(text) {
  const order = delivery.order;
  if (site.page !== 'review' || !order || order.stage !== 'checkout') return false;
  if (/^\s*(yes|yeah|yep|that.?s right|right|correct|looks (right|good))/i.test(text)) {
    showSite('review', { target: 'hm-place', title: 'Tap Place order' });
    graceAnswers(text, 'Tap Place order. This places the order.');
    return true;
  }
  if (/^\s*(no|nope|wrong|something.?s wrong|not right)/i.test(text)) {
    showSite('review', null);
    graceAnswers(text, 'Nothing is ordered. Tap Delivery, at the top, to change your list.');
    return true;
  }
  return false;
}

const delivery = {
  view: 'shop',
  lines: GROCERIES.map((item) => ({ ...item, inCart: item.kind === 'due' })),
  restockDue: true,
  order: null,
  sending: false,
  asking: false,
  showMore: false,
};

const refill = { stage: 'offer', fulfilment: 'Delivery', medId: null };
const remindersApi = () => LAYER.need('reminders');
function refillMedicine() {
  const api = remindersApi();
  const list = api && api.medicines ? api.medicines().filter((entry) => entry.daysLeft !== null && entry.daysLeft !== undefined) : [];
  const chosen = list.find((entry) => entry.id === refill.medId) || list.slice().sort((a, b) => a.daysLeft - b.daysLeft)[0];
  return chosen || { id: 'atorvastatin', name: 'Atorvastatin', dose: '20 mg', daysLeft: 6 };
}

const cartLines = () => delivery.lines.filter((line) => line.inCart);
const cartTotal = () => cartLines().reduce((sum, line) => sum + line.cents, 0) + DELIVERY_FEE_CENTS;
const overLimit = () => cartTotal() > spendLimitCents('delivery');
const dueWords = () => {
  const due = delivery.lines.filter((line) => line.kind === 'due');
  return `${due[0].name}, ${due[1].name.toLowerCase()} and ${due.length - 2} more to buy`;
};
const deliverySetUp = () => setup.delivery.groceries || setup.delivery.pharmacy;
const orderStage = () => delivery.order ? delivery.order.stage : null;
const itemsWord = (count) => `${count} item${count === 1 ? '' : 's'}`;

const arrivalDay = () => G.dLong(addD(D0, 2)).split(',')[0];

function refillLine() {
  if (!setup.delivery.pharmacy) return null;
  const days = refillMedicine().daysLeft;
  return {
    offer: `${days} ${days === 1 ? 'day' : 'days'} of pills left`,
    sending: 'Sending to Main St Pharmacy…',
    asked: `Refill sent to ${PHARMACY.name}`,
    failed: `Couldn’t send to ${PHARMACY.name}. This needs the internet.`,
    ready: `${PHARMACY.name} says it’s ready to pick up`,
    arriving: `${PHARMACY.name} says it’s on the way · arrives ${arrivalDay()}`,
  }[refill.stage];
}

function snapshotOrder(stage) {
  const lines = cartLines().map((line) => ({ id: line.id, name: line.name, cents: line.cents }));
  return { stage, lines, total: cartTotal(), window: deliveryWindow(), step: 'review', wait: null, cameAt: null, approvedBySusan: false, reported: false };
}

function takeOrderedOffList(order) {
  delivery.lines.forEach((line) => {
    if (order.lines.some((entry) => entry.id === line.id)) line.inCart = false;
  });
}

const cameToday = (order) => !!order && order.stage === 'came' && dayOffset(order.cameDay || D0) === 0;

function placeCalendarEvent(order) {
  removeCalendarEvent();
  X.cal.events.push({ id: 'gx-groceries', title: `Groceries arrive · ${windowWords(order.window)}`, day: order.window.day, start: order.window.start, end: order.window.end, where: STORE.name, atHome: true, remind: 'No', repeat: 'Never' });
}

function removeCalendarEvent() {
  X.cal.events = X.cal.events.filter((event) => event.id !== 'gx-groceries');
}

function deliveryGlance(context) {
  const art = basketArt(114);
  if (!deliverySetUp()) return LAYER.ui.notSetUpCard(context, art);
  const order = delivery.order;
  const stage = orderStage();
  const summaryRow = (lead, title, sub) => `<div class="lpanel gx-c-card-row">${lead}<div style="min-width:0"><b>${esc(title)}</b>${sub ? `<span class="s">${esc(sub)}</span>` : ''}</div></div>`;
  const basketLead = `<span class="gx-c-row-art">${axi('basket', 30, 2)}</span>`;
  const items = order ? itemsWord(order.lines.length) : '';
  switch (stage) {
    case 'problem': return { status: 'Problem with your order', art, body: summaryRow(`<span class="gx-c-row-art" style="color:var(--gx-destructive)">${axi('alert', 30, 2)}</span>`, STORE.name, `Order ${STORE.orderNumber}`) };
    case 'checkout': return { status: 'Finish your order', art, body: summaryRow(basketLead, STORE.name, `${items} · ${money(order.total)}`) };
    case 'unconfirmed': return { status: 'Did your groceries come?', art, body: summaryRow(basketLead, STORE.name, items) };
    case 'asking': return { status: order.wait.answer === 'notNow' ? 'Susan said not now' : 'Waiting for Susan’s OK', art, body: summaryRow(susan(52), 'Groceries', `${items} · ${money(order.total)}`) };
    case 'approved': return { status: 'Susan said yes · Check out next', art, body: summaryRow(susan(52), STORE.name, `${items} · ${money(order.total)}`) };
    case 'placed': return { status: `Arriving ${windowSpoken(order.window)}`, art, body: summaryRow(basketLead, STORE.name, items) };
    case 'came':
      if (cameToday(order)) return { status: `Came at ${tLab(order.cameAt)}`, art, body: summaryRow(`<span class="gx-c-row-art" style="color:var(--gx-ok)">${axi('check', 30, 2.4)}</span>`, STORE.name, items) };
      break;
    default:
      break;
  }
  if (delivery.restockDue && setup.delivery.groceries) {
    const due = delivery.lines.filter((line) => line.kind === 'due').slice(0, 3);
    return { status: context.compact ? dueWords().replace(/ to buy$/, '') : dueWords(), art, body: `<div class="lpanel gx-ds-trio" role="img" aria-label="${esc(due.map((line) => line.name).join(', '))}">${due.map((line) => `<span><i>${foodArt(line.id, 56)}</i>${esc(line.name)}</span>`).join('')}</div>` };
  }
  return { status: 'Nothing on the way', art, body: '' };
}

LAYER.card('delivery', { glance: deliveryGlance });

function orderBanner() {
  const order = delivery.order;
  if (orderStage() === 'placed') return `<button class="a-row gx-ds-banner" data-ax="gx-ds-view:order" data-t="ds-order"><span class="gx-c-row-art">${axi('truck', 34, 2)}</span><div style="min-width:0"><div class="a-ttl">Your order</div><div class="a-sub">${esc(withCapitalFirst(`arriving ${windowSpoken(order.window)}`))}</div></div><span class="chev">${axi('chevR', 26, 2.4)}</span></button>`;
  if (cameToday(order)) return `<div class="a-row gx-ds-banner" role="status"><span class="gx-c-row-art" style="color:var(--gx-ok)">${axi('check', 34, 2.4)}</span><div class="a-ttl">${esc(`Came today at ${tLab(order.cameAt)} · ${STORE.name}`)}</div></div>`;
  return '';
}

function shopView() {
  const lines = delivery.lines;
  const count = cartLines().length;
  const total = cartTotal();
  const order = delivery.order;
  const approved = order && order.stage === 'approved';
  const placed = order && order.stage === 'placed';
  const shown = lines.filter((line) => delivery.showMore || line.kind !== 'extra' || line.inCart);
  const more = shown.length < lines.length ? `<button class="a-btn" data-ax="gx-ds-more" data-t="ds-more">${axi('plus', 22, 2.4)}Show more groceries</button>` : '';
  const tile = (line) => `<button class="gx-ds-item${line.inCart ? '' : ' out'}" data-ax="gx-ds-line:${line.id}" data-t="ds-line-${line.id}" data-story='spec/concierge/groceryAndErrands.md, "Story: Restock the usual"' data-quint="changeCart" aria-pressed="${line.inCart}" aria-label="${esc(line.inCart ? `Take ${line.name.toLowerCase()} off your list` : `Add ${line.name.toLowerCase()} to your list`)}">${foodArt(line.id, 76)}<span class="gx-ds-tick">${line.inCart ? axi('check', 22, 3) : ''}${esc(line.name)}</span></button>`;
  const onList = shown.filter((line) => line.inCart);
  const offList = shown.filter((line) => !line.inCart);
  const tiles = `${orderBanner()}<h3 class="a-h2">On your list${onList.length ? ` (${onList.length})` : ''}</h3>${onList.length ? `<div class="gx-ds-items" role="group" aria-label="On your list">${onList.map(tile).join('')}</div>` : '<div class="a-s">Nothing on your list yet</div>'}${offList.length ? `<h3 class="a-h2">Tap to add</h3><div class="gx-ds-items" role="group" aria-label="Tap to add" data-t="ds-add-more">${offList.map(tile).join('')}</div>` : ''}`;
  const head = `<div class="a-ttl" style="display:flex;align-items:center;gap:10px">${axi('store', 26, 2)}${STORE.name}</div>`;
  if (placed) {
    return `<div class="gx-ds-shop"><div class="gx-ds-groups">${tiles}</div><div class="gx-ds-side"><aside class="a-panel gx-ds-sum" aria-label="Your next order">${head}${count ? `<div class="gx-ds-total">${money(total)}</div><div class="a-s">${itemsWord(count)}</div>` : ''}<div class="a-s">You can order again when this order comes.</div>${more}</aside></div></div>`;
  }
  const needsOk = overLimit() && !approved;
  const button = needsOk
    ? `<button class="a-btn prom" data-ax="gx-ds-ask-susan" data-t="ds-ask-susan" data-story='spec/concierge/groceryAndErrands.md, "Story: Over the limit"' data-quint="submitGroceryCart" data-final${count ? '' : ' aria-disabled="true"'}>Ask Susan to OK it</button>`
    : `<button class="a-btn prom" data-ax="gx-ds-checkout" data-t="ds-checkout" data-story='spec/concierge/groceryAndErrands.md, "Story: Restock the usual"' data-quint="submitGroceryCart"${count ? '' : ' aria-disabled="true"'}>${esc(CHECK_OUT)}</button>`;
  const note = approved ? `<div class="a-s" style="display:flex;align-items:center;gap:12px">${susan(40)}Susan said yes</div>`
    : needsOk ? `<div class="a-s">${spendLimitCents('delivery') ? `Over ${money(spendLimitCents('delivery'))}, so Susan OKs it first.` : 'Susan OKs every order first.'}</div>` : '';
  return `<div class="gx-ds-shop${X.ts === 'Largest' ? ' gx-ds-big' : ''}"><div class="gx-ds-groups">${tiles}</div><div class="gx-ds-side"><aside class="a-panel gx-ds-sum" aria-label="Your order">${head}${count ? `<div class="gx-ds-total">${money(total)}</div><div class="a-s">${itemsWord(count)}</div>` : '<div class="a-s">Tap what you need.</div>'}<div class="a-s">${esc(withCapitalFirst(`can come ${dayWords(deliveryWindow().day)},`))} <span style="white-space:nowrap">${esc(windowWords(deliveryWindow()))}</span>${esc(afterWords(deliveryWindow()))}</div>${note}${button}${more}</aside></div></div>`;
}

function orderView() {
  const order = delivery.order;
  if (!order) return topView();
  const photos = `<div class="gx-c-photos" role="img" aria-label="${esc(order.lines.map((line) => line.name).join(', '))}">${order.lines.slice(0, 8).map((line) => `<span>${foodArt(line.id, 52)}</span>`).join('')}</div>`;
  switch (order.stage) {
    case 'asking':
      return cosignPanel({ wait: order.wait, art: `<span class="gx-c-row-art">${foodArt('milk', 56)}</span>`, title: STORE.name, sub: `${itemsWord(order.lines.length)} · arrives ${windowSpoken(order.window)}`, amount: money(order.total), cancelKey: 'gx-ds-cancel-request', changeKey: 'gx-ds-change', changeLabel: 'Change order' });
    case 'checkout':
      return `<div class="gx-c-center"><span class="gx-c-mark">${axi('basket', 48, 2)}</span><div class="gx-c-big">Finish your order</div><div class="a-s">${STORE.name} · ${itemsWord(order.lines.length)} · ${money(order.total)}</div>${graceLine('Nothing is ordered until you tap Place order there.')}<button class="a-btn prom" data-ax="gx-ds-resume-site" data-t="ds-resume">Go back to ${STORE.name}</button></div>`;
    case 'placed':
      return `<div class="gx-c-center"><span class="gx-c-mark">${axi('basket', 48, 2)}</span><div class="gx-c-big">Arriving ${esc(windowSpoken(order.window))}</div><div class="a-s">${STORE.name} · Order ${STORE.orderNumber}</div>${photos}<div class="a-b">${esc(`${withCapitalFirst(namesWords(order.lines.map((line) => line.name.toLowerCase())))} · ${money(order.total)}`)}</div><div class="gx-c-btns"><button class="a-btn" data-ax="gx-ds-help-site:cancel" data-t="ds-cancel">Cancel order</button></div></div>`;
    case 'approved':
      return `<div class="gx-c-center">${susan(120)}<div class="gx-c-big">Susan said yes</div><div class="a-s">${STORE.name} · ${itemsWord(order.lines.length)} · ${money(order.total)}</div>${graceLine('Nothing is ordered until you tap Place order there.')}<div class="gx-c-btns"><button class="a-btn prom" data-ax="gx-ds-checkout" data-t="ds-checkout">${esc(CHECK_OUT)}</button><button class="a-btn" data-ax="gx-ds-view:shop">Change list</button></div></div>`;
    case 'unconfirmed':
      return `<div class="gx-c-center"><span class="gx-c-mark">${axi('basket', 48, 2)}</span><div class="gx-c-big">Did your groceries come?</div><div class="a-s">${esc(deliveredWords(order))}</div>${photos}<div style="width:520px">${cameButtons()}</div></div>`;
    case 'problem':
      return `<div class="gx-c-center"><span class="gx-c-mark warn">${axi('alert', 48, 2.2)}</span><div class="gx-c-big">Problem with your order</div><div class="a-s">${order.missing ? 'Some things are missing' : 'It hasn’t come'}</div>${order.reported ? graceLine(reportedWords(order)) : ''}<div class="gx-c-btns">${order.reported ? `<button class="a-btn prom" data-ax="gx-ds-settle" data-t="ds-got-it">Got it</button>` : `<button class="a-btn prom" data-ax="gx-ds-help-site:problem" data-t="ds-show-me">${order.missing ? `Tell ${STORE.name} what’s missing` : `Tell ${STORE.name} it didn’t come`}</button>`}</div></div>`;
    case 'cancelled':
      return `<div class="gx-c-center"><span class="gx-c-mark ok">${axi('check', 52, 2.6)}</span><div class="gx-c-big">Order cancelled</div><div class="a-s">${STORE.name} · Order ${STORE.orderNumber} · Charged $0.00</div><button class="a-btn prom" data-ax="gx-ds-settle" data-t="ds-got-it">Got it</button></div>`;
    default:
      return topView();
  }
}

const topView = () => (setup.delivery.groceries ? shopView() : refillView());
const topViewName = () => (setup.delivery.groceries ? 'shop' : 'refill');

function refillView() {
  const medicine = refillMedicine();
  const line = refillLine();
  const statusRow = (name, title, sub) => `<div class="a-row" role="status"><span class="gx-c-row-art">${axi(name, 34, 2)}</span><div><div class="a-ttl">${esc(title)}</div><div class="a-sub">${esc(sub)}</div></div></div>`;
  const choice = (value) => `<button class="spdo${refill.fulfilment === value ? ' sel' : ''}" data-ax="gx-ds-fulfilment:${value}" data-story='spec/concierge/medicationsAndRefills.md, "Story: Refill a medicine with my own tap"' data-quint="fulfilmentFits"${['offer', 'failed'].includes(refill.stage) ? '' : ' aria-disabled="true"'}>${value === 'Delivery' ? 'Bring it to me' : 'I’ll pick it up'}</button>`;
  const action = {
    offer: `<button class="a-btn prom gx-c-wide" data-ax="gx-ds-refill" data-t="ds-refill-ask" data-story='spec/concierge/medicationsAndRefills.md, "Story: Refill a medicine with my own tap"' data-quint="requestPharmacyRefill" data-final>Refill</button>`,
    sending: pendingLine(line),
    failed: `<p class="a-b" role="alert" style="margin:0">${esc(line)}</p><button class="a-btn prom gx-c-wide" data-ax="gx-ds-refill" data-t="ds-refill-ask" data-final>Try again</button>`,
    asked: statusRow('check', 'Refill sent', `To ${PHARMACY.name}`),
    ready: `${statusRow('store', `${PHARMACY.name} says it’s ready`, 'Pick it up there')}${rideThere()}<button class="a-btn gx-c-wide" data-ax="gx-ds-refill-in-hand" data-t="ds-refill-done">I picked it up</button>`,
    arriving: `${statusRow('truck', `${PHARMACY.name} says it’s on the way`, `Arrives ${arrivalDay()}`)}<button class="a-btn gx-c-wide" data-ax="gx-ds-refill-in-hand" data-t="ds-refill-done">It came</button>`,
  }[refill.stage];
  const choosing = ['offer', 'failed'].includes(refill.stage);
  const how = choosing
    ? `<div class="a-seg" role="group" aria-label="How to get it">${choice('Delivery')}${choice('Pickup')}</div>`
    : `<div class="a-b" style="display:flex;align-items:center;gap:12px">${axi(refill.fulfilment === 'Delivery' ? 'car' : 'store', 26, 2)}${esc(refill.fulfilment === 'Delivery' ? 'Bring it to me' : `I’ll pick it up at ${PHARMACY.name}`)}</div>`;
  return `<div class="gx-c-col"><div class="a-row"><span class="gx-c-row-art">${foodArt('pills', 60)}</span><div><div class="a-ttl">${esc(`${medicine.name} ${medicine.dose || ''}`.trim())}</div><div class="a-sub">${PHARMACY.count} pills · ${PHARMACY.name}</div></div><span class="gx-c-amt">${money(PHARMACY.cents)}</span></div>${how}<div class="gx-c-btns gx-c-main">${action}</div></div>`;
}

function rideThere() {
  const rides = LAYER.need('rides');
  if (refill.fulfilment === 'Delivery' || !rides || !rides.isSetUp() || !rides.draftTo) return '';
  return `<button class="a-row" style="border:0;width:100%;text-align:left;font:inherit;cursor:pointer" data-ax="gx-ds-ride-there" data-t="ds-ride-there"><span class="gx-c-row-art">${axi('car', 34, 2)}</span><div><div class="a-ttl">Get a ride there</div><div class="a-sub">${esc(PHARMACY.name)}</div></div><span class="chev">${axi('chevR', 26, 2.4)}</span></button>`;
}

LAYER.act('ds-ride-there', () => {
  const rides = LAYER.need('rides');
  if (rides && rides.draftTo) rides.draftTo('pharmacy', ['Medicine', 'gx-ds-refill-back']);
});

LAYER.act('ds-refill-back', () => openDelivery('refill'));

function deliveryRender() {
  if (!deliverySetUp()) return notSetUpView('delivery', 'basket');
  if (!X.online) return LAYER.ui.needsInternet('Delivery needs the internet.');
  if (delivery.view === 'shop' && setup.delivery.groceries) return shopView();
  if (delivery.view === 'order') return orderView();
  if (delivery.view === 'refill' && setup.delivery.pharmacy) return refillView();
  return topView();
}

const DELIVERY_TITLES = { shop: 'Groceries', order: 'Your order', refill: 'Medicine' };

LAYER.view('delivery', {
  title: 'Delivery',
  icon: 'basket',
  needsInternet: 'Delivery needs the internet.',
  greeting: () => {
    if (delivery.view !== 'shop' || !setup.delivery.groceries) return '';
    if (orderStage() === 'placed') return { text: `Your order comes ${windowSaid(delivery.order.window)}. Tell me what to put on your list for next time.` };
    if (!cartLines().length) return { text: 'Your list is empty. Tell me what to add, or tap what you need.', point: 'ds-add-more' };
    const ready = overLimit() && orderStage() !== 'approved' ? 'Ask Susan to OK it' : CHECK_OUT;
    return { text: `Your list has ${itemsWord(cartLines().length)}, ${money(cartTotal())}. Tell me what to add, or tap ${ready} when you’re ready. Tap an item to take it off.`, point: ready === CHECK_OUT ? 'ds-checkout' : 'ds-ask-susan' };
  },
  header: () => {
    if (!deliverySetUp() || !X.online) return {};
    if (delivery.view === 'refill' && refill.from) return { title: 'Medicine', back: refill.from, closeName: 'Medicine' };
    if (delivery.view === topViewName() || !DELIVERY_TITLES[delivery.view]) return {};
    return { title: DELIVERY_TITLES[delivery.view], back: ['Delivery', `gx-ds-view:${topViewName()}`] };
  },
  render: deliveryRender,
  state: () => {
    if (!deliverySetUp()) return 'Delivery app: Not set up. Offer “Ask Susan to set this up” (target ask-setup).';
    if (delivery.view === 'shop') return `Delivery app, Groceries from ${STORE.name}: in the order ${cartLines().map((line) => line.name).join(', ') || 'nothing'}; not in it ${delivery.lines.filter((line) => !line.inCart).map((line) => line.name).join(', ')}. Total ${money(cartTotal())}. ${overLimit() ? 'Over her limit, so the button is Ask Susan to OK it (target ds-ask-susan).' : `The button is ${CHECK_OUT} (target ds-checkout); it opens the store on her order, where she taps Place order herself.`}`;
    if (delivery.view === 'order' && delivery.order) return `Delivery app, her order: ${deliveryGlance().status}.`;
    if (delivery.view === 'refill') return `Delivery app, Medicine: ${refillMedicine().name} from ${PHARMACY.name}, ${refillLine()}. Refill (target ds-refill-ask) is her tap; she chooses Bring it to me or I’ll pick it up.`;
    return `Delivery app: ${deliveryGlance().status}.`;
  },
});

function openDelivery(view) {
  delivery.view = view;
  X._key = null;
  LAYER.open('delivery');
}

function defaultDeliveryView() {
  const stage = orderStage();
  if (stage && !['cancelled', 'placed', 'came'].includes(stage)) return 'order';
  return topViewName();
}

LAYER.hook('axHome', (original) => (app) => {
  if (app === 'delivery' && X.online && deliverySetUp()) delivery.view = defaultDeliveryView();
  return original(app);
});

LAYER.act('ds-ask-grace', () => {
  LAYER.grace('What would you like, groceries or a refill?');
});
LAYER.act('ds-view', (view) => {
  delivery.view = view;
  refill.from = null;
  X._key = null;
});

LAYER.act('ds-more', () => {
  delivery.showMore = true;
});

LAYER.act('ds-line', (id) => {
  const line = delivery.lines.find((entry) => entry.id === id);
  if (!line) return;
  if (line.inCart) {
    takeOff(line);
    return;
  }
  line.inCart = true;
  if (delivery.order && delivery.order.stage === 'approved') delivery.order = null;
});

LAYER.act('ds-line-undo', (id) => {
  const line = delivery.lines.find((entry) => entry.id === id);
  if (line) line.inCart = true;
  X.ntc = null;
});

LAYER.act('ds-ask-susan', () => {
  if (!cartLines().length || !overLimit()) return;
  const order = snapshotOrder('asking');
  order.wait = startCosign();
  delivery.order = order;
  delivery.view = 'order';
  X._key = null;
  LAYER.companion.go('gx-needs');
});

LAYER.act('ds-cancel-request', () => {
  delivery.order = null;
  delivery.view = 'shop';
  X._key = null;
});

LAYER.act('ds-change', () => {
  delivery.order = null;
  delivery.view = 'shop';
  X._key = null;
});

LAYER.act('ds-home', () => {
  LAYER.showPage('delivery');
});

LAYER.act('ds-call-susan', () => {
  const calling = LAYER.need('calling');
  if (calling) calling.place('Susan');
});

function orderAnswer(order) {
  switch (order.stage) {
    case 'unconfirmed': return `${STORE.name} says your groceries were delivered today. Did they come? Tap Yes, Some are missing, or No, nothing came.`;
    case 'placed': return `Your groceries come ${windowSaid(order.window)}, from ${STORE.name}.`;
    case 'checkout': return `Not yet. Nothing is ordered until you tap Place order on ${STORE.name}’s page.`;
    case 'asking': return order.wait.answer === 'notNow' ? 'Susan said not now, so nothing is ordered.' : 'Not yet. Susan needs to OK it first.';
    case 'approved': return `Susan said yes. Tap ${CHECK_OUT} when you’re ready.`;
    case 'problem': return order.missing ? `You told me some groceries are missing from order ${STORE.orderNumber}.` : `You told me order ${STORE.orderNumber} didn’t come.`;
    default: return `${deliveryGlance().status}.`;
  }
}

const deliveredWords = (order) => `Ordered ${G.dLong(order.placedDay || D0).split(',')[0]} · ${STORE.name} says delivered`;

function startCheckout() {
  if (delivery.order && delivery.order.stage === 'placed') {
    openDelivery('order');
    return;
  }
  const approved = delivery.order && delivery.order.stage === 'approved';
  if (!cartLines().length || (overLimit() && !approved)) return;
  const order = snapshotOrder('checkout');
  order.approvedBySusan = approved;
  delivery.order = order;
  delivery.restockDue = false;
  order.step = 'review';
  readBack(order);
}

if (G.NAMES) Object.assign(G.NAMES, { 'hm-summary': 'Your order', 'hm-place': 'Place order' });

function readBack(order) {
  order.wentOut = false;
  showSite('review', { target: 'hm-summary', kind: 'point' });
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const page = $('pg');
    const summary = page && page.querySelector('[data-t="hm-summary"]');
    if (summary) page.scrollTop = Math.max(0, summary.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop - 16);
  }));
  graceSays(`${money(order.total)} for ${itemsWord(order.lines.length)}, ${windowSaid(order.window)}${afterWords(order.window)}, to ${STORE.address}. Does this all look right?`, READBACK_CHIPS);
}

LAYER.act('ds-checkout', () => startCheckout());

LAYER.act('ds-resume-site', () => {
  const order = delivery.order;
  if (!order || order.stage !== 'checkout') return;
  readBack(order);
});

LAYER.act('hm-step', (step) => {
  const order = delivery.order;
  if (!order || order.stage !== 'checkout' || site.page !== step) return;
  if (step === 'review') {
    order.stage = 'placed';
    order.step = 'done';
    order.placedDay = D0;
    takeOrderedOffList(order);
    delivery.view = 'shop';
    placeCalendarEvent(order);
    showSite('done', { target: 'hm-number', title: 'Order number', kind: 'confirm' });
    graceSays(`${STORE.name} says your order is placed: number ${STORE.orderNumber}, coming ${windowSaid(order.window)}. You’re all done. Tap Delivery, at the top, to go back.`);
  }
});

LAYER.act('ds-help-site', (kind) => {
  const order = delivery.order;
  if (!order) return;
  order.help = kind === 'problem' ? 'problem' : 'cancel';
  if (order.help === 'problem') {
    if (order.missing) showMissingReport(order);
    else showNothingReport(order);
    return;
  }
  const label = order.help === 'problem' ? 'Report a problem' : 'Cancel order';
  showSite('account', { target: order.help === 'problem' ? 'hm-report' : 'hm-cancel', title: `Tap ${label}` });
  graceSays(`That happens on ${STORE.name}’s page. Tap ${label}.`);
});

function showNothingReport(order) {
  order.help = 'problem';
  showSite('nothing', { target: 'hm-report', title: `Tap ${TELL_STORE}` });
  graceSays(`Tap ${TELL_STORE} to say nothing came.`);
}

function showMissingReport(order) {
  order.help = 'problem';
  order.missingIds = order.missingIds || [];
  showSite('account', { target: 'hm-missing', title: 'Tap what didn’t come' });
  graceSays(`Tap what didn’t come, then tap ${TELL_STORE}.`);
}

LAYER.act('hm-fix', (kind) => {
  const order = delivery.order;
  if (!order || !['account', 'nothing'].includes(site.page)) return;
  if (kind === 'cancel' && order.stage === 'placed') {
    order.stage = 'cancelled';
    removeCalendarEvent();
    showSite('cancelled', { target: 'hm-cancelled', title: 'Order cancelled', kind: 'confirm' });
    graceSays(`${STORE.name} cancelled your order. Nothing will come.`);
    return;
  }
  if (kind === 'problem') {
    if (order.missing && !(order.missingIds || []).length) return;
    order.stage = 'problem';
    order.reported = true;
    showSite('reported', { target: 'hm-reported', title: `Told ${STORE.name}`, kind: 'confirm' });
    graceSays(`${reportedWords(order)} You’re all done. Tap Delivery, at the top, to go back.`);
  }
});

LAYER.act('hm-miss', (id) => {
  const order = delivery.order;
  if (!order || !order.missing || order.reported || site.page !== 'account') return;
  const picked = order.missingIds || [];
  order.missingIds = picked.includes(id) ? picked.filter((entry) => entry !== id) : [...picked, id];
  site.pointer = order.missingIds.length ? { kind: 'instruction', detail: '', target: 'hm-report', title: `Tap ${TELL_STORE}` } : { kind: 'instruction', detail: '', target: 'hm-missing', title: 'Tap what didn’t come' };
});

function missingNames(order) {
  return order.lines.filter((line) => (order.missingIds || []).includes(line.id)).map((line) => line.name);
}

function reportedWords(order) {
  const names = order.missing ? missingNames(order).map((name) => name.toLowerCase()) : [];
  const about = names.length ? ` about the ${names.length < 2 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`}` : order.missing ? '' : ' that nothing came';
  return `${STORE.name} has your report${about}. They answer by email.`;
}

LAYER.act('ds-came', (answer) => {
  const order = delivery.order;
  if (!order || order.stage !== 'unconfirmed') return;
  delivery.asking = false;
  removeCalendarEvent();
  if (answer === 'yes') {
    order.stage = 'came';
    order.cameAt = minutesNow();
    order.cameDay = D0;
    delivery.view = topViewName();
    LAYER.tell({ t: `Groceries came · ${tLab(order.cameAt)}`, l: STORE.name, about: () => S.view === 'delivery' });
    if (S.view === 'delivery') X._key = null;
    return;
  }
  order.stage = 'problem';
  order.missing = answer === 'some';
  delivery.view = 'order';
  if (order.missing) showMissingReport(order);
  else showNothingReport(order);
});

LAYER.act('ds-settle', () => {
  delivery.order = null;
  delivery.view = topViewName();
  X._key = null;
});

LAYER.act('ds-fulfilment', (value) => {
  if (['offer', 'failed'].includes(refill.stage)) refill.fulfilment = value === 'Pickup' ? 'Pickup' : 'Delivery';
});

LAYER.act('ds-refill-in-hand', () => {
  if (!['ready', 'arriving'].includes(refill.stage)) return;
  const api = remindersApi();
  if (api && api.addSupply) api.addSupply(refillMedicine().id, PHARMACY.count);
  refill.stage = 'offer';
});

LAYER.act('ds-refill', () => {
  if (!['offer', 'failed'].includes(refill.stage)) return;
  refill.medId = refillMedicine().id;
  refill.stage = 'sending';
  setTimeout(() => {
    if (refill.stage !== 'sending') return;
    refill.stage = X.online ? 'asked' : 'failed';
    G.render();
    if (refill.stage !== 'asked') return;
    setTimeout(() => {
      if (refill.stage !== 'asked') return;
      refill.stage = refill.fulfilment === 'Pickup' ? 'ready' : 'arriving';
      G.render();
    }, 4000);
  }, 1600);
});


const siteRow = (label, value, target) => `<div class="srow"${target ? ` data-t="${target}"` : ''}><span>${esc(label)}</span><b>${esc(withCapitalFirst(String(value)))}</b></div>`;
const siteButton = (label, key, target, quiet, final) => `<button class="sbtn2 gx-site-btn${quiet ? ' quiet' : ''}" data-ax="${key}" data-t="${target}"${final ? ' data-final style="min-height:64px;min-width:200px;font-size:22px"' : ''}>${esc(label)}</button>`;
const siteCard = (heading, action, rows, target) => `<div class="scard gx-site-card"${target ? ` data-t="${target}"` : ''}><div class="gx-site-head">${heading}</div>${action ? `<div class="gx-site-action">${action}</div>` : ''}${rows}</div>`;
const siteHeading = (text, done) => `<div class="gx-site-title${done ? ' gx-site-done' : ''}">${esc(text)}</div>`;
const orderOf = () => delivery.order || snapshotOrder('checkout');

const HILLSIDE_PAGES = {
    review: {
      title: 'Checkout · Hillside Market', path: '/checkout',
      describe: () => `Review your order: deliver to ${STORE.address}, pay with ${STORE.card}, total ${money(orderOf().total)}, ${windowSpoken(orderOf().window)}. Targets: hm-summary = the order summary; hm-place = Place order (Margaret taps it; this places the order).`,
      render: () => {
        const order = orderOf();
        return siteCard(siteHeading('Review your order'), siteButton('Place order', 'gx-hm-step:review', 'hm-place', false, true), `<div data-t="hm-summary">${order.lines.map((line) => siteRow(line.name, money(line.cents))).join('')}${siteRow('Delivery', money(DELIVERY_FEE_CENTS))}${siteRow('Total', money(order.total))}${siteRow('Delivery time', windowSpoken(order.window))}${siteRow('Deliver to', `Margaret, ${STORE.address}`)}${siteRow('Pay with', STORE.card)}</div>`);
      },
    },
    done: {
      title: 'Order placed · Hillside Market', path: '/order/done',
      describe: () => `Order placed. Order number ${STORE.orderNumber}, arriving ${windowSpoken(orderOf().window)}. Targets: hm-number = the order number.`,
      render: () => siteCard(siteHeading('Order placed', true), '', siteRow('Order number', STORE.orderNumber, 'hm-number') + siteRow('Arriving', windowSpoken(orderOf().window)) + siteRow('Deliver to', `Margaret, ${STORE.address}`)),
    },
    account: {
      title: 'Your order · Hillside Market', path: '/orders/' + STORE.orderNumber,
      describe: () => `Her order ${STORE.orderNumber}. Targets: hm-report = Report a problem; hm-cancel = Cancel order (Margaret taps either).`,
      render: () => {
        const order = orderOf();
        if (order.missing && order.help === 'problem') {
          const picked = order.missingIds || [];
          const checks = order.lines.map((line) => `<button class="srow gx-site-check" data-ax="gx-hm-miss:${line.id}" role="checkbox" aria-checked="${picked.includes(line.id)}"><span class="gx-site-box">${picked.includes(line.id) ? axi('check', 20, 3) : ''}</span><span>${esc(line.name)}</span></button>`).join('');
          return siteCard(siteHeading(`Order ${STORE.orderNumber}`), '', `<p class="gx-site-ask">Tap what didn’t come</p><div data-t="hm-missing">${checks}</div><div class="gx-site-action">${siteButton(TELL_STORE, 'gx-hm-fix:problem', 'hm-report', false, false).replace('<button', picked.length ? '<button' : '<button aria-disabled="true"')}</div>`);
        }
        const action = order.help === 'problem' || order.stage !== 'placed' ? siteButton('Report a problem', 'gx-hm-fix:problem', 'hm-report', false, true) : siteButton('Cancel order', 'gx-hm-fix:cancel', 'hm-cancel', false, true);
        return siteCard(siteHeading(`Order ${STORE.orderNumber}`), action, siteRow(itemsWord(order.lines.length), money(order.total)) + siteRow('Delivery', order.stage === 'placed' ? windowSpoken(order.window) : 'Delivered'));
      },
    },
    nothing: {
      title: 'Help · Hillside Market', path: '/help',
      describe: () => `Report a problem with order ${STORE.orderNumber}; "Nothing came" is chosen. Targets: hm-report = ${TELL_STORE} (Margaret taps it).`,
      render: () => siteCard(siteHeading(`Order ${STORE.orderNumber}`), '', `<p class="gx-site-ask">What went wrong?</p><div class="srow gx-site-check" role="checkbox" aria-checked="true" aria-disabled="true"><span class="gx-site-box">${axi('check', 20, 3)}</span><span>Nothing came</span></div><div class="gx-site-action">${siteButton(TELL_STORE, 'gx-hm-fix:problem', 'hm-report', false, false)}</div>`),
    },
    cancelled: {
      title: 'Order cancelled · Hillside Market', path: '/orders/' + STORE.orderNumber,
      describe: () => `Order ${STORE.orderNumber} is cancelled; she won't be charged. Targets: hm-cancelled.`,
      render: () => siteCard(siteHeading('Order cancelled', true), '', siteRow(`Order ${STORE.orderNumber}`, 'Cancelled', 'hm-cancelled') + siteRow('Charged', '$0.00')),
    },
    reported: {
      title: 'Help · Hillside Market', path: '/help',
      describe: () => `Problem reported for order ${STORE.orderNumber}; the store answers by email. Targets: hm-reported.`,
      render: () => {
        const order = orderOf();
        const names = order.missing ? missingNames(order) : [];
        return siteCard(siteHeading('Thanks, we’re on it', true), '', siteRow(`Order ${STORE.orderNumber}`, names.length ? `Told ${STORE.name} · ${names.join(', ')}` : `Told ${STORE.name}`, 'hm-reported') + siteRow('We answer', 'By email'));
      },
    },
};

LAYER.notice('ds-question', {
  order: 30,
  owner: 'delivery',
  when: () => orderStage() === 'unconfirmed' && !delivery.asking ? { t: 'Did your groceries come?', l: STORE.name, i: axi('basket', 30, 2.2), b: [['Check', 'gx-ds-check', 1]] } : null,
});

function cameButtons() {
  return `<div class="gx-ds-ask"><button class="a-btn prom" data-ax="gx-ds-came:yes" data-t="ds-came-yes" data-final>${axi('check', 22, 2.4)}Yes</button><button class="a-btn" data-ax="gx-ds-came:some" data-t="ds-came-some" data-final>Some are missing</button><button class="a-btn" data-ax="gx-ds-came:no" data-t="ds-came-no" data-final>No, nothing came</button></div>`;
}

LAYER.dialog('ds-came', () => (delivery.asking && orderStage() === 'unconfirmed' ? `${graceLine(`${STORE.name} says your groceries were delivered.`)}<div class="gx-ds-head"><span class="gx-ds-tile">${basketArt(92)}</span><div style="min-width:0"><h2 class="a-h" style="font-size:30px;line-height:38px">Did your groceries come?</h2><div class="a-s" style="margin-top:4px">${STORE.name} · ${itemsWord(delivery.order.lines.length)}</div></div></div>${cameButtons()}` : ''));

LAYER.act('ds-check', () => {
  delivery.asking = true;
});
addEventListener('click', (event) => {
  if (!event.target.matches || !event.target.matches('#axScrim [data-gx-dialog="ds-came"]')) return;
  delivery.asking = false;
  $('axScrim').innerHTML = '';
  G.render();
});

LAYER.notice('ds-answer', {
  order: 40,
  owner: 'delivery',
  when: () => {
    const order = delivery.order;
    if (!order) return null;
    if (order.stage === 'approved') return { t: 'Susan said yes', l: `Check out at ${STORE.name} when you’re ready.`, i: susan(56), b: [[CHECK_OUT, 'gx-ds-open-order', 1]] };
    if (order.stage === 'asking' && order.wait.answer === 'notNow') return { t: 'Susan said not now to the groceries', i: susan(56), b: LAYER.need('calling') ? [['Video call Susan', 'gx-ds-call-susan', 1]] : [] };
    return null;
  },
});

LAYER.act('ds-open-order', () => openDelivery('order'));

addEventListener('click', (event) => {
  if (!event.target.closest('[data-ax^="gx-rides-out"]') || orderStage() !== 'checkout') return;
  delivery.order.wentOut = true;
  setTimeout(() => graceSays('Your groceries aren’t ordered yet. They’ll be here when you’re back.'));
}, true);

function deliveryNeeds() {
  const rows = [];
  const order = delivery.order;
  if (order && order.stage === 'asking' && !order.wait.answer) {
    rows.push({ id: `ds-cosign-${order.wait.id}`, kind: 'cosign', icon: 'basket', action: ['Approve', 'cmp-ds-approve'], title: `Groceries for ${herName()}`, detail: `${STORE.name} · ${itemsWord(order.lines.length)} · arrives ${windowSpoken(order.window)}`, amount: money(order.total), lines: order.lines.map((line) => line.name), limitKind: 'delivery', art: foodArt('milk', 40), buttons: [['Approve', 'gx-cmp-ds-approve', 1], ['Not now', 'gx-cmp-ds-not-now']] });
  }
  if (order && order.stage === 'problem' && order.reported) {
    const names = order.missing ? missingNames(order) : [];
    const what = names.length === 1 ? '1 grocery' : `${names.length} groceries`;
    rows.push({ id: 'ds-problem', icon: 'basket', title: order.missing ? `${herName()} says ${what} didn’t come` : `${herName()} says her groceries didn’t come`, detail: [names.length ? withCapitalFirst(namesWords(names.map((name) => name.toLowerCase()))) : '', `${STORE.name} order ${STORE.orderNumber}`].filter(Boolean).join(' · ') });
  }
  return rows;
}

LAYER.act('cmp-ds-approve', () => {
  const order = delivery.order;
  if (!order || order.stage !== 'asking' || order.wait.answer) return;
  order.wait.answer = 'yes';
  order.stage = 'approved';
  delivery.lines.forEach((line) => { line.inCart = order.lines.some((entry) => entry.id === line.id); });
});

LAYER.act('cmp-ds-not-now', () => {
  const order = delivery.order;
  if (!order || order.stage !== 'asking' || order.wait.answer) return;
  order.wait.answer = 'notNow';
});

LAYER.act('cmp-setup', (area) => {
  if (area === 'delivery') setup.delivery.groceries = setup.delivery.pharmacy = true;
  if (area === 'services') setup.services = true;
  setup.asked[area] = null;
});


LAYER.rule('delivery', 'Delivery: groceries come from Hillside Market; medicine is one refill from Main St Pharmacy. To change the groceries, send "groceries": {"add": "bananas"} or {"remove": "milk"} (names from [Screen now]); it only changes the list. Margaret checks out herself at Hillside Market and taps Place order there; you never order. Over $120 the button is Ask Susan to OK it. For the refill she taps Refill herself.');
LAYER.rule('browser', 'Hillside Market’s website opens on her filled order. Read it back and ask “Does this all look right?”; only after her yes point at Place order, which she taps herself. Say her order is placed only once the page shows the order number.');
LAYER.rule('*', 'Groceries or medicine: say what Delivery shows and offer to open it with "app": "delivery". Never say an order is placed, on its way or delivered unless Delivery shows it.');

LAYER.apply('groceries', (value) => {
  const said = [];
  const find = (name) => delivery.lines.find((line) => line.name.toLowerCase().includes(String(name || '').toLowerCase().replace(/s$/, '')));
  const add = value.add && find(value.add);
  const remove = value.remove && find(value.remove);
  if (add && !add.inCart) { add.inCart = true; said.push(`Added ${add.name.toLowerCase()}`); }
  if (remove && remove.inCart) { remove.inCart = false; said.push(`I took ${remove.name.toLowerCase()} off your list`); }
  if (said.length && delivery.order && delivery.order.stage === 'approved') delivery.order = null;
  if (said.length) { delivery.view = 'shop'; S.view = 'delivery'; X._key = null; }
  return said;
});

const ASKS_WHEN = /^\s*(when|what time|are|is|did|have|has)\b/;
const ASKS_ADD = /\b(add|more|also|another|need|buy|get)\b/;
const ASKS_PLACE = /\b(place|submit|finish|complete|send)\b.*\border\b|\border (it|them) (now|for me)\b|\b(buy|order) (it|them) for me\b/;
const SAYS_YES = /^\W*(yes|yeah|yep|ok|okay|sure|go ahead|do it)( please| order it| place it)?\W*$/;
const SAYS_NO = /^\W*(no|nope|no thanks|no thank you|not now)\W*$/;
const ASKS_OPEN = 'Shall I open it?';
const ADDS_TO_LIST = /\b(add|put|need|buy|get|out of)\b/;

function lastGraceSaid() {
  const said = [...(S.history || [])].reverse().find((entry) => entry.role === 'assistant');
  if (!said) return '';
  try {
    return JSON.parse(said.content).say || '';
  } catch {
    return String(said.content);
  }
}

function openList() {
  openDelivery('shop');
  if (!cartLines().length) {
    X.guide = { target: 'ds-add-more', kind: 'point', title: 'Tap what you need' };
    return 'Here’s your list. It’s empty, so tap what you need.';
  }
  const needsOk = overLimit() && orderStage() !== 'approved';
  const button = needsOk ? 'Ask Susan to OK it' : CHECK_OUT;
  X.guide = { target: needsOk ? 'ds-ask-susan' : 'ds-checkout', kind: 'point', title: `Tap ${button}` };
  return `Here’s your list. Tap ${button} when you’re ready.`;
}

const namedGroceries = (lower) => delivery.lines.filter((line) => new RegExp(`\\b${line.name.toLowerCase().replace(/(e?s)$/, '')}`).test(lower));

function listWords() {
  const names = cartLines().map((line) => line.name.toLowerCase());
  return names.length > 2 ? `${names[0]}, ${names[1]} and ${names.length - 2} more` : names.join(' and ');
}

function onlyYouPlace() {
  if (orderStage() === 'checkout' && siteShowing() && site.page === 'review') {
    showSite('review', { target: 'hm-place', title: 'Tap Place order' });
    return 'Only you can place the order. Tap Place order when it looks right.';
  }
  openDelivery('shop');
  const needsOk = overLimit() && orderStage() !== 'approved';
  X.guide = { target: needsOk ? 'ds-ask-susan' : 'ds-checkout', kind: 'point' };
  return needsOk ? 'Only you can place the order. Tap Ask Susan to OK it first.' : `Only you can place the order. Tap ${CHECK_OUT}, then Place order when it looks right.`;
}

function addAfterPlaced(lower) {
  const item = delivery.lines.find((line) => lower.includes(line.name.toLowerCase().replace(/s$/, '')));
  if (!item && !ASKS_ADD.test(lower)) return null;
  if (!item) return 'Your order is already placed, so I can’t add to it. Tell me what to put on your list for next time.';
  if (item.inCart) return `${item.name} ${/s$/.test(item.name) ? 'are' : 'is'} already on your list for next time.`;
  item.inCart = true;
  return `Your order is already placed, so I can’t add to it. I’ll put ${item.name.toLowerCase()} on your list for next time.`;
}

const namesWords = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]);

function addToList(lower) {
  const named = namedGroceries(lower);
  if (!named.length) {
    if (!/\b(add|put)\b/.test(lower)) return null;
    openDelivery('shop');
    delivery.showMore = true;
    X.guide = { target: 'ds-add-more', kind: 'point', title: 'Tap what you need' };
    return 'What should I add? Tell me, or tap it below.';
  }
  const fresh = named.filter((line) => !line.inCart);
  const already = named.filter((line) => line.inCart);
  fresh.forEach((line) => { line.inCart = true; });
  if (fresh.length && delivery.order && delivery.order.stage === 'approved') delivery.order = null;
  openDelivery('shop');
  if (fresh.length) X.guide = { target: `ds-line-${fresh[0].id}`, kind: 'point', title: `${fresh[0].name} is on your list` };
  const said = [
    fresh.length ? `I added ${namesWords(fresh.map((line) => line.name.toLowerCase()))}.` : '',
    already.length ? `${withCapitalFirst(namesWords(already.map((line) => line.name.toLowerCase())))} ${already.length > 1 ? 'are' : 'is'} already on your list.` : '',
    `Your list has ${itemsWord(cartLines().length)}, ${money(cartTotal())}. Tap ${overLimit() ? 'Ask Susan to OK it' : CHECK_OUT} when you’re ready.`,
  ];
  return said.filter(Boolean).join(' ');
}

const TAKE_OFF = /\b(take|remove|off|don.?t need|no more)\b/;

function takeOffList(lower) {
  if (!TAKE_OFF.test(lower)) return null;
  const mentioned = namedGroceries(lower);
  const named = mentioned.filter((line) => line.inCart);
  if (!named.length && mentioned.length) {
    const names = mentioned.map((line) => line.name.toLowerCase());
    const plural = names.length > 1 || /s$/.test(names[0]);
    return `${withCapitalFirst(namesWords(names))} ${plural ? 'aren’t' : 'isn’t'} on your list. It has ${itemsWord(cartLines().length)}, ${money(cartTotal())}.`;
  }
  if (!named.length) return null;
  named.forEach((line) => takeOff(line));
  openDelivery('shop');
  return `I took ${namesWords(named.map((line) => line.name.toLowerCase()))} off your list. Your list has ${itemsWord(cartLines().length)}, ${money(cartTotal())}.`;
}

function takeOff(line) {
  line.inCart = false;
  if (delivery.order && delivery.order.stage === 'approved') delivery.order = null;
  LAYER.tell({ t: `${line.name} ${/s$/.test(line.name) ? 'are' : 'is'} off your list`, l: '', i: foodArt(line.id, 40), c: '', b: [['Undo', `gx-ds-line-undo:${line.id}`, 1]] }, 10000);
}

function cancelAnswer() {
  const stage = orderStage();
  if (stage === 'placed') {
    openDelivery('order');
    X.guide = { target: 'ds-cancel', kind: 'point', title: 'Tap Cancel order' };
    return 'Tap Cancel order.';
  }
  if (stage === 'asking' && !delivery.order.wait.answer) {
    openDelivery('order');
    X.guide = { target: 'cosign-cancel', kind: 'point', title: 'Tap Stop asking Susan' };
    return 'Nothing is ordered. To stop asking Susan, tap Stop asking Susan.';
  }
  if (['unconfirmed', 'came', 'problem'].includes(stage)) return 'Your groceries were already delivered, so there’s nothing to cancel.';
  return 'You haven’t ordered any groceries, so there’s nothing to cancel.';
}

const ASKS_REFILL_FOR_ME = /^\W*(yes|yeah|yep|ok|okay|sure)?\W*(do it|go ahead|order it|refill it)( for me| please)?\W*$|\b(refill|order) (it|them|my pills)\b.*\bfor me\b/;

LAYER.canned((lower) => {
  const onRefill = S.view === 'delivery' && X.online && setup.delivery.pharmacy && (delivery.view === 'refill' || (delivery.view !== 'order' && !setup.delivery.groceries));
  if (onRefill && ['offer', 'failed'].includes(refill.stage) && ASKS_REFILL_FOR_ME.test(lower)) {
    X.guide = { target: 'ds-refill-ask', kind: 'point' };
    return 'Only you can order the refill. Choose Bring it to me or I’ll pick it up, then tap Refill.';
  }
  if (lastGraceSaid().endsWith(ASKS_OPEN) && setup.delivery.groceries) {
    if (SAYS_YES.test(lower)) return openList();
    if (SAYS_NO.test(lower)) return 'All right.';
  }
  if (setup.delivery.groceries && /^\W*open my (grocery )?list\W*$/.test(lower)) return openList();
  if (S.view === 'delivery' && delivery.view === 'shop' && setup.delivery.groceries) {
    if (/^\W*add something\W*$/.test(lower)) return addToList('add');
    if (/^\W*check out\W*$/.test(lower)) return onlyYouPlace();
    const takenOff = takeOffList(lower);
    if (takenOff) return takenOff;
    if (/\b(i'?m ready|i’m ready|ready|that'?s all|that’s all|that'?s it|that’s it)\b/.test(lower) && !(overLimit() && orderStage() !== 'approved')) {
      X.guide = { target: 'ds-checkout', kind: 'point' };
      return `Tap ${CHECK_OUT}. Only you can place the order.`;
    }
  }
  if (/\b(ride|rides|car|taxi|cab|lift|drive me)\b/.test(lower) || /\bremind(er)?\b/.test(lower)) return null;
  if (setup.delivery.groceries && !ASKS_WHEN.test(lower) && !TAKE_OFF.test(lower) && ADDS_TO_LIST.test(lower) && namedGroceries(lower).length && [null, 'approved', 'placed', 'cancelled', 'came'].includes(orderStage())) {
    return orderStage() === 'placed' ? addAfterPlaced(lower) : addToList(lower);
  }
  if (/\bcancel\b/.test(lower) && /\b(grocer|order|shopping|milk|eggs|delivery)/.test(lower)) return cancelAnswer();
  if (setup.delivery.groceries && [null, 'approved', 'checkout'].includes(orderStage()) && (ASKS_PLACE.test(lower) || (SAYS_YES.test(lower) && S.view === 'delivery' && delivery.view === 'shop' && cartLines().length))) return onlyYouPlace();
  if (/\b(grocer|restock|shopping|milk|eggs|we.?re out of)/.test(lower)) {
    if (!setup.delivery.groceries) return LAYER.notSetUpSaid('groceries');
    const stage = orderStage();
    const added = stage === 'placed' && !ASKS_WHEN.test(lower) && /\b(add|more|also|another|need|buy|get|order)\b/.test(lower) ? addAfterPlaced(lower) : null;
    if (added) return added;
    if (stage && !['cancelled', 'came'].includes(stage)) {
      openDelivery('order');
      return orderAnswer(delivery.order);
    }
    if (ASKS_WHEN.test(lower)) return LAYER.withChips(cartLines().length ? `You haven’t ordered groceries yet. Your list has ${listWords()}. Shall I open it?` : 'You haven’t ordered groceries yet, and your list is empty. Shall I open it?', ['Open my list']);
    const takenOff = takeOffList(lower);
    if (takenOff) return takenOff;
    if (/\b(add|put|need|get|buy)\b/.test(lower)) {
      const added = addToList(lower);
      if (added) return added;
    }
    openDelivery('shop');
    if (!cartLines().length) return `Your list is empty. Tap what you need, then ${CHECK_OUT}.`;
    const needsOk = overLimit();
    X.guide = { target: needsOk ? 'ds-ask-susan' : 'ds-checkout', kind: 'point' };
    return `Here’s your list: ${listWords()}, ${money(cartTotal())}. ${needsOk ? 'Tap Ask Susan to OK it.' : `Tap ${CHECK_OUT}.`}`;
  }
  if (/\b(refill|pharmacy|pills? (are|is) running)/.test(lower)) {
    if (!setup.delivery.pharmacy) return LAYER.notSetUpSaid('pharmacy');
    const medicine = refillMedicine();
    openDelivery('refill');
    if (!['offer', 'failed'].includes(refill.stage)) return `${medicine.name}: ${refillLine()}.`;
    X.guide = { target: 'ds-refill-ask', kind: 'point' };
    return `${medicine.name} has ${medicine.daysLeft === 1 ? '1 day' : `${medicine.daysLeft} days`} left. Choose delivery or pickup, then tap Refill.`;
  }
  if (/\b(meals?|dinner delivered|take-?out)\b/.test(lower) && !setup.delivery.meals) return LAYER.notSetUpSaid('meals');
  return null;
});

LAYER.scenario('Groceries arrive', () => {
  setup.delivery.groceries = true;
  const order = snapshotOrder('unconfirmed');
  const now = minutesNow();
  order.window = { day: D0, start: Math.max(0, now - 150), end: Math.max(60, now - 30) };
  order.placedDay = addD(D0, -1);
  takeOrderedOffList(order);
  delivery.order = order;
  delivery.restockDue = false;
  delivery.asking = true;
});

LAYER.provide('concierge', { money, tLab, whenWords, whenTitle, susan, graceLine, pendingLine, cosignPanel, decision, startCosign, notSetUpView, setup, isQuietHours, herName, minutesNow, icon, spendLimitCents, dayOffset });
LAYER.provide('needs:delivery', deliveryNeeds);
LAYER.provide('delivery', { isSetUp: deliverySetUp, status: () => deliveryGlance().status, open: () => openDelivery(defaultDeliveryView()) });
LAYER.provide('refills', {
  state: (medId) => setup.delivery.pharmacy && refill.stage !== 'offer' && medId === refill.medId ? refillLine() : null,
  busy: (medId) => setup.delivery.pharmacy && !['offer', 'failed'].includes(refill.stage) && medId === refill.medId,
  open: (medId, from) => {
    if (refill.stage === 'offer' && medId) refill.medId = medId;
    refill.from = from || null;
    openDelivery('refill');
  },
});
function refillNow() {
  if (!setup.delivery.pharmacy || !['asked', 'arriving', 'ready'].includes(refill.stage)) return [];
  const detail = { asked: `Sent to ${PHARMACY.name}`, arriving: `${PHARMACY.name} says it arrives ${arrivalDay()}`, ready: `${PHARMACY.name} says it’s ready to pick up` }[refill.stage];
  return [{ icon: 'pill', title: `${refillMedicine().name} refill`, detail }];
}

LAYER.provide('now:delivery', () => [...groceriesNow(), ...refillNow()]);

function groceriesNow() {
  const order = delivery.order;
  if (!order) return [];
  if (order.stage === 'approved') return [{ icon: 'basket', title: 'Groceries', detail: `You said yes · ${herName()} hasn’t ordered yet` }];
  if (order.stage === 'checkout') return [{ icon: 'basket', title: 'Groceries', detail: checkoutOnScreen() && !order.wentOut ? `${herName()} is on the checkout page` : `Not ordered yet · ${STORE.name}` }];
  if (order.stage === 'placed') return [{ icon: 'basket', title: 'Groceries', detail: `Ordered · arriving ${windowSpoken(order.window)} · ${STORE.name}`, ref: `Order ${STORE.orderNumber}` }];
  const items = order.lines.map((line) => line.name);
  if (order.stage === 'unconfirmed') return [{ icon: 'basket', title: 'Groceries', detail: `${STORE.name} says it was delivered · ${herName()} hasn’t checked yet`, ref: `Order ${STORE.orderNumber}`, basket: { title: `${STORE.name} · ${itemsWord(items.length)} · ${money(order.total)}`, detail: withCapitalFirst(items.map((name) => name.toLowerCase()).join(', ')) }, callHer: true }];
  if (order.stage === 'came') return [{ icon: 'basket', title: 'Groceries', detail: `${herName()} says they came · ${tLab(order.cameAt)}`, ref: `Order ${STORE.orderNumber}` }];
  if (order.stage === 'problem' && !order.reported) return [{ icon: 'basket', title: 'Groceries', detail: `${herName()} is checking what came`, ref: `Order ${STORE.orderNumber}`, callHer: true }];
  if (order.stage === 'cancelled') return [{ icon: 'basket', title: 'Groceries', detail: `${herName()} cancelled it · ${STORE.name} says nothing will come`, ref: `Order ${STORE.orderNumber}` }];
  return [];
}
