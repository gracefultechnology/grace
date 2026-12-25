const { S, X, $, esc, axi, D0, addD, sameD, dLong, tLab, PHOTO } = G;

Object.assign(G.AXP, {
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  zoomIn: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35M11 8v6M8 11h6"/>',
  zoomOut: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35M8 11h6"/>',
});

const FAMILY = ['Susan', 'David'];
const PENDING_RECEIPT_MS = 2200;
const READ_SCAN_MS = 2000;
const SAVE_SCAN_MS = 1400;
const FONT = 'Figtree,Arial,sans-serif';
const shortDay = (date) => date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
const monthDay = (date) => dLong(date).split(', ')[1];
const bookClubDay = () => {
  const date = new Date(D0);
  if (date.getDate() > 10) date.setMonth(date.getMonth() + 1);
  date.setDate(10);
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
};
const appointmentDay = () => (X.cal.events.find((event) => event.id === 1) || { day: addD(D0, 1) }).day;

let askGrace = null;
LAYER.hook('ask', (original) => {
  askGrace = original;
  return original;
});

function graceBeside(text, chips) {
  if (!S.open) {
    S.open = true;
    S.started = true;
  }
  S.expanded = false;
  S.log.push({ user: null, note: null, text });
  S.liveIdx = S.log.length - 1;
  S.history.push({ role: 'assistant', content: JSON.stringify({ say: text, chips: chips || [] }) });
  G.say(text, true, chips || null);
}

const scriptedReplies = new Map();

function graceEvent(event, offlineReply, reply) {
  if (reply) scriptedReplies.set(`[event] ${event}`.toLowerCase(), reply);
  if (!S.open) {
    S.open = true;
    S.started = true;
  }
  S.expanded = false;
  if (!X.online || !askGrace) {
    graceBeside(offlineReply);
    return;
  }
  G.render();
  askGrace(`[Event] ${event}`, true);
}

const pendingIcon = () => LAYER.ui.spinner().replace('width="26" height="26"', 'width="30" height="30"');

function pendingNotice(text) {
  G.notice({ i: pendingIcon(), c: '', t: text, l: '', b: [], x: 'ntcx' }, 0);
}

function failNotice(text, line, retryKey) {
  G.notice({ i: axi('alert', 30, 2.2), c: 'err', t: text, l: line, b: retryKey ? [['Try again', retryKey, 1]] : [], x: 'ntcx' }, 10000);
}

function refuseNotice(text) {
  G.notice({ i: axi('alert', 30, 2.2), c: 'err', t: text, l: '', b: [], x: 'ntcx', quint: { ntcx: 'dismissRefusal' } }, 10000);
}

function undoNotice(text, undoKey) {
  G.notice({ i: axi('check', 30, 2.8), c: 'ok', t: text, l: '', b: [['Undo', undoKey, 1]], x: 'ntcx', quint: { [undoKey]: 'undoDelete', ntcx: 'forgetDeleted' } }, 10000);
}

function undoFailNotice(text, undoKey) {
  G.notice({ i: axi('alert', 30, 2.2), c: 'err', t: text, l: '', b: [['Undo', undoKey, 1]], x: 'ntcx', quint: { [undoKey]: 'undoDelete', ntcx: 'forgetDeleted' } }, 10000);
}

function endUndo(undoKey) {
  if (X.ntc && (X.ntc.b || []).some(([, key]) => key === undoKey)) X.ntc = null;
}

LAYER.hook('drawBanner', (original) => () => {
  original();
  for (const [key, quint] of Object.entries((X.ntc && X.ntc.quint) || {})) {
    const button = $('axBan').querySelector(`[data-ax="${key}"]`);
    if (!button) continue;
    button.dataset.story = 'spec/app/files.md, "Story: Save, share and remove the chosen file"';
    button.dataset.quint = quint;
  }
});

const share = { item: null, sending: null };

function openShare(item) {
  share.item = item;
}

function sendToFamily(name) {
  const item = share.item;
  share.item = null;
  if (!item) return;
  if (!X.online) {
    share.sending = { name, item };
    failNotice(`Couldn’t send to ${name}`, 'This needs the internet.', 'gx-share-retry');
    return;
  }
  share.sending = { name, item };
  pendingNotice(`${item.pending || 'Sending to'} ${name}…`);
  setTimeout(() => {
    if (!X.online) {
      failNotice(`Couldn’t send to ${name}`, 'This needs the internet.', 'gx-share-retry');
      return;
    }
    share.sending = null;
    if (item.received) item.received(name);
    const phone = LAYER.need('companion');
    if (phone && name === 'Susan') phone.log(item.icon || 'image', `${phone.callsHer()} sent you ${item.what}`);
    LAYER.tell({ t: `${item.done || 'Sent to'} ${name}` });
    G.axTell(`Margaret sent ${item.what} to ${name}; ${name}’s phone confirmed it arrived.`, `You sent ${item.what} to ${name}.`);
    G.render();
  }, PENDING_RECEIPT_MS);
}

LAYER.dialog('family-share', () => {
  const item = share.item;
  if (!item) return '';
  const faces = FAMILY.map((name) => `<button class="a-person" data-ax="gx-share-to:${esc(name)}" data-t="share-${esc(name.toLowerCase())}" data-final style="border:0;cursor:pointer;font-family:${FONT}">${LAYER.avatar(name, 88)}${esc(name)}</button>`).join('');
  return `<h2 class="a-h">${esc(item.title)}</h2><p class="a-s" style="margin:8px 0 0">It goes straight to their phone.</p><div class="a-people" style="grid-template-columns:repeat(2,1fr);margin-top:22px">${faces}</div><div class="a-btns"><button class="a-btn" data-ax="gx-share-email">${axi('mail', 22, 2.2)}Email it to someone else</button><button class="a-btn" data-ax="gx-share-cancel">Close</button></div>`;
});

LAYER.act('share-to', (name) => sendToFamily(name));
LAYER.act('share-cancel', () => {
  share.item = null;
});
LAYER.act('share-email', () => {
  const item = share.item;
  share.item = null;
  if (item && item.email) item.email();
});
LAYER.act('share-retry', () => {
  const sending = share.sending;
  X.ntc = null;
  if (!sending) return;
  share.item = sending.item;
  sendToFamily(sending.name);
});

LAYER.provide('familyShare', { attach: attachForGrace, open: openShare, family: FAMILY, graceBeside, graceEvent, pendingNotice, failNotice, refuseNotice, undoNotice, undoFailNotice, endUndo });

const BILL_DUE = addD(D0, 1);
const billDueWords = () => {
  const days = Math.round((BILL_DUE - D0) / 864e5);
  if (days < 0) return `was due ${monthDay(BILL_DUE)}`;
  if (days === 0) return 'due today';
  return days === 1 ? `due tomorrow, ${dLong(BILL_DUE).split(',')[0]}` : `due ${dLong(BILL_DUE)}`;
};
const BILL = { payee: 'Chase', amount: '$84.20', due: monthDay(BILL_DUE), dueWords: billDueWords, site: 'chase.com', submittedAt: null };
const unconfirmedWords = () => `You tapped Submit payment at ${tLab(BILL.submittedAt)}, but Chase hasn’t confirmed it yet. Please don’t pay again. Susan knows.`;

function scheduledWords() {
  if (!S.paid) return null;
  const amount = S.site.amount === 'minimum' ? '$35.00' : '$84.20';
  const day = paidDay();
  return `A payment of ${amount} is scheduled for ${sameD(day, D0) ? 'today' : dLong(day)}, confirmation 4F7K-22Q. You don’t need to pay again.`;
}

function paidDay() {
  const [month, day, year] = String(S.site.date || '').split('/').map(Number);
  return year ? new Date(year, month - 1, day) : BILL_DUE;
}

function paymentResult() {
  if (!S.paid) return null;
  const amount = S.site.amount === 'minimum' ? '$35.00' : '$84.20';
  const date = shortDay(paidDay());
  return `Payment scheduled · ${amount} · ${date} · Confirmation 4F7K-22Q`;
}

