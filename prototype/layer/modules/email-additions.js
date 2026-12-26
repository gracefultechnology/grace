const { S, X, $, esc, axi, D0, addD, dLong, dRel, tLab } = G;

const CHASE_BILL = LAYER.need('chaseBill').bill;
const CHASE_EMAIL = {
  id: 'gx-chase',
  from: 'Chase',
  av: 'C:#1F3A5F',
  subj: 'Your credit card statement is ready',
  time: 'Yesterday',
  unread: false,
  folder: 'inbox',
  body: `Hello Margaret, the statement for your card ending 7731 is ready. Statement balance: $84.20. Minimum payment: $35.00. Payment due: ${CHASE_BILL.due}. Sign in at chase.com to see it or pay.`,
};
if (!X.mail.items.some((mail) => mail.id === CHASE_EMAIL.id)) {
  const afterClinic = X.mail.items.findIndex((mail) => mail.id === 'clinic') + 1;
  X.mail.items.splice(afterClinic || X.mail.items.length, 0, CHASE_EMAIL);
}

const WATER_BILL = { id: 'gx-water', payee: 'Riverside Water', site: 'riversidewater.com', amount: '$64.20', due: addD(D0, 9), answer: '', reminder: '', saidPaid: false };
const FAKE_BILL = { id: 'gx-fake-bill', address: 'billing@riversidewater-pay.co' };
if (!X.mail.items.some((mail) => mail.id === WATER_BILL.id)) {
  X.mail.items.push(
    { id: WATER_BILL.id, from: WATER_BILL.payee, av: 'R:#2F6F8F', subj: 'Your water bill is ready', time: 'Monday', unread: false, folder: 'inbox',
      body: `Hello Margaret, your water bill for the account ending 4471 is ready. Amount due: ${WATER_BILL.amount}. Due date: ${dLong(WATER_BILL.due)}.` },
    { id: FAKE_BILL.id, from: WATER_BILL.payee, av: 'R:#7A7A7A', subj: 'Your water bill is overdue', time: 'Monday', unread: false, folder: 'inbox',
      body: `Dear customer, your bill is overdue. Amount due: $389.00. Pay it today at riversidewater-pay.co.` },
  );
}
const billStory = (story, quint) => ` data-story='spec/app/bills.md, "Story: ${story}"' data-quint="${quint}"`;
const OFFER = 'See a bill that came by email, and say if it is mine';
const LIST = 'Grace keeps one record of each of my bills';
const REMIND = 'Remind me before my bill is due';
function waterRow() {
  const B = WATER_BILL;
  if (B.answer === 'no') return '';
  const head = (sub, buttons) => `<div class="a-att" data-t="mybill" style="margin-top:14px;flex-wrap:wrap"${billStory(OFFER, 'billOffered')}><span class="ft" style="color:var(--gx-site-brand)">${axi('file', 26, 2)}</span><div><div class="a-ttl" style="font-size:22px">A bill from ${B.payee} · ${B.amount} · Due ${esc(dLong(B.due))}</div><div class="a-sub">${esc(sub)}</div></div><span class="a-btns">${buttons}</span></div>`;
  if (!B.answer) return head(`Is this your bill? This email came from ${B.site}.`, `<button class="a-btn prom" data-ax="gx-mail-bill:yes" data-t="mybill-yes"${billStory(LIST, 'answerBill')}>Yes</button><button class="a-btn" data-ax="gx-mail-bill:no" data-t="mybill-no"${billStory(LIST, 'answerBill')}>Not now</button>`);
  if (B.saidPaid) return head('You told me you paid this one.', '');
  const reminded = B.reminder ? `I’ll remind you on ${dLong(addD(B.due, -3))} at 9:00 am.` : '';
  return head(`To pay, ask me to open ${B.payee} by its name.${reminded ? ` ${reminded}` : ''}`, `${B.reminder ? '' : `<button class="a-btn" data-ax="gx-mail-bill:remind" data-t="mybill-remind"${billStory(REMIND, 'keepReminder')}>Remind me 3 days before</button>`}<button class="a-btn" data-ax="gx-mail-bill:paid" data-t="mybill-paid"${billStory(LIST, 'sayPaid')}>I paid it</button>`);
}
LAYER.act('mail-bill', (choice) => {
  const B = WATER_BILL;
  const reminders = LAYER.need('reminders');
  if (choice === 'yes' || choice === 'no') B.answer = choice;
  if (choice === 'remind' && !B.reminder) B.reminder = reminders.remindOnce({ title: `${B.payee} bill, ${B.amount}`, day: addD(B.due, -3), at: 540 });
  if (choice === 'paid') {
    B.saidPaid = true;
    if (B.reminder) reminders.forget(B.reminder);
    B.reminder = '';
  }
});

