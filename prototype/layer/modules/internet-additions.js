const { S, X, $, esc, axi } = G;
const NEWTAB_SCREEN = 'Browser page: An empty new tab. No website is open. Targets you can point at: none.';
const RECENT_LIMIT = 6;
const SAMPLE_NOTE = 'Sample page · not a real website';
const CHASE = { id: 'chase', host: 'chase.com', name: 'Chase', letter: 'C', color: 'var(--gx-site-brand)' };
const AMOUNTS = { statement: '$84.20', minimum: '$35.00' };

const sitePages = new Map([[CHASE.id, CHASE]]);
const recentSites = [CHASE.id];
const browserState = { active: null, scroll: 0 };
const coSign = { askFirst: false, state: 'none', amount: AMOUNTS.statement, told: false, seenAnswer: false, lastPage: null };
const paidLog = { told: false };
const unsent = { payment: false };
const patchedTurns = new WeakSet();
const READBACK_CHIPS = ['Yes, that’s right', 'No, something’s wrong'];
const BILL_ORIGINS = { Email: 'the Chase email', Documents: 'the Chase statement' };
const billOrigin = { view: null, source: null };

const internetStyle = document.createElement('style');
internetStyle.id = 'gx-internet';
internetStyle.textContent = `
.gx-recent{display:flex;flex-wrap:wrap;justify-content:center;gap:20px;max-width:720px;margin:40px auto 0}
.gx-tile{width:176px;white-space:nowrap;height:150px;border:0;border-radius:var(--gx-r-row);background:var(--gx-card);box-shadow:0 0 0 1px var(--gx-border),0 4px 14px color-mix(in srgb,var(--gx-primary) 10%,transparent);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;font:700 20px/24px Figtree,Arial,sans-serif;color:var(--gx-foreground);cursor:pointer}
.gx-fav{width:64px;height:64px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:700 30px/1 Arial,sans-serif;color:var(--gx-primary-foreground)}
.gx-ext-page{position:relative;min-height:100%;padding-bottom:48px;box-sizing:border-box;font-family:Arial,sans-serif;color:var(--gx-site-ink)}
.gx-ext-body{padding:20px 40px 0;max-width:1040px}
.gx-ext-body h2{margin:0;font-size:26px;line-height:32px}
.gx-ext-step{margin-top:6px;font-size:17px;color:var(--gx-site-muted)}
.gx-ext-foot{margin:36px 40px 0;padding-top:16px;border-top:1px solid var(--gx-site-line);display:flex;flex-wrap:wrap;gap:12px 28px;font-size:17px;color:var(--gx-site-muted)}
.gx-chase-status{color:var(--gx-ok)!important;font-weight:700}
.gx-ext-link{border:0;background:none;padding:0;font:inherit;color:var(--gx-link);text-decoration:underline;cursor:pointer;min-height:44px}
`;
document.head.append(internetStyle);

const pageOf = (id) => sitePages.get(id) || null;
const activePage = () => {
  const page = pageOf(browserState.active);
  return page && page.render ? page : null;
};
const amountNow = () => AMOUNTS[S.site.amount] || AMOUNTS.statement;

function remember(id) {
  const at = recentSites.indexOf(id);
  if (at >= 0) recentSites.splice(at, 1);
  recentSites.unshift(id);
  recentSites.length = Math.min(recentSites.length, RECENT_LIMIT);
}

function graceReply(said, text, options) {
  const settings = options || {};
  if (!S.open) {
    if (!settings.open) return;
    G.openGrace();
  }
  if (S.view === 'browser') G.setExpanded(false, true);
  S.history.push({ role: 'user', content: said });
  S.history.push({ role: 'assistant', content: JSON.stringify({ working: null, action: 'none', fill: null, say: text, guide: null, chips: settings.chips || [] }) });
  S.log.push({ user: settings.asked ? said : null, note: settings.note || null, text });
  S.liveIdx = S.log.length - 1;
  G.say(text, true, settings.chips || null);
}

function showBrowserTab() {
  S.view = 'browser';
  S.browserClosed = false;
  S.page = 'newtab';
  S.hist = ['newtab'];
  S.hi = 0;
  S.guide = null;
  S.addrTyping = null;
  X.pop = null;
}

function closeOtherSites() {
  const other = LAYER.need('site');
  if (other && other.showing()) other.close();
}

function openPage(id, spec) {
  closeOtherSites();
  if (spec) sitePages.set(id, { id, ...spec });
  const page = pageOf(id);
  if (!page) return;
  remember(id);
  if (!page.render) {
    openChase();
    return;
  }
  showBrowserTab();
  browserState.active = id;
  browserState.scroll = 0;
  $('pg').scrollTop = 0;
  G.render();
  if (page.opened) page.opened();
}

