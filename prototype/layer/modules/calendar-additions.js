const { S, X, $, esc, axi, tLab, dLong, dRel, sameD, D0 } = G;

const GETTING_THERE = [['car', 'Book a ride'], ['caregiver', 'Ask Susan to drive'], ['self', 'I’ll get there myself']];
const CHOSEN = { car: 'Ride', caregiver: 'Susan is driving you', self: 'You’ll get there yourself' };
const BANNER_EVENT = 1;
const HOME_AGAIN = { wait: 30, trip: 30, settle: 30 };
const SEND_MS = 1400;
const DRIVE_ASKED = ['queued', 'sending', 'asking'];
const offCalendar = [];
const deletedRides = [];
let lastAdded = null;
let offeredRide = null;
let swapOffer = null;
let rideCancel = null;
let crossed = null;
let editing = null;

const eventOf = (id) => X.cal.events.find((event) => event.id === id) || null;
const placeOf = (event) => String(event.where || '').split(' · ')[0].replace(/\bclinic\b/, 'Clinic');
const rideBooked = (event) => !!(event.ride && event.ride.ref);
const RIDE_OVER = ['notNow', 'refused', 'noCar', 'left'];
const rideFor = (event) => ((LAYER.need('rides') || { list: () => [] }).list()).find((ride) => ride.eventId === event.id && !RIDE_OVER.includes(ride.phase)) || null;
const hasPlace = (event) => !!placeOf(event) && !/pick (you|her) up/i.test(placeOf(event));
const thingOf = (event) => event.title.split(/ (?:with|at) /)[0].toLowerCase();
const noPlaceWords = (event) => `This ${thingOf(event)} has no place yet. Tell me where, and I’ll get a price.`;
const driveAsked = (event) => DRIVE_ASKED.includes(event.driveAsk);
const gettingThereLabel = (event) => event.driveAsk === 'queued' ? 'Not sent to Susan yet' : driveAsked(event) ? 'Waiting for Susan' : CHOSEN[event.getThere] || 'Not chosen yet';
const herName = () => LAYER.her();
const ridesOff = () => { const rides = LAYER.need('rides'); return !!rides && !rides.isSetUp(); };
const noRideWords = (event) => (event.rideCancelled ? 'No ride booked' : 'No ride booked yet');
const dayName = (day) => day.toLocaleDateString('en-US', { weekday: 'long' });

const moduleStyle = document.createElement('style');
moduleStyle.id = 'gx-style-calendar-additions';
moduleStyle.textContent = `
.gx-cal-go{display:flex;gap:12px;margin-top:12px}
.a-seg.gx-cal-seg{margin-top:12px;background:var(--gx-accent)}
.gx-cal-seg .spdo{min-width:0}
.a-row.gx-cal-ride{width:100%;margin:12px 0 0;border:0;text-align:left;font:inherit;cursor:pointer}
.gx-cal-caption{display:flex;align-items:center;gap:12px;margin-top:12px}
.gx-cal-caption svg{flex:none;color:var(--gx-primary)}
`;
document.head.append(moduleStyle);

const lunch = eventOf(2);
if (lunch) lunch.getThere = 'caregiver';

function bannerWhen(event) {
  if (event.remind === '1 hour before') return `In 1 hour, at ${tLab(event.start)}`;
  return `${dRel(event.day)} at ${tLab(event.start)}`;
}

function bannerWhere(event) {
  if (rideBooked(event)) return `Ride at ${tLab(event.ride.pickup)}`;
  if (event.getThere === 'car') return noRideWords(event);
  return placeOf(event);
}

function rewriteBanner() {
  const pill = $('axBan').querySelector('.ntc');
  const event = eventOf(BANNER_EVENT);
  if (!pill || !event || X.ntc || !X.banner || !pill.querySelector('[data-ax="bandetail"]')) return;
  const line = pill.querySelector('.nt span');
  const words = `${bannerWhen(event)} · ${bannerWhere(event)}`;
  if (line && line.textContent !== words) line.textContent = words;
  pill.querySelector('.nb[data-ax="bandismiss"]')?.remove();
  const close = pill.querySelector('.nx[data-ax="bandismiss"]');
  const details = pill.querySelector('[data-ax="bandetail"]');
  if (close) {
    close.dataset.story = 'spec/app/notices.md, "Story: Hear about an appointment wherever I am"';
    close.dataset.quint = 'closeAppointment';
  }
  details.dataset.story = 'spec/app/calendarView.md, "Story: See a due reminder and open its event"';
  details.dataset.quint = 'openReminder';
}

function chosenKey(event) {
  return driveAsked(event) ? 'caregiver' : event.getThere;
}

function choiceLabel(event, key, label) {
  if (key === 'car' && (rideBooked(event) || rideFor(event))) return rideTitle(event);
  if (key === 'car' && ridesOff()) return 'Rides · Not set up';
  return label;
}

function captionOf(event) {
  if (event.driveAsk === 'queued') return ['wifi', 'Not sent yet · No internet. I’ll ask Susan when the internet is back.'];
  if (event.driveAsk === 'sending') return ['clock', 'Sending to Susan…'];
  if (event.driveAsk === 'asking') return ['clock', 'Waiting for Susan. She’ll answer on her phone.'];
  if (rideBooked(event)) return ['clock', bookedCaption(event)];
  const ride = rideFor(event);
  if (ride) return ['clock', `${ride.status}.`];
  if (event.driveAsk === 'notNow' && event.getThere !== 'caregiver') return ['alert', 'Susan can’t drive you this time.'];
  if (event.getThere === 'car') return ['car', `${noRideWords(event)}.`];
  if (event.getThere === 'caregiver') return ['check', `${CHOSEN.caregiver}.`];
  return null;
}