const recitalMail = X.mail.items.find((mail) => mail.id === 'susan');
const recitalPhotos = X.files.photos.filter((photo) => /Lily’s recital/.test(photo.from || '')).map((photo) => photo.k);
if (recitalMail && recitalPhotos.length) recitalMail.photos = recitalPhotos;
const groupOf = (mail) => `From ${mail.from}${/^Photos from (.+)$/.test(mail.subj) ? ` · ${/^Photos from (.+)$/.exec(mail.subj)[1]}` : ''}`;
const unsaved = (mail) => (mail.photos || []).filter((key) => !X.files.photos.some((photo) => photo.k === key));

const nextTenth = () => {
  const date = new Date(D0);
  if (date.getDate() > 10) date.setMonth(date.getMonth() + 1);
  date.setDate(10);
  return date;
};
const isoDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const APPOINTMENT_EMAILS = {
  clinic: { eventId: 1, draft: () => ({ title: 'Doctor’s appointment', date: isoDate(addD(D0, 1)), time: '10:00', where: 'Main St Clinic · 214 Main Street' }), timeSaid: true },
  book: { eventId: null, draft: () => ({ title: 'Book club', date: isoDate(nextTenth()), time: '09:00', where: '' }), timeSaid: false },
};

const eventOf = (id) => (id == null ? null : X.cal.events.find((event) => event.id === id) || null);
const whenOf = (event) => (event.noTime ? `${dLong(event.day)} · time not given` : `${dRel(event.day)} at ${tLab(event.start)}`);

function calendarRow(mailId) {
  const link = APPOINTMENT_EMAILS[mailId];
  const event = eventOf(link.eventId);
  if (event && !event.draft) {
    return `<div class="a-row" role="button" tabindex="0" data-ax="gx-mail-event:${event.id}" data-t="incal" data-story='spec/app/calendars.md, "Story: Ask Grace to put an email’s appointment in my calendar"' data-quint="openSelected" style="min-height:76px;max-width:760px;margin:0 0 18px;cursor:pointer"><span style="display:flex;color:var(--gx-primary)">${axi('cal', 28, 2.2)}</span><span class="a-ttl" style="font-size:22px">On your calendar · ${esc(whenOf(event))}</span><span class="chev">${axi('chevR', 26, 2.2)}</span></div>`;
  }
  if (event && event.draft) {
    return `<div class="a-row" role="group" data-t="incal" style="min-height:76px;max-width:880px;margin:0 0 18px;gap:16px"><span style="display:flex;color:var(--gx-lavender)">${axi('cal', 28, 2.2)}</span><span class="a-ttl" style="font-size:22px;flex:1">Not on your calendar yet. Add it?</span><button class="a-btn prom" data-ax="gx-mail-draft:add" data-t="draft-add" data-story='spec/app/proposal.md, "Story: Say yes to exactly what Grace proposes for my calendar"' data-quint="agree" data-final>Yes, add it</button><button class="a-btn" data-ax="gx-mail-draft:cancel" data-t="draft-cancel" data-story='spec/app/proposal.md, "Story: Say yes to exactly what Grace proposes for my calendar"' data-quint="withdraw">No, leave it</button></div>`;
  }
  return `<div class="a-btns" style="margin:0 0 18px"><button class="a-btn" data-ax="gx-mail-addcal:${esc(mailId)}" data-t="addcal" data-story='spec/app/calendars.md, "Story: Ask Grace to put an email’s appointment in my calendar"' data-quint="storedFrom">${axi('cal', 22, 2.2)}Add to calendar</button></div>`;
}

