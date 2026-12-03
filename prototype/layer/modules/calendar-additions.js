const { S, X, $, esc, axi, tLab, dLong, dRel, sameD, D0 } = G;

const GETTING_THERE = [['car', 'Car service'], ['caregiver', 'Susan drives'], ['self', 'I’ll get there myself']];
const LATER_STEPS = { 'Day before': ['day', 'hour', 'quarter'], '1 hour before': ['hour', 'quarter'], No: ['day'] };
const LATER_TOLD = { hour: 'I’ll remind you again 1 hour before', quarter: 'I’ll remind you again 15 minutes before' };
const BANNER_EVENT = 1;
const laterSteps = new Map();
let lastAdded = null;

const eventOf = (id) => X.cal.events.find((event) => event.id === id) || null;
const placeOf = (event) => String(event.where || '').split(' · ')[0];
const rideBooked = (event) => !!(event.ride && event.ride.ref);
const gettingThereLabel = (event) => (GETTING_THERE.find(([key]) => key === event.getThere) || [null, 'Not chosen yet'])[1];

const lunch = eventOf(2);
if (lunch) lunch.getThere = 'caregiver';

function laterStep(event) {
  const steps = LATER_STEPS[event.remind] || LATER_STEPS.No;
  const kept = laterSteps.get(event.id);
  const index = kept && kept.remind === event.remind ? kept.index : 0;
  return { steps, index, step: steps[Math.min(index, steps.length - 1)], last: index >= steps.length - 1 };
}

function bannerWhen(event, step) {
  if (step === 'hour') return `In 1 hour, at ${tLab(event.start)}`;
  if (step === 'quarter') return `In 15 minutes, at ${tLab(event.start)}`;
  return `${dRel(event.day)} at ${tLab(event.start)}`;
}

function bannerWhere(event) {
  if (rideBooked(event)) return `Ride at ${tLab(event.ride.pickup)}`;
  if (event.getThere === 'car') return 'No ride yet';
  return placeOf(event);
}

function rewriteBanner() {
  const pill = $('axBan').querySelector('.ntc');
  const event = eventOf(BANNER_EVENT);
  if (!pill || !event || X.ntc || !X.banner || !pill.querySelector('[data-ax="bandetail"]')) return;
  const { step, last } = laterStep(event);
  const line = pill.querySelector('.nt span');
  const words = `${bannerWhen(event, step)} · ${bannerWhere(event)}`;
  if (line && line.textContent !== words) line.textContent = words;
  const later = pill.querySelector('.nb[data-ax="bandismiss"]');
  if (later && last) later.remove();
}

function gettingThereRow(event) {
  const choices = GETTING_THERE.map(([key, label]) => `<button class="spdo${event.getThere === key ? ' sel' : ''}" data-ax="gx-cal-getthere:${event.id}:${key}" aria-pressed="${event.getThere === key}">${esc(label)}</button>`).join('');
  const ride = rideBooked(event) ? `<div class="a-b" style="display:flex;align-items:center;gap:16px;margin-top:14px"><span style="color:var(--gx-primary);display:flex">${axi('clock', 28, 2)}</span>Ride at ${esc(tLab(event.ride.pickup))}</div>` : '';
  return `<div class="a-b" data-t="cal-getthere" style="display:flex;align-items:center;gap:16px;margin-top:16px"><span style="color:var(--gx-primary);display:flex">${axi('car', 28, 2)}</span>Getting there</div><div class="a-seg" style="margin:12px 0 0;flex-wrap:wrap;background:var(--gx-accent)" role="group" aria-label="Getting there">${choices}</div>${ride}`;
}

function rideButton(event) {
  if (rideBooked(event)) return `<button class="a-btn" data-ax="gx-cal-ride:${event.id}" data-t="cal-ride">${axi('car', 22, 2.2)}See the ride</button>`;
  if (event.getThere && event.getThere !== 'car') return '';
  return `<button class="a-btn prom" data-ax="gx-cal-ride:${event.id}" data-t="cal-ride">${axi('car', 22, 2.2)}Get a ride</button>`;
}