function bookedCaption(event) {
  const ride = rideFor(event);
  const home = ride && ride.homeAt !== null ? ride.homeAt : null;
  return home === null ? `Your ride is booked. Pickup ${tLab(event.ride.pickup)}.` : `Your rides are booked. Pickup ${tLab(event.ride.pickup)}, home at ${tLab(home)}.`;
}

const rideTitle = (event) => (!rideBooked(event) ? 'Your ride' : rideFor(event) && rideFor(event).homeAt !== null ? 'Your rides are booked' : 'Your ride is booked');

function rideRow(event) {
  const ride = rideFor(event);
  const sub = rideBooked(event) ? bookedCaption(event).replace(/^Your rides? (is|are) booked\. /, '') : `${ride.status}.`;
  return `<button class="a-row gx-cal-ride" data-ax="gx-cal-getthere:${event.id}:car" data-t="cal-getthere-car"><span style="color:var(--gx-primary);display:flex">${axi('car', 30, 2)}</span><div style="min-width:0"><div class="a-ttl">${esc(rideTitle(event))}</div><div class="a-sub">${esc(sub)}</div></div><span class="chev">${axi('chevR', 26, 2.4)}</span></button>`;
}

function choicesHtml(event) {
  const button = (key, label, prom) => `<button class="a-btn${prom ? ' prom' : ''}" data-ax="gx-cal-${key}:${event.id}" data-t="cal-${key}">${esc(label)}</button>`;
  if (event.goAsk === 'where') return { track: `<div class="a-b" style="margin-top:12px;font-weight:700">${esc(`Where is ${thingOf(event)}?`)}</div><div class="gx-cal-go" role="group" aria-label="Where">${button('where-tell', 'Tell Grace', true)}${button('where-not-now', 'Not now')}</div>`, after: '', captioned: false };
  if (rideBooked(event) || rideFor(event)) return { track: rideRow(event), after: '', captioned: false };
  const chosen = chosenKey(event);
  const asked = driveAsked(event);
  const track = `<div class="a-seg gx-cal-seg" role="group" aria-label="Getting there">${GETTING_THERE.map(([key, label]) => `<button class="spdo${chosen === key ? ' sel' : ''}" data-ax="gx-cal-getthere:${event.id}:${key}" data-t="cal-getthere-${key}" data-story='spec/app/calendar.md, "Story: Get to an appointment"' ${key === 'car' ? 'data-quint="offersRide"' : 'data-quint="chooseGettingThere"'} aria-pressed="${chosen === key}"${asked && key !== 'caregiver' ? ' aria-disabled="true"' : ''}>${esc(choiceLabel(event, key, label))}</button>`).join('')}</div>`;
  return { track, after: asked ? `<div class="gx-cal-go">${button('drive-cancel', 'Stop asking Susan')}</div>` : '', captioned: true };
}

function gettingThereRow(event) {
  const { track, after, captioned } = choicesHtml(event);
  const caption = captioned ? captionOf(event) : null;
  return `<div class="a-b" data-t="cal-getthere" style="display:flex;align-items:center;gap:16px;margin-top:16px"><span style="color:var(--gx-primary);display:flex">${axi('car', 28, 2)}</span>Getting there</div>${track}${caption ? `<div class="a-s gx-cal-caption" role="status">${axi(caption[0], 24, 2.2)}<span>${esc(caption[1])}</span></div>` : ''}${after}`;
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
  const [first, ...rest] = summary.sub.split(' · ');
  const title = sameD(day, D0) ? 'Reminders today' : `Reminders ${dayName(day)}`;
  heading.parentElement.parentElement.insertAdjacentHTML('beforeend', `<h3 class="a-h gx-cal-rem-head" style="margin:24px 0 14px">${esc(title)}</h3><div class="a-row" role="button" tabindex="0" aria-label="${esc(title)}" data-story="spec/app/calendars.md, &quot;Story: See today's reminders at a glance on Home&quot;" data-quint="reminderRow" data-ax="gx-cal-reminders" data-t="rem-summary"><div class="a-when"><span style="display:flex;justify-content:center;color:var(--gx-primary)">${axi('bell', 26, 2)}</span></div><span class="a-bar"></span><div style="min-width:0"><div class="a-ttl">${esc(first)}</div>${rest.length ? `<div class="a-sub">${esc(rest.join(' · '))}</div>` : ''}</div><span class="chev">${axi('chevR', 26, 2.4)}</span></div>`);
}

LAYER.hook('homeCards', (original) => () => {
  original();
  for (const row of $('home').querySelectorAll('[data-app="Calendar"] [data-ev]')) {
    row.dataset.story = 'spec/app/handoffs.md, "Story: Open an event from Home"';
    row.dataset.quint = 'openHomeEvent';
  }
});