function readerAdditions(html) {
  const mail = X.mail.items.find((item) => item.id === X.mail.read);
  if (!mail || mail.folder === 'trash') return html;
  const anchor = '<div class="a-b" data-t="mbody"';
  let out = html;
  if (APPOINTMENT_EMAILS[mail.id] && out.includes(anchor)) out = out.replace(anchor, calendarRow(mail.id) + anchor);
  if (mail.id === CHASE_EMAIL.id && !mail.scam) {
    const bill = LAYER.need('chaseBill');
    if (bill) out += `<div style="max-width:880px;margin-top:8px">${bill.row('Email')}</div>`;
  }
  if (mail.id === WATER_BILL.id) out += `<div style="max-width:880px;margin-top:8px">${waterRow()}</div>`;
  if (mail.id === FAKE_BILL.id && out.includes(anchor)) out = out.replace(anchor, `<div class="a-att" role="note" data-t="mybill-caution" style="margin:0 0 18px;max-width:880px"${billStory(OFFER, 'billOffered')}><span class="ft">${axi('mail', 26, 2)}</span><div><div class="a-ttl" style="font-size:22px">This may not be a real bill. Don’t pay it from this email.</div><div class="a-sub">It was sent by ${esc(FAKE_BILL.address)}.</div></div></div>${anchor}`);
  return out;
}

function relabelHeader() {
  const M = X.mail;
  if (M.viewer) {
    const mail = X.mail.items.find((item) => item.id === M.viewer.id);
    const count = mail.photos.length;
    G.hdr(`Photo ${M.viewer.i + 1} of ${count}`, { back: [`${mail.from}’s email`, 'vback'], actions: [{ t: 'Save to Photos', ic: 'down', prom: 1, k: 'gx-mail-save-photo' }, { t: 'Forward', ic: 'fwd', k: 'fwdphoto' }] });
    return;
  }
  if (M.pdf) {
    const mail = X.mail.items.find((item) => item.id === M.pdf);
    G.hdr(mail.files[0].name, { back: ['Clinic email', 'pdfback'], actions: [{ t: 'Save to Documents', ic: 'down', k: 'gx-mail-save-file' }] });
  }
}

const accountOf = (id) => X.acc.list.find((account) => account.id === id) || null;
const sendingAccount = (compose) => accountOf(compose.from) || accountOf(X.acc.last[compose.to]) || X.acc.list.find((account) => account.mail) || null;
const signedOutSender = () => {
  const compose = X.mail.compose;
  const account = compose && sendingAccount(compose);
  return account && !account.ok ? account : null;
};
const HELD = 'gx-held';
const waitingForSignIn = () => X.mail.items.filter((mail) => mail.gxWaitsFor && (mail.folder === 'outbox' || mail.folder === HELD));
const moveHeld = (from, to) => waitingForSignIn().forEach((mail) => {
  if (mail.folder === from) mail.folder = to;
});
let rendering = false;

function holdUntilSignedIn(html) {
  if (X.mail.compose && signedOutSender()) return html.replace('data-ax="send" data-t="send"', 'data-ax="gx-mail-send-held" data-t="send"');
  const waiting = waitingForSignIn();
  if (X.mail.folder !== 'outbox' || X.mail.read || !waiting.length) return html;
  const note = `<div class="a-s" data-t="outbox-wait" style="margin:0 0 14px">Waits here until ${esc(waiting[0].gxWaitsFor)} is signed in again.</div>`;
  return html.replace('<div style="margin-top:18px">', `<div style="margin-top:18px">${note}`);
}

LAYER.hook('mailView', (original) => () => {
  if (rendering) moveHeld(HELD, 'outbox');
  const html = original();
  if (rendering) moveHeld('outbox', HELD);
  if (S.view !== 'email') return html;
  relabelHeader();
  const reading = X.mail.items.find((item) => item.id === X.mail.read);
  const saved = reading && reading.photos && !unsaved(reading).length;
  const relabelled = holdUntilSignedIn(html.replace('data-ax="saveall" data-t="saveall">', `data-ax="${saved ? 'gx-mail-open-photos' : 'gx-mail-save-all'}" data-t="saveall">`).replace(/(<svg\b(?:(?!<svg\b)[\s\S])*?<\/svg>)?Save all to Files/, (found, icon) => (saved ? `${axi('image', 22, 2.2)}In Photos` : `${icon || ''}Save all to Photos`)));
  return X.mail.read && !X.mail.compose && !X.mail.viewer && !X.mail.pdf ? readerAdditions(relabelled) : relabelled;
});