function closePage(where) {
  const page = activePage();
  browserState.active = null;
  S.guide = null;
  if (page && page.closed) page.closed();
  if (where === 'home') {
    S.view = 'home';
    S.browserClosed = true;
  } else if (where === 'opener' && page && page.opener) {
    S.view = page.opener;
    X._key = null;
  }
  G.render();
}

function showChase() {
  closeOtherSites();
  S.view = 'browser';
  S.browserClosed = false;
  browserState.active = null;
  S.page = 'signin';
  S.hist = ['newtab', 'signin'];
  S.hi = 1;
  S.site.err = '';
  S.guide = null;
  $('pg').scrollTop = 0;
  remember(CHASE.id);
  G.render();
}

function openChase() {
  showChase();
  G.siteEvent('Margaret opened chase.com from her recent websites; Chase’s sign-in page is showing.', 'You opened chase.com.');
}

function tileHtml(id) {
  const site = pageOf(id);
  return `<button class="gx-tile" data-ax="gx-site:${esc(id)}" data-story='spec/app/browser.md, "Story: Enter a website and understand loading or failure"' data-quint="navigate" aria-label="${esc(`${site.name}, ${site.host}`)}"><span class="gx-fav" style="background:${site.color}">${esc(site.letter)}</span>${esc(site.name)}</button>`;
}

function paintRecent(pg) {
  const newTab = pg.querySelector('.newtab');
  if (!newTab || newTab.querySelector('.gx-recent')) return;
  const shown = recentSites.filter((id) => pageOf(id)).slice(0, RECENT_LIMIT);
  if (!shown.length) return;
  newTab.insertAdjacentHTML('beforeend', `<div class="gx-recent" role="group" aria-label="Recent websites">${shown.map(tileHtml).join('')}</div>`);
}

function paintChrome(page) {
  $('tabT').textContent = page.tab();
  const favicon = $('tabFav');
  favicon.textContent = page.letter;
  favicon.style.background = page.color;
  const address = $('addrT');
  address.textContent = page.address();
  address.className = '';
  const back = document.querySelector('#bwin [data-b="back"]');
  if (back) back.setAttribute('aria-disabled', 'false');
}

function paintBrowser() {
  paintChaseAccount();
  const pg = $('pg');
  const other = LAYER.need('site');
  if (browserState.active && (S.page !== 'newtab' || S.browserClosed || (other && other.showing()))) browserState.active = null;
  if (other && other.showing()) {
    document.querySelector('#bwin .gx-bz-ctx')?.remove();
    return;
  }
  const page = activePage();
  $('bwin').classList.toggle('gx-ext', !!page);
  if (!X.online) {
    document.querySelector('#bwin .gx-bz-ctx')?.remove();
    return;
  }
  if (!page) {
    if (S.page === 'newtab') paintRecent(pg);
    const shortcuts = LAYER.need('shortcuts');
    if (shortcuts && shortcuts.paintToolbar) shortcuts.paintToolbar();
    return;
  }
  const html = `<div class="gx-ext-page" data-gx-site="${esc(page.id)}"><div class="sbar">${esc(page.brand)}<span>${SAMPLE_NOTE}</span></div>${page.render()}</div>`;
  const sameDom = pg.querySelector('[data-gx-site]') && pg.__gxSite === html;
  if (!sameDom) {
    pg.innerHTML = html;
    pg.__gxSite = html;
    pg.scrollTop = browserState.scroll;
  }
  paintChrome(page);
  const guide = page.guide();
  S.guide = guide ? { detail: '', scrollUntil: Date.now() + 20000, ...guide } : null;
  const shortcuts = LAYER.need('shortcuts');
  if (shortcuts && shortcuts.paintToolbar) shortcuts.paintToolbar();
}

function screenNote() {
  const page = activePage();
  if (page) return `Browser page: ${page.describe()} Targets you can point at: none; the layer points for you on this site.`;
  return null;
}

function patchLastTurn() {
  const last = S.history[S.history.length - 1];
  if (!last || last.role !== 'user' || patchedTurns.has(last)) return;
  const note = screenNote();
  if (note && last.content.includes(NEWTAB_SCREEN)) last.content = last.content.replace(NEWTAB_SCREEN, note);
  last.content = last.content.replace(/due Thursday Nov 12 2026/g, () => `due ${chaseDue()}`);
  if (coSign.state === 'asked' && S.view === 'browser' && S.page === 'review') last.content += ' Susan’s OK is needed for this bill and she has not answered yet: do not point at Submit payment. Say you are waiting for Susan.';
  patchedTurns.add(last);
}

function raiseCoSign() {
  coSign.state = 'asked';
  coSign.amount = amountNow();
  coSign.told = false;
  coSign.seenAnswer = false;
  S.guide = { target: 'summary', kind: 'point', title: '', detail: '', scrollUntil: Date.now() + 20000 };
  if (S.open && !(S.task && S.started)) tellCoSign('[Event] Margaret reached Chase’s review page; Susan’s OK is needed first.');
}