function addRideLines(page) {
  for (const event of X.cal.events) {
    if (!rideBooked(event)) continue;
    page.querySelectorAll(`[data-t="ev${event.id}"] .a-sub`).forEach((sub) => {
      if (sub.nextElementSibling && sub.nextElementSibling.dataset.gxRide) return;
      sub.insertAdjacentHTML('afterend', `<div class="a-sub" data-gx-ride="1">Ride at ${esc(tLab(event.ride.pickup))}</div>`);
    });
  }
}

function keepLength() {
  const form = X.cal.form;
  if (form && form.id) {
    const event = eventOf(form.id);
    if (event && (!editing || editing.id !== form.id)) editing = { id: event.id, length: event.end - event.start };
    return editing;
  }
  const event = editing && eventOf(editing.id);
  if (event) event.end = event.start + editing.length;
  editing = null;
  return null;
}

function withOwnEnd(html, kept) {
  const form = X.cal.form;
  if (!kept || !form) return html;
  return html.replace(`${tLab(form.start)} to ${tLab(form.start + 60)}`, `${tLab(form.start)} to ${tLab(form.start + kept.length)}`);
}

LAYER.hook('calView', (original) => () => {
  const kept = keepLength();
  return withOwnEnd(String(original()), kept).replace(/data-ax="evdel:\d+"/, '$& data-t="cal-delete"');
});

function arrangementOf(event) {
  const ride = rideFor(event);
  if (ride && ['booked', 'coming', 'here', 'booking'].includes(ride.phase)) {
    const pickup = rideBooked(event) ? tLab(event.ride.pickup) : '';
    const both = ride.homeAt != null;
    const line = both ? `Your rides${pickup ? ` at ${pickup} and ${tLab(ride.homeAt)}` : ''} will be cancelled too.` : `Your ride${pickup ? ` at ${pickup}` : ''} will be cancelled too.`;
    if (!G.isOnline()) return { kind: 'ride', ride, both, offline: true, line: 'No internet. The ride can’t be cancelled until the internet is back.' };
    return { kind: 'ride', ride, both, line };
  }
  if (ride && ride.phase === 'asking') return { kind: 'rideAsk', ride, line: 'Susan won’t be asked to OK the ride.' };
  if (driveAsked(event)) return { kind: 'driveAsk', line: 'Susan won’t be asked to drive.' };
  if (event.getThere === 'caregiver') return { kind: 'susan', offline: !G.isOnline(), line: G.isOnline() ? 'Susan will be told she doesn’t need to drive.' : 'Susan will be told when the internet is back.' };
  return null;
}

const laterOne = (event) => event.repeat !== 'Never' && !sameD(G.shownDay(event), event.day);

function paintDeleteDialog() {
  const event = X.cal.dlg && eventOf(X.cal.dlg);
  const dialog = event && $('axScrim').querySelector('.a-dlg');
  const plan = dialog && arrangementOf(event);
  if (!plan || dialog.dataset.gxArranged) return;
  dialog.dataset.gxArranged = '1';
  const said = dialog.querySelector('.a-b');
  if (said) said.insertAdjacentHTML('afterend', `<div class="a-b" data-t="cal-delete-also" style="margin-top:8px">${esc(laterOne(event) ? `If you delete every one: ${plan.line}` : plan.line)}</div>`);
  dialog.querySelectorAll('[data-ax^="delall:"], [data-ax^="delone:"]').forEach((button) => {
    button.dataset.ax = `gx-cal-delete:${event.id}:${button.dataset.ax.startsWith('delone') ? 'one' : 'all'}`;
    if (plan.kind === 'ride' && /Delete it$/.test(button.textContent)) button.lastChild.textContent = plan.offline ? 'Delete the appointment only' : plan.both ? 'Delete and cancel rides' : 'Delete and cancel ride';
  });
  const keep = dialog.querySelector('[data-ax="keep"]');
  if (keep) keep.textContent = 'Keep the appointment';
}

function endArrangement(event, plan) {
  if (!plan) return;
  if (plan.kind === 'ride') {
    deletedRides.push({ title: event.title, rideId: plan.ride.id, vendor: plan.ride.vendor, both: plan.both });
    LAYER.run(plan.ride.phase === 'booking' ? 'rides-stop' : 'rides-cancel-yes', String(plan.ride.id));
  }
  if (plan.kind === 'rideAsk') LAYER.run('rides-withdraw', String(plan.ride.id));
  const phone = LAYER.need('companion');
  const what = event.who && !/susan/i.test(event.who) ? event.who : thingOf(event);
  if (phone && plan.kind === 'susan') {
    offCalendar.push({ id: event.id, what, title: event.title, day: event.day, start: event.start, state: 'queued' });
    sendOffCalendar();
  }
  if (phone && plan.kind === 'driveAsk' && event.driveAsk === 'asking') phone.log('car', `${herName()} took ${what} off her calendar. You don’t need to answer.`);
}

function sendOffCalendar() {
  offCalendar.filter((entry) => entry.state === 'queued' && X.online).forEach((entry) => {
    entry.state = 'sending';
    setTimeout(() => {
      const phone = LAYER.need('companion');
      if (!X.online || !phone) {
        entry.state = 'queued';
        return;
      }
      entry.state = 'delivered';
      phone.tookOff({ title: entry.title, day: entry.day, start: entry.start });
      phone.log('car', `${herName()} took ${entry.title.replace(/\bwith Susan\b/, 'with you')} off her calendar · You don’t need to drive`);
      LAYER.tell({ t: `Deleted ${entry.title}`, l: 'Susan’s phone got the message.' });
      G.render();
    }, SEND_MS);
  });
}