addEventListener('click', (event) => {
  if (!event.target.closest('#apg [data-ax="send"], #apg [data-ax="gx-mail-send-held"]') || !X.mail.compose || !X.mail.compose.to) return;
  const { to } = X.mail.compose;
  const before = X.mail.items.length;
  setTimeout(() => {
    const sent = X.mail.items.length > before ? X.mail.items[X.mail.items.length - 1] : null;
    if (!sent || sent.from !== to) return;
    const service = (accountOf(sent.acct) || { name: 'Gmail' }).name;
    const said = sent.gxWaitsFor ? `Your email to ${to} isn’t sent yet. ${sent.gxWaitsFor} needs you to sign in again.` : sent.folder === 'sent' ? `${service} says your email to ${to} was sent.` : `Your email to ${to} is waiting in the Outbox. It will go when the internet is back.`;
    if (S.open) LAYER.grace(said);
    else S.log.push({ user: null, note: null, text: said });
    G.render();
  });
}, true);

let heldId = 0;
LAYER.act('mail-send-held', () => {
  const compose = X.mail.compose;
  const account = signedOutSender();
  if (!compose || !compose.to || !account) return;
  if (compose.draftId) X.mail.items = X.mail.items.filter((mail) => mail.id !== compose.draftId);
  X.acc.last[compose.to] = account.id;
  X.mail.items.push({ id: `gx-held-${++heldId}`, acct: account.id, from: compose.to, av: 'D:var(--gx-avatar-4)', subj: compose.subj || '(no subject)', time: 'Just now', folder: 'outbox', body: compose.body, gxWaitsFor: account.name });
  if (compose.replyTo) X.mail.read = null;
  X.mail.compose = null;
  X.guide = null;
  G.notice({ i: axi('alert', 30, 2.2), c: 'err', t: 'Not sent yet', l: `${account.name} needs you to sign in again.`, b: [['Sign in again', `acresign:${account.id}`, 1]], x: 'ntcx' }, 0);
  G.axTell(`Margaret tapped Send, but ${account.name} is signed out: the email to ${compose.to} is waiting in Outbox, not sent.`, `You tapped Send. Your email to ${compose.to} is waiting.`);
});

LAYER.hook('axRender', (original) => () => {
  waitingForSignIn().filter((mail) => (accountOf(mail.acct) || {}).ok).forEach((mail) => {
    delete mail.gxWaitsFor;
  });
  moveHeld('outbox', HELD);
  rendering = true;
  try {
    original();
  } finally {
    rendering = false;
    moveHeld(HELD, 'outbox');
  }
  keepSendAboveDock();
});
if ($('gwin') && window.ResizeObserver) new ResizeObserver(() => keepSendAboveDock()).observe($('gwin'));

function keepSendAboveDock() {
  const page = $('apg');
  const dock = $('gwin');
  if (!page || !dock || S.view !== 'email' || !X.mail.compose || !X.guide || X.guide.target !== 'send' || !S.open || S.expanded || dock.hidden) return;
  const send = page.querySelector('[data-t="send"]');
  const dockBox = dock.getBoundingClientRect();
  if (!send || !dockBox.height) return;
  const scale = page.getBoundingClientRect().height / page.offsetHeight || 1;
  const over = (send.getBoundingClientRect().bottom - dockBox.top) / scale + 16;
  if (over > 0) page.scrollTop += over;
}