function helpPayBill(source) {
  if (BILL.submittedAt !== null && !S.paid) {
    graceBeside(unconfirmedWords());
    return;
  }
  const elsewhere = LAYER.need('billPay');
  if (elsewhere && typeof elsewhere.start === 'function') {
    elsewhere.start({ ...BILL, source });
    return;
  }
  if (!X.online) {
    G.notice({ i: axi('wifi', 30, 2.2), c: '', t: 'Paying a bill needs the internet.', l: '', b: [], x: 'ntcx' });
    return;
  }
  if (S.paid) return;
  X.guide = null;
  S.browserClosed = false;
  S.view = 'browser';
  S.page = 'signin';
  S.hist = ['newtab', 'signin'];
  S.hi = 1;
  S.site.err = '';
  S.task = true;
  S.history.push({ role: 'user', content: `[Event] Margaret tapped “Help me pay this bill” on her Chase statement (${BILL.amount}, due ${BILL.due}) in ${source}. The tablet opened Chase’s sign-in page.` });
  const passwords = LAYER.need('passwords');
  const saved = passwords && passwords.chaseLoginNext();
  graceBeside(saved ? 'Here’s Chase’s sign-in page. Tap Saved Chase login to see your password.' : 'Here’s Chase’s sign-in page. Tap the password box, then type your password.');
  S.guide = saved ? { target: 'ws-pwsaved', kind: 'instruction', title: 'Tap Saved Chase login', detail: '', scrollUntil: Date.now() + 20000 } : { target: 'password', kind: 'instruction', title: 'Tap the password box', detail: '', scrollUntil: Date.now() + 20000 };
}

function billRow(source) {
  const result = paymentResult();
  if (!result && BILL.submittedAt !== null) return `<div class="a-att" data-t="bill" role="status" style="margin-top:14px"><span class="ft" style="color:var(--gx-site-brand)">${axi('file', 26, 2)}</span><div><div class="a-ttl" style="font-size:22px">A bill from ${BILL.payee} · ${BILL.amount} · Sent ${tLab(BILL.submittedAt)}, not confirmed yet</div><div class="a-sub">Please don’t pay it again.</div></div><span class="a-btns"><button class="a-btn" data-ax="gx-check-chase" data-t="checkchase">${axi('fwd', 22, 2.2)}Check with Chase</button></span></div>`;
  if (result) return `<div class="a-att" data-t="payresult" role="status" style="margin-top:14px"><span class="ft" style="color:var(--gx-ok)">${axi('check', 28, 2.6)}</span><div><div class="a-ttl" style="font-size:22px">${esc(result)}</div><div class="a-sub">You don’t need to pay this bill again.</div></div></div>`;
  return `<div class="a-att" data-t="bill" style="margin-top:14px"><span class="ft" style="color:var(--gx-site-brand)">${axi('file', 26, 2)}</span><div><div class="a-ttl" style="font-size:22px">Pay it on ${BILL.site}</div></div><span class="a-btns"><button class="a-btn" data-ax="gx-pay-bill:${esc(source)}" data-t="paybill"${source === 'Documents' ? lookStory('offersToPay') : ''}>${axi('fwd', 22, 2.2)}Help me pay this bill</button></span></div>`;
}

function askToPay(doc) {
  if (BILL.submittedAt !== null && !S.paid) {
    graceBeside(unconfirmedWords());
    return;
  }
  if (!attachForGrace({ name: titleOf(doc), health: aboutHealth(doc) })) return;
  Object.assign(S, { open: true, started: true, mini: false, expanded: false });
  $('field').value = `Help me pay ${titleOf(doc)}`;
  G.render();
}

LAYER.act('pay-bill', (source) => {
  const doc = source === 'Documents' && docByName(state.open);
  if (doc) askToPay(doc);
  else helpPayBill(source || 'Documents');
});
LAYER.canned((lower) => {
  if (!/^\s*help me pay chase statement\b/.test(lower) || S.paid) return null;
  if (BILL.submittedAt !== null) return unconfirmedWords();
  queueMicrotask(() => {
    helpPayBill('Documents');
    G.render();
  });
  return 'Opening Chase for you.';
});
LAYER.act('check-chase', () => {
  LAYER.run('site', 'chase');
  graceBeside('Here’s Chase. Sign in, then look at your payment activity to see whether it went through.');
  return false;
});
LAYER.canned((lower) => (BILL.submittedAt !== null && !S.paid && /\b(chase|bill|pay|paying|payment|paid)\b/.test(lower) && !/\belectric/.test(lower) ? unconfirmedWords() : null));
LAYER.provide('chaseBill', { bill: BILL, row: billRow, result: paymentResult, scheduled: scheduledWords, help: helpPayBill, submitted: (minute) => { BILL.submittedAt = minute; }, unconfirmed: () => (BILL.submittedAt !== null && !S.paid ? unconfirmedWords() : null) });
LAYER.rule('*', `THE CHASE BILL: $84.20, ${billDueWords()} (${BILL.due}). Whenever you mention when it is due, say “${billDueWords()}”, never another day.`);

const line = (label, value) => `<div style="display:flex;justify-content:space-between;gap:20px;padding:10px 0;border-bottom:1.5px solid var(--gx-site-line);font:500 18px/26px ${FONT}"><span>${esc(label)}</span><b>${esc(value)}</b></div>`;
const bars = (widths) => widths.map((width, index) => `<i style="width:${width}%${index === 0 ? ';margin-top:26px' : ''}"></i>`).join('');
const pageHead = (ink, brand, title) => `<div style="font:800 22px/28px ${FONT};color:${ink}">${esc(brand)}</div><div style="font:700 20px/26px ${FONT};margin:16px 0 8px">${esc(title)}</div>`;
const morePage = (ink, brand, title) => pageHead(ink, brand, title) + bars([80, 100, 60, 90, 70, 100, 50]);

const PAPERS = {
  'Visit form.pdf': {
    from: 'Main St Clinic',
    short: 'the clinic',
    seen: false,
    print: true,
    gist: () => `Bring this to Dr. Patel on ${dLong(appointmentDay())} at 10 am · The clinic can help you fill it in`,
    pages: () => [
      pageHead('var(--gx-info)', 'Main St Clinic', 'Patient visit form') + line('Patient', 'Margaret Hill') + line('Appointment', `${dLong(appointmentDay())} at 10 am`) + line('Doctor', 'Dr. Patel') + bars([80, 100, 60]),
      morePage('var(--gx-info)', 'Main St Clinic', 'Your medicines and allergies'),
    ],
    spoken: () => `This is the patient visit form from Main St Clinic, for your appointment with Dr. Patel on ${dLong(appointmentDay())} at 10 am. Bring it with you; the clinic can help you fill it in.`,
  },
  'Chase statement.pdf': {
    from: 'Chase',
    bill: true,
    gist: () => (S.paid ? `Your Chase bill: ${BILL.amount} · Payment scheduled` : `Your Chase bill: ${BILL.amount} ${billDueWords()} · You can pay as little as $35`),
    pages: () => [
      pageHead('var(--gx-site-brand)', 'Chase', 'Credit card statement') + line('Card ending', '7731') + line('Statement balance', '$84.20') + line('Minimum payment', '$35.00') + line('Payment due', `${BILL.due}, ${BILL_DUE.getFullYear()}`),
      morePage('var(--gx-site-brand)', 'Chase', 'Your purchases'),
    ],
    spoken: () => `This is your Chase credit card statement, for the card ending 7731. The statement balance is $84.20. The minimum payment is $35.00. The payment is ${billDueWords()}.`,
  },
  'Pie recipe.pdf': {
    from: 'Susan',
    vault: true,
    gist: () => 'Susan’s pumpkin pie · Bake it 50 minutes',
    pages: () => [pageHead('var(--gx-rose)', 'From Susan', 'Pumpkin pie') + line('Oven', '425°F, then 350°F') + line('Bake', '50 minutes') + bars([90, 70, 100, 60])],
    spoken: () => 'This is Susan’s pumpkin pie recipe. Heat the oven to 425 degrees, then turn it down to 350. Bake it for 50 minutes.',
  },
  'Medicare summary.pdf': {
    from: 'Medicare',
    sharedWith: ['Susan'],
    gist: () => 'Not a bill · You may owe up to $36.20 later',
    pages: () => [
      pageHead('var(--gx-ok)', 'Medicare Summary Notice', 'This is not a bill') + line('Main St Clinic', 'Approved') + line('Clearview Optical', 'Approved') + line('The most you may be billed', '$36.20'),
      morePage('var(--gx-ok)', 'Medicare Summary Notice', 'Your claims in detail'),
      morePage('var(--gx-ok)', 'Medicare Summary Notice', 'How to appeal'),
      morePage('var(--gx-ok)', 'Medicare Summary Notice', 'Where to get help'),
    ],
    health: true,
    spoken: () => 'This is your Medicare Summary Notice. It is not a bill. Two visits were approved, at Main St Clinic and Clearview Optical. You may owe up to $36.20 later.',
  },
  'Book club list.pdf': {
    from: 'Riverside Book Club',
    short: 'the book club',
    gist: () => `The book club meets ${bookClubDay()} · At Riverside Library`,
    pages: () => [pageHead('var(--gx-primary)', 'Riverside Book Club', 'Who’s coming') + line('Next meeting', bookClubDay()) + line('Where', 'Riverside Library') + bars([70, 90, 60])],
    spoken: () => `This is the Riverside Book Club list. The next meeting is ${bookClubDay()}, at Riverside Library.`,
  },
};