function askDrive(event) {
  event.driveAsk = X.online ? 'sending' : 'queued';
  if (event.driveAsk === 'queued') return;
  setTimeout(() => {
    if (event.driveAsk !== 'sending') return;
    event.driveAsk = X.online && eventOf(event.id) ? 'asking' : 'queued';
    G.render();
  }, SEND_MS);
}

function sendWhenOnline() {
  if (!X.online) return;
  X.cal.events.filter((event) => event.driveAsk === 'queued').forEach(askDrive);
  sendOffCalendar();
}

function tellRidesGone() {
  const rides = LAYER.need('rides');
  if (!rides || !deletedRides.length) return;
  const live = new Set(rides.list().map((ride) => ride.id));
  const gone = deletedRides.filter((entry) => !live.has(entry.rideId));
  if (!gone.length) return;
  gone.forEach((entry) => deletedRides.splice(deletedRides.indexOf(entry), 1));
  queueMicrotask(() => gone.forEach((entry) => LAYER.tell({ t: `Deleted ${entry.title}`, l: `${entry.vendor} says ${entry.both ? 'both rides are' : 'the ride is'} cancelled.` })));
  const last = S.log[S.log.length - 1];
  if (!last || !/\btap Cancel (both rides|ride)\b/.test(last.text || '')) return;
  rideCancel = null;
  if (X.guide && X.guide.target === 'rides-cancel-yes') X.guide = null;
  const [entry] = gone;
  queueMicrotask(() => {
    LAYER.grace(`${entry.vendor} says ${entry.both ? 'both rides are' : 'your ride is'} cancelled.`);
    G.render();
  });
}

LAYER.provide('now:drive', () => offCalendar.filter((entry) => entry.state === 'delivered' && entry.day >= D0).map((entry) => ({
  icon: 'car',
  title: `${entry.what.charAt(0).toUpperCase()}${entry.what.slice(1)} is off ${LAYER.herPossessive()} calendar`,
  detail: `You don’t need to drive ${sameD(entry.day, D0) ? 'today' : dayName(entry.day)}`,
})));

LAYER.act('cal-delete', (value) => {
  const [id, mode] = value.split(':');
  const event = eventOf(Number(id));
  if (!event) return;
  const plan = mode === 'one' && laterOne(event) ? null : arrangementOf(event);
  if (mode === 'one' && event.repeat !== 'Never') G.deleteOne(event);
  else X.cal.events = X.cal.events.filter((entry) => entry.id !== event.id);
  X.cal.dlg = null;
  X.cal.detail = null;
  LAYER.dropHeld((notice) => notice.eventId === event.id);
  if (plan && plan.kind === 'susan' && plan.offline) LAYER.tell({ t: `Deleted ${event.title}`, l: 'Not sent to Susan yet · No internet', i: axi('wifi', 30, 2.2), c: '' });
  else G.axToast(plan && plan.offline ? `Deleted ${event.title}. Your ride is still booked. I’ll cancel it when the internet is back.` : `Deleted ${event.title}`);
  G.axTell(`Margaret deleted “${event.title}” from her calendar.${plan ? ` ${plan.line}` : ''}`, `You deleted ${event.title}.`);
  endArrangement(event, plan);
});

function crossingShown() {
  if (!crossed) return null;
  const onIt = crossed.to === 'calendar'
    ? S.view === 'calendar' && (X.cal.detail === crossed.eventId || (X.cal.form && X.cal.form.id === crossed.eventId))
    : S.view === 'email' && X.mail.read === crossed.mailId;
  if (!onIt) crossed = null;
  return crossed;
}

function paintCrossingBack() {
  const shown = crossingShown();
  const back = shown && $('ahdr').querySelector('[aria-label="Back"]');
  if (!back || back.dataset.ax !== (shown.to === 'calendar' ? 'calback' : 'mback')) return;
  const event = eventOf(shown.eventId);
  back.dataset.ax = 'gx-cal-cross-back';
  back.lastChild.textContent = shown.to === 'calendar' ? 'Email' : (event ? event.title : 'Calendar');
}

function showEvent(event) {
  S.view = 'calendar';
  X.cal.sel = event.day;
  X.cal.anchor = event.day;
  X.cal.detail = event.id;
  X.cal.form = null;
  X.cal.dlg = null;
  X.guide = null;
  X._key = null;
}

function showMail(id) {
  const mail = X.mail.items.find((item) => item.id === id);
  if (!mail) return false;
  mail.unread = false;
  X.cal.detail = null;
  X.mail.read = id;
  X.mail.compose = null;
  X.mail.folder = mail.folder || 'inbox';
  S.view = 'email';
  X._key = null;
  return true;
}

LAYER.takeover('[data-ax^="gx-mail-event:"]', (element) => {
  const event = eventOf(Number(element.dataset.ax.split(':')[1]));
  if (!event) return;
  crossed = { to: 'calendar', eventId: event.id, mailId: X.mail.read };
  showEvent(event);
  G.render();
});

LAYER.act('cal-cross-back', () => {
  const shown = crossed;
  crossed = null;
  if (!shown) return;
  if (shown.to === 'calendar') {
    if (!showMail(shown.mailId)) S.view = 'email';
    return;
  }
  const event = eventOf(shown.eventId);
  if (event) showEvent(event);
});