function addToDetail(page, event) {
  const panel = page.querySelector('.a-panel');
  const buttons = page.querySelector('.a-btns');
  if (!panel || !buttons || panel.querySelector('[data-t="cal-getthere"]')) return;
  if (event.where) {
    panel.insertAdjacentHTML('beforeend', gettingThereRow(event));
    buttons.insertAdjacentHTML('afterbegin', rideButton(event));
  }
  if (event.note && event.acct === 'gmail' && X.mail.items.some((mail) => mail.id === 'clinic')) {
    const note = [...panel.children].find((child) => child.textContent === event.note);
    if (note) {
      note.setAttribute('data-ax', 'gx-cal-note');
      note.setAttribute('role', 'button');
      note.setAttribute('tabindex', '0');
      note.style.cursor = 'pointer';
      note.insertAdjacentHTML('beforeend', `<span class="chev" style="margin-left:auto;color:var(--gx-chevron);display:flex">${axi('chevR', 26, 2.4)}</span>`);
    }
  }
}

function addSummary(page) {
  const reminders = LAYER.need('reminders');
  const heading = page.querySelector('h3.a-h');
  if (!reminders || !heading || page.querySelector('[data-t="rem-summary"]')) return;
  const day = X.cal.sel;
  const summary = reminders.summary(day);
  if (!summary) return;
  const label = sameD(day, D0) ? 'Today' : dLong(day).slice(0, 3);
  heading.parentElement.insertAdjacentHTML('afterend', `<div class="a-row" data-ax="gx-cal-reminders" data-t="rem-summary"><div class="a-when"><b>${esc(label)}</b><span style="display:flex;justify-content:center;color:var(--gx-primary)">${axi('bell', 26, 2)}</span></div><span class="a-bar${summary.alert ? ' red' : ''}"></span><div style="min-width:0"><div class="a-ttl">Reminders</div><div class="a-sub">${esc(summary.sub)}</div></div><span class="chev">${axi('chevR', 26, 2.4)}</span></div><div style="height:12px"></div>`);
}

function addRideLines(page) {
  for (const event of X.cal.events) {
    if (!rideBooked(event)) continue;
    page.querySelectorAll(`[data-t="ev${event.id}"] .a-sub`).forEach((sub) => {
      if (sub.nextElementSibling && sub.nextElementSibling.dataset.gxRide) return;
      sub.insertAdjacentHTML('afterend', `<div class="a-sub" data-gx-ride="1">Ride at ${esc(tLab(event.ride.pickup))}</div>`);
    });
  }
}

LAYER.hook('axRender', (original) => () => {
  original();
  if (S.view !== 'calendar' || X.cal.form) return;
  const page = $('apg');
  if (X.cal.detail) {
    const event = eventOf(X.cal.detail);
    if (event) addToDetail(page, event);
    return;
  }
  if (X.cal.mode === 'week') addSummary(page);
  addRideLines(page);
});

LAYER.hook('drawBanner', (original) => () => {
  original();
  rewriteBanner();
});

LAYER.hook('axState', (original) => function calendarContext() {
  const state = original.apply(this, arguments);
  const event = S.view === 'calendar' && X.cal.detail && !X.cal.form ? eventOf(X.cal.detail) : null;
  if (!event || !event.where) return state;
  const ride = rideBooked(event) ? `a ride is booked, pickup ${tLab(event.ride.pickup)}; See the ride (cal-ride)` : event.getThere && event.getThere !== 'car' ? 'no ride needed' : 'no ride yet; Get a ride button = cal-ride (it opens Rides with a draft; Margaret books there herself)';
  return `Appointment detail extras: Getting there (target cal-getthere) is “${gettingThereLabel(event)}”; ${ride}. ${state}`;
});