const LIBRARY_ADDITIONS = [
  { at: 1, doc: { name: 'Chase statement.pdf', sub: 'From Chase · Saved yesterday', pages: 2 } },
  { at: 2, doc: { name: 'Pie recipe.pdf', sub: 'From Susan · Saved in November', pages: 1 } },
];
LIBRARY_ADDITIONS.forEach(({ at, doc }) => {
  if (!X.files.docs.some((existing) => existing.name === doc.name)) X.files.docs.splice(at, 0, doc);
});

const DOWNLOADS = [{ name: 'Library card renewal.pdf', sub: 'From Riverside Library · Emailed today', pages: 1 }];
PAPERS['Library card renewal.pdf'] = {
  from: 'Riverside Library',
  short: 'the library',
  gist: () => 'Nothing is due · Your card is good until December 31, 2028',
  pages: () => [pageHead('var(--gx-ok)', 'Riverside Library', 'Your card is renewed') + line('Good until', 'Dec 31, 2028') + line('Books out', '1') + bars([80, 60])],
  spoken: () => 'This is your library card renewal from Riverside Library. Your card is good until December 31, 2028. Nothing is due.',
};

const statementPaper = (when) => ({
  from: '',
  kind: 'Scan',
  paper: 'statement',
  title: 'Bank statement',
  scan: true,
  read: false,
  gist: () => `Your Riverside Bank statement · Balance $2,140.18 on ${when}`,
  pages: () => [`${pageHead('var(--gx-info)', 'Riverside Bank', 'Statement · Margaret Hill')}${line('Checking ••4821', '$2,140.18')}${line('Statement date', when)}${bars([80, 60, 90])}`],
  spoken: () => `This is your Riverside Bank statement, from ${when}. Your checking balance is $2,140.18.`,
});

const LETTER_BENEFIT = 1412;

function letterBenefit() {
  return `$${LETTER_BENEFIT.toLocaleString('en-US')}.00`;
}

const letterPaper = (when) => ({
  from: '',
  kind: 'Scan',
  paper: 'ssaLetter',
  title: 'Social Security letter',
  scan: true,
  read: false,
  gist: () => `Your Social Security letter · ${letterBenefit()} a month in 2026`,
  pages: () => [`${pageHead('var(--gx-info)', 'Social Security Administration', 'Your benefit letter · Margaret Hill')}${line('Monthly benefit for 2026', letterBenefit())}${line('Letter date', when)}${bars([90, 70, 80])}`],
  spoken: () => `This is your Social Security benefit letter. Your benefit is ${letterBenefit()} a month in 2026.`,
});

const heatingPaper = (when) => ({
  from: '',
  kind: 'Scan',
  paper: 'heatingBill',
  title: 'Heating bill',
  scan: true,
  read: false,
  gist: () => 'Your Ohio Gas heating bill · $148.62 due December 18',
  pages: () => [`${pageHead('var(--gx-warn)', 'Ohio Gas', 'Heating bill · Margaret Hill')}${line('Account ••7734', '48 Elm Street')}${line('Amount due Dec 18', '$148.62')}${line('Bill date', when)}${bars([70, 90, 60])}`],
  spoken: () => 'This is your Ohio Gas heating bill. $148.62 is due on December 18.',
});

const WANT_PAPERS = { statement: statementPaper, 'Social Security letter': letterPaper, 'Heating bill': heatingPaper };
const scanPaper = (when, want) => (WANT_PAPERS[want] ? WANT_PAPERS[want](when) : {
  from: '',
  kind: 'Scan',
  paper: 'receipt',
  title: 'Main St Pharmacy receipt',
  scan: true,
  read: false,
  gist: () => `Your Main St Pharmacy receipt · $12.30, paid ${when}`,
  pages: () => [`<div style="font:700 18px/26px ui-monospace,Menlo,monospace;text-align:center">MAIN ST PHARMACY</div><div style="font:500 16px/24px ui-monospace,Menlo,monospace;text-align:center;color:var(--gx-site-muted)">214 Main St · ${esc(when)}</div>${line('Medicine', '$8.00')}${line('Cough drops', '$3.49')}${line('Tax', '$0.81')}${line('Total paid', '$12.30')}`],
  spoken: () => `This is a receipt from Main St Pharmacy, from ${when}. You paid $12.30. Nothing is due.`,
});
const SCAN_WANTS = {
  statement: { title: 'Scan your bank statement', back: 'Documents', view: 'documents', name: 'Bank statement', sees: 'a bank statement' },
  'Social Security letter': { title: 'Scan your Social Security letter', back: 'Documents', view: 'documents', name: 'Social Security letter', sees: 'a Social Security letter' },
  'Heating bill': { title: 'Scan your heating bill', back: 'Documents', view: 'documents', name: 'Heating bill', sees: 'a heating bill' },
};

const metas = new Map();
function meta(doc) {
  if (!metas.has(doc.name)) {
    const fromSub = /^From (.+?) ·/.exec(doc.sub || '');
    const base = PAPERS[doc.name] || { from: fromSub ? fromSub[1] : '', gist: null, pages: null, spoken: null, seen: false };
    metas.set(doc.name, { kind: 'PDF', seen: true, ...base, sharedWith: [...(base.sharedWith || [])] });
  }
  return metas.get(doc.name);
}

const whenOf = (doc) => {
  const saved = /(Saved|Downloaded|Scanned) (.+)$/.exec(doc.sub || '');
  return saved ? saved[2] : '';
};
const titleOf = (doc) => {
  const paperMeta = metas.get(doc.name);
  return paperMeta && paperMeta.scan && paperMeta.read ? paperMeta.title : doc.name.replace(/\.pdf$/i, '');
};
const docIndex = (name) => X.files.docs.findIndex((doc) => doc.name === name);
const docByName = (name) => X.files.docs[docIndex(name)] || null;
const gistReady = (doc) => {
  const paperMeta = meta(doc);
  return !!paperMeta.gist && (!paperMeta.scan || paperMeta.read);
};

function pagesOf(doc) {
  const paperMeta = meta(doc);
  if (paperMeta.pages) return paperMeta.pages();
  return Array.from({ length: doc.pages || 1 }, (unused, index) => morePage('var(--gx-info)', titleOf(doc), index === 0 ? 'Page 1' : `Page ${index + 1}`));
}

function spokenOf(doc) {
  const paperMeta = meta(doc);
  return paperMeta.spoken ? paperMeta.spoken() : `This is ${titleOf(doc)}.`;
}

const lookStory = (quint) => ` data-story='spec/app/files.md, "Story: Look at my photos and have my papers read to me"' data-quint="${quint}"`;
const SHOW_STORY = 'spec/app/files.md, "Story: Show Grace a photo or a paper"';
const showStory = (quint) => ` data-story='${SHOW_STORY}' data-quint="${quint}"`;
const MOST_ATTACHED = 4;
const PICTURE_GOES = 'The picture goes to Grace’s cloud service just as it is, so please don’t attach one about your health.';
let attached = [];

function drawAttached() {
  const dock = $('dock');
  let tray = $('gxAttached');
  if (!tray) {
    tray = document.createElement('div');
    tray.id = 'gxAttached';
    dock.prepend(tray);
  }
  tray.hidden = attached.length === 0;
  dock.classList.toggle('gx-hands', attached.length > 0);
  const chips = attached.map((item, index) => `<button class="gx-attached-item" data-ax="gx-doc-unattach:${index}" aria-label="Take out ${esc(item.name)}"${showStory('detach')}>${axi(item.picture ? 'image' : 'file', 22, 2)}<b>${esc(item.name)}</b>${axi('x', 22, 2.4)}</button>`).join('');
  const html = `<div class="gx-attached-list" role="group" aria-label="Attached for Grace">${chips}</div>${attached.some((item) => item.picture) ? `<p class="a-s" role="status">${PICTURE_GOES}</p>` : ''}`;
  if (tray.innerHTML !== html) tray.innerHTML = html;
}

const aboutHealth = (doc) => meta(doc).health === true;

function attachForGrace(item) {
  if (item.health) {
    graceBeside('That page may be about your health, so it stays on your tablet.');
    return false;
  }
  if (attached.some((held) => held.name === item.name)) return true;
  if (attached.length >= MOST_ATTACHED) {
    graceBeside('That’s four already. Take one out before you add another.');
    return false;
  }
  attached = [...attached, item];
  drawAttached();
  return true;
}

