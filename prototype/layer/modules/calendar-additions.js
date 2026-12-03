const { S, X, $, esc, axi, tLab, dLong, dRel, sameD, D0 } = G;

const GETTING_THERE = [['car', 'Get a ride'], ['caregiver', 'Ask Susan to drive'], ['self', 'I’ll get there myself']];
const CHOSEN = { car: 'Ride', caregiver: 'Susan is driving you', self: 'You’ll get there yourself' };
const LATER_STEPS = { 'Day before': ['day', 'hour', 'quarter'], '1 hour before': ['hour', 'quarter'], No: ['day'] };
const LATER_TOLD = { hour: 'I’ll remind you again 1 hour before', quarter: 'I’ll remind you again 15 minutes before' };
const BANNER_EVENT = 1;
const laterSteps = new Map();
let lastAdded = null;

const eventOf = (id) => X.cal.events.find((event) => event.id === id) || null;
const placeOf = (event) => String(event.where || '').split(' · ')[0];
const rideBooked = (event) => !!(event.ride && event.ride.ref);
const gettingThereLabel = (event) => event.driveAsk === 'asking' ? 'Waiting for Susan' : CHOSEN[event.getThere] || 'Not chosen yet';
const herName = () => (LAYER.need('companion') && LAYER.need('companion').callsHer ? LAYER.need('companion').callsHer() : 'Mom');
const dayName = (day) => day.toLocaleDateString('en-US', { weekday: 'long' });

const moduleStyle = document.createElement('style');
moduleStyle.id = 'gx-style-calendar-additions';
moduleStyle.textContent = `
.gx-cal-go{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.gx-cal-go .spdo{flex:1 1 0;min-width:200px;height:auto;min-height:64px;padding:10px 18px;border-radius:22px;background:var(--gx-accent);color:var(--gx-foreground);font-weight:500;line-height:24px}
.gx-cal-go .spdo.sel{background:var(--gx-background);color:var(--gx-primary);font-weight:700;box-shadow:inset 0 0 0 3px var(--gx-primary)}
.gx-cal-go .spdo svg{flex:none}
.gx-cal-caption{display:flex;align-items:center;gap:12px;margin-top:12px}
.gx-cal-caption svg{flex:none;color:var(--gx-primary)}
`;
document.head.append(moduleStyle);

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

function chosenKey(event) {
  return event.driveAsk === 'asking' ? 'caregiver' : event.getThere;
}

function choiceLabel(event, key, label) {
  if (key === 'car' && rideBooked(event)) return 'See the ride';
  if (key === 'caregiver' && event.getThere === 'caregiver') return 'Susan drives';
  return label;
}

function captionOf(event) {
  if (event.driveAsk === 'asking') return ['clock', 'Waiting for Susan. She’ll answer on her phone.'];
  if (event.driveAsk === 'notNow' && event.getThere !== 'caregiver') return ['alert', 'Susan can’t drive you this time.'];
  if (event.getThere === 'car') return rideBooked(event) ? ['clock', `Your ride is booked. Pickup ${tLab(event.ride.pickup)}.`] : ['car', 'No ride booked yet.'];
  if (event.getThere === 'caregiver') return ['check', 'Susan is driving you.'];
  if (event.getThere === 'self') return ['check', 'You’ll get there yourself.'];
  return null;
}

function gettingThereRow(event) {
  const chosen = chosenKey(event);
  const choices = GETTING_THERE.map(([key, label]) => `<button class="spdo${chosen === key ? ' sel' : ''}" data-ax="gx-cal-getthere:${event.id}:${key}" data-t="cal-getthere-${key}" aria-pressed="${chosen === key}">${chosen === key ? axi('check', 24, 2.6) : ''}${esc(choiceLabel(event, key, label))}</button>`).join('');
  const caption = captionOf(event);
  return `<div class="a-b" data-t="cal-getthere" style="display:flex;align-items:center;gap:16px;margin-top:16px"><span style="color:var(--gx-primary);display:flex">${axi('car', 28, 2)}</span>Getting there</div><div class="gx-cal-go" role="group" aria-label="Getting there">${choices}</div>${caption ? `<div class="a-b gx-cal-caption" role="status">${axi(caption[0], 26, 2.2)}<span>${esc(caption[1])}</span></div>` : ''}`;
}