function tellCoSign(said) {
  graceReply(said, coSign.told ? 'Susan hasn’t answered yet. I’ll tell you when she does.' : 'This one needs Susan’s OK first. I’ve asked her.', { note: 'Waiting for Susan' });
  coSign.told = true;
  S.guide = { target: 'summary', kind: 'point', title: '', detail: '', scrollUntil: Date.now() + 20000 };
}

function trackPayment() {
  const arrived = S.page !== coSign.lastPage;
  coSign.lastPage = S.page;
  if (arrived && S.page === 'review' && coSign.askFirst && coSign.state !== 'asked' && coSign.state !== 'approved') raiseCoSign();
  if (S.page !== 'done') return;
  if (arrived && S.paid) tellCompanionPaid();
  if (coSign.state === 'asked') coSign.state = 'paidWithoutOk';
  if (coSign.state === 'approved') coSign.state = 'paid';
}

function tellCompanionPaid() {
  const companion = LAYER.need('companion');
  if (paidLog.told || !companion) return;
  paidLog.told = true;
  companion.log('check', `${companion.callsHer()} scheduled a Chase payment · ${amountNow()} · Confirmation 4F7K-22Q`);
}

function onReviewPage() {
  return S.view === 'browser' && S.page === 'review';
}

function interceptAsk(text, isEvent) {
  const page = activePage();
  if (page && page.answer && !isEvent && S.view === 'browser' && page.answer(String(text))) return true;
  if (coSign.state !== 'asked' || !onReviewPage() || !isEvent) return false;
  tellCoSign(text);
  return true;
}

function answerCoSign(approved) {
  if (coSign.state !== 'asked') return;
  coSign.state = approved ? 'approved' : 'declined';
  coSign.seenAnswer = onReviewPage();
  if (!coSign.seenAnswer) return;
  if (approved) {
    graceReply('[Event] Susan said yes to the Chase bill in her Companion.', 'Susan said yes. Tap Submit payment. This sends the payment.', { open: true });
    S.guide = { target: 'submit', kind: 'instruction', title: 'Tap Submit payment', detail: '', scrollUntil: Date.now() + 20000 };
  } else {
    graceReply('[Event] Susan said not now to the Chase bill in her Companion.', 'Susan said not now, so nothing was paid. You can video call Susan to talk it over.', { open: true });
    S.guide = null;
  }
}

LAYER.notice('chase-cosign-wait', {
  order: 30,
  when: () => (coSign.state === 'asked' && !coSign.told && onReviewPage() ? { i: axi('users', 30, 2.2), c: '', t: 'Waiting for Susan’s OK', l: 'Susan answers on her phone. Nothing is paid yet.', b: [] } : null),
});

LAYER.notice('chase-cosign', {
  order: 40,
  when: () => {
    if (coSign.seenAnswer || onReviewPage() || !['approved', 'declined'].includes(coSign.state)) return null;
    return coSign.state === 'approved'
      ? { i: axi('check', 30, 2.2), c: 'ok', t: 'Susan said yes to the Chase bill', l: 'You can pay it on Chase’s website.', b: [] }
      : { i: axi('users', 30, 2.2), c: '', t: 'Susan said not now to the Chase bill', l: 'Nothing was paid.', b: [] };
  },
});

LAYER.act('site', (id) => {
  if (id === CHASE.id) openChase();
  else openPage(id);
  return false;
});

LAYER.act('tel', (number) => {
  G.notice({ i: axi('phone', 30, 2.2), c: '', t: 'This tablet can’t make phone calls.', l: `The number is ${number}.`, b: [], x: 'ntcx' }, 0);
});

LAYER.act('mailto', (address) => {
  G.notice({ i: axi('mail', 30, 2.2), c: '', t: `Write to ${address}?`, l: '', b: [['Write email', `gx-mail-write:${address}`, 1]], x: 'ntcx' }, 0);
});

LAYER.act('mail-write', (address) => {
  X.ntc = null;
  X.mail.read = null;
  X.mail.compose = { to: address, cc: [], bcc: [], subj: '', body: '', att: [] };
  X._key = null;
  S.view = 'email';
});

LAYER.takeover('#bwin.gx-ext [data-b="back"]', () => {
  const page = activePage();
  if (page && page.back && page.back()) {
    G.render();
    return;
  }
  closePage('opener');
});
LAYER.takeover('#bwin.gx-ext [data-b="fwd"]', () => {});
LAYER.takeover('#bwin.gx-ext [data-b="closetab"]', () => closePage('tab'));
LAYER.takeover('#bwin.gx-ext [data-b="closebrowser"]', () => closePage('home'));