LAYER.takeover('#axBan .nb[data-ax="bandismiss"]', () => {
  const event = eventOf(BANNER_EVENT);
  X.banner = null;
  X._nk = '';
  if (event) {
    const { index, steps } = laterStep(event);
    const next = Math.min(index + 1, steps.length - 1);
    laterSteps.set(event.id, { remind: event.remind, index: next });
    if (next > index) LAYER.tell({ t: LATER_TOLD[steps[next]], l: event.title, i: axi('bell', 30, 2.2), c: '' });
  }
  G.render();
});

LAYER.act('cal-getthere', (value) => {
  const [id, key] = value.split(':');
  const event = eventOf(Number(id));
  if (!event) return;
  event.getThere = key;
  G.axTell(`Margaret chose “${gettingThereLabel(event)}” for getting to ${event.title}.`, `Getting there: ${gettingThereLabel(event)}.`);
});

LAYER.act('cal-ride', (id) => {
  const event = eventOf(Number(id));
  if (!event) return;
  const rides = LAYER.need('rides');
  if (rides && rides.draftFor) rides.draftFor({ eventId: event.id, title: event.title, place: event.where, who: event.who || '', day: event.day, start: event.start, end: event.end });
  else LAYER.open('rides');
});

LAYER.act('cal-reminders', () => {
  const reminders = LAYER.need('reminders');
  if (reminders) reminders.open(null);
  else LAYER.open('reminders');
  return false;
});

LAYER.act('cal-note', () => {
  X.cal.detail = null;
  X.mail.read = 'clinic';
  X.mail.compose = null;
  X.mail.folder = 'inbox';
  const mail = X.mail.items.find((item) => item.id === 'clinic');
  if (mail) mail.unread = false;
  S.view = 'email';
  X._key = null;
});

LAYER.apply('getting_there', (value) => {
  const event = S.view === 'calendar' && X.cal.detail ? eventOf(X.cal.detail) : null;
  const key = (GETTING_THERE.find(([entry, label]) => entry === value || label === value) || [])[0];
  if (!event || !key) return [];
  event.getThere = key;
  X.guide = { target: key === 'car' && !rideBooked(event) ? 'cal-ride' : 'cal-getthere', kind: key === 'car' ? 'instruction' : 'point', title: key === 'car' ? 'Tap Get a ride' : '' };
  return [`Getting there: ${gettingThereLabel(event)}`];
});

LAYER.rule('calendar', 'Each day in the Calendar has one “Reminders” row (target rem-summary); reminders are never calendar entries. It opens the Reminders app.');
LAYER.rule('calendar', 'In an appointment’s detail, “Getting there” chooses Car service, Susan drives, or I’ll get there myself. To set it when she tells you, send "getting_there": "car" | "caregiver" | "self". “Get a ride” (cal-ride) opens Rides with a draft for that appointment; she books there herself. Never say a ride is booked unless the detail shows “Ride at …”.');

LAYER.provide('calendar', {
  appointments: () => X.cal.events.filter((event) => !event.draft).map((event) => ({ id: event.id, title: event.title, day: event.day, start: event.start, end: event.end, where: event.where, who: event.who || '', getThere: event.getThere || null, ride: event.ride || null })),
  linkRide: (eventId, ride) => {
    const event = eventOf(eventId);
    if (event) event.ride = { pickup: ride.pickup, ref: ride.ref || null };
  },
  clearRide: (eventId) => {
    const event = eventOf(eventId);
    if (event) delete event.ride;
  },
  add: (entry) => {
    const event = { id: Math.max(0, ...X.cal.events.map((item) => item.id)) + 100, remind: '1 hour before', repeat: 'Never', where: '', ...entry };
    X.cal.events.push(event);
    LAYER.tell({ t: 'Added to your calendar', l: `${event.title} · ${dRel(event.day)} at ${tLab(event.start)}`, i: axi('cal', 30, 2.2), b: [['Undo', 'gx-cal-undo-add', true]] }, 10000);
    lastAdded = event.id;
    return event.id;
  },
});

LAYER.act('cal-undo-add', () => {
  X.cal.events = X.cal.events.filter((event) => event.id !== lastAdded);
  lastAdded = null;
  X.ntc = null;
  X._nk = '';
});