LAYER.act('doc-unattach', (index) => {
  attached = attached.filter((_, at) => at !== Number(index));
  drawAttached();
});

for (const kind of ['camera', 'photo', 'file']) {
  const option = document.querySelector(`#addPop [data-add="${kind}"]`);
  if (option) Object.assign(option.dataset, { story: SHOW_STORY, quint: 'leavingAs' });
}

const EVERYTHING = { from: '', dates: 'all', kind: '' };
const inThisWeek = (when) => /^(this week|today|yesterday)$/i.test(when);
const inThisMonth = (when) => inThisWeek(when) || when.replace(/^in /, '') === new Date(D0).toLocaleDateString('en-US', { month: 'long' });
const fitsDates = (when, dates) => dates === 'all' || (dates === 'week' ? inThisWeek(when) : dates === 'month' ? inThisMonth(when) : !inThisMonth(when));
const MOST_SCAN_PAGES = 20;
const scanStory = (quint) => ` data-story='spec/app/files.md, "Story: Save, share and remove the chosen file"' data-quint="${quint}"`;
const findStory = (quint) => ` data-story='spec/app/files.md, "Story: Find and open something I saved"' data-quint="${quint}"`;
const filterRow = (label, key, options, chosen) => `<div class="a-seg" role="group" aria-label="${label}"${findStory('narrowedTo')} style="margin-bottom:14px">${options.map(([value, words]) => `<button class="spdo${value === chosen ? ' sel' : ''}" aria-pressed="${value === chosen}" data-ax="${key}:${esc(value)}">${esc(words)}</button>`).join('')}</div>`;
const listFilters = (people, narrowed, key) => `${people.length ? filterRow('Sent by', `${key}-from`, [['', 'From anyone'], ...people.map((name) => [name, `From ${name}`])], narrowed.from) : ''}${filterRow('Saved', `${key}-dates`, [['all', 'All dates'], ['week', 'This week'], ['month', 'This month'], ['older', 'Older']], narrowed.dates)}`;
const nothingFits = (key) => `<p class="a-s" style="margin:12px 0 0">Nothing here fits that.</p><div class="a-btns"><button class="a-btn"${findStory('narrowedTo')} data-ax="${key}-all">Show all</button></div>`;
const damagedLine = '<p class="a-s" style="margin:0 0 14px">One saved file is damaged and can’t be shown.</p>';
const SIZES = { whole: 100, largest: 300, step: 50 };
const sizeButtons = (size, key) => {
  const button = (step, icon, words, off) => `<button class="a-btn" data-ax="${key}:${step}" data-story='spec/app/files.md, "Story: Look at my photos and have my papers read to me"' data-quint="sizeWithin"${off ? ' disabled aria-disabled="true"' : ''}>${axi(icon, 22, 2.2)}${words}</button>`;
  return `<span role="group" aria-label="Size" style="display:flex;gap:12px">${button(-1, 'zoomOut', 'Smaller', size <= SIZES.whole)}${button(1, 'zoomIn', 'Bigger', size >= SIZES.largest)}</span>`;
};
const nextSize = (size, step) => Math.max(SIZES.whole, Math.min(SIZES.largest, size + Number(step) * SIZES.step));
LAYER.provide('fileSize', { sizeButtons, nextSize });
LAYER.provide('fileList', { EVERYTHING, findStory, fitsDates, listFilters, nothingFits, damagedLine });

const state = { narrowed: EVERYTHING, damaged: false, open: null, page: 0, size: 100, scan: null, kept: 0, want: null, wantBack: null, from: null, picker: null, adding: false, deleting: false, reading: null, undo: null, undoFails: false, finding: false };
LAYER.states('Documents', () => [...(state.undoFails ? [] : [{
  label: 'Undo can’t bring a document back',
  run: () => {
    state.undoFails = true;
  },
}]), ...(state.damaged ? [] : [{
  label: 'A saved file is damaged',
  run: () => {
    state.damaged = true;
  },
}]), {
  label: 'A paper is locked with a password',
  run: () => refuseNotice('This paper can’t be added because it is locked with a password.'),
}, {
  label: 'Grace may not use the camera',
  run: () => refuseNotice('Grace can’t use the camera yet. Turn on Camera for Grace in the tablet’s settings.'),
}]);
LAYER.provide('undone:gx-doc-undo', () => (state.undo && state.undoFails ? 'This document couldn’t be brought back.' : ''));
LAYER.provide('documents', {
  open: (name, from) => {
    if (!docByName(name)) return false;
    openDoc(name);
    LAYER.open('documents');
    state.from = from || null;
    return true;
  },
  scan: (want, back) => {
    LAYER.open('documents');
    state.wantBack = back || null;
    LAYER.run('scan', want);
  },
  find: (text) => X.files.docs.find((doc) => (doc.name + ' ' + doc.sub).toLowerCase().includes(String(text).toLowerCase())) || null,
  firstPage: (name) => {
    const doc = docByName(name);
    return doc ? pagesOf(doc)[0] : '';
  },
  paperOf: (name) => {
    const doc = docByName(name);
    return doc ? { paper: meta(doc).paper || null, title: meta(doc).title || titleOf(doc) } : null;
  },
  sharedWith: (name) => X.files.docs.filter((doc) => meta(doc).from === name || meta(doc).sharedWith.includes(name)).map((doc) => ({ title: titleOf(doc), from: meta(doc).from, gist: meta(doc).gist ? meta(doc).gist() : '' })),
});

function openDoc(name) {
  const doc = docByName(name);
  if (!doc) return;
  state.open = name;
  state.page = 0;
  state.size = SIZES.whole;
  state.deleting = false;
  state.scan = null;
  meta(doc).seen = true;
  X._key = null;
  readScanIfNeeded(doc);
}

function readScanIfNeeded(doc) {
  const paperMeta = meta(doc);
  if (!paperMeta.scan || paperMeta.read || paperMeta.reading || !X.online) return;
  paperMeta.reading = true;
  setTimeout(() => {
    paperMeta.reading = false;
    if (!X.online) {
      G.render();
      return;
    }
    paperMeta.read = true;
    G.render();
  }, READ_SCAN_MS);
}

const isReadingAloud = (doc) => !!(S.g && S.g.readDoc === doc.name && S.g.state === 'speaking');

function readAloud(doc) {
  if (!S.open) {
    S.open = true;
    S.started = true;
  }
  S.expanded = false;
  G.say(spokenOf(doc), false);
  S.g.readDoc = doc.name;
}

function stopReading() {
  G.stopTTS();
  if (S.g && S.g.readDoc) S.g.state = 'done';
}

function tileOf(doc, size) {
  const small = size === 'card';
  const box = small ? 'width:44px;height:52px;border-radius:10px;gap:2px;font:800 11px/1 ' + FONT : '';
  const ink = 'var(--gx-destructive)';
  if (small) return `<span style="${box};background:var(--gx-card);box-shadow:0 1px 4px rgba(60,70,110,.14);display:flex;flex-direction:column;align-items:center;justify-content:center;color:${ink};flex:none">${axi('file', 24, 2)}</span>`;
  return `<span class="ft" style="color:${ink}">${axi('file', 30, 2)}</span>`;
}

const unseenDot = (label) => `<span role="img" aria-label="${label}" style="display:inline-block;width:12px;height:12px;margin-left:10px;border-radius:50%;background:var(--gx-unread);vertical-align:middle"></span>`;

function cardRow(doc, index) {
  const paperMeta = meta(doc);
  const from = `${paperMeta.from ? 'Saved' : 'Scanned'} ${whenOf(doc)}`;
  return `<div class="lpanel gx-doc-row" style="display:flex;align-items:center;gap:16px;padding:12px 16px">${tileOf(doc, 'card')}<div style="min-width:0"><b style="display:block;font-size:22px;line-height:28px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(titleOf(doc))}${paperMeta.seen ? '' : unseenDot('New')}</b><span style="display:block;font-size:20px;line-height:26px;color:var(--gx-muted-foreground);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(from)}</span></div></div>`;
}

function cardStatus(newest, compact) {
  const paperMeta = meta(newest);
  const from = compact && paperMeta.short ? paperMeta.short : paperMeta.from;
  if (!paperMeta.seen && from) return `New from ${from}`;
  if (!paperMeta.seen) return 'New scan';
  return `${from ? from.charAt(0).toUpperCase() + from.slice(1) : 'Your scan'} · ${whenOf(newest)}`;
}

