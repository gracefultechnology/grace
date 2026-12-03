const { S, X, esc, axi, D0, addD, dLong, dRel, tLab } = G;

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
    return `<div class="a-row" role="button" tabindex="0" data-ax="gx-mail-event:${event.id}" data-t="incal" style="min-height:76px;max-width:760px;margin:0 0 18px;cursor:pointer"><span style="display:flex;color:var(--gx-primary)">${axi('cal', 28, 2.2)}</span><span class="a-ttl" style="font-size:22px">In your calendar · ${esc(whenOf(event))}</span><span class="chev">${axi('chevR', 26, 2.2)}</span></div>`;
  }
  if (event && event.draft) {
    return `<div class="a-row" role="group" data-t="incal" style="min-height:76px;max-width:880px;margin:0 0 18px;gap:16px"><span style="display:flex;color:var(--gx-lavender)">${axi('cal', 28, 2.2)}</span><span class="a-ttl" style="font-size:22px;flex:1">Not in your calendar yet. Add it?</span><button class="a-btn prom" data-ax="gx-mail-draft:add" data-t="draft-add" data-final>Yes, add it</button><button class="a-btn" data-ax="gx-mail-draft:cancel" data-t="draft-cancel">No, leave it</button></div>`;
  }
  return `<div class="a-btns" style="margin:0 0 18px"><button class="a-btn" data-ax="gx-mail-addcal:${esc(mailId)}" data-t="addcal">${axi('cal', 22, 2.2)}Add to calendar</button></div>`;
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

LAYER.hook('mailView', (original) => () => {
  const html = original();
  if (S.view !== 'email') return html;
  relabelHeader();
  const relabelled = html.replace('data-ax="saveall" data-t="saveall">', 'data-ax="gx-mail-save-all" data-t="saveall">').replace('Save all to Files', 'Save all to Photos');
  return X.mail.read && !X.mail.compose && !X.mail.viewer && !X.mail.pdf ? readerAdditions(relabelled) : relabelled;
});

LAYER.hook('axState', (original) => function () {
  const text = original.apply(this, arguments);
  if (S.view !== 'email' || !X.mail.read || X.mail.compose || X.mail.viewer || X.mail.pdf) return text.replace('Save all to Files button', 'Save all to Photos button');
  const mail = X.mail.items.find((item) => item.id === X.mail.read);
  const extra = [];
  if (mail && APPOINTMENT_EMAILS[mail.id]) {
    const event = eventOf(APPOINTMENT_EMAILS[mail.id].eventId);
    extra.push(event && !event.draft ? `Under the subject: “In your calendar · ${whenOf(event)}” (target incal; tapping it opens the event).` : event ? 'Under the subject: a draft of this appointment is waiting for her yes.' : 'Under the subject: an “Add to calendar” button (target addcal).');
  }
  if (mail && mail.id === CHASE_EMAIL.id) {
    const bill = LAYER.need('chaseBill');
    extra.push(bill && bill.result() ? `Under the email: ${bill.result()}.` : `Under the email: “A bill from Chase · ${CHASE_BILL.amount} ${CHASE_BILL.dueWords()}” with a “Help me pay this bill” button (target paybill).`);
  }
  return text.replace('Save all to Files button', 'Save all to Photos button') + (extra.length ? ` ${extra.join(' ')}` : '');
});

LAYER.act('mail-save-all', () => {
  const mail = X.mail.items.find((item) => item.id === X.mail.read);
  if (!mail || !mail.photos) return;
  mail.photos.forEach((key) => G.fSave('photo', { k: key, from: `From ${mail.from}` }));
  LAYER.tell({ t: `${mail.photos.length} photos saved to Photos` });
  return false;
});
LAYER.act('mail-save-photo', () => {
  const viewer = X.mail.viewer;
  const mail = viewer && X.mail.items.find((item) => item.id === viewer.id);
  if (!mail) return;
  G.fSave('photo', { k: mail.photos[viewer.i], from: `From ${mail.from}` });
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

const WRITE_TO = /^\s*(?:text|message|tell|write(?: to)?|email)\s+(susan|david|lily)\b[\s,:]*(?:that\s+)?(.*)$/i;

LAYER.canned((lower, text) => {
  const found = WRITE_TO.exec(text);
  if (!found) return null;
  const name = found[1][0].toUpperCase() + found[1].slice(1).toLowerCase();
  const said = found[2].trim().replace(/^i\b/, 'I').replace(/\bi\b/g, 'I');
  const body = said ? `${said[0].toUpperCase()}${said.slice(1)}${/[.!?]$/.test(said) ? '' : '.'}` : '';
  S.view = 'email';
  X.mail.read = null;
  X.mail.viewer = null;
  X.mail.pdf = null;
  X.mail.compose = { to: name, cc: [], bcc: [], subj: '', body, att: [] };
  X.guide = body ? { target: 'send', kind: 'point' } : null;
  X._key = null;
  return body ? `I wrote to ${name}: “${body}” Tap Send.` : `What would you like to say to ${name}?`;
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

LAYER.rule('email', 'In an email about an appointment, a row under the subject says “In your calendar · …” (target incal), or there is an “Add to calendar” button (target addcal) that makes a draft for her yes. Never add it without her yes. A bill email shows “Help me pay this bill” (target paybill); point at it, never pay. Saving photos goes to Photos and saving a paper goes to Documents.');