function addToDetail(page, event) {
  const panel = page.querySelector('.a-panel');
  const buttons = page.querySelector('.a-btns');
  if (!panel || !buttons || panel.querySelector('[data-t="cal-getthere"]')) return;
  if (event.where) panel.insertAdjacentHTML('beforeend', gettingThereRow(event));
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
  const ride = rideBooked(event) ? `a ride is booked, pickup ${tLab(event.ride.pickup)}; See the ride = cal-getthere-car` : event.getThere && event.getThere !== 'car' ? 'no ride needed' : 'no ride yet; Get a ride = cal-getthere-car (it opens Rides with a draft; Margaret books there herself)';
  return `Appointment detail extras: Getting there is “${gettingThereLabel(event)}” (choices cal-getthere-car Get a ride, cal-getthere-caregiver Ask Susan to drive, cal-getthere-self I’ll get there myself); ${ride}. ${state}`;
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

function openRide(event) {
  const rides = LAYER.need('rides');
  if (rides && rides.draftFor) rides.draftFor({ eventId: event.id });
  else LAYER.open('rides');
}

LAYER.act('cal-getthere', (value) => {
  const [id, key] = value.split(':');
  const event = eventOf(Number(id));
  if (!event || !GETTING_THERE.some(([entry]) => entry === key)) return;
  if (key === 'car') {
    event.getThere = 'car';
    event.driveAsk = null;
    openRide(event);
    return;
  }
  if (key === 'caregiver') {
    if (event.getThere !== 'caregiver' && event.driveAsk !== 'asking') event.driveAsk = 'asking';
    return;
  }
  event.getThere = key;
  event.driveAsk = null;
  G.axTell(`Margaret chose “${gettingThereLabel(event)}” for getting to ${event.title}.`, `Getting there: ${gettingThereLabel(event)}.`);
});

LAYER.act('cal-drive-answer', (value) => {
  const [id, answer] = value.split(':');
  const event = eventOf(Number(id));
  if (!event || event.driveAsk !== 'asking') return;
  event.driveAsk = answer === 'yes' ? null : 'notNow';
  if (answer === 'yes') event.getThere = 'caregiver';
  LAYER.tell({ t: answer === 'yes' ? 'Susan will drive you' : 'Susan can’t drive you this time', l: `${event.title} · ${dRel(event.day)} ${tLab(event.start)}`, i: G.av('susan', 56), c: '', about: () => S.view === 'calendar' && X.cal.detail === event.id });
});

LAYER.provide('needs:drive', () => X.cal.events.filter((event) => event.driveAsk === 'asking').map((event) => ({
  id: `drive-${event.id}`,
  kind: 'asked',
  icon: 'car',
  title: `Can you drive ${herName()} to ${event.who || event.title.charAt(0).toLowerCase() + event.title.slice(1)}?`,
  detail: `${dayName(event.day)} ${tLab(event.start)}`,
  buttons: [['Yes, I’ll drive', `gx-cal-drive-answer:${event.id}:yes`, 1], ['Not now', `gx-cal-drive-answer:${event.id}:no`]],
})));

LAYER.act('cal-reminders', () => {
  const reminders = LAYER.need('reminders');
  if (reminders) reminders.open(null, { label: 'Calendar', view: 'calendar' });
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
  const found = GETTING_THERE.find(([entry, label]) => entry === value || label === value);
  if (!event || !found) return [];
  X.guide = { target: `cal-getthere-${found[0]}`, kind: 'instruction', title: `Tap ${choiceLabel(event, found[0], found[1])}` };
  return [`Pointed at ${found[1]}; she taps it herself`];
});

LAYER.rule('calendar', 'Each day in the Calendar has one “Reminders” row (target rem-summary); reminders are never calendar entries. It opens the Reminders app.');
LAYER.rule('calendar', 'In an appointment’s detail, “Getting there” has three choices: Get a ride (opens Rides with a draft; she books there herself), Ask Susan to drive (sends Susan the question; it says Waiting for Susan until she answers), and I’ll get there myself. To help, send "getting_there": "car" | "caregiver" | "self"; that only points at the choice, and she taps it. Never say a ride is booked unless the detail says “Your ride is booked”, and never say Susan is driving unless it says “Susan is driving you.”');

function eventWords(event) {
  const where = /pick you up/i.test(placeOf(event)) ? '' : placeOf(event);
  if (event.who) return `${event.who}${where ? ` at ${where}` : ''}`;
  const title = event.title.charAt(0).toLowerCase() + event.title.slice(1);
  return where && !title.includes(where.toLowerCase()) ? `${title} at ${where}` : title;
}

function dayWords(day) {
  if (sameD(day, D0)) return 'Today';
  if (sameD(day, G.addD(D0, 1))) return `Tomorrow, ${dayName(day)},`;
  return dayName(day);
}

LAYER.canned((lower) => {
  if (!/calendar|appointment|doctor|today/.test(lower) || /weather|remind|pill|ride\b|\bcar\b|\b(take|drive|get) me (over )?to\b/.test(lower)) return null;
  const now = new Date().getHours() * 60 + new Date().getMinutes();
  const week = G.addD(D0, 7);
  const ahead = X.cal.events
    .filter((event) => !event.draft && event.kind !== 'Reminder' && event.day < week && (event.day > D0 || (sameD(event.day, D0) && event.end > now)))
    .sort((a, b) => a.day - b.day || a.start - b.start)
    .slice(0, 3);
  if (!ahead.length) return 'Nothing is on your calendar this week.';
  return ahead.map((event) => `${dayWords(event.day)} at ${tLab(event.start)}: ${eventWords(event)}.`).join(' ');
});

LAYER.provide('calendar', {
  busyAt: (day, start, end, except) => X.cal.events.find((event) => !event.draft && event.kind !== 'Reminder' && event.id !== except && event.where && !event.atHome && sameD(event.day, day) && start < event.end + 60 && end > event.start - 60) || null,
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