LAYER.card('documents', {
  glance: (context) => {
    const all = X.files.docs;
    if (!all.length) return { status: 'No documents yet', body: LAYER.ui.graceLine('Ask Grace to scan a paper.') };
    return { status: cardStatus(all[0], context.compact), body: all.slice(0, 2).map((doc, index) => cardRow(doc, index)).join('') };
  },
});

function fitDocumentsCard() {
  const body = document.querySelector('#home .lc[data-app="documents"] .gx-body');
  if (!body) return;
  const rows = [...body.querySelectorAll('.gx-doc-row')];
  rows.forEach((row) => {
    row.style.display = 'flex';
  });
  for (let index = rows.length - 1; index > 0 && body.scrollHeight > body.clientHeight + 1; index -= 1) rows[index].style.display = 'none';
}

LAYER.hook('homeCards', (original) => () => {
  original();
  fitDocumentsCard();
});

function listRow(doc, index) {
  const paperMeta = meta(doc);
  const own = paperMeta.from === 'Susan';
  const subline = [doc.sub, !own && paperMeta.sharedWith.length ? `Shared with ${paperMeta.sharedWith.join(' and ')}` : ''].filter(Boolean).join(' · ');
  const label = `${state.picker ? 'Choose' : 'Open'} ${titleOf(doc)}${paperMeta.seen ? '' : ', new'}`;
  return `<div class="a-att gx-doc-item" role="button" tabindex="0" style="margin-top:12px;min-height:88px;cursor:pointer" data-ax="gx-doc-open:${index}" data-t="fd-${index}" aria-label="${esc(label)}">${tileOf(doc)}<div style="min-width:0;flex:1"><div class="a-ttl" style="font-size:22px">${esc(titleOf(doc))}${paperMeta.seen ? '' : unseenDot('New')}</div><div class="a-sub">${esc(subline)}</div></div><span class="chev">${axi('chevR', 26, 2.4)}</span></div>`;
}


function fitsNarrowed(doc) {
  const { from, dates, kind } = state.narrowed;
  return (!from || meta(doc).from === from) && fitsDates(whenOf(doc), dates) && (!kind || (kind === 'scan') === !!meta(doc).scan);
}

function listView() {
  const all = X.files.docs;
  if (!all.length) {
    return LAYER.ui.empty({ icon: 'file', title: 'No documents yet', line: 'Ask Grace to scan a paper.' });
  }
  if (state.picker) return `<p class="a-s" style="margin:0 0 6px">Choose the paper to send to Grace</p>${all.map(listRow).join('')}`;
  const people = [...new Set(all.map((doc) => meta(doc).from).filter(Boolean))];
  const scanned = all.filter((doc) => meta(doc).scan).length;
  const kinds = scanned && scanned < all.length ? filterRow('Kind', 'gx-doc-kind', [['', 'PDFs and scans'], ['pdf', 'PDFs'], ['scan', 'Scans']], state.narrowed.kind) : '';
  const filters = all.length > 1 ? listFilters(people, state.narrowed, 'gx-doc') + kinds : '';
  const rows = all.map((doc, index) => (fitsNarrowed(doc) ? listRow(doc, index) : '')).join('');
  return `${state.damaged ? damagedLine : ''}${filters}${rows || nothingFits('gx-doc')}${X.online ? LAYER.ui.askRow('Ask Grace to find a paper', 'gx-doc-find', findStory('findFiles')) : ''}`;
}

function gistStrip(doc) {
  const paperMeta = meta(doc);
  const reading = isReadingAloud(doc);
  const readButton = reading
    ? `<button class="a-btn prom" data-ax="gx-doc-read" data-t="readaloud"${lookStory('readAloudPage')}>${axi('stop', 22, 2.4)}Stop</button>`
    : `<button class="a-btn prom" data-ax="gx-doc-read" data-t="readaloud"${lookStory('readAloudPage')}>${axi('spk', 22, 2.2)}Read it to me</button>`;
  if (paperMeta.scan && !paperMeta.read) {
    const waiting = paperMeta.reading ? `${LAYER.ui.spinner()}<span>Grace is reading this paper…</span>` : `<span style="display:flex;color:var(--gx-muted-foreground)">${axi('wifi', 26, 2)}</span><span>Grace can read this once you’re back online.</span>`;
    return `<div class="a-row" data-t="gist" role="status" style="min-height:88px;gap:14px"><span class="a-s" style="display:flex;align-items:center;gap:14px;color:var(--gx-foreground)">${waiting}</span></div>`;
  }
  if (!gistReady(doc)) return `<div class="a-row" style="min-height:88px"><span style="flex:1"></span>${readButton}</div>`;
  return `<div class="a-row" data-t="gist"${lookStory('showsGist')} style="min-height:96px"><div style="min-width:0;flex:1"><div class="a-ttl">${esc(paperMeta.gist())}</div><div class="a-sub" style="display:flex;align-items:center;gap:8px"><span style="display:flex;color:var(--gx-lavender)">${axi('sparkle', 20, 2)}</span>Grace’s summary</div></div>${readButton}</div>`;
}

function pager(doc, pages) {
  const at = Math.min(state.page, pages.length - 1);
  const navButton = (step, label, icon, shown) => `<button class="nav" data-ax="gx-doc-page:${step}" data-story='spec/app/files.md, "Story: Look at my photos and have my papers read to me"' data-quint="movePage" aria-label="${label}"${shown ? '' : ' style="visibility:hidden"'}>${axi(icon, 30, 2.4)}</button>`;
  return `<div style="display:flex;align-items:center;justify-content:center;gap:24px;margin-top:16px" class="a-view gx-doc-pager">${navButton(-1, 'Previous page', 'chevL', at > 0)}<span class="a-s" style="min-width:150px;text-align:center">Page ${at + 1} of ${pages.length}</span>${navButton(1, 'Next page', 'chevR', at < pages.length - 1)}</div>`;
}

function viewerView(doc) {
  const paperMeta = meta(doc);
  const pages = pagesOf(doc);
  const at = Math.min(state.page, pages.length - 1);
  const bill = paperMeta.bill ? LAYER.need('chaseBill').row('Documents') : '';
  const offer = `<div class="a-row" role="button" tabindex="0" data-ax="gx-doc-ask" data-t="askgrace"${showStory('attach')} style="min-height:80px;margin-top:18px;cursor:pointer"><span style="display:flex;color:var(--gx-lavender)">${axi('sparkle', 28, 2)}</span><span class="a-b">Not sure what this says? Ask Grace</span><span class="chev">${axi('chevR', 26, 2.2)}</span></div>`;
  const print = paperMeta.print ? `<button class="a-btn" data-ax="gx-doc-print" data-t="doc-print">${axi('fwd', 22, 2.2)}Ask Susan to print it</button>` : '';
  const actions = `<div class="a-btns" style="gap:16px;margin-top:18px">${print}<button class="a-btn" data-ax="gx-doc-share" data-t="doc-share" data-story='spec/shared/documentVault.md, "Story: Read my own papers and share one with Susan"' data-quint="seniorMayOpen">${axi('fwd', 22, 2.2)}Share</button><button class="a-btn warn" data-ax="gx-doc-delete" data-t="doc-delete" data-story='spec/app/files.md, "Story: Save, share and remove the chosen file"' data-quint="isWrite">${axi('trash', 22, 2.2)}Delete</button></div>`;
  return `${gistStrip(doc)}${bill}<div style="background:var(--gx-panel);border-radius:26px;padding:28px 28px 20px;margin-top:18px"><div style="display:flex;justify-content:center;margin-bottom:18px">${sizeButtons(state.size, 'gx-doc-size')}</div><div style="overflow:auto"><div class="a-pdf" data-t="page" aria-label="Page ${at + 1} of ${pages.length}" style="width:100%;zoom:${state.size / 100}">${pages[at]}</div></div>${pages.length > 1 ? pager(doc, pages) : ''}</div>${offer}${actions}`;
}