LAYER.hook('axState', (original) => function () {
  const text = original.apply(this, arguments);
  if (S.view !== 'email' || !X.mail.read || X.mail.compose || X.mail.viewer || X.mail.pdf) return text.replace('Save all to Files button', 'Save all to Photos button');
  const mail = X.mail.items.find((item) => item.id === X.mail.read);
  const extra = [];
  if (mail && APPOINTMENT_EMAILS[mail.id]) {
    const event = eventOf(APPOINTMENT_EMAILS[mail.id].eventId);
    extra.push(event && !event.draft ? `Under the subject: “On your calendar · ${whenOf(event)}” (target incal; tapping it opens the event).` : event ? 'Under the subject: a draft of this appointment is waiting for her yes.' : 'Under the subject: an “Add to calendar” button (target addcal).');
  }
  if (mail && mail.id === WATER_BILL.id) extra.push(WATER_BILL.answer === 'no' ? '' : WATER_BILL.saidPaid ? 'Under the email: “You told me you paid this one.” The website has not said so.' : WATER_BILL.answer ? `Under the email: a bill from ${WATER_BILL.payee}, ${WATER_BILL.amount}, she said it is hers, with “I paid it” (target mybill-paid)${WATER_BILL.reminder ? '' : ' and “Remind me 3 days before” (target mybill-remind)'}.` : `Under the email: a bill from ${WATER_BILL.payee}, ${WATER_BILL.amount}. “Is this your bill?” Yes (target mybill-yes) or Not now (target mybill-no). Only her own tap answers.`);
  if (mail && mail.id === FAKE_BILL.id) extra.push('Above the email: “This may not be a real bill. Don’t pay it from this email.”');
  if (mail && mail.id === CHASE_EMAIL.id) {
    const bill = LAYER.need('chaseBill');
    extra.push(bill && bill.result() ? `Under the email: ${bill.result()}.` : bill && bill.unconfirmed() ? `Under the email: “A bill from Chase · ${CHASE_BILL.amount} · Sent ${tLab(CHASE_BILL.submittedAt)}, not confirmed yet” with a “Check with Chase” button (target checkchase). ${bill.unconfirmed()}` : `Under the email: “A bill from Chase · ${CHASE_BILL.amount} ${CHASE_BILL.dueWords()}” with a “Help me pay this bill” button (target paybill).`);
  }
  return text.replace('Save all to Files button', 'Save all to Photos button') + (extra.length ? ` ${extra.join(' ')}` : '');
});

LAYER.act('mail-save-all', () => {
  const mail = X.mail.items.find((item) => item.id === X.mail.read);
  if (!mail || !mail.photos) return;
  const fresh = unsaved(mail);
  fresh.forEach((key) => G.fSave('photo', { k: key, from: groupOf(mail) }));
  LAYER.tell({ t: `${fresh.length} new ${fresh.length === 1 ? 'photo' : 'photos'} saved to Photos` });
});
LAYER.act('mail-open-photos', () => {
  LAYER.open('photos');
  return false;
});
LAYER.act('mail-save-photo', () => {
  const viewer = X.mail.viewer;
  const mail = viewer && X.mail.items.find((item) => item.id === viewer.id);
  if (!mail) return;
  G.fSave('photo', { k: mail.photos[viewer.i], from: groupOf(mail) });
  LAYER.tell({ t: 'Saved to Photos' });
  return false;
});
LAYER.act('mail-save-file', () => {
  const mail = X.mail.items.find((item) => item.id === X.mail.pdf);
  if (!mail) return;
  G.fSave('doc', { name: mail.files[0].name, sub: `From ${mail.from} · Saved today`, pages: 2 });
  LAYER.tell({ t: 'Saved to Documents' });
  return false;
});

LAYER.act('mail-event', (id) => {
  const event = eventOf(Number(id));
  if (!event) return;
  S.view = 'calendar';
  X.cal.sel = event.day;
  X.cal.anchor = event.day;
  X.cal.detail = event.id;
  X.cal.form = null;
  X.guide = null;
  X._key = null;
});

LAYER.act('mail-draft', (choice) => {
  const event = X.cal.draft;
  if (!event) return;
  LAYER.call.axApply({ calendar: choice === 'add' ? { add: true } : { cancel: true } });
  if (choice !== 'add') Object.values(APPOINTMENT_EMAILS).forEach((link) => {
    if (link.eventId === event.id) link.eventId = null;
  });
  LAYER.tell(choice === 'add' ? { t: `Added to your calendar · ${whenOf(event)}`, l: event.title } : { i: axi('x', 30, 2.2), c: '', t: 'Not added', l: event.title });
});