document.addEventListener('click', (event) => {
  const button = event.target.closest && event.target.closest('[data-ax^="gx-pay-bill:"]');
  if (!button) return;
  const source = button.dataset.ax.split(':')[1];
  billOrigin.view = BILL_ORIGINS[source] ? S.view : null;
  billOrigin.source = BILL_ORIGINS[source] ? source : null;
}, true);

const inBillFlow = () => !!billOrigin.view && S.view === 'browser' && !S.browserClosed && S.page !== 'newtab' && !browserState.active;
const onFirstBillPage = () => inBillFlow() && S.page === 'signin' && S.hi <= 1;
const backLeavesChase = () => inBillFlow() && (onFirstBillPage() || !!S.paid);
const leaveWords = () => (inBillFlow() ? `Tap ${billOrigin.source}, at the top, to go back.` : '');

function backToBillOrigin(how) {
  const { view, source } = billOrigin;
  billOrigin.view = null;
  if (S.kb === 'site') G.closeKb();
  Object.assign(S, { page: 'newtab', hist: ['newtab'], hi: 0, guide: null, cursor: null, browserClosed: true, task: false, view });
  if (!S.paid) S.site = { username: 'margaret.h', password: '', amount: null, date: '', err: '' };
  X._key = null;
  graceReply(`[Event] Margaret ${how} and is back at ${BILL_ORIGINS[source]}. ${S.paid ? 'Her Chase payment is scheduled.' : 'Nothing was paid.'}`, `You’re back at ${BILL_ORIGINS[source]}.${S.paid ? ' Your payment is scheduled.' : ''}`);
  G.render();
}

const scheduledWords = () => LAYER.need('chaseBill').scheduled();
const paidOnChase = () => !!S.paid && onChase() && ['pay', 'review', 'done'].includes(S.page);

function leavePaidPayment() {
  const account = S.hist.indexOf('account');
  const hist = account >= 0 ? S.hist.slice(0, account + 1) : ['newtab', 'account'];
  Object.assign(S, { page: 'account', hist, hi: hist.length - 1, guide: null });
  if (S.kb === 'site') G.closeKb();
  G.render();
  graceReply('[What Margaret just did on the page] Margaret tapped Back after Chase showed Payment scheduled. Chase’s card page shows the payment as scheduled.', chaseStep()[1]);
}

function refusePaidAgain() {
  S.guide = null;
  graceReply('[What Margaret just did on the page] Margaret tapped Submit payment again after Chase showed Payment scheduled.', `${scheduledWords()} ${leaveWords() || 'Tap Back.'}`, { open: true });
}

function paintBillBack() {
  const back = document.querySelector('#bwin [data-b="back"]');
  const words = back && [...back.childNodes].reverse().find((node) => node.nodeType === Node.TEXT_NODE);
  const page = activePage();
  const label = backLeavesChase() ? billOrigin.source : page && page.opener && !page.back ? page.opener.charAt(0).toUpperCase() + page.opener.slice(1) : 'Back';
  if (words && words.textContent !== label) words.textContent = label;
  $('bwin').classList.toggle('gx-bill-first', backLeavesChase());
  $('bwin').classList.toggle('gx-bill-flow', inBillFlow());
  $('bwin').classList.toggle('gx-chase-paid', paidOnChase());
  $('bwin').classList.toggle('gx-chase-offline', !X.online && !S.paid && onReviewPage());
  if (billOrigin.view && S.view !== 'browser') billOrigin.view = null;
}

LAYER.takeover('#bwin.gx-bill-first [data-b="back"]', () => backToBillOrigin(S.paid ? `tapped ${billOrigin.source}` : 'tapped Back'));
LAYER.takeover('#bwin.gx-chase-paid [data-b="back"]', leavePaidPayment);
LAYER.takeover('#bwin.gx-chase-paid #pg [data-t="submit"]', refusePaidAgain);
LAYER.takeover('#bwin.gx-chase-offline #pg [data-t="submit"]', submitOffline);

function submitOffline() {
  unsent.payment = true;
  S._offPage = true;
  S.guide = null;
  if (S.kb === 'site') G.closeKb();
  G.render();
}

function tellUnsent() {
  if (!unsent.payment || !X.online || !onReviewPage()) return;
  unsent.payment = false;
  S.guide = { target: 'submit', kind: 'instruction', title: 'Tap Submit payment', detail: '', scrollUntil: Date.now() + 20000 };
  queueMicrotask(() => graceReply('[What Margaret just did on the page] Margaret tapped Submit payment while the tablet had no internet, so Chase never got it. The review page is showing again; nothing is paid.', 'The internet was off when you tapped Submit payment, so Chase didn’t get it. Nothing is paid. Tap Submit payment when you’re ready.', { open: true }));
}
LAYER.takeover('#bwin.gx-bill-flow [data-b="closebrowser"]', () => backToBillOrigin('closed the browser'));