function scanView() {
  const saving = state.scan === 'saving';
  const corner = (position) => `<span style="position:absolute;${position};width:46px;height:46px;border:4px solid var(--gx-glass);border-radius:10px;opacity:.9"></span>`;
  const paperHtml = scanPaper(monthDay(D0), state.want).pages()[0];
  const wide = 'style="width:var(--gx-action-w);max-width:100%;justify-content:center"';
  const keptLine = state.kept === 1 ? '1 page kept.' : `${state.kept} pages kept.`;
  const told = state.scan === 'shown' ? `This is page ${state.kept + 1}. Can you read it?` : state.kept ? keptLine : 'Lay the paper flat, inside the corners.';
  const action = state.scan === 'shown'
    ? `<button class="a-btn prom" data-ax="gx-scan-keep" data-t="scan-keep"${scanStory('pageKept')} ${wide}>${axi('check', 24, 2.2)}Keep this page</button><button class="a-btn" data-ax="gx-scan-again" data-t="scan-again"${scanStory('pagePhotographed')} ${wide}>${axi('camera', 22, 2.2)}Take it again</button>`
    : state.scan === 'kept'
    ? `<button class="a-btn prom" data-ax="gx-scan-save" data-t="scan-save"${scanStory('savesScan')} ${wide}>${axi('check', 24, 2.2)}Save the paper</button>${state.kept < MOST_SCAN_PAGES ? `<button class="a-btn" data-ax="gx-scan-again" data-t="scan-more"${scanStory('pagePhotographed')} ${wide}>${axi('camera', 22, 2.2)}Add another page</button>` : ''}`
    : saving
    ? `<div class="a-s" role="status" style="display:flex;align-items:center;gap:14px;height:64px;color:var(--gx-foreground)">${LAYER.ui.spinner()}Saving…</div>`
    : `<button class="a-btn prom" data-ax="gx-scan-shoot" data-t="shutter"${scanStory('pagePhotographed')} ${wide}>${axi('camera', 24, 2.2)}Take the photo</button>`;
  return `<div style="display:flex;flex-direction:column;align-items:center;gap:20px"><div style="position:relative;width:720px;height:440px;border-radius:24px;overflow:${state.scan === 'shown' ? 'auto' : 'hidden'};background:var(--gx-device);display:flex;align-items:${state.scan === 'shown' ? 'safe center' : 'center'};justify-content:${state.scan === 'shown' ? 'safe center' : 'center'}" role="img" aria-label="The camera sees ${state.want ? SCAN_WANTS[state.want].sees : 'a receipt'} on the table"><div style="zoom:${state.scan === 'shown' ? state.size / 100 : 1};width:300px;padding:26px 24px;background:var(--gx-card);border-radius:6px;transform:rotate(-2deg);box-shadow:0 8px 24px rgba(0,0,0,.35)${saving ? ';outline:4px solid var(--gx-lavender)' : ''}">${paperHtml}</div>${corner('left:150px;top:34px;border-right:0;border-bottom:0')}${corner('right:150px;top:34px;border-left:0;border-bottom:0')}${corner('left:150px;bottom:34px;border-right:0;border-top:0')}${corner('right:150px;bottom:34px;border-left:0;border-top:0')}</div><p class="a-s" role="status" style="margin:0">${told}</p>${state.scan === 'shown' ? sizeButtons(state.size, 'gx-doc-size') : ''}${action}${state.scan !== 'aim' || state.kept ? '' : `<button class="a-btn" data-ax="gx-doc-add" data-t="doc-add" style="width:var(--gx-action-w);max-width:100%;justify-content:center">${axi('down', 22, 2.2)}Add a paper from your email</button>`}</div>`;
}

function docGreeting() {
  if (state.scan === 'shown') return { text: 'If you can read the page, tap Keep this page. If not, tap Take it again.', point: 'scan-keep' };
  if (state.scan === 'kept') return { text: 'Tap Add another page if there is more, or Save the paper.', point: 'scan-save' };
  if (state.scan) return { text: 'Lay the paper flat inside the corners, then tap Take the photo.', point: 'shutter' };
  const doc = state.open && docByName(state.open);
  if (!doc) return '';
  const title = titleOf(doc);
  const { from } = meta(doc);
  const named = from && title.startsWith(from.split(' ')[0]) ? title : `${title.charAt(0).toLowerCase()}${title.slice(1)}`;
  return { text: `This is the ${named}${from ? ` from ${from}` : ''}. Shall I read it to you?`, chips: ['Read it to me'] };
}

LAYER.canned((lower) => {
  const doc = S.view === 'documents' && !state.scan && state.open && docByName(state.open);
  return doc && /^\W*(read it( to me)?|yes,? please|yes)\W*$/.test(lower) ? spokenOf(doc) : null;
});

LAYER.view('documents', {
  title: 'Documents',
  icon: 'file',
  protected: true,
  greeting: docGreeting,
  reset: () => {
    state.narrowed = EVERYTHING;
    state.open = null;
    state.page = 0;
    state.picker = null;
  },
  header: () => {
    if (state.scan) return { title: state.want ? SCAN_WANTS[state.want].title : 'Scan a paper', back: [state.want ? state.wantBack || SCAN_WANTS[state.want].back : 'Documents', 'gx-scan-cancel'], actions: [] };
    const doc = state.open && docByName(state.open);
    if (doc) return { title: titleOf(doc), back: [state.from ? state.from.label : 'Documents', 'gx-doc-back'], actions: [] };
    if (state.picker) return { title: 'Choose a paper', back: ['Close', 'gx-doc-pick-cancel'], actions: [] };
    return { title: 'Documents', actions: [{ t: 'Scan a paper', ic: 'camera', prom: 1, k: 'gx-scan' }] };
  },
  render: () => {
    if (state.scan) return scanView();
    const doc = state.open && docByName(state.open);
    if (doc) return viewerView(doc);
    state.open = null;
    return listView();
  },
  state: () => {
    if (state.scan === 'shown') return `Documents app: page ${state.kept + 1} of the paper she is scanning is on screen. Margaret taps “Keep this page” (target scan-keep) or “Take it again” (target scan-again) herself.`;
    if (state.scan === 'kept') return `Documents app: ${state.kept} pages of the paper are kept and not saved yet. Margaret taps “Save the paper” (target scan-save) or “Add another page” (target scan-more) herself.`;
    if (state.scan) return `Documents app: the camera is open to scan ${state.want ? SCAN_WANTS[state.want].sees : 'a paper'}. Margaret taps “Take the photo” (target shutter) herself.`;
    const doc = state.open && docByName(state.open);
    if (doc) {
      const paperMeta = meta(doc);
      const pages = pagesOf(doc);
      const gist = gistReady(doc) ? ` Grace’s reading of it (target gist): “${paperMeta.gist()}”.` : paperMeta.scan ? ' It is a scan Grace has not read yet.' : '';
      const bill = paperMeta.bill ? (S.paid ? ` ${LAYER.need('chaseBill').result()}.` : BILL.submittedAt !== null ? ` Margaret tapped Submit payment at ${tLab(BILL.submittedAt)}, but Chase hasn’t confirmed the payment: a “Check with Chase” button (target checkchase) opens chase.com. She must not pay again.` : ' It is a bill: the “Help me pay this bill” button is target paybill.') : '';
      return `Documents app: “${titleOf(doc)}” is open, page ${Math.min(state.page, pages.length - 1) + 1} of ${pages.length}.${gist}${bill} The page says: “${spokenOf(doc)}” Targets: page, readaloud (Read it to me), askgrace.`;
    }
    return `Documents app, the list${state.picker ? ' (choosing a file to send to Grace)' : ''}. Papers you can point at: ${X.files.docs.map((doc, index) => `fd-${index} = ${doc.name} (${doc.sub}${meta(doc).seen ? '' : ', new'})`).join('; ') || 'none'}.`;
  },
});

LAYER.act('doc-from', (from) => {
  state.narrowed = { ...state.narrowed, from: from || '' };
});
LAYER.act('doc-dates', (dates) => {
  state.narrowed = { ...state.narrowed, dates };
});
LAYER.act('doc-kind', (kind) => {
  state.narrowed = { ...state.narrowed, kind: kind || '' };
});
LAYER.act('doc-all', () => {
  state.narrowed = EVERYTHING;
});
LAYER.act('doc-open', (index) => {
  const doc = X.files.docs[Number(index)];
  if (!doc) return;
  if (state.picker) {
    choosePaper(doc);
    return;
  }
  openDoc(doc.name);
});
LAYER.act('doc-back', () => {
  stopReading();
  const from = state.from;
  state.open = null;
  state.from = null;
  X._key = null;
  if (from) LAYER.open(from.view);
});
LAYER.act('doc-page', (step) => {
  const doc = docByName(state.open);
  if (!doc) return;
  state.page = Math.max(0, Math.min(pagesOf(doc).length - 1, state.page + Number(step)));
  X._key = null;
});
LAYER.act('doc-size', (step) => {
  state.size = nextSize(state.size, step);
});
LAYER.act('doc-read', () => {
  const doc = docByName(state.open);
  if (!doc) return;
  if (isReadingAloud(doc)) stopReading();
  else if (aboutHealth(doc)) graceBeside('This page may be about your health, so it stays on your tablet and I can’t read it out loud.');
  else readAloud(doc);
});
LAYER.act('doc-ask', () => {
  const doc = docByName(state.open);
  if (!doc || !attachForGrace({ name: titleOf(doc), health: aboutHealth(doc) })) return;
  graceEvent(`Margaret tapped “Not sure what this says? Ask Grace.” on “${titleOf(doc)}”. The page says: “${spokenOf(doc)}” Explain the paper in two short sentences from what the page says, and say what, if anything, she needs to do.`, 'I need the internet to talk this paper through with you. You can tap Read it to me, and I’ll read it out.', spokenOf(doc));
});