LAYER.hook('axRender', (original) => () => {
  original();
  paintCrossingBack();
  if (S.view === 'calendar') paintDeleteDialog();
  watchRideCancel();
  sendWhenOnline();
  tellRidesGone();
  if (S.view !== 'calendar' || X.cal.form) return;
  const page = $('apg');
  if (X.cal.detail) {
    const event = eventOf(X.cal.detail);
    if (event) addToDetail(page, event);
    return;
  }
  for (const row of page.querySelectorAll('[data-ax^="ev:"]')) {
    row.dataset.story = 'spec/app/calendar.md, "Story: Browse my calendar and select the right occurrence"';
    row.dataset.quint = 'visibleEntries';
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
  if (!hasPlace(event)) return `Appointment detail extras: ${event.title} has no place yet${event.getThere === 'caregiver' ? '; Getting there says Susan is driving you' : ''}. A ride can’t be priced without a place; if she wants one, say “${noPlaceWords(event)}” and send "ride" with the place she names. ${state}`;
  if (rideBooked(event) || rideFor(event)) return `Appointment detail extras: a ride is arranged (${rideBooked(event) ? `booked, pickup ${tLab(event.ride.pickup)}` : rideFor(event).status}); Getting there shows only the “${rideTitle(event)}” row (cal-getthere-car), which opens the ride with Cancel ride. To change to Susan or herself, ask her first whether to cancel the ride. ${state}`;
  if (event.driveAsk === 'queued') return `Appointment detail extras: Margaret asked for Susan to drive, but there is no internet, so it has NOT been sent; it says Not sent yet and goes when the internet is back. Getting there shows only Stop asking Susan (cal-drive-cancel). ${state}`;
  if (driveAsked(event)) return `Appointment detail extras: Susan has been asked to drive and hasn’t answered; Getting there shows only Stop asking Susan (cal-drive-cancel). ${state}`;
  const ride = event.getThere && event.getThere !== 'car' ? 'no ride needed' : 'no ride yet; Book a ride = cal-getthere-car (it opens Rides with a draft; Margaret books there herself)';
  return `Appointment detail extras: Getting there is “${gettingThereLabel(event)}” (choices cal-getthere-car Book a ride, cal-getthere-caregiver Ask Susan to drive, cal-getthere-self I’ll get there myself); ${ride}. ${state}`;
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
  if (key === 'car' && !hasPlace(event)) {
    event.goAsk = 'where';
    return;
  }
  if (key !== 'car' && (rideBooked(event) || rideFor(event))) return;
  if (key === 'car' && ridesOff() && !rideBooked(event) && !rideFor(event)) {
    LAYER.open('rides');
    return;
  }
  if (event.getThere === 'caregiver' && key !== 'caregiver') toldSusanNotDriving(event);
  if (key === 'car') {
    event.getThere = 'car';
    event.driveAsk = null;
    openRide(event);
    return;
  }
  if (key === 'caregiver') {
    if (event.getThere !== 'caregiver' && !driveAsked(event)) askDrive(event);
    return;
  }
  event.getThere = key;
  event.driveAsk = null;
  G.axTell(`Margaret chose “${gettingThereLabel(event)}” for getting to ${event.title}.`, `Getting there: ${gettingThereLabel(event)}.`);
});

function toldSusanNotDriving(event) {
  const phone = LAYER.need('companion');
  if (phone) phone.log('car', `${herName()} will get to ${event.who || event.title} another way. You don’t need to drive.`);
}

LAYER.act('cal-drive-cancel', (id) => {
  const event = eventOf(Number(id));
  if (event && driveAsked(event)) event.driveAsk = null;
});

LAYER.act('cal-where-tell', (id) => {
  const event = eventOf(Number(id));
  if (!event) return;
  event.goAsk = null;
  LAYER.grace(noPlaceWords(event));
});

LAYER.act('cal-where-not-now', (id) => {
  const event = eventOf(Number(id));
  if (!event) return;
  event.goAsk = null;
});

LAYER.act('cal-drive-answer', (value) => {
  const [id, answer] = value.split(':');
  const event = eventOf(Number(id));
  if (!event || event.driveAsk !== 'asking') return;
  event.driveAsk = answer === 'yes' ? null : 'notNow';
  if (answer === 'yes') event.getThere = 'caregiver';
  tellDrive(event, answer === 'yes');
});

function tellDrive(event, yes) {
  if (yes && (rideBooked(event) || rideFor(event))) return;
  LAYER.tell({ t: yes ? CHOSEN.caregiver : 'Susan can’t drive you this time', l: `${event.title} · ${dRel(event.day)} at ${tLab(event.start)}`, i: G.av('susan', 56), c: '', eventId: event.id });
}
LAYER.provide('tellDrive', tellDrive);

LAYER.provide('needs:drive', () => X.cal.events.filter((event) => event.driveAsk === 'asking').map((event) => ({
  id: `drive-${event.id}`,
  kind: 'asked',
  icon: 'car',
  title: `Can you drive ${herName()} to ${event.who || `her ${event.title.charAt(0).toLowerCase()}${event.title.slice(1)}`}?`,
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
  const from = X.cal.detail;
  if (showMail('clinic')) crossed = { to: 'email', eventId: from, mailId: 'clinic' };
});

function arrangedAlready(event, key) {
  if (key !== 'car' && (rideBooked(event) || rideFor(event))) {
    const ride = rideFor(event);
    const when = rideBooked(event) ? `Your ride is booked for ${tLab(event.ride.pickup)}.` : `Your ride is ${ride.status.charAt(0).toLowerCase()}${ride.status.slice(1)}.`;
    swapOffer = { eventId: event.id, key };
    return { text: `${when} Shall I cancel it so ${key === 'caregiver' ? 'Susan can drive you' : 'you can get there yourself'}?`, chips: ['Cancel ride', 'Keep the ride'] };
  }
  if (key !== 'caregiver' && driveAsked(event)) return { text: 'You’ve asked Susan to drive you. She’ll answer on her phone. To stop asking Susan, tap Stop asking Susan.', chips: null };
  return null;
}

LAYER.apply('getting_there', (value) => {
  const event = S.view === 'calendar' && X.cal.detail ? eventOf(X.cal.detail) : null;
  const found = GETTING_THERE.find(([entry, label]) => entry === value || label === value);
  if (!event || !found) return [];
  const already = arrangedAlready(event, found[0]);
  if (already) {
    queueMicrotask(() => LAYER.grace(already.text, already.chips));
    return ['An arrangement is already in place; asked her first'];
  }
  X.guide = { target: `cal-getthere-${found[0]}`, kind: 'instruction', title: `Tap ${choiceLabel(event, found[0], found[1])}` };
  return [`Pointed at ${found[1]}; she taps it herself`];
});

LAYER.rule('calendar', 'A day with reminders has one Reminders row (target rem-summary) which opens Reminders. On this tablet stays available with or without Google Calendar. Keep private reminders off Google.');
LAYER.rule('calendar', 'In an appointment’s detail, “Getting there” has three choices: Book a ride (opens Rides with a draft; she books there herself), Ask Susan to drive (sends Susan the question; it says Waiting for Susan until she answers), and I’ll get there myself. To help, send "getting_there": "car" | "caregiver" | "self"; that only points at the choice, and she taps it. Never say a ride is booked unless the detail says “Your ride is booked”, and never say Susan is driving unless Getting there says “Susan is driving you”.');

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

const upcoming = (pattern) => X.cal.events.find((event) => !event.draft && event.kind !== 'Reminder' && pattern.test(`${event.title} ${event.who || ''} ${event.where || ''}`) && event.day >= D0) || null;

function hairAnswer(lower) {
  if (!/\b(hair|haircut|salon)\b/.test(lower) || !/\b(book|make|get|need|schedule|set up)\b/.test(lower) || /\b(ride|car|drive)\b/.test(lower)) return null;
  const event = upcoming(/hair|salon/i);
  if (!event) return null;
  const already = `You already have a hair appointment ${dayName(event.day)} at ${tLab(event.start)} at ${placeOf(event)}.`;
  if (rideBooked(event) || event.getThere === 'caregiver') return already;
  offeredRide = event.id;
  const reply = `${already} Want a ride there?`;
  queueMicrotask(() => {
    if (!S.g || S.g.text !== reply) return;
    S.g.chips = [`Book a ride to ${placeOf(event)}`, 'Not now'];
    G.render();
  });
  return reply;
}

const RIDE_WORDS = /\b(rides?|car|uber|lyft|taxi|pick ?up|driver)\b/;
const DROPS_RIDE = /\b(cancel|call off|stop)\b|\b(don(?:'|’)?t|do not|no longer) need\b/;
const SWAP_WORDS = { caregiver: 'Ask Susan to drive', self: 'I’ll get there myself' };

function eventNamed(lower) {
  if (/hair|salon/.test(lower)) return upcoming(/hair|salon/i);
  if (/lunch/.test(lower)) return upcoming(/lunch/i);
  if (/doctor|patel|clinic|appointment/.test(lower)) return upcoming(/patel|doctor|clinic/i);
  return null;
}

function cancelRideFor(event, swap) {
  const rides = LAYER.need('rides');
  const ride = rideFor(event);
  if (!rides || !ride || !['booked', 'coming', 'here'].includes(ride.phase)) return null;
  const stay = rides.draftFor({ eventId: event.id }) === 'showing';
  LAYER.run('rides-cancel-ask', String(ride.id));
  const button = document.querySelector('[data-t="rides-cancel-yes"]');
  const label = button ? button.textContent.trim() : 'Cancel ride';
  rideCancel = { eventId: event.id, rideId: ride.id, vendor: ride.vendor, both: /both/.test(label), swap: swap || null, stay };
  X.guide = { target: 'rides-cancel-yes', kind: 'instruction', title: `Tap ${label}` };
  return rides.cancelLine(ride.id);
}

function watchRideCancel() {
  if (!rideCancel) return;
  const ride = ((LAYER.need('rides') || { list: () => [] }).list()).find((entry) => entry.id === rideCancel.rideId);
  if (ride && (ride.status === 'Cancelling…' || document.querySelector('[data-t="rides-cancel-yes"]'))) return;
  const done = rideCancel;
  rideCancel = null;
  if (ride) return;
  const event = eventOf(done.eventId);
  if (event && S.view === 'rides' && !done.stay) showEvent(event);
  if (X.guide && X.guide.target === 'rides-cancel-yes') X.guide = null;
  const heard = `${done.vendor} says ${done.both ? 'both rides are' : 'your ride is'} cancelled.`;
  const swap = event && done.swap;
  queueMicrotask(() => {
    if (swap) X.guide = { target: `cal-getthere-${swap}`, kind: 'instruction', title: `Tap ${SWAP_WORDS[swap]}` };
    LAYER.grace(swap ? `${heard} Tap ${SWAP_WORDS[swap]}.` : heard);
    G.render();
  });
}

function rideCancelAnswer(lower) {
  if (!RIDE_WORDS.test(lower) || !DROPS_RIDE.test(lower)) return null;
  const event = eventNamed(lower) || X.cal.events.find((entry) => rideFor(entry)) || null;
  return event ? cancelRideFor(event) : null;
}

function cancelAnswer(lower) {
  if (!/\b(cancel|call off)\b/.test(lower) || RIDE_WORDS.test(lower) || !/\b(doctor|doctor’s|doctor's|patel|appointment)\b/.test(lower)) return null;
  const event = upcoming(/hair|salon/i.test(lower) ? /hair|salon/i : /patel|doctor|clinic/i);
  if (!event) return null;
  X.cal.form = null;
  X.cal.detail = event.id;
  X._key = null;
  S.view = 'calendar';
  queueMicrotask(() => {
    X.guide = { target: 'cal-delete', kind: 'instruction', title: 'Tap Delete', keepAboveDock: true };
    if (S.open && S.expanded) G.setExpanded(false);
    G.render();
  });
  const office = placeOf(event);
  return `To cancel, call ${office || 'the office'}. I can take it off your calendar: tap Delete.`;
}

function tomorrowAnswer() {
  const tomorrow = G.addD(D0, 1);
  const events = X.cal.events.filter((event) => !event.draft && event.kind !== 'Reminder' && sameD(event.day, tomorrow)).sort((a, b) => a.start - b.start);
  if (!events.length) return `Nothing is on your calendar tomorrow, ${dayName(tomorrow)}.`;
  return `Tomorrow, ${dayName(tomorrow)}: ${events.map((event) => `${eventWords(event)} at ${tLab(event.start)}`).join(', then ')}.`;
}

const ASKS_SUSAN_DRIVE = /\b(ask )?susan (to )?(drive|take|pick)\b|\bcan susan (drive|take)\b/;
const ASKS_MYSELF = /\b(get there|go|drive) (myself|on my own)\b/;

function swapAnswer(lower) {
  const offered = swapOffer;
  swapOffer = null;
  if (offered && /\bkeep\b/.test(lower)) return 'All right. Your ride stays booked.';
  const offeredEvent = offered && eventOf(offered.eventId);
  if (offeredEvent && /\bcancel\b/.test(lower)) {
    const asked = cancelRideFor(offeredEvent, offered.key);
    if (asked) return asked;
  }
  const key = ASKS_SUSAN_DRIVE.test(lower) ? 'caregiver' : ASKS_MYSELF.test(lower) ? 'self' : null;
  if (!key) return null;
  const shown = S.view === 'calendar' && X.cal.detail ? eventOf(X.cal.detail) : null;
  const event = shown && shown.where ? shown : upcoming(/hair|salon/.test(lower) ? /hair|salon/i : /lunch/.test(lower) ? /lunch/i : /patel|doctor|clinic/i);
  if (!event) return null;
  const already = arrangedAlready(event, key);
  if (already) return already.chips ? LAYER.withChips(already.text, already.chips) : already.text;
  if (key === 'caregiver' && event.getThere === 'caregiver') return `Susan is driving you to ${eventWords(event)}.`;
  if (key === 'caregiver' && event.driveAsk === 'queued') return 'There’s no internet right now. I’ll ask Susan when it’s back.';
  if (key === 'caregiver' && driveAsked(event)) return 'You’ve asked Susan already. She’ll answer on her phone.';
  return null;
}

const ADD_ASK = /^\W*(?:please\s+)?(?:(?:can|could|would) you\s+)?(?:add|put|i have|i(?:'|’)ve got)\s+(?:a |an |my )?(.+?)\s+(?:on |to )?(?:my calendar\s+)?(?:on |for )?(today|tomorrow|(?:next |this )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\s+at\s+(noon|midday|\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)?)(?:\s+(?:on|to) my calendar)?\W*$/i;
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DRAFT_CHIPS = ['Yes, add it', 'Change it', 'Not now'];
const draftDay = (day) => (sameD(day, D0) ? 'today' : sameD(day, G.addD(D0, 1)) ? 'tomorrow' : dayName(day));
let spokenDraft = null;

const dayNamed = (word) => (word === 'today' ? D0 : word === 'tomorrow' ? G.addD(D0, 1) : G.addD(D0, ((WEEKDAYS.indexOf(word.replace(/^(next|this) /, '')) - D0.getDay() + 6) % 7) + 1));

function draftOf(text) {
  const found = ADD_ASK.exec(text.trim());
  if (!found) return null;
  const [, title, dayWord, timeWord] = found;
  const date = dayNamed(dayWord.toLowerCase());
  const [, hours, minutes = '0', half] = /^(\d{1,2})(?::(\d{2}))?\s*(a|p)?/i.exec(timeWord.replace(/^(noon|midday)$/i, '12 pm').replace(/\./g, ''));
  const hour = Number(hours) % 12 + ((half ? half.toLowerCase() === 'p' : Number(hours) === 12 || Number(hours) < 8) ? 12 : 0);
  const pad = (value) => String(value).padStart(2, '0');
  return { title: title.replace(/\s+on my calendar$/i, '').replace(/^\w/, (first) => first.toUpperCase()), date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`, time: `${pad(hour)}:${pad(Number(minutes))}`, day: date, start: hour * 60 + Number(minutes) };
}

function draftAnswer(lower, text) {
  const pending = spokenDraft && X.cal.draft && X.cal.draft.id === spokenDraft ? X.cal.draft : null;
  if (pending && /^\W*(yes|yes, add it|add it|yes please)\W*$/.test(lower)) {
    LAYER.call.axApply({ calendar: { add: true } });
    spokenDraft = null;
    lastAdded = pending.id;
    LAYER.tell({ t: 'Added to your calendar', l: `${pending.title} · ${dRel(pending.day)} at ${tLab(pending.start)}`, i: axi('cal', 30, 2.2), b: [['Undo', 'gx-cal-undo-add', true]] });
    return `${pending.title} is on your calendar for ${draftDay(pending.day)} at ${tLab(pending.start)}.`;
  }
  if (pending && /^\W*(change it|change)\W*$/.test(lower)) return LAYER.withChips('What should I change: the day, the time or the name?', ['The day', 'The time', 'The name']);
  if (pending && /^\W*(not now|no|no thanks|never ?mind)\W*$/.test(lower)) {
    LAYER.call.axApply({ calendar: { cancel: true } });
    spokenDraft = null;
    return 'All right. I didn’t add it.';
  }
  const draft = draftOf(text);
  if (!draft) return null;
  LAYER.call.axApply({ calendar: { draft } });
  spokenDraft = X.cal.draft && X.cal.draft.id;
  return LAYER.withChips(`${draft.title}, ${draftDay(draft.day)} at ${tLab(draft.start)}. Shall I add it?`, DRAFT_CHIPS);
}

LAYER.canned(draftAnswer);

LAYER.canned((lower) => {
  const swapped = swapAnswer(lower);
  if (swapped) return swapped;
  const offered = offeredRide;
  offeredRide = null;
  if (offered && /^\W*(no|no thanks|no, thanks|not now)\W*$/.test(lower)) return 'All right. It’s on your calendar.';
  const handled = hairAnswer(lower) || rideCancelAnswer(lower) || cancelAnswer(lower);
  if (handled) return handled;
  const rides = LAYER.need('rides');
  if (rides && rides.listening()) return null;
  if (!/calendar|appointment|doctor|today|tomorrow/.test(lower) || /weather|remind|pill|ride\b|\b(car|uber|lyft|taxi)\b|\b(take|drive|get) me (over )?to\b/.test(lower)) return null;
  if (/\btomorrow\b/.test(lower)) return tomorrowAnswer();
  const now = new Date().getHours() * 60 + new Date().getMinutes();
  const week = G.addD(D0, 7);
  const ahead = X.cal.events
    .filter((event) => !event.draft && event.kind !== 'Reminder' && event.day < week && (event.day > D0 || (sameD(event.day, D0) && event.end > now)))
    .sort((a, b) => a.day - b.day || a.start - b.start)
    .slice(0, 3);
  if (!ahead.length) return 'Nothing is on your calendar this week.';
  return ahead.map((event) => `${dayWords(event.day)} at ${tLab(event.start)}: ${eventWords(event)}.`).join(' ');
});

function homeAgain(event) {
  const ride = event.ride || {};
  return (ride.homeAt == null ? event.end + HOME_AGAIN.wait : ride.homeAt) + (ride.trip == null ? HOME_AGAIN.trip : ride.trip);
}

LAYER.provide('calendar', {
  dayNamed,
  busyAt: (day, start, end, except) => X.cal.events.find((event) => !event.draft && event.kind !== 'Reminder' && event.id !== except && event.where && !event.atHome && sameD(event.day, day) && start < homeAgain(event) + HOME_AGAIN.settle && end > event.start - 60) || null,
  appointments: () => X.cal.events.filter((event) => !event.draft).map((event) => ({ id: event.id, title: event.title, day: event.day, start: event.start, end: event.end, where: event.where, who: event.who || '', getThere: event.getThere || null, ride: event.ride || null })),
  linkRide: (eventId, ride) => {
    const event = eventOf(eventId);
    if (!event) return;
    event.ride = { pickup: ride.pickup, ref: ride.ref || null };
    event.rideCancelled = false;
  },
  clearRide: (eventId) => {
    const event = eventOf(eventId);
    if (!event) return;
    event.rideCancelled = rideBooked(event);
    delete event.ride;
  },
  addRide: ({ key, title, day, start, end }) => {
    const found = X.cal.events.find((event) => event.rideKey === key);
    if (found) Object.assign(found, { title, day, start, end: end || start + 30 });
    else X.cal.events.push({ id: Math.max(0, ...X.cal.events.map((item) => item.id)) + 100, rideKey: key, title, day, start, end: end || start + 30, where: '', remind: 'No', repeat: 'Never' });
  },
  removeRide: (key) => {
    X.cal.events = X.cal.events.filter((event) => event.rideKey !== key);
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