LAYER.act('mail-addcal', (mailId) => {
  const link = APPOINTMENT_EMAILS[mailId];
  if (!link) return;
  const draft = link.draft();
  LAYER.call.axApply({ calendar: { draft } });
  const event = X.cal.draft;
  if (!event) return;
  link.eventId = event.id;
  if (!link.timeSaid) event.noTime = true;
  const question = link.timeSaid
    ? `Shall I add ${event.title} on ${dLong(event.day)} at ${tLab(event.start)} to your calendar?`
    : `The email says the 10th but not the time. Shall I add ${event.title} on ${dLong(event.day)}, with no time?`;
  const chips = ['Yes, add it', 'No, leave it'];
  const share = LAYER.need('familyShare');
  share.graceBeside(question, chips);
  S.history.splice(S.history.length - 1, 0, { role: 'user', content: `[Event] Margaret tapped “Add to calendar” on the email “${(X.mail.items.find((mail) => mail.id === mailId) || {}).subj}”. A draft is on her calendar, not added yet.` });
});

LAYER.hook('axRender', (original) => () => {
  original();
  X.cal.events.filter((event) => event.noTime).forEach((event) => {
    document.querySelectorAll(`#screen [data-t="ev${event.id}"] .a-when span`).forEach((label) => {
      if (label.textContent !== 'No time') label.textContent = 'No time';
    });
  });
});