LAYER.act('doc-share', () => {
  const doc = docByName(state.open);
  if (!doc) return;
  const paperMeta = meta(doc);
  openShare({
    title: 'Share this paper',
    icon: 'file',
    what: `the paper “${titleOf(doc)}”`,
    received: (name) => {
      if (!paperMeta.sharedWith.includes(name)) paperMeta.sharedWith.push(name);
    },
    email: () => {
      const key = `gxdoc${docIndex(doc.name)}`;
      PHOTO[key] = `<span style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;width:100%;height:100%;background:var(--gx-card);color:var(--gx-destructive);font:800 13px/1 ${FONT}">${axi('file', 28, 2)}PDF</span>`;
      state.open = null;
      S.view = 'email';
      X.mail.read = null;
      X.mail.compose = { to: '', cc: [], bcc: [], subj: titleOf(doc), body: '', att: [key], picker: true };
    },
  });
});

LAYER.act('doc-print', () => {
  const doc = docByName(state.open);
  if (!doc) return;
  const paperMeta = meta(doc);
  share.item = {
    title: titleOf(doc),
    icon: 'file',
    what: `the paper “${titleOf(doc)}”, to print`,
    received: (name) => {
      if (!paperMeta.sharedWith.includes(name)) paperMeta.sharedWith.push(name);
      const phone = LAYER.need('companion');
      if (phone && phone.post) phone.post({ kind: 'asked', icon: 'file', title: `${LAYER.her()} asked you to print the ${titleOf(doc).toLowerCase()}`, detail: `For Dr. Patel · ${dLong(appointmentDay())} at 10 am` });
    },
  };
  sendToFamily('Susan');
});

LAYER.dialog('doc-delete', () => {
  const doc = S.view === 'documents' && state.deleting && state.open && docByName(state.open);
  if (!doc) return '';
  return `<h3 class="a-h" style="font-size:30px;line-height:38px">Delete ${esc(titleOf(doc))}?</h3><div class="a-b" style="margin-top:8px;color:var(--gx-muted-foreground)">You can undo this for a few seconds.</div><div class="a-btns"><button class="a-btn warn" data-ax="gx-doc-delete-yes" data-t="doc-delete-yes">${axi('trash', 22, 2.2)}Delete it</button><button class="a-btn" data-ax="gx-doc-keep">Keep it</button></div>`;
});
LAYER.act('doc-delete', () => {
  if (docIndex(state.open) >= 0) state.deleting = true;
});
LAYER.act('doc-keep', () => {
  state.deleting = false;
});
LAYER.act('doc-delete-yes', () => {
  state.deleting = false;
  const index = docIndex(state.open);
  if (index < 0) return;
  stopReading();
  state.undo = { index, doc: X.files.docs.splice(index, 1)[0] };
  state.open = null;
  X._key = null;
  undoNotice('Document deleted', 'gx-doc-undo');
});
LAYER.act('doc-undo', () => {
  const undo = state.undo;
  X.ntc = null;
  if (!undo) return;
  if (state.undoFails) {
    state.undoFails = false;
    undoFailNotice('This document couldn’t be brought back', 'gx-doc-undo');
    return;
  }
  X.files.docs.splice(Math.min(undo.index, X.files.docs.length), 0, undo.doc);
  state.undo = null;
});

LAYER.act('doc-find', () => {
  LAYER.grace('Which paper are you looking for?');
  state.finding = S.log.length;
});

const PROPER_START = /^(Medicare|Chase|Main|Riverside|Susan)\b/;
const PAPER_NOUNS = /\b(paper|document|form|letter|card|bill|statement|receipt|recipe)s?\b/;
const PLAIN_TITLE_WORDS = new Set(['form', 'list', 'statement', 'paper']);

function paperNamed(lower) {
  const said = new Set(lower.split(/[^a-z]+/));
  const scored = X.files.docs.map((doc) => {
    const words = [...new Set(titleOf(doc).toLowerCase().split(/[^a-z]+/).filter((word) => word.length > 3 && !PLAIN_TITLE_WORDS.has(word)))];
    const hits = words.filter((word) => said.has(word) || said.has(`${word}s`)).length;
    return { doc, hits, whole: hits === words.length };
  }).filter((entry) => entry.hits).sort((a, b) => b.hits - a.hits);
  return scored[0] || null;
}

function askedFor(lower) {
  const found = /\b([a-z]+ )?(paper|document|form|letter|card|bill|statement|receipt|recipe)s?\b/.exec(lower);
  if (!found) return 'that paper';
  const before = found[1] && !/^(my|the|a|an|that|find|where|is|show|open|me|for) $/.test(found[1]) ? found[1] : '';
  const words = `${before}${found[2]}`;
  return `${/^[aeiou]/.test(words) ? 'an' : 'a'} ${words}${askedSource(lower)}`;
}

function askedSource(lower) {
  const found = /\b(from|about)\s+([a-z][a-z ]*?)\s*[?.!]*$/.exec(lower);
  if (!found) return '';
  const own = /^(my|your|her|his|the|a|an) /.test(found[2]);
  const named = own ? found[2].replace(/^my /, 'your ') : found[2].replace(/\b[a-z]/g, (first) => first.toUpperCase());
  return ` ${found[1]} ${named}`;
}

function askedNoun(lower) {
  const found = PAPER_NOUNS.exec(lower);
  return found ? found[1] : '';
}

function titleWords(doc) {
  const title = titleOf(doc);
  return PROPER_START.test(title) ? title : title.charAt(0).toLowerCase() + title.slice(1);
}