LAYER.hook('siteEvent', (original) => (forGrace, line, interrupting = true) => {
  if (!S.task || !onChase()) {
    original(forGrace, line, interrupting);
    return;
  }
  const step = chaseStep();
  const waitingForSusan = coSign.state === 'asked' && onReviewPage();
  const readBackNow = step && step[0] === 'summary' && !waitingForSusan;
  if (!step || waitingForSusan || (!S.open && !readBackNow) || (S.open && !S.started)) {
    original(forGrace, '', false);
    return;
  }
  S.offer = null;
  S.pendingEvents = [];
  const [target, text, chips] = step;
  guideChase(target, text);
  if (S.g && S.g.text === text && ['speaking', 'paused'].includes(S.g.state)) return;
  graceReply(`${SITE_EVENT_TAG} ${forGrace}`, text, { open: readBackNow, chips });
});
LAYER.hook('ask', (original) => (text, isEvent) => (interceptAsk(text, isEvent) ? Promise.resolve() : original(text, isEvent)));
LAYER.hook('axRender', (original) => () => {
  original();
  patchLastTurn();
  trackPayment();
  paintBillBack();
  tellUnsent();
  paintBrowser();
  const shortcuts = LAYER.need('shortcuts');
  if (shortcuts && shortcuts.paintToolbar) shortcuts.paintToolbar();
});

LAYER.apply('say', (value, out) => {
  if (coSign.state === 'asked' && onReviewPage()) {
    out.guide = { target: 'summary', kind: 'point', title: '', detail: '' };
    out.chips = [];
  }
  if (S.paid && onChase() && out.guide && PAY_AGAIN_TARGETS.includes(out.guide.target)) out.guide = null;
  return [];
});

LAYER.protect(() => S.view === 'browser' && (['pay', 'review'].includes(S.page) || (S.kb === 'site' && S.kbField === 'password') || !!(activePage() && activePage().isProtected)));

LAYER.rule('browser', 'You never tap a website’s final button (Submit payment, Place order, Book appointment, Submit application). Read the site’s own summary back as what will happen if she taps the final button, ask “Does this look right?”, and only after her yes point at that button with kind "instruction".');
LAYER.rule('browser', 'If she says something is wrong on Chase’s review page, say “Nothing has been paid.” and tell her to tap Edit, next to Submit payment.');
LAYER.rule('browser', 'When [Screen now] says Susan’s OK is needed, never point at Submit payment: say you are waiting for Susan.');
LAYER.rule('browser', 'If the payment is already scheduled and she asks to pay again, say “A payment of $84.20 is scheduled for today, confirmation 4F7K-22Q. You don’t need to pay again.” Never call a scheduled payment paid.');
LAYER.rule('browser', 'This tablet can’t make phone calls. When a website shows a phone number, say the number so she can call from her phone.');