const WRITE_TO = [
  /^\s*(?:please\s+)?(?:send|write)\s+(?:to\s+)?(susan|david|lily)\s+(?:a|an)\s+(?:message|email|note)\b[\s,:]*(?:(?:that|saying)\s+)?(.*)$/i,
  /^\s*(?:please\s+)?(?:send|write)\s+(?:a|an)\s+(?:message|email|note)\s+to\s+(susan|david|lily)\b[\s,:]*(?:(?:that|saying)\s+)?(.*)$/i,
  /^\s*(?:please\s+)?(?:text|message|tell|write(?: to)?|email)\s+(susan|david|lily)\b[\s,:]*(?:that\s+)?(.*)$/i,
];
const RECIPIENT_PRONOUNS = { Susan: 'she', Lily: 'she', David: 'he' };
const OBJECT_ENDS = /^(?:[.,!?;]|$|\s+(?:on|at|in|soon|today|tomorrow|tonight|this|next|again|too|so|very|and|a lot|lots|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b)/i;

function toRecipient(said, name) {
  const pronoun = RECIPIENT_PRONOUNS[name];
  const object = pronoun === 'she' ? 'her' : 'him';
  return said
    .replace(new RegExp(`\\b${pronoun} is\\b`, 'gi'), 'you are')
    .replace(new RegExp(`\\b${pronoun}(?:’s|'s)\\b`, 'gi'), 'you’re')
    .replace(new RegExp(`\\b${pronoun}(?:’ll|'ll| will)\\b`, 'gi'), 'you’ll')
    .replace(new RegExp(`\\b${pronoun}\\b`, 'gi'), 'you')
    .replace(new RegExp(`\\b${object}self\\b`, 'gi'), 'yourself')
    .replace(new RegExp(`\\b${object}\\b(?=(.*))`, 'gi'), (word, rest) => (pronoun === 'he' || OBJECT_ENDS.test(rest) ? 'you' : 'your'))
    .replace(pronoun === 'he' ? /\bhis\b/gi : /(?!)/, 'your');
}

const BARE_SEND = /^\s*(?:please\s+)?(?:send|post|mail)(?:\s+(?:it|this|the email|my email))?(?:\s+now)?\s*[.!?]?\s*$/;
const SAYS_YES = /^\s*(?:yes|yeah|yep|ok(?:ay)?|sure|go ahead|that(?:’|')?s (?:good|right|fine))\b(?:,?\s*(?:please|send it|it looks (?:good|right)))?\s*[.!?]?\s*$/;

LAYER.canned((lower) => {
  const draft = S.view === 'email' && X.mail.compose && X.mail.compose.body ? X.mail.compose : null;
  if (draft && /^\s*(?:please\s+)?(?:send|post|mail)\b/.test(lower)) X.guide = null;
  if (!draft || !(BARE_SEND.test(lower) || SAYS_YES.test(lower) || new RegExp(`^\\s*(?:please\\s+)?send (?:it|this|the email) to ${String(draft.to).toLowerCase()}\\W*$`).test(lower))) return null;
  X.guide = { target: 'send', kind: 'point' };
  G.setExpanded(false);
  return 'Only you can send it. Tap Send.';
});

LAYER.canned((lower, text) => {
  const found = WRITE_TO.map((pattern) => pattern.exec(text)).find(Boolean);
  if (!found) return null;
  const name = found[1][0].toUpperCase() + found[1].slice(1).toLowerCase();
  const said = toRecipient(found[2].trim().replace(/^i\b/, 'I').replace(/\bi\b/g, 'I'), name);
  const body = said ? `${said[0].toUpperCase()}${said.slice(1)}${/[.!?]$/.test(said) ? '' : '.'}` : '';
  S.view = 'email';
  X.mail.read = null;
  X.mail.viewer = null;
  X.mail.pdf = null;
  X.mail.compose = { to: name, cc: [], bcc: [], subj: '', body, att: [] };
  X.guide = body ? { target: 'send', kind: 'point' } : null;
  X._key = null;
  if (body && S.open) G.setExpanded(false);
  return body ? `Here’s your email to ${name}: “${body}” Tap Send when it looks right.` : `What would you like to say to ${name}?`;
});

LAYER.canned((lower) => {
  const draft = X.cal.draft;
  if (!draft) return null;
  if (/^\s*(yes|yeah|yep|please)\b/.test(lower) && !/\bno\b/.test(lower)) {
    draft.draft = false;
    X.cal.draft = null;
    G.axTell(`Margaret said yes: ${draft.title} is on her calendar for ${dLong(draft.day)}${draft.noTime ? ', with no time' : ''}.`, `You added ${draft.title}.`);
    return `Added ${draft.title} to ${dLong(draft.day).split(',')[0]}.`;
  }
  if (/^\s*(no|not now|leave it)\b/.test(lower)) {
    X.cal.events = X.cal.events.filter((event) => event !== draft);
    X.cal.draft = null;
    return 'All right, I’ve left it off your calendar.';
  }
  return null;
});

let phoneAllowsGoogle = false;
let googleSignInFor = null;
const connectedGmail = () => X.acc.list.find((account) => account.prov === 'Gmail' && account.ok) || null;
addEventListener('click', (event) => {
  const control = event.target.closest('[data-ax]');
  if (!control || !X.acc) return;
  const action = control.dataset.ax;
  phoneAllowsGoogle = action === 'phone:allow' && !!X.acc.link && !X.acc.link.resign;
  if (/^(aclink|acadd|acrmyes|acresign|phone)/.test(action) || (googleSignInFor && X.acc.page !== googleSignInFor)) googleSignInFor = null;
}, true);

LAYER.hook('setView', (original) => () => {
  if (phoneAllowsGoogle && !X.acc.link && connectedGmail()) {
    phoneAllowsGoogle = false;
    googleSignInFor = connectedGmail().id;
  }
  const html = original();
  if (!googleSignInFor || X.set.page !== 'Email & calendar' || X.acc.page !== googleSignInFor) return html;
  return html.replace('<div class="a-h2" style="margin:24px 0 10px">Use on this tablet', `<div class="a-s" role="status" data-t="google-sign-in" data-story='spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"' data-quint="googleSignInTold" style="margin:18px 0 0">You can now also sign in to Grace with Google.</div>$&`);
});

LAYER.rule('settings', 'Email & calendar: when connecting Gmail also added Google as a way to sign in to Grace, the page says “You can now also sign in to Grace with Google.” (target google-sign-in). Say it once and plainly. When it is not there, do not say she can sign in with Google.');

LAYER.rule('email', 'In an email about an appointment, a row under the subject says “On your calendar · …” (target incal), or there is an “Add to calendar” button (target addcal) that makes a draft for her yes. Never add it without her yes. A bill email shows “Help me pay this bill” (target paybill); point at it, never pay. Saving photos goes to Photos and saving a paper goes to Documents.');