LAYER.canned((lower) => {
  const offered = state.offered;
  state.offered = null;
  if (offered && S.log.length - offered.at <= 2 && /^(no|nope|not that|that’s not it|that's not it|not it)\b/.test(lower)) {
    LAYER.open('documents');
    return `Tap Scan a paper, at the top, to add your ${offered.noun}.`;
  }
  const finding = !!state.finding && S.log.length - state.finding <= 1;
  state.finding = false;
  const asksToFind = /\b(find|where|show|open|look for|looking for)\b/.test(lower);
  if ((!finding && !asksToFind) || /\b[\w-]+\.(com|org|net|gov)\b/.test(lower)) return null;
  const match = paperNamed(lower);
  if (!match && !finding && (!PAPER_NOUNS.test(lower) || /\b(chase|e-?mail|pay)\b/.test(lower))) return null;
  stopReading();
  state.open = null;
  state.scan = null;
  state.picker = null;
  LAYER.open('documents');
  if (!match) return `I can’t find ${askedFor(lower)}. Your papers are listed here. Tap Scan a paper, at the top, to add it.`;
  const { doc } = match;
  const from = meta(doc).from;
  if (match.whole) {
    openDoc(doc.name);
    return `Here’s the ${titleWords(doc)}${from && from !== 'Susan' ? ` from ${from}` : from ? ' Susan sent' : ''}.`;
  }
  X.guide = { target: `fd-${docIndex(doc.name)}`, kind: 'point', title: 'Tap to open it' };
  const noun = askedNoun(lower);
  if (!match.whole && noun && !titleOf(doc).toLowerCase().includes(noun)) {
    state.offered = { noun, at: S.log.length };
    const wanted = [...titleOf(doc).split(' ').filter((word) => lower.includes(word.toLowerCase())), noun].join(' ');
    return `I don’t have a copy of your ${wanted}. I found your ${titleWords(doc)}. Is that what you need?`;
  }
  return `I found your ${titleWords(doc)}. Is that it? Tap it to open it.`;
});

function openScan() {
  state.scan = 'aim';
  state.kept = 0;
  state.want = null;
  state.open = null;
  state.picker = null;
  S.view = 'documents';
  X.guide = { target: 'shutter', kind: 'point' };
  X._key = null;
}

LAYER.act('scan', (want) => {
  state.scan = 'aim';
  state.kept = 0;
  state.want = SCAN_WANTS[want] ? want : null;
  state.open = null;
  X._key = null;
});
LAYER.act('scan-cancel', () => {
  const want = state.want && SCAN_WANTS[state.want];
  state.scan = null;
  state.kept = 0;
  state.want = null;
  state.wantBack = null;
  X._key = null;
  if (want) LAYER.open(want.view);
});
LAYER.act('scan-shoot', () => {
  if (state.scan !== 'aim') return false;
  state.scan = 'shown';
  state.size = SIZES.whole;
});
LAYER.act('scan-keep', () => {
  if (state.scan !== 'shown') return false;
  state.kept += 1;
  state.scan = 'kept';
});
LAYER.act('scan-again', () => {
  if (!['shown', 'kept'].includes(state.scan)) return false;
  state.scan = 'aim';
});
LAYER.act('scan-save', () => {
  if (state.scan !== 'kept') return false;
  state.scan = 'saving';
  setTimeout(() => {
    const when = monthDay(D0);
    const want = state.want;
    const name = want ? SCAN_WANTS[want].name : 'Paper you scanned';
    const unique = X.files.docs.some((doc) => doc.name === name) ? `${name} (${X.files.docs.filter((doc) => doc.name.startsWith(name)).length + 1})` : name;
    X.files.docs.unshift({ name: unique, sub: 'Scanned today', pages: state.kept });
    const scannedPaper = scanPaper(when, want);
    const kept = state.kept;
    metas.set(unique, { ...scannedPaper, pages: () => Array.from({ length: kept }, () => scannedPaper.pages()[0]), seen: false, sharedWith: [] });
    readScanIfNeeded(X.files.docs[0]);
    state.scan = null;
    state.kept = 0;
    state.want = null;
    state.wantBack = null;
    X._key = null;
    LAYER.tell({ t: 'Saved to Documents' });
    G.axTell(`Margaret scanned a paper; it is saved first in Documents as “${unique}”.`, 'You scanned a paper.');
    G.render();
  }, SAVE_SCAN_MS);
});

LAYER.dialog('documents-add', () => {
  if (!state.adding) return '';
  const left = DOWNLOADS.filter((file) => !X.files.docs.some((doc) => doc.name === file.name));
  const rows = left.map((file, index) => `<div class="a-att" style="margin-top:12px">${tileOf(file)}<div style="min-width:0"><div class="a-ttl" style="font-size:22px">${esc(titleOf(file))}</div><div class="a-sub">${esc(file.sub)}</div></div><span class="a-btns"><button class="a-btn" style="background:var(--gx-card)" data-ax="gx-doc-add-file:${index}">Add</button></span></div>`).join('');
  return `<h2 class="a-h">Add a paper from your email</h2>${rows || '<p class="a-s" style="margin:12px 0 0">There’s nothing new on this tablet to add.</p>'}<div class="a-btns"><button class="a-btn" data-ax="gx-doc-add-close">Close</button></div>`;
});
LAYER.act('doc-add', () => {
  state.adding = true;
});
LAYER.act('doc-add-close', () => {
  state.adding = false;
});
LAYER.act('doc-add-file', (index) => {
  const left = DOWNLOADS.filter((file) => !X.files.docs.some((doc) => doc.name === file.name));
  const file = left[Number(index)];
  state.adding = false;
  if (!file) return;
  G.fSave('doc', { ...file, sub: file.sub.replace('Emailed', 'Saved') });
  meta(file).seen = false;
  LAYER.tell({ t: 'Saved to Documents' });
});

function choosePaper(doc) {
  const picker = state.picker;
  state.picker = null;
  S.view = picker.returnTo;
  X._key = null;
  if (!attachForGrace({ name: titleOf(doc), health: aboutHealth(doc) })) return;
  graceEvent(`Margaret chose the paper “${titleOf(doc)}” from Documents to show you. The page says: “${spokenOf(doc)}” Tell her in one sentence what it is, then ask what she would like to do with it.`, `You chose ${titleOf(doc)}. I need the internet to look at it with you.`, `${spokenOf(doc)} What would you like to do with it?`);
}

LAYER.act('doc-pick-cancel', () => {
  const picker = state.picker;
  state.picker = null;
  if (picker) S.view = picker.returnTo;
});

LAYER.takeover('#addPop [data-add="file"]', () => {
  $('addPop').hidden = true;
  $('addB').setAttribute('aria-expanded', 'false');
  state.picker = { returnTo: S.view === 'documents' ? 'home' : S.view };
  state.open = null;
  state.scan = null;
  LAYER.open('documents');
});

let lastView = S.view;
LAYER.hook('axRender', (original) => () => {
  if (lastView === 'documents' && S.view !== 'documents') {
    stopReading();
    state.scan = null;
    state.adding = false;
    state.picker = null;
    state.from = null;
    state.deleting = false;
  }
  if (state.undo && (S.view !== 'documents' || state.open)) {
    state.undo = null;
    endUndo('gx-doc-undo');
  }
  lastView = S.view;
  if (!S.open) attached = [];
  drawAttached();
  original();
});

LAYER.rule('documents', 'Documents holds Margaret’s papers: one list over the tablet and the papers Susan shares, newest first. Ring a paper with its target (fd-0, fd-1, …). To open one, send "documents": {"open": "fd-N"}; to read the open page aloud, send "documents": {"read": true}. Say only what the page says, and only amounts and dates that are on it. On a bill, never pay: point at “Help me pay this bill” (target paybill). Her tap attaches the page and writes “Help me pay” with the paper’s name in the message box for her to send; only then help her on Chase’s website. Sharing a paper is her tap on Share.');
LAYER.rule('*', 'Photos and Documents replace the Files app: pictures are in Photos, papers in Documents. "files": {"tab": "Photos" or "Documents", "find": …} opens the right one and rings the item.');

LAYER.apply('documents', (value) => {
  const said = [];
  if (value && value.open != null) {
    const match = /^fd-(\d+)$/.exec(String(value.open));
    const doc = match ? X.files.docs[Number(match[1])] : X.files.docs.find((paper) => paper.name.toLowerCase().includes(String(value.open).toLowerCase()));
    if (doc) {
      state.picker = null;
      openDoc(doc.name);
      S.view = 'documents';
      said.push(`Opened ${titleOf(doc)}`);
    }
  }
  if (value && value.read === true && S.view === 'documents' && state.open) {
    const doc = docByName(state.open);
    if (doc) setTimeout(() => readAloud(doc), 0);
  }
  return said;
});

LAYER.hook('axApply', (original) => (out) => {
  const done = original(out);
  if (S.view === 'files') {
    S.view = X.files.tab === 'Documents' ? 'documents' : 'photos';
    state.open = null;
    X.files.view = null;
  }
  return done;
});

LAYER.hook('axRules', (original) => () => original()
  .replace(/- Files: everything Margaret saves is in the Files app \(Photos first, then Documents\)\. To find something, send "files": \{"tab":\.\.\., "find":\.\.\.\}; the Files app opens on that tab and you ring the item\./, '- Photos and Documents: what Margaret saves is in Photos (pictures) or Documents (papers). To find something, send "files": {"tab":..., "find":...}; that app opens and you ring the item.')
  .replace('Opening Files when she asks to find something is fine.', 'Opening Photos or Documents when she asks to find something is fine.')
  .replace('"email" | "files" |', '"email" | "photos" | "documents" |'));

LAYER.hook('axState', (original) => function () {
  return original.apply(this, arguments).replace('Files (everything Margaret saved): photos', 'Photos and Documents (everything Margaret saved): photos');
});

LAYER.canned((lower) => {
  for (const [event, reply] of scriptedReplies) if (lower.includes(event)) return reply;
  return null;
}, { events: true });

LAYER.canned((lower) => {
  if (/\bscan\b.*\b(paper|document|letter|bill|receipt)\b/.test(lower)) {
    openScan();
    return 'Lay the paper flat, inside the corners, then tap Take the photo.';
  }
  const asked = /\bread\b/.test(lower) && X.files.docs.find((doc) => {
    const words = titleOf(doc).toLowerCase().split(/\s+/).filter((word) => word.length > 3);
    return words.length && words.every((word) => lower.includes(word));
  });
  if (asked && gistReady(asked)) {
    openDoc(asked.name);
    S.view = 'documents';
    return `Here’s your ${titleOf(asked).toLowerCase()}. ${meta(asked).gist().replace(/ · /g, '. ')}.`;
  }
  return null;
});

LAYER.canned((lower) => {
  if (S.view !== 'documents' || /\bpay\b/.test(lower) || !/\b(paper|document|bill|letter|statement|scan)\b/.test(lower)) return null;
  const doc = state.open && docByName(state.open);
  if (S.view === 'documents' && doc && gistReady(doc)) return `This is ${titleOf(doc)}. ${meta(doc).gist().replace(/ · /g, '. ')}.`;
  return 'Your papers are in Documents. Tap Scan a paper to add a new one.';
});