const SITE_EVENT_TAG = '[What Margaret just did on the page]';
const SITE_EVENT = SITE_EVENT_TAG.toLowerCase();
const todayTyped = () => `${String(G.D0.getMonth() + 1).padStart(2, '0')}/${String(G.D0.getDate()).padStart(2, '0')}/${G.D0.getFullYear()}`;
const chaseDue = () => {
  const due = new Date(`${LAYER.need('chaseBill').bill.due}, ${G.D0.getFullYear()}`);
  if (due < G.D0) due.setFullYear(due.getFullYear() + 1);
  return due.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

function chaseStep() {
  const site = S.site;
  if (S.paid && ['signin', 'account', 'pay', 'review'].includes(S.page)) return [null, `${scheduledWords()} ${leaveWords() || (S.page === 'review' ? 'Tap Back.' : '')}`.trim()];
  switch (S.page) {
    case 'signin': return site.password ? ['signin', 'Tap Sign in.'] : savedChaseNext() ? ['ws-pwsaved', 'Tap Saved Chase login to see your password.'] : ['password', 'Tap the password box, then type your password.'];
    case 'account': return ['paycard', 'You’re signed in. Tap Pay card.'];
    case 'pay':
      if (!site.amount) return ['amount', `Tap Statement balance, ${AMOUNTS.statement}.`];
      if (!site.date) return ['date', 'Now tap Payment date, then tap Fill today’s date.'];
      return ['continue', 'Tap Continue. You’ll see it before anything is paid.'];
    case 'review':
      return ['summary', `If you tap Submit payment, Chase will pay ${amountNow()} from your checking account ending in 4821 ${spokenDate(site.date)}, with no fee. Does this look right?`, READBACK_CHIPS];
    case 'done': return [null, `Chase says your payment is scheduled. Confirmation 4F7K-22Q. You’re all done. ${leaveWords()}`.trim()];
    default: return null;
  }
}

const PAY_AGAIN_TARGETS = ['password', 'signin', 'paycard', 'amount', 'date', 'continue', 'submit'];
const savedChaseNext = () => !!(LAYER.need('passwords') && LAYER.need('passwords').chaseLoginNext());

function spokenDate(typed) {
  const [month, day, year] = String(typed || '').split('/').map(Number);
  if (!year) return `on ${typed}`;
  const date = new Date(year, month - 1, day);
  return `${G.sameD(date, G.D0) ? 'today, ' : 'on '}${G.dLong(date)}`;
}

function guideChase(target, text) {
  if (!target) {
    S.guide = null;
    return;
  }
  const tap = /^(?:.*?\.\s)?(?:Now )?tap ([^,.]+)/i.exec(text);
  S.guide = { target, kind: tap ? 'instruction' : 'point', title: tap ? `Tap ${tap[1]}` : '', detail: '', scrollUntil: Date.now() + 20000 };
}

const onChase = () => S.view === 'browser' && !S.browserClosed && !activePage() && S.page !== 'newtab';
const pointAtPassword = () => {
  S.guide = savedChaseNext() ? { target: 'ws-pwsaved', kind: 'instruction', title: 'Tap Saved Chase login', detail: '', scrollUntil: Date.now() + 20000 } : { target: 'password', kind: 'instruction', title: 'Tap the password box', detail: '', scrollUntil: Date.now() + 20000 };
};
const signInWords = () => (savedChaseNext() ? 'Tap Saved Chase login to see your password.' : 'Tap the password box to sign in.');
const billOwed = () => {
  const bill = LAYER.need('chaseBill');
  return bill && !S.paid && bill.bill.submittedAt === null ? bill.bill : null;
};

LAYER.canned((lower) => {
  const owed = billOwed();
  if (/^\s*help me pay this bill\W*$/.test(lower) && owed && onChase() && S.page === 'signin') {
    S.task = true;
    S.history.push({ role: 'user', content: `[Event] Margaret asked for help paying her Chase bill (${owed.amount}, due ${owed.due}) on Chase’s sign-in page.` });
    pointAtPassword();
    return chaseStep()[1];
  }
  if (!/\b(open|go to|show me|take me to)\b.*\bchase(\.com)?\b/.test(lower) || /\b(email|statement|paper|bill)\b/.test(lower)) return null;
  if (!X.online) return 'Chase needs the internet.';
  showChase();
  pointAtPassword();
  if (!owed) return `Here’s Chase. ${signInWords()}`;
  const text = `Here’s Chase. ${signInWords()} Want help paying the ${owed.amount} bill?`;
  queueMicrotask(() => {
    if (S.g && S.g.text === text) S.g.chips = ['Help me pay this bill'];
  });
  return text;
});

LAYER.canned((lower) => {
  if (!lower.startsWith(SITE_EVENT) || !onChase() || (coSign.state === 'asked' && onReviewPage())) return null;
  const step = chaseStep();
  if (!step) return null;
  const [target, text, chips] = step;
  guideChase(target, text);
  if (chips) queueMicrotask(() => {
    if (S.g && S.g.text === text) S.g.chips = chips;
  });
  return text;
}, { events: true });

LAYER.canned((lower) => {
  if (!onChase() || S.page !== 'review' || coSign.state === 'asked') return null;
  if (S.paid) {
    S.guide = null;
    return /\b(yes|yeah|yep|pay|submit|looks right|that.?s right)\b/.test(lower) ? chaseStep()[1] : null;
  }
  if (/^\s*(yes|yeah|yep|it does|looks right|that.?s right)\b/.test(lower)) {
    S.guide = { target: 'submit', kind: 'instruction', title: 'Tap Submit payment', detail: '', scrollUntil: Date.now() + 20000 };
    return 'Tap Submit payment. This sends the payment.';
  }
  if (/^\s*(no|something.?s wrong|wrong|not right)\b/.test(lower)) {
    S.guide = { target: 'summary', kind: 'point', title: '', detail: '', scrollUntil: Date.now() + 20000 };
    return 'Nothing has been paid. Tap Edit, next to Submit payment.';
  }
  return null;
});

const dateFillOffered = () => onChase() && S.page === 'pay' && S.kb === 'site' && S.kbField === 'date';

LAYER.overlay('chase-date-fill', () => {
  if (!dateFillOffered()) return '';
  const keyboard = $('kb');
  return `<button class="a-btn prom" data-gx-date-fill style="position:absolute;right:32px;bottom:${(keyboard ? keyboard.offsetHeight : 320) + 16}px;z-index:1;height:64px">${axi('cal', 22, 2.2)}Fill today’s date</button>`;
});

addEventListener('pointerdown', (event) => {
  if (!event.target.closest || !event.target.closest('[data-gx-date-fill]') || !dateFillOffered()) return;
  event.preventDefault();
  event.stopPropagation();
  S.site.date = todayTyped();
  G.closeKb();
  S.guide = { target: 'continue', kind: 'instruction', title: 'Tap Continue', detail: '', scrollUntil: Date.now() + 20000 };
  graceReply(`[What Margaret just did on the page] Margaret tapped Fill today’s date. The Payment date box now says ${todayTyped()}.`, 'Today’s date is in. Tap Continue. You’ll see it before anything is paid.');
  G.render();
}, true);

const FILL_TIPS = {
  date: { offered: () => onChase() && S.page === 'pay' && !S.site.date, before: 'Tap Payment date', typing: 'Tap the Fill today’s date button' },
};

function paintFillTip() {
  const tip = S.guide && FILL_TIPS[S.guide.target];
  const words = $('ov').querySelector('.glab .t');
  if (!tip || !words || !tip.offered()) return;
  const text = S.kb === 'site' && S.kbField === S.guide.target ? tip.typing : tip.before;
  if (words.textContent !== text) words.textContent = text;
}

new MutationObserver(paintFillTip).observe($('ov'), { childList: true, subtree: true });

function paintChaseAccount() {
  if (S.view !== 'browser' || S.page !== 'account' || activePage()) return;
  const pg = $('pg');
  const due = [...pg.querySelectorAll('.srow')].find((row) => /Payment due date/.test(row.textContent));
  const value = due && due.querySelector('b:not(.gx-chase-due)');
  if (value && !due.querySelector('.gx-chase-due')) {
    value.hidden = true;
    value.insertAdjacentHTML('afterend', `<b class="gx-chase-due">${esc(chaseDue())}</b>`);
  }
  const result = LAYER.need('chaseBill').result();
  const status = [...pg.querySelectorAll('.scard > div')].find((line) => line.textContent === 'No payment scheduled');
  if (result && status) {
    status.textContent = result;
    status.className = 'gx-chase-status';
    status.setAttribute('role', 'status');
  }
  const payCard = pg.querySelector('[data-t="paycard"]');
  if (payCard) payCard.hidden = !!result;
}

const FILE_STORY = 'spec/app/websiteRequests.md, "Story: Choose a file to send to a website"';
const SAVE_STORY = 'spec/app/websiteRequests.md, "Story: Save a file a website offers"';
const VISIT_STORY = 'spec/app/workspace.md, "Story: Leave and return without hidden work"';
const storyOf = (story, quint) => ` data-story='${story}' data-quint="${quint}"`;
const VISIT_SUMMARY = 'Visit summary';
const SAVING_MS = 1400;
const SAVED_LINES = {
  documents: 'Saved in Documents.',
  downloads: 'Saved in this tablet’s Downloads, not in Documents.',
};
const clinic = { asking: null, sent: '', saved: null, saveAs: 'documents' };

const clinicLink = (kind, words, story) => `<p><button class="gx-ext-link" data-ax="gx-web-ask:${kind}"${storyOf(story, 'raise')}>${words}</button></p>`;
const openClinic = () => openPage('clinic', {
  host: 'clinic.example',
  name: 'Clinic',
  letter: 'C',
  color: 'var(--gx-info)',
  brand: 'Riverside Clinic',
  tab: () => 'Riverside Clinic',
  address: () => 'clinic.example',
  describe: () => 'Riverside Clinic’s page has her visit summary to save and a place to send a file.',
  guide: () => null,
  render: () => `<div class="gx-ext-body"><h2>Your visit</h2>${clinicLink('save', 'Download your visit summary', SAVE_STORY)}${clinicLink('file', 'Send the clinic a file', FILE_STORY)}${clinic.sent ? `<p class="gx-ext-step" role="status">Received: ${esc(clinic.sent)}</p>` : ''}</div>`,
  closed: () => {
    clinic.asking = null;
    clinic.sent = '';
  },
});

LAYER.states('Internet', () => [
  { label: 'A website offers a paper', run: () => { clinic.saveAs = 'documents'; openClinic(); clinic.asking = 'save'; } },
  { label: 'A website offers another kind of file', run: () => { clinic.saveAs = 'downloads'; openClinic(); clinic.asking = 'save'; } },
  { label: 'A website asks for a file', run: () => { openClinic(); clinic.asking = 'file'; } },
]);

LAYER.dialog('website-ask', () => {
  const page = activePage();
  if (!clinic.asking || !page || page.id !== 'clinic' || S.view !== 'browser') return '';
  if (clinic.asking === 'save') return `<h2 class="a-h">Save ${VISIT_SUMMARY}?</h2><div class="a-btns"><button class="a-btn prom" data-ax="gx-web-save"${storyOf(SAVE_STORY, 'answer')}>Save</button><button class="a-btn" data-ax="gx-web-cancel"${storyOf(SAVE_STORY, 'answer')}>Don’t save</button></div>`;
  if (clinic.asking === 'file') return `<h2 class="a-h">clinic.example wants a photo or document</h2><p class="a-s">You choose from your photos and papers, or other files. Only the one you choose goes to the website.</p><div class="a-btns"><button class="a-btn prom" data-ax="gx-web-choose"${storyOf(FILE_STORY, 'answer')}>Choose a file</button><button class="a-btn" data-ax="gx-web-cancel"${storyOf(FILE_STORY, 'answer')}>Cancel</button></div>`;
  const rows = X.files.docs.slice(0, 3).map((doc, index) => `<button class="a-row" data-ax="gx-web-pick:${index}" style="width:100%;margin-top:12px;border:0;text-align:left;font-family:inherit;cursor:pointer"><span class="a-b">${esc(doc.name)}</span></button>`).join('');
  return `<h2 class="a-h">Grace · Documents</h2><p class="a-s">This is the tablet’s own file picker.</p>${rows}<div class="a-btns"><button class="a-btn" data-ax="gx-web-cancel">Cancel</button></div>`;
});

LAYER.protect(() => clinic.asking === 'picker');

LAYER.act('web-ask', (kind) => {
  clinic.asking = kind;
});
LAYER.act('web-cancel', () => {
  if (clinic.asking === 'save') clinic.saved = { place: 'none' };
  clinic.asking = null;
});
LAYER.act('web-choose', () => {
  clinic.asking = 'picker';
});
LAYER.act('web-pick', (index) => {
  const doc = X.files.docs[Number(index)];
  clinic.asking = null;
  if (doc) clinic.sent = doc.name;
});
LAYER.act('web-save', () => {
  const place = clinic.saveAs;
  const saving = { place: 'saving' };
  clinic.asking = null;
  clinic.saved = saving;
  setTimeout(() => {
    if (place === 'documents') G.fSave('doc', { name: VISIT_SUMMARY, sub: 'From clinic.example · Saved today', pages: 1 });
    if (clinic.saved === saving) clinic.saved = { place };
    G.render();
  }, SAVING_MS);
});
LAYER.act('web-saved-close', () => {
  clinic.saved = null;
});
LAYER.act('web-saved-open', () => {
  clinic.saved = null;
  LAYER.open('documents');
});

LAYER.overlay('website-saved', () => {
  if (!clinic.saved || S.view !== 'browser' || S.browserClosed) return '';
  const { place } = clinic.saved;
  const saving = place === 'saving';
  const mark = saving ? LAYER.ui.spinner() : axi(SAVED_LINES[place] ? 'check' : 'alert', 28, 2.2);
  const line = saving ? 'Saving…' : SAVED_LINES[place] || 'Not saved';
  const open = place === 'documents' ? `<button class="a-btn" data-ax="gx-web-saved-open"${storyOf(VISIT_STORY, 'visit')}>Open</button>` : '';
  const close = saving ? '' : `<button class="a-btn" data-ax="gx-web-saved-close"${storyOf(SAVE_STORY, 'dismissDownload')}>Close</button>`;
  return `<div${storyOf(SAVE_STORY, 'finishDownload')} style="position:absolute;left:50%;top:24px;transform:translateX(-50%);width:640px;max-width:calc(100% - 32px);box-sizing:border-box;z-index:1;display:flex;align-items:center;gap:16px;padding:20px 24px;border-radius:var(--gx-r-row);background:var(--gx-card);color:var(--gx-foreground);box-shadow:0 0 0 1px var(--gx-border),0 8px 24px color-mix(in srgb,var(--gx-primary) 16%,transparent)">${mark}<span style="flex:1;min-width:0"><b class="a-b" style="display:block">${VISIT_SUMMARY}</b><span class="a-s" role="status">${line}</span></span>${open}${close}</div>`;
});

LAYER.provide('browserPages', { open: openPage, close: closePage, active: () => browserState.active, activePage, opener: () => (activePage() || {}).opener || null, reply: graceReply, register: (id, spec) => sitePages.set(id, { id, ...spec }) });
LAYER.provide('recentSites', {
  list: () => recentSites.map(pageOf).filter(Boolean).map(({ id, host, name }) => ({ id, host, name })),
  remove: (id) => {
    const at = recentSites.indexOf(id);
    if (at >= 0) recentSites.splice(at, 1);
  },
  clear: () => {
    recentSites.length = 0;
  },
});
LAYER.provide('chaseCoSign', {
  askFirst: () => coSign.askFirst,
  setAskFirst: (value) => {
    coSign.askFirst = !!value;
  },
  state: () => coSign.state,
  summary: () => `Chase bill · ${coSign.amount} · new payee`,
  paid: () => (paidLog.told ? { amount: amountNow(), reference: '4F7K-22Q' } : null),
  approve: () => answerCoSign(true),
  notNow: () => answerCoSign(false),
});

new MutationObserver(paintBrowser).observe($('pg'), { childList: true });
$('pg').addEventListener('scroll', () => {
  if (activePage() && $('pg').querySelector('[data-gx-site]')) browserState.scroll = $('pg').scrollTop;
}, { passive: true });
