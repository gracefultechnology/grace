const { S, X, AXP, esc, axi, tLab, sameD, addD, D0 } = G;

const GLYPHS = {
  home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .71-1.53l7-6a2 2 0 0 1 2.58 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>',
  flag: '<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/>',
  book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
  pill: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>',
  store: '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M2 7h20"/>',
  tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r="1"/>',
};
for (const [name, path] of Object.entries(GLYPHS)) if (!AXP[name]) AXP[name] = path;

const CANCEL_FEE = 5;
const FREE_CANCEL_MINUTES = 2;
const VENDOR_ANSWER_MS = 1400;
const OFFER_DAYS = 3;
const MINUTES_PER_TICK = 3000;
const HOME_SPOT = [210, 560];
const APPROACH = [[560, 680], [120, 680], [120, 560], [210, 560]];
const STREETS_ACROSS = [110, 260, 430, 560, 680];
const STREETS_DOWN = [120, 300, 480, 660, 840, 1000];
const VENDORS = {
  Uber: { driver: 'Ray', colour: 'silver', car: 'Toyota Camry', plate: '7KLM 204', ref: 4821 },
  Lyft: { driver: 'Sam', colour: 'blue', car: 'Honda Civic', plate: '4PRT 118', ref: 7730 },
};
const SECOND_CARS = {
  Uber: { driver: 'Ana', colour: 'white', car: 'Honda Accord', plate: '8BXT 552', ref: 4821 },
  Lyft: { driver: 'Joe', colour: 'grey', car: 'Kia Niro', plate: '2HWD 907', ref: 7730 },
};
const vendorOf = (ride) => (ride.anotherCar ? SECOND_CARS : VENDORS)[ride.vendor];
const PLACES = {
  patel: { label: 'Dr. Patel', spot: 'Main St Clinic', glyph: 'car', at: [760, 110], trip: 28, low: 22, high: 26, back: [12, 12], match: /patel|clinic/i },
  salon: { label: 'Linda’s salon', spot: 'Linda’s salon', glyph: 'pin', at: [840, 560], trip: 11, low: 8, high: 11, back: [8, 11], match: /salon|linda|hair/i },
  library: { label: 'Riverside Library', spot: 'Riverside Library', glyph: 'book', at: [1000, 430], trip: 16, low: 14, high: 18, back: [14, 18], match: /library|riverside/i },
  pharmacy: { label: 'Main St Pharmacy', spot: 'Main St Pharmacy', glyph: 'pill', at: [660, 260], trip: 14, low: 13, high: 17, back: [13, 17], outcome: 'noCar', match: /pharmacy|medicine/i },
  market: { label: 'Hillside Market', spot: 'Hillside Market', glyph: 'store', at: [480, 430], trip: 12, low: 13, high: 16, back: [13, 16], outcome: 'refused', match: /market|hillside|grocer/i },
  susan: { label: 'Susan’s house', spot: 'Susan’s house', person: 'Susan', glyph: 'home', at: [1000, 110], trip: 41, low: 58, high: 66, back: [58, 66], match: /susan/i },
};
const WHERE_TO = ['library', 'pharmacy', 'market', 'susan'];
const LIVE = ['coming', 'here', 'onWay', 'booking', 'asking', 'notNow', 'refused', 'noCar', 'left', 'booked', 'arrived'];
const STUCK = ['refused', 'noCar'];
const STUCK_NEEDS_SUSAN_MINUTES = 10;
const WAIT_MINUTES = 5;
const ANOTHER_CAR_MINUTES = 6;

const rides = {
  setUp: true,
  draft: null,
  from: null,
  screen: null,
  dialog: null,
  before: null,
  list: [],
  nextId: 1,
  nextRef: 0,
  offlineAt: null,
  walkedAway: [],
};

const nowMinutes = () => {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
};
const roundTo = (minutes, step) => Math.round(minutes / step) * step;
const money = (dollars) => `$${dollars}`;
const midpoint = (low, high) => Math.round((low + high) / 2);
const weekday = (day) => (sameD(day, D0) ? 'Today' : day.toLocaleDateString('en-US', { weekday: 'short' }));
const dayName = (day) => (sameD(day, D0) ? 'Today' : day.toLocaleDateString('en-US', day < addD(D0, 7) ? { weekday: 'long' } : { weekday: 'long', month: 'short', day: 'numeric' }));
const whenWords = (day, minutes) => `${dayName(day)} ${tLab(minutes)}`;
const minutesWords = (count) => `${count} ${count === 1 ? 'minute' : 'minutes'}`;
const concierge = () => LAYER.need('concierge');
const limitDollars = () => (concierge() ? concierge().spendLimitCents('rides') / 100 : 50);
const limitLine = () => (limitDollars() === 0 ? 'Susan OKs every ride first.' : `Over ${money(limitDollars())}, so Susan OKs it first.`);
const WHERE_TO_GO = 'Where would you like to go?';
const WHICH_DAY = 'Which day would you like the ride?';
const DAY_WORD = /\b(today|tomorrow|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/;
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH_DAY = new RegExp(`\\b(${MONTHS.join('|')})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`);
const TO_PLACE = /\b(?:ride|car|uber|lyft|taxi|drive me)\b.*?\bto\s+(.+)$/i;
const ANSWER_OPENING = /^\W*(?:(?:please|take me|drive me|get me|i(?:’|')?d like|i want|i need|go|to|over)\b\s*)*/i;
const PLACE_ENDING = /(?:[\s,]*\b(?:please|right now|now|later today|today|tonight|later|tomorrow|this (?:morning|afternoon|evening)|(?:on )?(?:(?:this|next) )?(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)|(?:on )?(?:january|february|march|april|may|june|july|august|september|october|november|december) \d{1,2}(?:st|nd|rd|th)?|(?:at|by|around) (?:noon|\d{1,2}(?::\d{2})?(?: ?(?:am|pm))?)))*\W*$/i;
const NOT_A_PLACE = /\?|\b(what|who|why|how|when|where|never ?mind|nothing|nowhere|somewhere|anywhere|thanks)\b|^(yes|no|okay|ok|home|there|here|help|appointment|lunch|dinner)\W*$|^(i|it|that|not|can|could|is|do|have|be|pick|see|buy|get|meet|visit|call|cancel|stop|remind|show|open|play|tell|turn)\b/i;
const COME_HOME = 'When you’re ready to come home, tell Grace or Susan.';
const quietHours = () => {
  const hour = new Date().getHours();
  return hour >= 21 || hour < 7;
};
const calling = () => LAYER.need('calling');
const canCallSusan = () => !!calling() && calling().offers('Susan');
const closeButton = '<button class="a-btn prom" data-ax="gx-rides-go-home">Close</button>';

const carWords = (vendor) => `${vendor.colour[0].toUpperCase()}${vendor.colour.slice(1)} ${vendor.car}`;

function eventById(id) {
  return X.cal.events.find((event) => event.id === id) || null;
}

const comesForHer = (event) => /pick (you|her) up/i.test(event.where || '');

function unsavedPlace(label, spot) {
  return { label, spot, glyph: 'pin', at: [840, 260], trip: 20, low: 18, high: 22, back: [18, 22], match: /$^/ };
}

function placeForEvent(event) {
  const spot = comesForHer(event) ? '' : (event.where || '').split(' · ')[0].trim();
  const named = spot.toLowerCase().replace(/'/g, '’');
  const known = Object.values(PLACES).find((place) => (named ? place.spot.toLowerCase().includes(named) || named.includes(place.spot.toLowerCase()) : place.match.test(`${event.who || ''} ${event.title || ''}`)));
  if (known) return known;
  const label = event.who || spot || event.title;
  return unsavedPlace(label, spot || label);
}

function homeFrom(ride) {
  const { label, at, trip, back } = placeOf(ride);
  return { label: 'Home', spot: 'Home', glyph: 'home', homeward: true, from: label, at, trip, low: back[0], high: back[1], back, match: /$^/ };
}

const homeKey = (ride) => `home:${ride.id}`;
const waitsForHome = (ride) => ride.phase === 'arrived' && ride.home === 'call' && sameD(ride.arrivedDay, D0) && !rides.list.some((other) => other.placeKey === homeKey(ride) && other.phase !== 'notNow');
const readyToComeHome = () => rides.list.find(waitsForHome) || null;

function placeOf(trip) {
  return trip.place || PLACES[trip.placeKey];
}

function markHtml(place, size) {
  if (place.person === 'Susan') return LAYER.avatar('Susan', size);
  return `<span class="gx-rides-mark" style="width:${size}px;height:${size}px" aria-hidden="true">${axi(place.glyph || 'pin', Math.round(size * 0.46), 2.2)}</span>`;
}

function appointmentsAhead() {
  const now = nowMinutes();
  return X.cal.events
    .filter((event) => !event.draft && event.kind !== 'Reminder' && event.where && !event.atHome && !event.video && (event.day > D0 || (sameD(event.day, D0) && event.start > now)))
    .sort((a, b) => a.day - b.day || a.start - b.start);
}

function needsNoCar(event) {
  return event.getThere === 'caregiver' || event.getThere === 'self' || event.driveAsk === 'asking';
}

function rideForEvent(eventId) {
  return rides.list.find((ride) => ride.eventId === eventId) || null;
}

function nextOffer() {
  const soon = addD(D0, OFFER_DAYS);
  const event = appointmentsAhead().find((candidate) => candidate.day <= soon && !needsNoCar(candidate) && !rideForEvent(candidate.id));
  return event ? draftForEvent(event) : null;
}

function draftForEvent(event) {
  const place = placeForEvent(event);
  const pickup = Math.floor((event.start - 12 - place.trip) / 5) * 5;
  return settleTimes({ eventId: event.id, place, placeKey: null, now: false, day: event.day, pickup, home: 'at', homeAt: event.end + 30, quote: null, vendor: 'Uber' });
}

function draftOf(event) {
  const { draft } = rides;
  return draft && draft.eventId === event.id && placeOf(draft).spot === placeForEvent(event).spot ? draft : draftForEvent(event);
}

function settleTimes(trip) {
  const soonest = nowMinutes() + 6;
  if (!trip.now && sameD(trip.day, D0) && trip.pickup < soonest) Object.assign(trip, { now: true, pickup: soonest });
  trip.homeAt = Math.max(trip.homeAt, Math.ceil((arriveAt(trip) + 30) / 15) * 15);
  return trip;
}

function draftForPlace(placeKey, place = PLACES[placeKey]) {
  return { eventId: null, place, placeKey, now: true, day: D0, pickup: nowMinutes() + 6, home: 'none', homeAt: roundTo(nowMinutes() + 120, 15), quote: null, vendor: 'Uber' };
}

function arriveAt(trip) {
  return (trip.now ? nowMinutes() + 6 : trip.pickup) + placeOf(trip).trip;
}

function fareOf(trip) {
  if (trip.another) return { low: trip.another, high: trip.another, about: trip.another, both: false, laterHome: false };
  const place = placeOf(trip);
  const both = trip.home === 'at';
  const low = place.low + (both ? place.back[0] : 0);
  const high = place.high + (both ? place.back[1] : 0);
  return { low, high, about: midpoint(low, high), both, laterHome: trip.home === 'call' };
}

function needsSusan(trip) {
  return fareOf(trip).high > limitDollars();
}

function fareRange(trip) {
  const fare = fareOf(trip);
  return `${money(fare.low)}–${money(fare.high)}`;
}

function stuckTooLong(ride) {
  return STUCK.includes(ride.phase) && nowMinutes() - ride.heardAt >= STUCK_NEEDS_SUSAN_MINUTES;
}

function companionLine(ride) {
  if (!rides.setUp) return null;
  if (ride.phase === 'arrived' && sameD(ride.arrivedDay, D0)) return { title: `${LAYER.her()} arrived at ${placeOf(ride).label}`, detail: tLab(ride.arrivedAt), bringHome: waitsForHome(ride) };
  if (STUCK.includes(ride.phase) && !stuckTooLong(ride)) return { title: `Ride to ${placeOf(ride).label}`, detail: `${ride.phase === 'noCar' ? `${ride.vendor} says the driver didn’t come` : `${ride.vendor} can’t take it`} · ${LAYER.her()} is choosing`, stuck: true };
  if (!['coming', 'here', 'onWay'].includes(ride.phase) || ride.cancelling) return null;
  return { title: `Ride to ${placeOf(ride).label}`, detail: phoneStatus(ride) };
}

function phoneStatus(ride) {
  if (ride.cancelling || ride.endQueued) return statusOf(ride);
  if (ride.phase === 'onWay') return `${LAYER.her()} is on the way · gets there ${tLab(ride.arrive)}`;
  if (ride.phase === 'coming') return `${ride.vendor} says the car comes in ${minutesWords(ride.eta)}`;
  if (ride.phase !== 'here') return statusOf(ride);
  if (ride.comingOut && ride.outDelivered) return `${ride.vendor} says the car is here · ${LAYER.her()} is coming out`;
  if (ride.needsMinute && !ride.comingOut) return `${ride.vendor} says the car is here · ${LAYER.her()} needs a minute`;
  return `${ride.vendor} says the car is here · ${LAYER.her()} hasn’t come out yet`;
}

function pickupWords(trip) {
  if (trip.another) return `In about ${ANOTHER_CAR_MINUTES} minutes`;
  return trip.now ? 'Now' : whenWords(trip.day, trip.pickup);
}

function homeWords(trip) {
  return trip.home === 'at' ? tLab(trip.homeAt) : trip.home === 'call' ? 'When I’m ready' : 'No ride home';
}

function rideById(id) {
  return rides.list.find((ride) => ride.id === Number(id)) || null;
}

function focusRide() {
  const today = rides.list.filter((ride) => ride.phase !== 'arrived' || sameD(ride.arrivedDay, D0));
  return LIVE.map((phase) => today.filter((ride) => ride.phase === phase).sort((a, b) => a.day - b.day || a.pickup - b.pickup)[0]).find(Boolean) || null;
}

function statusOf(ride) {
  if (ride.cancelling) return 'Cancelling…';
  if (ride.endQueued) return 'Not cancelled yet';
  switch (ride.phase) {
    case 'here': return 'Your car is here';
    case 'coming': return `Car in ${minutesWords(ride.eta)}`;
    case 'onWay': return `On the way · arrive ${tLab(ride.arrive)}`;
    case 'booking': return 'Booking your ride…';
    case 'booked': return `Booked for ${whenWords(ride.day, ride.pickup)}`;
    case 'asking': return 'Waiting for Susan’s OK';
    case 'notNow': return 'Susan said not now';
    case 'refused': return 'Ride not booked';
    case 'noCar': return `${ride.vendor} says the driver didn’t come`;
    case 'left': return `${vendorOf(ride).driver} left`;
    case 'arrived': return `Got there ${tLab(ride.arrivedAt)}`;
    default: { const unknown = ride.phase; throw Error(`rides: no status for ${unknown}`); }
  }
}

function later(ride, ms, phase, step) {
  setTimeout(() => {
    const current = rideById(ride.id);
    if (!current || current.phase !== phase || current.cancelling) return;
    step(current);
    G.render();
  }, ms);
}

function tellUnlessShowing(shown) {
  if (!LAYER.isShowing('rides')) LAYER.tell(shown);
}

function nextRef(vendor) {
  rides.nextRef += 1;
  return `#${VENDORS[vendor].ref + rides.nextRef}`;
}

function heard(ride, phase) {
  ride.phase = phase;
  ride.heardAt = nowMinutes();
}

const tripKey = (trip) => (trip.eventId ? `event:${trip.eventId}` : `place:${trip.placeKey}`);

function refuse(ride) {
  heard(ride, 'refused');
  tellUnlessShowing({ t: 'Ride not booked', l: `${ride.vendor} can’t take this ride`, c: 'err', i: axi('alert', 30, 2.2), trip: tripKey(ride) });
}

function noCarCame(ride) {
  heard(ride, 'noCar');
  tellUnlessShowing({ t: `${ride.vendor} says the driver didn’t come`, l: `Another car can come in ${ANOTHER_CAR_MINUTES} minutes`, c: 'err', i: axi('car', 30, 2.2), trip: tripKey(ride) });
}

function sendToVendor(ride) {
  if (X.ntc && X.ntc.trip === tripKey(ride)) G.notice(null, 0);
  ride.phase = 'booking';
  awaitVendor(ride);
}

function awaitVendor(ride) {
  later(ride, 1600, 'booking', (current) => {
    if (!G.isOnline()) {
      awaitVendor(current);
      return;
    }
    if (placeOf(current).outcome === 'refused' && current.vendor === 'Uber') {
      refuse(current);
      return;
    }
    confirmBooking(current);
  });
}

function confirmBooking(ride) {
  settleTimes(ride);
  ride.arrive = arriveAt(ride);
  ride.ref = nextRef(ride.vendor);
  ride.bookedAt = nowMinutes();
  linkToCalendar(ride);
  const byWhom = bookedWords(ride);
  if (ride.now) {
    heard(ride, 'coming');
    ride.eta = 6;
    ride.pickup = nowMinutes() + ride.eta;
    linkToCalendar(ride);
    countDown(ride);
    showOverBooking(ride);
    tellUnlessShowing({ t: byWhom, l: `Your car comes in ${minutesWords(ride.eta)} · to ${placeOf(ride).label}`, i: axi('car', 30, 2.2) });
    wakeForCar();
    readBackBooking(ride);
    return;
  }
  heard(ride, 'booked');
  tellUnlessShowing({ t: byWhom, l: `Pickup ${whenWords(ride.day, ride.pickup)}`, i: axi('car', 30, 2.2) });
  readBackBooking(ride);
}

function bookedWords(ride) {
  if (ride.by === 'susan') return bothLegs(ride) ? 'Susan booked your rides' : 'Susan booked your ride';
  return bothLegs(ride) ? 'Your rides are booked' : 'Your ride is booked';
}

function readBackBooking(ride) {
  if (!S.open || ride.by === 'susan') return;
  const vendor = vendorOf(ride);
  const when = ride.now ? `${vendor.driver} comes at ${tLab(ride.pickup)} in a ${vendor.colour} ${vendor.car}` : `Pickup ${whenWords(ride.day, ride.pickup)}${ride.home === 'at' ? `, ride home ${tLab(ride.homeAt)}` : ''}`;
  LAYER.grace(`${ride.vendor} says ${ride.anotherCar ? 'another car is coming' : bookedWords(ride).replace(/^Your/, 'your')}. ${when}. You’re all done.`);
}

function countDown(ride) {
  later(ride, MINUTES_PER_TICK, 'coming', (current) => {
    if (!G.isOnline()) {
      countDown(current);
      return;
    }
    if (current.eta > 1) {
      current.eta -= 1;
      current.heardAt = nowMinutes();
      current.pickup = nowMinutes() + current.eta;
      current.arrive = current.pickup + placeOf(current).trip;
      linkToCalendar(current);
      countDown(current);
      return;
    }
    if (placeOf(current).outcome === 'noCar' && current.vendor === 'Uber' && !current.anotherCar) {
      noCarCame(current);
      return;
    }
    carArrived(current);
  });
}

function carArrived(ride) {
  heard(ride, 'here');
  ride.eta = 0;
  ride.comingOut = false;
  ride.needsMinute = false;
  showOverBooking(ride);
  if (S.open) queueMicrotask(() => {
    const said = hereSaid(ride);
    LAYER.grace(said.text);
    LAYER.point(`#gxSheet [data-t="${said.point}"]`);
  });
}

function showOverBooking(ride) {
  if (S.view !== 'rides' || !rides.screen || rides.screen.name !== 'review') return;
  rides.screen = { name: 'ride', id: ride.id };
  rides.dialog = null;
  rides.from = null;
  if (X.guide && /^rides-/.test(X.guide.target)) X.guide = null;
  X._key = null;
}

function drive(ride) {
  later(ride, 2000, 'onWay', (current) => {
    current.progress = Math.min(0.9, current.progress + 0.15);
    if (current.progress < 0.9) drive(current);
  });
}

function startTrip(ride) {
  heard(ride, 'onWay');
  ride.progress = 0;
  ride.arrive = nowMinutes() + placeOf(ride).trip;
  drive(ride);
}

function endTrip(ride) {
  heard(ride, 'arrived');
  ride.progress = 1;
  ride.arrivedAt = nowMinutes();
  ride.arrivedDay = D0;
  tellUnlessShowing({ t: `You’re at ${placeOf(ride).label}`, l: `Got there ${tLab(ride.arrivedAt)}`, i: axi('check', 30, 2.6) });
}

function newRide(trip, by) {
  const ride = { ...trip, id: rides.nextId, by, phase: 'booking', ref: '', eta: 6, progress: 0, arrive: arriveAt(trip), cancelling: false, waitLong: false, comingOut: false, needsMinute: false, heardAt: nowMinutes() };
  rides.nextId += 1;
  rides.list = rides.list.filter((other) => !(trip.eventId && other.eventId === trip.eventId) && !(placeOf(trip).homeward && other.placeKey === trip.placeKey));
  rides.list.push(ride);
  return ride;
}

function askSusan(ride) {
  ride.phase = 'asking';
  later(ride, 25000, 'asking', (current) => {
    current.waitLong = true;
  });
}

function startQuote() {
  const draft = rides.draft;
  if (!draft || draft.quote || draft.quoting) return;
  draft.quoting = true;
  setTimeout(() => {
    if (rides.draft !== draft) return;
    draft.quoting = false;
    draft.quote = fareOf(draft);
    G.render();
  }, 1200);
}

function openReview(draft, from) {
  rides.draft = settleTimes(draft);
  rides.from = from || null;
  rides.screen = { name: 'review' };
  rides.dialog = null;
  X._key = null;
  startQuote();
}

function enterScreen() {
  const [kind, id] = (rides.cardRow || '').split(':');
  rides.cardRow = null;
  if (kind === 'ride' && rideById(id)) return { name: 'ride', id: Number(id) };
  const event = kind === 'event' && eventById(Number(id));
  if (event && !rideForEvent(event.id)) {
    openReview(draftOf(event));
    return rides.screen;
  }
  return { name: 'home' };
}

document.addEventListener('click', (event) => {
  const card = event.target.closest && event.target.closest('#home .lc[data-app="rides"]');
  const row = card && event.target.closest('[data-gx-rides-row]');
  const offer = card && !row && rides.setUp && G.isOnline() && !focusRide() && nextOffer();
  rides.cardRow = row ? row.dataset.gxRidesRow : offer ? `event:${offer.eventId}` : null;
}, true);

const onMap = (place) => ({ to: place.at, homeward: place.homeward, label: place.homeward ? `Map from ${place.from} to home` : `Map from home to ${place.spot}` });

function cardMap(options, height) {
  return `<div class="gx-rides-cardmap" style="height:${height}px">${mapSvg({ ...options, width: 432, height })}</div>`;
}

function whenBlock(day, minutes) {
  return `<div class="gx-rides-when"><b>${esc(weekday(day).toUpperCase())}</b><span>${esc(tLab(minutes))}</span></div><div class="gx-rides-bar"></div>`;
}

function cardRow(lead, title, sub, target) {
  return `<div class="lpanel gx-rides-row"${target ? ` data-gx-rides-row="${target}"` : ''}>${lead}<div class="gx-rides-text"><b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div></div>`;
}

function driverRow(ride, plate, target) {
  const vendor = vendorOf(ride);
  return cardRow(LAYER.avatar(vendor.driver, 56), vendor.driver, plate ? carWords(vendor) : `${carWords(vendor)} · ${vendor.plate}`, target) + (plate ? `<div class="lpanel gx-rides-plate-row"><span class="gx-rides-plate">${esc(vendor.plate)}</span></div>` : '');
}

function bookedRows(trip, place) {
  const target = trip.id ? `ride:${trip.id}` : '';
  const rows = [cardRow(whenBlock(trip.day, trip.pickup), `Ride to ${place.label}`, `Get there ${tLab(arriveAt(trip))}`, target)];
  if (trip.home === 'at') rows.push(cardRow(whenBlock(trip.day, trip.homeAt), 'Ride home', `From ${place.spot}`, target));
  return rows.join('');
}

function rideCardBody(ride) {
  const place = placeOf(ride);
  const target = `ride:${ride.id}`;
  const toPlace = cardRow(markHtml(place, 56), place.label, place.spot === place.label ? '' : place.spot, target);
  switch (ride.phase) {
    case 'coming': return cardMap({ ...onMap(place), car: 'approach', eta: ride.eta }, 236) + driverRow(ride, false, target);
    case 'here': return driverRow(ride, true, target) + LAYER.ui.quietLine(`${vendorOf(ride).driver} is ${ride.needsMinute ? 'waiting ' : ''}outside.`, 'car');
    case 'onWay': return cardMap({ ...onMap(place), car: ride.progress }, 236) + toPlace;
    case 'booked': return bookedRows(ride, place);
    case 'asking': return cardRow(LAYER.avatar('Susan', 56), `Ride to ${place.label}`, `${pickupWords(ride)} · About ${money(fareOf(ride).about)}`, target);
    case 'refused': return toPlace + LAYER.ui.quietLine(`${ride.vendor} can’t take this ride.`, 'alert');
    case 'noCar': return toPlace + LAYER.ui.quietLine('Another car can come in 6 minutes.', 'alert');
    case 'left': return toPlace + LAYER.ui.quietLine(`${vendorOf(ride).driver} left without you. No charge yet.`, 'alert');
    default: return toPlace;
  }
}

function lastHeard(ride) {
  return ride && ride.ref && ['booked', 'coming', 'here', 'onWay'].includes(ride.phase) ? ride : null;
}

function heardBeforeOffline(ride) {
  return rides.offlineAt === null || ride.heardAt <= rides.offlineAt;
}

function offlineCardBody(ride) {
  const known = lastHeard(ride);
  if (ride && ride.phase === 'booking') return cardRow(markHtml(placeOf(ride), 56), `Ride to ${placeOf(ride).label}`, `No internet. ${ride.vendor} hasn’t answered.`);
  if (!known) return LAYER.ui.ghost();
  const place = placeOf(known);
  if (known.phase === 'booked') return bookedRows(known, place);
  return cardRow(markHtml(place, 56), `Ride to ${place.label}`, known.phase === 'onWay' ? `${known.vendor} said arrive at ${tLab(known.arrive)}` : known.phase === 'here' ? `${known.vendor} said your car was here` : `${known.vendor} said pickup at ${tLab(known.pickup)}`);
}

const OFFLINE_STATUS = 'Last updated a few minutes ago';

function carArt(width) {
  return `<svg width="${width}" height="${Math.round(width * 0.7)}" viewBox="0 0 200 140" aria-hidden="true" style="display:block;filter:drop-shadow(0 14px 18px rgba(59,47,99,.2))"><defs><linearGradient id="gx-car-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8E7BEE"/><stop offset="1" stop-color="#4B3C8C"/></linearGradient></defs><path d="M46 58l18-30a14 14 0 0 1 12-7h48a14 14 0 0 1 12 7l18 30z" fill="#3B2F63"/><path d="M62 56l12-22a6 6 0 0 1 5-3h17v25zM104 31h17a6 6 0 0 1 5 3l12 22h-34z" fill="#CFE3F7"/><rect x="12" y="54" width="176" height="54" rx="22" fill="url(#gx-car-body)"/><rect x="12" y="54" width="176" height="18" rx="9" fill="#fff" opacity=".14"/><rect x="18" y="72" width="22" height="12" rx="6" fill="#F3C443"/><rect x="160" y="72" width="22" height="12" rx="6" fill="#F06B6B"/><circle cx="56" cy="108" r="21" fill="#2A2342"/><circle cx="56" cy="108" r="9" fill="#B9C1D0"/><circle cx="144" cy="108" r="21" fill="#2A2342"/><circle cx="144" cy="108" r="9" fill="#B9C1D0"/></svg>`;
}

const CARD_ART = carArt(123);

function glance(context) {
  if (!rides.setUp) return LAYER.ui.notSetUpCard(context, CARD_ART);
  return { art: CARD_ART, ...glanceBody(context) };
}

function glanceBody(context) {
  const ride = focusRide();
  if (!context.online) return { status: ride && ride.phase === 'booking' ? 'Not booked yet' : !lastHeard(ride) ? 'Needs the internet' : ride.phase === 'booked' ? statusOf(ride) : OFFLINE_STATUS, body: offlineCardBody(ride) };
  if (ride) return { status: statusOf(ride), body: rideCardBody(ride) };
  const offer = nextOffer();
  if (offer) {
    const place = placeOf(offer);
    return { status: 'No ride booked yet', body: cardRow(markHtml(place, 56), `Ride to ${place.label}?`, `Pickup ${whenWords(offer.day, offer.pickup)}`, `event:${offer.eventId}`) };
  }
  return { status: 'No rides booked', body: LAYER.ui.ghost() + LAYER.ui.graceLine('Ask Grace for a ride.') };
}

function routeThrough(from, to) {
  if (from[1] === to[1]) return [from, to];
  const middle = (from[0] + to[0]) / 2;
  const street = [...STREETS_DOWN].sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
  return [from, [street, from[1]], [street, to[1]], to];
}

function pointAlong(points, fraction) {
  const lengths = points.slice(1).map((point, index) => Math.hypot(point[0] - points[index][0], point[1] - points[index][1]));
  let distance = Math.max(0, Math.min(1, fraction)) * lengths.reduce((sum, length) => sum + length, 0);
  const travelled = [points[0]];
  for (let index = 0; index < lengths.length; index += 1) {
    const [start, end] = [points[index], points[index + 1]];
    if (distance <= lengths[index]) {
      const part = lengths[index] ? distance / lengths[index] : 0;
      const at = [start[0] + (end[0] - start[0]) * part, start[1] + (end[1] - start[1]) * part];
      travelled.push(at);
      return { at, travelled };
    }
    distance -= lengths[index];
    travelled.push(end);
  }
  return { at: points[points.length - 1], travelled };
}

function glyphAt(name, [x, y], size, colour) {
  const scale = size / 24;
  return `<g transform="translate(${(x - size / 2).toFixed(1)} ${(y - size / 2).toFixed(1)}) scale(${scale.toFixed(3)})" fill="none" style="stroke:${colour}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${AXP[name]}</g>`;
}

function pin([x, y], radius, fill, glyph) {
  return `<circle cx="${x}" cy="${y}" r="${(radius * 1.22).toFixed(1)}" style="fill:var(--gx-background)"/><circle cx="${x}" cy="${y}" r="${radius.toFixed(1)}" style="fill:${fill}"/>${glyphAt(glyph, [x, y], radius * 1.05, 'var(--gx-background)')}`;
}

function mapSvg({ to, homeward, car, eta, done, width, height, label }) {
  const route = to ? routeThrough(homeward ? to : HOME_SPOT, homeward ? HOME_SPOT : to) : null;
  const start = homeward ? to : HOME_SPOT;
  const approaches = car === 'approach' && !homeward;
  const points = [HOME_SPOT, ...(route || []), ...(approaches ? APPROACH : [])];
  const pad = 120;
  let left = Math.min(...points.map((point) => point[0])) - pad;
  let top = Math.min(...points.map((point) => point[1])) - pad;
  let spanX = Math.max(...points.map((point) => point[0])) + pad - left;
  let spanY = Math.max(...points.map((point) => point[1])) + pad - top;
  if (spanX / spanY < width / height) {
    const wider = spanY * (width / height);
    left -= (wider - spanX) / 2;
    spanX = wider;
  } else {
    const taller = spanX / (width / height);
    top -= (taller - spanY) / 2;
    spanY = taller;
  }
  const unit = spanX / width;
  const thin = ' vector-effect="non-scaling-stroke"';
  const line = (list) => list.map((point) => point.map((value) => value.toFixed(1)).join(',')).join(' ');
  let svg = `<svg viewBox="${[left, top, spanX, spanY].map((value) => value.toFixed(1)).join(' ')}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(label || 'Map of the ride')}"><rect x="-2000" y="-2000" width="5000" height="5000" style="fill:var(--gx-panel)"/>`;
  svg += [[312, 282, 156, 126], [852, 132, 136, 106], [132, 282, 156, 126], [672, 452, 156, 86], [1012, 452, 136, 86], [492, 132, 156, 106]].map(([x, y, w, h], index) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${(14 * unit).toFixed(1)}" style="fill:var(${index % 2 ? '--gx-accent' : '--gx-bubble-system'})"/>`).join('');
  svg += STREETS_ACROSS.map((y) => `<line x1="-2000" y1="${y}" x2="3000" y2="${y}" style="stroke:var(--gx-background)" stroke-width="9"${thin}/>`).join('');
  svg += STREETS_DOWN.map((x) => `<line x1="${x}" y1="-2000" x2="${x}" y2="3000" style="stroke:var(--gx-background)" stroke-width="9"${thin}/>`).join('');
  if (approaches) svg += `<polyline points="${line(APPROACH)}" fill="none" style="stroke:var(--gx-lavender)" stroke-width="5" stroke-dasharray="2 10" stroke-linecap="round"${thin}/>`;
  if (route) {
    svg += `<polyline points="${line(route)}" fill="none" style="stroke:var(--gx-background)" stroke-width="15" stroke-linejoin="round" stroke-linecap="round"${thin}/>`;
    svg += `<polyline points="${line(route)}" fill="none" style="stroke:var(--gx-primary)" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"${thin}/>`;
    if (typeof car === 'number') svg += `<polyline points="${line(pointAlong(route, car).travelled)}" fill="none" style="stroke:var(--gx-pale)" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"${thin}/>`;
  }
  const radius = 20 * unit;
  const endedHome = done && homeward;
  const endedAway = done && !homeward;
  svg += pin(HOME_SPOT, radius, endedHome ? 'var(--gx-ok)' : 'var(--gx-primary)', endedHome ? 'check' : 'home');
  if (to) svg += pin(to, radius, endedAway ? 'var(--gx-ok)' : 'var(--gx-rose)', endedAway ? 'check' : 'flag');
  const carAt = approaches ? pointAlong(APPROACH, 1 - Math.min(7, eta || 6) / 8).at : car === 'here' ? [start[0] + 40 * unit, start[1] - 34 * unit] : typeof car === 'number' && route ? pointAlong(route, car).at : null;
  if (carAt) svg += `<circle cx="${carAt[0].toFixed(1)}" cy="${carAt[1].toFixed(1)}" r="${(24 * unit).toFixed(1)}" style="fill:var(--gx-background);stroke:var(--gx-border)" stroke-width="2"${thin}/>${glyphAt('car', carAt, 28 * unit, 'var(--gx-primary)')}`;
  return `${svg}</svg>`;
}

function bigMap(options) {
  return `<div class="gx-rides-map">${mapSvg({ width: 520, height: 620, ...options })}</div>`;
}

function factRow({ icon, label, value, sub, act, target, warn, busy }) {
  const tag = act ? 'button' : 'div';
  const attributes = act ? ` data-ax="${act}" aria-label="${esc(`${label}, ${value}. Change`)}"` : busy ? ' aria-busy="true"' : '';
  return `<${tag} class="a-row gx-rides-fact${warn ? ' gx-rides-warn' : ''}"${attributes}${target ? ` data-t="${target}"` : ''}><span class="gx-rides-fact-icon">${busy ? LAYER.ui.spinner() : axi(icon, 28, 2.2)}</span><span class="gx-rides-fact-text"><span class="a-s">${esc(label)}</span><span class="a-ttl">${esc(value)}</span>${sub ? `<span class="a-sub">${esc(sub)}</span>` : ''}</span>${act ? `<span class="chev">${axi('chevR', 26, 2.4)}</span>` : ''}</${tag}>`;
}

function factLine({ icon, label, value, busy }) {
  return `<div class="gx-rides-line2"${busy ? ' aria-busy="true"' : ''}><span class="gx-rides-fact-icon">${busy ? LAYER.ui.spinner() : axi(icon, 28, 2.2)}</span><span class="gx-rides-fact-text"><span class="a-s">${esc(label)}</span><span class="a-ttl">${esc(value)}</span></span></div>`;
}

function fareLine(trip) {
  const fare = trip.quote;
  return factLine({ icon: 'tag', label: 'Price', value: fare ? `About ${money(fare.about)}${fare.both ? ' there and back' : ''}` : 'Getting the price…', busy: !fare });
}

function homeHtml() {
  const shownRides = rides.list.filter((ride) => ride.phase !== 'arrived' || sameD(ride.arrivedDay, D0));
  const rideRows = shownRides.map((ride) => {
    const place = placeOf(ride);
    return `<button class="a-row" data-ax="gx-rides-open:${ride.id}">${stateMark(ride)}<span class="gx-rides-fact-text"><span class="a-ttl">${esc(`Ride to ${place.label}`)}</span><span class="a-sub">${esc(statusOf(ride))}</span></span><span class="chev">${axi('chevR', 26, 2.4)}</span></button>`;
  }).join('');
  const tiles = [];
  const next = appointmentsAhead().find((event) => !rideForEvent(event.id) && !needsNoCar(event));
  if (next) {
    const place = placeForEvent(next);
    tiles.push(tile({ mark: markHtml(place, 56), title: place.label, sub: `Appointment ${whenWords(next.day, next.start)}`, act: `gx-rides-event:${next.id}`, target: `rides-place-${next.id}` }));
  }
  for (const key of WHERE_TO) {
    const place = PLACES[key];
    tiles.push(tile({ mark: markHtml(place, 56), title: place.label, sub: '', act: `gx-rides-pick:${key}`, target: `rides-place-${key}` }));
  }
  const elsewhere = LAYER.ui.askRow('Somewhere else? Tell Grace', 'gx-rides-else').replace('<button ', '<button data-t="rides-else" ');
  return `<div class="gx-rides-page">${rideRows ? `<div class="gx-rides-list">${rideRows}</div>` : ''}<h2 class="a-h${rideRows ? ' gx-rides-gap' : ''}">Where to?</h2><div class="gx-rides-grid">${tiles.join('')}</div>${elsewhere}</div>`;
}

function stateMark(ride) {
  const icon = ['booked', 'arrived'].includes(ride.phase) ? 'check' : ['refused', 'noCar', 'left', 'notNow'].includes(ride.phase) ? 'alert' : 'car';
  return `<span class="gx-rides-mark" style="width:56px;height:56px" aria-hidden="true">${axi(icon, 26, icon === 'check' ? 2.6 : 2.2)}</span>`;
}

function tile({ mark, title, sub, act, target }) {
  return `<button class="a-row" data-ax="${act}" data-t="${target}">${mark}<span class="gx-rides-fact-text"><span class="a-ttl">${esc(title)}</span>${sub ? `<span class="a-sub">${esc(sub)}</span>` : ''}</span><span class="chev">${axi('chevR', 26, 2.4)}</span></button>`;
}

function reviewHtml() {
  const draft = rides.draft;
  const place = placeOf(draft);
  const asks = needsSusan(draft);
  const ready = !!draft.quote;
  const bookStoryAttr = asks
    ? `data-story='spec/concierge/ridePlanning.md, "Story: Susan approves a ride"' data-quint="quoteRide"`
    : `data-story='spec/concierge/ridePlanning.md, "Story: Book a ride"' data-quint="quoteRide"`;
  const button = `<button class="a-btn prom gx-rides-final" data-ax="gx-rides-book" data-t="rides-book" ${bookStoryAttr} data-final${ready ? '' : ' aria-disabled="true"'}>${asks ? `${LAYER.avatar('Susan', 40)}Ask Susan to OK it` : `${axi('car', 24, 2.2)}Book ride`}</button>`;
  const notes = [
    draft.eventId && lateBy(draft) >= 0 ? getThereWords(draft) : '',
    draft.home === 'call' && ready ? 'The ride home is priced when you’re ready.' : '',
    draft.home === 'call' ? COME_HOME : '',
    asks && ready ? limitLine() : '',
  ].filter(Boolean).map((text) => `<p class="a-s gx-rides-note">${esc(text)}</p>`).join('');
  const choices = factRow({ icon: 'clock', label: 'Pickup', value: pickupWords(draft), act: 'gx-rides-time', target: 'rides-pickup' }) + (place.homeward ? '' : factRow({ icon: 'home', label: 'Ride home', value: homeWords(draft), act: 'gx-rides-homeopt', target: 'rides-home' }));
  const facts = `<div class="a-panel gx-rides-facts">${factLine({ icon: 'flag', label: 'Get there', value: tLab(arriveAt(draft)) })}${fareLine(draft)}</div>`;
  if (S.open) return `<div class="gx-rides-col gx-rides-wide"><div class="gx-rides-pair">${choices}</div>${facts}${notes}${button}</div>`;
  return `<div class="gx-rides-split"><div class="gx-rides-col">${choices}${facts}<div class="gx-rides-fill"></div>${notes}${button}</div>${bigMap(onMap(place))}</div>`;
}

function centred(art, heading, lines, buttons) {
  return `<div class="gx-empty gx-rides-centre">${art}<h2 class="a-h">${esc(heading)}</h2>${lines.map((line) => `<p class="a-s gx-rides-line">${line}</p>`).join('')}<div class="a-btns gx-rides-btns">${buttons}</div></div>`;
}

function stateArt(icon, tone) {
  return `<span class="gx-empty-art${tone === 'warn' ? ' gx-empty-warn' : ''}" aria-hidden="true">${axi(icon, 44, 2)}</span>`;
}

function summaryRow(ride) {
  const place = placeOf(ride);
  return `<div class="a-row gx-rides-summary">${markHtml(place, 56)}<span class="gx-rides-fact-text"><span class="a-ttl">${esc(place.label)}</span><span class="a-sub">${esc(`${pickupWords(ride)} · About ${money(fareOf(ride).about)}`)}</span></span></div>`;
}

const bothLegs = (ride) => ride.home === 'at' && !ride.another;
const cancelLabel = (ride) => (bothLegs(ride) ? 'Cancel both rides' : 'Cancel ride');
const pickupSaid = (ride) => (ride.now ? `now, ${tLab(ride.pickup)}` : `${sameD(ride.day, D0) ? 'today' : dayName(ride.day)} ${tLab(ride.pickup)}`);

function cancelButton(ride) {
  return `<button class="a-btn warn" data-ax="gx-rides-cancel:${ride.id}" data-t="rides-cancel" data-story='spec/concierge/ridePlanning.md, "Story: Book a ride"' data-quint="hasRide">${axi('x', 22, 2.2)}${cancelLabel(ride)}</button>`;
}

const anotherFare = (ride) => placeOf(ride).high + 2;
const otherVendor = (ride) => (ride.vendor === 'Uber' ? 'Lyft' : 'Uber');

const anotherNeedsSusan = (ride) => needsSusan({ another: anotherFare(ride) });
const anotherLimitLines = (ride) => (anotherNeedsSusan(ride) ? [esc(`It costs about ${money(anotherFare(ride))}. ${limitLine()}`)] : []);
const anotherLabel = (ride, words) => (anotherNeedsSusan(ride) ? 'Ask Susan to OK it' : `${words} · About ${money(anotherFare(ride))}`);
const anotherIcon = (ride) => (anotherNeedsSusan(ride) ? LAYER.avatar('Susan', 40) : axi('car', 24, 2.2));

function againButton(ride) {
  return `<button class="a-btn prom gx-rides-final" data-ax="gx-rides-again:${ride.id}" data-t="rides-again" data-story='spec/concierge/ridePlanning.md, "Story: No car came"' data-quint="prepareRide" data-final>${anotherIcon(ride)}${anotherLabel(ride, `Book with ${otherVendor(ride)}`)}</button>`;
}

function anotherButton(ride) {
  return `<button class="a-btn prom" data-ax="gx-rides-another:${ride.id}" data-t="rides-another" data-story='spec/concierge/ridePlanning.md, "Story: No car came"' data-quint="prepareRide" data-final>${anotherIcon(ride)}${anotherLabel(ride, 'Get another car')}</button>`;
}

function videoSusanButton() {
  return canCallSusan() ? `<button class="a-btn" data-ax="gx-rides-call-susan">${axi('video', 24, 2.2)}Video call Susan</button>` : '';
}

function driverPanel(ride) {
  const vendor = vendorOf(ride);
  return `<div class="a-row gx-rides-driver">${LAYER.avatar(vendor.driver, 72)}<span class="gx-rides-fact-text"><span class="a-ttl">${esc(vendor.driver)}</span><span class="a-sub">${esc(carWords(vendor))}</span><span class="gx-rides-plate gx-rides-plate-inline">${esc(vendor.plate)}</span></span></div>`;
}

function homeLegRow(ride, sub) {
  if (ride.home === 'none') return '';
  if (ride.home === 'call') return `<p class="a-b gx-rides-note">${esc(COME_HOME)}</p>`;
  return factRow({ icon: 'home', label: 'Ride home', value: tLab(ride.homeAt), sub });
}

function getThereRow(ride, sub) {
  return factRow({ icon: 'flag', label: 'Get there', value: tLab(ride.arrive), sub });
}

function offlineBookingHtml(ride) {
  return split(`<div class="gx-rides-status"><span class="gx-rides-ok">${axi('wifi', 30, 2.2)}</span><h2 class="a-h">Not booked yet</h2></div><p class="a-b">${esc(`No internet. ${ride.vendor} hasn’t answered.`)}</p>${factRow({ icon: 'clock', label: 'Pickup', value: pickupWords(ride) })}`);
}

function offlineRideHtml(ride) {
  const place = placeOf(ride);
  if (!heardBeforeOffline(ride)) return split(`<div class="gx-rides-status"><span class="gx-rides-ok">${axi('wifi', 30, 2.2)}</span><h2 class="a-h">Not known</h2></div><p class="a-b">No internet. Grace can’t check this ride until it’s back.</p>`);
  if (ride.endQueued) return split(`<div class="gx-rides-status"><span class="gx-rides-ok">${axi('wifi', 30, 2.2)}</span><h2 class="a-h">${esc(statusOf(ride))}</h2></div><p class="a-b">${esc(`No internet. The ride can’t be cancelled until the internet is back. ${ride.vendor} still has it booked.`)}</p>${factRow({ icon: 'clock', label: 'Pickup', value: pickupWords(ride) })}`);
  const what = ride.phase === 'booked' ? statusOf(ride) : ride.phase === 'here' ? 'Your car is here' : ride.phase === 'onWay' ? 'On the way' : `Pickup ${tLab(ride.pickup)}`;
  const driver = ride.phase === 'booked' ? '' : driverPanel(ride);
  const live = ride.phase === 'booked' ? null : onMap(place);
  return split(`<div class="gx-rides-status"><span class="gx-rides-ok">${axi('car', 30, 2.2)}</span><h2 class="a-h">${esc(what)}</h2></div><p class="a-b">${esc(`No internet. This is what ${ride.vendor} said at ${tLab(ride.heardAt)}.`)}</p>${driver}${getThereRow(ride)}`, live);
}

function rideHtml(ride) {
  const place = placeOf(ride);
  const vendor = vendorOf(ride);
  if (ride.cancelling) return centred(`<span class="gx-empty-art">${LAYER.ui.spinner()}</span>`, 'Cancelling…', [esc(`Waiting for ${ride.vendor} to say it’s cancelled.`)], '');
  switch (ride.phase) {
    case 'asking': {
      const heading = ride.waitLong ? 'Susan hasn’t answered' : 'Waiting for Susan’s OK';
      const quietLine = !ride.waitLong && quietHours() ? [esc('It’s Susan’s quiet time, so her phone won’t ring. She may answer in the morning. Nothing is booked yet.')] : [];
      const buttons = ride.waitLong && canCallSusan()
        ? `<button class="a-btn prom" data-ax="gx-rides-call-susan">${axi('video', 24, 2.2)}Video call Susan</button><button class="a-btn" data-ax="gx-rides-go-home">Close</button>`
        : closeButton;
      return centred(LAYER.avatar('Susan', 112), heading, quietLine, `${summaryRow(ride)}${buttons}<button class="a-btn warn" data-ax="gx-rides-withdraw:${ride.id}" data-t="rides-withdraw">Stop asking Susan</button>`);
    }
    case 'notNow':
      return centred(LAYER.avatar('Susan', 112), 'Susan said not now', [esc(`The ride to ${place.label} isn’t booked.`)], canCallSusan() ? `<button class="a-btn prom" data-ax="gx-rides-call-susan">${axi('video', 24, 2.2)}Video call Susan</button>` : closeButton);
    case 'refused':
      return centred(stateArt('alert', 'warn'), 'Ride not booked', [esc(`${ride.vendor} can’t take this ride. ${otherVendor(ride)} can.`), ...anotherLimitLines(ride)], againButton(ride));
    case 'noCar':
      return centred(stateArt('car', 'warn'), `${ride.vendor} says the driver didn’t come`, [`Another car can come in ${ANOTHER_CAR_MINUTES} minutes.`, ...anotherLimitLines(ride)], `${anotherButton(ride)}${videoSusanButton()}`);
    case 'left':
      return centred(stateArt('car', 'warn'), `${vendor.driver} left without you`, ['No charge yet.', ...anotherLimitLines(ride)], `${anotherButton(ride)}${videoSusanButton()}`);
    case 'booking':
      return split(`<div class="gx-rides-status">${LAYER.ui.spinner()}<h2 class="a-h">Booking your ride…</h2></div><p class="a-s">Waiting for an answer. Nothing is booked yet.</p>${factRow({ icon: 'clock', label: 'Pickup', value: pickupWords(ride) })}<div class="a-btns"><button class="a-btn" data-ax="gx-rides-stop:${ride.id}" data-t="rides-stop">${axi('x', 22, 2.2)}Cancel</button></div>`);
    case 'booked': {
      const onCalendar = calendarWords(ride);
      return split(`<div class="gx-rides-status"><span class="gx-rides-ok">${axi('check', 30, 2.6)}</span><h2 class="a-h">${bookedWords(ride)}</h2></div>${factRow({ icon: 'clock', label: 'Pickup', value: pickupWords(ride) })}${getThereRow(ride, ride.home === 'at' ? '' : onCalendar)}${homeLegRow(ride, onCalendar)}${ride.home === 'call' && onCalendar ? `<p class="a-s gx-rides-note">${esc(onCalendar)}</p>` : ''}<div class="a-btns">${cancelButton(ride)}</div>`);
    }
    case 'coming':
      return split(`<div class="gx-rides-eta" role="img" aria-label="${esc(`Car comes in ${minutesWords(ride.eta)}`)}"><b>${ride.eta}</b><span>${ride.eta === 1 ? 'minute' : 'minutes'}</span></div><p class="a-b">${esc(`Your car comes at ${tLab(ride.pickup)}.`)}</p>${driverPanel(ride)}${getThereRow(ride)}<div class="gx-rides-fill"></div><div class="a-btns">${cancelButton(ride)}</div>`, { ...onMap(place), car: 'approach', eta: ride.eta });
    case 'here':
      return split(`<div class="gx-rides-status"><span class="gx-rides-ok">${axi('car', 30, 2.2)}</span><h2 class="a-h">Your car is here</h2></div><p class="a-b">${esc(ride.comingOut ? (ride.outDelivered ? `${vendor.driver} knows you’re coming.` : `Telling ${vendor.driver} you’re coming…`) : ride.lastMinute ? `${vendor.driver} can wait about 1 more minute.` : ride.needsMinute ? (ride.minuteDelivered ? `${vendor.driver} knows you need a minute.` : `${vendor.driver} is waiting outside.`) : `${vendor.driver} is outside.`)}</p>${driverPanel(ride)}<div class="gx-rides-fill"></div><div class="a-btns">${ride.comingOut ? '' : outButtons(ride)}${cancelButton(ride)}</div>`, { ...onMap(place), car: 'here' });
    case 'onWay':
      return split(`<div class="gx-rides-status"><span class="gx-rides-ok">${axi('car', 30, 2.2)}</span><h2 class="a-h">On the way</h2></div>${getThereRow(ride)}${homeLegRow(ride)}`, { ...onMap(place), car: ride.progress });
    case 'arrived':
      return split(`<div class="gx-rides-status"><span class="gx-rides-ok">${axi('check', 30, 2.6)}</span><h2 class="a-h">${esc(`Got there ${tLab(ride.arrivedAt)}`)}</h2></div><p class="a-s">${esc(place.spot)}</p>${homeLegRow(ride)}${waitsForHome(ride) ? `<div class="a-btns"><button class="a-btn prom" data-ax="gx-rides-bring-home:${ride.id}" data-t="rides-bring-home">${axi('car', 24, 2.2)}Get my ride home</button></div>` : ''}`, { ...onMap(place), done: true });
    default: { const unknown = ride.phase; throw Error(`rides: no screen for ${unknown}`); }
  }
}

function calendarWords(ride) {
  return ride.eventId ? `On your calendar · ${dayName(ride.day)}` : '';
}

function split(left, map) {
  return map ? `<div class="gx-rides-split"><div class="gx-rides-col">${left}</div>${bigMap(map)}</div>` : `<div class="gx-rides-col gx-rides-wide">${left}</div>`;
}

function render() {
  if (!rides.setUp) return concierge().notSetUpView('rides', 'car');
  if (!G.isOnline()) {
    const ride = focusRide();
    if (ride && ride.phase === 'booking') return offlineBookingHtml(ride);
    const known = lastHeard(ride);
    return known ? offlineRideHtml(known) : LAYER.ui.needsInternet('Booking a ride needs the internet.');
  }
  const screen = currentScreen();
  if (screen.name === 'review' && rides.draft) return reviewHtml();
  if (screen.name === 'ride' && rideById(screen.id)) return rideHtml(rideById(screen.id));
  rides.screen = { name: 'home' };
  return homeHtml();
}

function currentScreen() {
  if (!rides.screen) rides.screen = enterScreen();
  return rides.screen;
}

function backCapsule() {
  if (rides.from && rides.from.back) return rides.from.back;
  const event = rides.from && eventById(rides.from.eventId);
  return event ? [event.title, 'gx-rides-back'] : ['Rides', 'gx-rides-home'];
}

function header() {
  if (!rides.setUp) return {};
  if (!G.isOnline()) {
    const ride = focusRide();
    const known = ride && ride.phase === 'booking' ? ride : lastHeard(ride);
    return known ? { title: `Ride to ${placeOf(known).label}` } : {};
  }
  const screen = currentScreen();
  if (screen.name === 'review' && rides.draft) return { title: `Book a ride to ${placeOf(rides.draft).label}`, back: backCapsule() };
  const ride = screen.name === 'ride' && rideById(screen.id);
  if (ride) return { title: `Ride to ${placeOf(ride).label}`, back: backCapsule() };
  return {};
}

function describe() {
  if (!rides.setUp) return 'Rides app: Not set up. Button: Ask Susan to set this up.';
  const screen = rides.screen || { name: 'home' };
  if (screen.name === 'review' && rides.draft) {
    const draft = rides.draft;
    const fare = draft.quote ? `About ${money(draft.quote.about)}` : 'price not in yet';
    return `Rides: ride to ${placeOf(draft).label}, pickup ${pickupWords(draft)}, arrive ${tLab(arriveAt(draft))}, ride home ${homeWords(draft)}, ${fare}; not booked yet. Targets: rides-pickup, rides-home, rides-book (the ${needsSusan(draft) ? 'Ask Susan to OK it' : 'Book ride'} button; Margaret taps it).`;
  }
  const ride = screen.name === 'ride' && rideById(screen.id);
  if (ride) return `Rides: ride to ${placeOf(ride).label}: ${statusOf(ride)}.${ride.phase === 'here' ? ' Button: I’m coming out.' : waitsForHome(ride) ? ' Target: rides-bring-home = Get my ride home.' : ''}`;
  return `Rides app, Where to. Targets: ${appointmentsAhead().slice(0, 1).map((event) => `rides-place-${event.id} = ${placeForEvent(event).label}`).concat(WHERE_TO.map((key) => `rides-place-${key} = ${PLACES[key].label}`)).join('; ')}; rides-else = Somewhere else? Tell Grace.`;
}

function lateBy(draft) {
  const event = eventById(draft.eventId);
  return event ? arriveAt(draft) - event.start : null;
}

function getThereWords(draft) {
  const event = eventById(draft.eventId);
  const arrive = `You get there at ${tLab(arriveAt(draft))}`;
  if (!event) return `${arrive}.`;
  const late = lateBy(draft);
  const place = placeOf(draft).label;
  if (late < 0) return `${arrive}, before ${place} at ${tLab(event.start)}.`;
  return `${arrive}. That’s ${late ? `${minutesWords(late)} after` : 'the same time as'} ${place} at ${tLab(event.start)}.`;
}

function dialogHtml() {
  if (S.view !== 'rides' || !rides.dialog) return '';
  const draft = rides.draft;
  if (rides.dialog === 'time' && draft) {
    const tiles = draft.eventId
      ? `<p class="a-b gx-rides-dlg-line">${esc(getThereWords(draft))}</p>`
      : `<div class="a-seg gx-rides-seg">${[['now', 'Now'], ['later', 'Later today'], ['tomorrow', 'Tomorrow'], ['another', 'Another day']].map(([key, label]) => {
        const chosen = key === 'now' ? draft.now : key === 'later' ? !draft.now && sameD(draft.day, D0) : key === 'tomorrow' ? !draft.now && sameD(draft.day, addD(D0, 1)) : false;
        const tooLate = key === 'later' && nowMinutes() > 20 * 60;
        return `<button class="spdo${chosen ? ' sel' : ''}" data-ax="gx-rides-when:${key}" aria-pressed="${chosen}"${tooLate ? ' aria-disabled="true"' : ''}>${label}</button>`;
      }).join('')}</div>`;
    const clock = draft.now ? '' : stepper('gx-rides-shift', draft.pickup, 'Pickup');
    return `<h3 class="a-h gx-rides-dlg-title">Pickup time</h3>${tiles}${clock}${choiceButtons(draft.eventId && lateBy(draft) >= 0)}`;
  }
  if (rides.dialog === 'home' && draft) {
    const options = [['at', `At ${tLab(draft.homeAt)}`], ['call', 'When I’m ready'], ['none', 'No ride home']];
    return `<h3 class="a-h gx-rides-dlg-title">Ride home</h3><div class="gx-rides-options">${options.map(([key, label]) => `<button class="a-row gx-rides-option" data-ax="gx-rides-homeset:${key}" aria-pressed="${draft.home === key}"><span class="a-ttl">${esc(label)}</span>${draft.home === key ? `<span class="gx-rides-check">${axi('check', 26, 2.6)}</span>` : ''}</button>`).join('')}</div>${draft.home === 'at' ? stepper('gx-rides-homeshift', draft.homeAt, 'Ride home') : ''}${choiceButtons()}`;
  }
  if (rides.dialog.cancel) {
    const ride = rideById(rides.dialog.cancel);
    if (!ride) return '';
    const both = bothLegs(ride);
    const lines = [both ? `Pickup ${pickupSaid(ride)} and ride home ${tLab(ride.homeAt)}.` : '', feeWords(ride)].filter(Boolean).map((line) => `<div class="a-b gx-rides-dlg-line">${esc(line)}</div>`).join('');
    return `<h3 class="a-h gx-rides-dlg-title">${esc(`${both ? 'Cancel both rides' : 'Cancel your ride'} to ${placeOf(ride).label}?`)}</h3>${lines}<div class="a-btns gx-rides-btns"><button class="a-btn prom" data-ax="gx-rides-dialog-close">${both ? 'Keep the rides' : 'Keep the ride'}</button><button class="a-btn warn" data-ax="gx-rides-cancel-yes:${ride.id}" data-t="rides-cancel-yes" data-final>${axi('x', 22, 2.2)}${cancelLabel(ride)}</button></div>`;
  }
  if (rides.dialog.already) {
    const ride = rideById(rides.dialog.already);
    if (!ride) return '';
    return `<h3 class="a-h gx-rides-dlg-title">${esc(`You already have a ride to ${placeOf(ride).label}`)}</h3><div class="a-b gx-rides-dlg-line">${esc(activeWords(ride))}</div><div class="a-btns gx-rides-btns"><button class="a-btn prom" data-ax="gx-rides-open:${ride.id}" data-t="rides-see">${axi('car', 24, 2.2)}See your ride</button><button class="a-btn" data-ax="gx-rides-book-another">Book another ride</button></div>`;
  }
  return '';
}

function activeWords(ride) {
  const vendor = vendorOf(ride);
  if (ride.phase === 'here') return `${vendor.driver} is outside now.`;
  if (ride.phase === 'coming') return `Your car comes in ${minutesWords(ride.eta)}.`;
  if (ride.phase === 'onWay') return `You’re on the way. You get there at ${tLab(ride.arrive)}.`;
  if (ride.phase === 'asking') return 'Susan hasn’t said yes yet.';
  return `${ride.vendor} is booking it now.`;
}

function feeWords(ride) {
  if (ride.phase === 'here') return `${vendorOf(ride).driver} is outside. ${ride.vendor} may charge a fee to cancel now.`;
  if (ride.phase !== 'coming') return '';
  return chargedToCancel(ride) ? `The car is already coming, so there may be a ${money(CANCEL_FEE)} charge.` : `You can cancel for free until ${tLab(ride.bookedAt + FREE_CANCEL_MINUTES)}.`;
}

function choiceButtons(late) {
  return `<div class="a-btns gx-rides-btns"><button class="a-btn${late ? '' : ' prom'}" data-ax="gx-rides-dialog-close">Use this time</button><button class="a-btn${late ? ' prom' : ''}" data-ax="gx-rides-dialog-undo">Close</button></div>`;
}

function stepper(act, minutes, what) {
  return `<div class="gx-rides-stepper"><button class="a-rb" data-ax="${act}:-15" aria-label="${esc(`${what} 15 minutes earlier`)}">${axi('minus', 28, 2.4)}</button><span class="gx-rides-clock" aria-live="polite">${esc(tLab(minutes))}</span><button class="a-rb" data-ax="${act}:15" aria-label="${esc(`${what} 15 minutes later`)}">${axi('plus', 28, 2.4)}</button></div>`;
}

function outButtons(ride) {
  const minute = ride.needsMinute ? '' : `<button class="a-btn" data-ax="gx-rides-minute:${ride.id}" data-t="rides-minute">${axi('clock', 24, 2.2)}I need a minute</button>`;
  return `<button class="a-btn prom" data-ax="gx-rides-out:${ride.id}" data-t="rides-out">${axi('check', 24, 2.6)}I’m coming out</button>${minute}`;
}

const waitingForHer = () => rides.list.find((candidate) => candidate.phase === 'here' && !candidate.comingOut && (!candidate.needsMinute || candidate.lastMinute) && !candidate.cancelling) || null;

function hereSaid(ride) {
  const vendor = vendorOf(ride);
  return { text: ride.lastMinute ? `${vendor.driver} can wait about 1 more minute. Tap I’m coming out.` : `Your car is here. ${vendor.driver} is outside in a ${vendor.colour} ${vendor.car}.`, point: 'rides-out' };
}

function hereSheet() {
  const ride = waitingForHer();
  if (!ride || (S.view === 'rides' && !S.open && G.isOnline() && rides.screen && rides.screen.name === 'ride' && rides.screen.id === ride.id)) return '';
  const vendor = vendorOf(ride);
  const line = ride.lastMinute ? `${vendor.driver} can wait about 1 more minute.` : `${vendor.driver} is outside in a ${vendor.colour} ${vendor.car}, to take you to ${placeOf(ride).label}.`;
  return `<div class="gx-rides-sheet-head"><span class="gx-rides-art gx-rides-art-ok">${axi('car', 40, 2.2)}</span><h3 class="a-h gx-rides-dlg-title">Your car is here</h3></div><div class="a-b gx-rides-dlg-line">${esc(line)}</div><div class="gx-rides-sheet-plate"><span class="gx-rides-plate">${esc(vendor.plate)}</span></div><div class="a-btns gx-rides-btns">${outButtons(ride)}<button class="a-btn gx-rides-quiet" data-ax="gx-rides-cancel-ask:${ride.id}" data-t="rides-cancel">Cancel ride</button></div>`;
}

function videoCallSusan() {
  const api = calling();
  if (api && typeof api.place === 'function') api.place('Susan');
  else LAYER.open('video');
}

function linkToCalendar(ride) {
  const calendar = LAYER.need('calendar');
  if (calendar && ride.eventId) calendar.linkRide(ride.eventId, { pickup: ride.pickup, ref: ride.ref });
}

function unlinkFromCalendar(ride) {
  const calendar = LAYER.need('calendar');
  if (calendar && ride && ride.eventId) calendar.clearRide(ride.eventId);
}

function removeRide(id) {
  unlinkFromCalendar(rideById(id));
  rides.list = rides.list.filter((ride) => ride.id !== Number(id));
  if (showingRide(id)) rides.screen = { name: 'home' };
  X._key = null;
}

function showingRide(id) {
  return S.view === 'rides' && !!rides.screen && rides.screen.name === 'ride' && rides.screen.id === Number(id);
}

function chargedToCancel(ride) {
  return ride.phase === 'here' || (ride.phase === 'coming' && nowMinutes() >= ride.bookedAt + FREE_CANCEL_MINUTES);
}

function cancelledWords(ride) {
  return `${ride.vendor} says ${bothLegs(ride) ? 'both rides are' : 'it’s'} cancelled. ${ride.charged ? `They charged ${money(CANCEL_FEE)}.` : 'No charge.'}`;
}

function endWithVendor(ride, kind, answered, { fromTablet = true } = {}) {
  if (fromTablet && !G.isOnline()) {
    ride.endQueued = kind;
    setTimeout(() => {
      const current = rideById(ride.id);
      if (!current || current.endQueued !== kind) return;
      current.endQueued = null;
      endWithVendor(current, kind, answered);
      G.render();
    }, VENDOR_ANSWER_MS);
    return;
  }
  ride.endQueued = null;
  ride.cancelling = kind;
  setTimeout(() => {
    if (!rideById(ride.id)) return;
    ride.charged = kind === 'cancel' && chargedToCancel(ride);
    const onIt = showingRide(ride.id);
    const from = rides.from;
    removeRide(ride.id);
    answered(onIt, from);
    G.render();
  }, VENDOR_ANSWER_MS);
}

function bookDraft(by) {
  const draft = rides.draft;
  if (!draft || !draft.quote) return null;
  rides.walkedAway = [];
  const ride = newRide(draft, by);
  rides.draft = null;
  rides.screen = { name: 'ride', id: ride.id };
  X._key = null;
  if (by === 'margaret' && needsSusan(ride)) askSusan(ride);
  else sendToVendor(ride);
  return ride;
}

function findPlace(words) {
  const text = String(words || '');
  const lower = text.toLowerCase();
  const event = appointmentsAhead().find((candidate) => placeForEvent(candidate).match.test(text) || [candidate.title, placeForEvent(candidate).label].some((name) => lower.includes(name.toLowerCase())));
  if (event) return { event };
  const key = Object.keys(PLACES).find((candidate) => PLACES[candidate].match.test(text) || lower.includes(PLACES[candidate].label.toLowerCase()));
  return key ? { key } : null;
}

function namedPlace(words) {
  const name = String(words || '').replace(ANSWER_OPENING, '').replace(PLACE_ENDING, '').replace(/^(the|a|an|my)\b\s*/i, '');
  if (!name || NOT_A_PLACE.test(name) || name.split(/\s+/).length > 6) return null;
  return unsavedPlace(name[0].toUpperCase() + name.slice(1), name[0].toUpperCase() + name.slice(1));
}

const namedKey = (place) => `named:${place.label.toLowerCase()}`;

function askedPlace(text) {
  const asked = TO_PLACE.exec(text);
  return asked ? namedPlace(asked[1]) : null;
}

function dayAsked(words) {
  const lower = String(words || '').toLowerCase();
  const named = DAY_WORD.exec(lower);
  if (named) return LAYER.need('calendar').dayNamed(named[1]);
  const date = MONTH_DAY.exec(lower);
  if (!date) return null;
  const day = new Date(D0.getFullYear(), MONTHS.indexOf(date[1]), Number(date[2]));
  return day < D0 ? new Date(D0.getFullYear() + 1, MONTHS.indexOf(date[1]), Number(date[2])) : day;
}

const usualPickup = (day) => (sameD(day, D0) ? roundTo(nowMinutes() + 60, 15) : 600);

function draftHome(ride) {
  return draftForPlace(homeKey(ride), homeFrom(ride));
}

function draftFromGrace(value) {
  const away = /^\W*(my )?home\W*$/i.test(value.to || '') && readyToComeHome();
  if (away) return draftHome(away);
  const found = findPlace(value.to);
  const place = found ? found.event ? placeForEvent(found.event) : PLACES[found.key] : namedPlace(value.to);
  if (!place) return null;
  const when = String(value.when || '').toLowerCase();
  const event = found && found.event;
  const forAppointment = !!event && (!when || when === 'appointment');
  const placeKey = (found && found.key) || Object.keys(PLACES).find((key) => PLACES[key] === place);
  const draft = forAppointment ? draftForEvent(event) : placeKey ? draftForPlace(placeKey) : draftForPlace(namedKey(place), place);
  const day = dayAsked(when);
  if (day) {
    const [hours, minutes] = String(value.time || '').split(':').map(Number);
    draft.now = false;
    draft.day = day;
    draft.pickup = value.time && Number.isFinite(hours) ? hours * 60 + (minutes || 0) : usualPickup(day);
  }
  if (['at', 'call', 'none'].includes(value.home)) draft.home = value.home;
  return settleTimes(draft);
}

LAYER.card('rides', { glance, local: true });
LAYER.view('rides', { title: 'Rides', icon: 'car', render, header, state: describe, greeting: () => greeting() });
LAYER.dialog('rides', dialogHtml);
LAYER.sheet('rides-here', { rank: 1, render: hereSheet, grace: () => (hereSheet() ? hereSaid(waitingForHer()) : null) });

const FAILED = ['refused', 'noCar', 'left', 'notNow'];

let seenFailure = null;

function dropSeenFailure(showing) {
  if (seenFailure === null || seenFailure === showing) return;
  const ride = rideById(seenFailure);
  seenFailure = null;
  if (ride && FAILED.includes(ride.phase)) removeRide(ride.id);
}

function markSeenFailure(showing) {
  const ride = showing === null ? null : rideById(showing);
  if (ride && FAILED.includes(ride.phase)) seenFailure = ride.id;
}

LAYER.hook('axRender', (original) => () => {
  const showing = S.view === 'rides' && rides.screen && rides.screen.name === 'ride' ? rides.screen.id : null;
  dropSeenFailure(showing);
  if (S.view !== 'rides') {
    rides.screen = null;
    rides.dialog = null;
    rides.from = null;
  }
  original();
  markSeenFailure(showing);
});

LAYER.act('rides-pick', (key) => {
  openReview(rides.draft && rides.draft.placeKey === key ? rides.draft : draftForPlace(key));
});
LAYER.act('rides-event', (id) => {
  const event = eventById(Number(id));
  if (event) openReview(draftOf(event));
});
LAYER.act('rides-bring-home', (id) => {
  const ride = rideById(id);
  if (ride && waitsForHome(ride)) openReview(draftHome(ride));
});
LAYER.act('rides-else', () => {
  LAYER.grace(WHERE_TO_GO);
});
LAYER.act('rides-home', () => {
  rides.screen = { name: 'home' };
  rides.dialog = null;
  rides.from = null;
  X._key = null;
});
function backToEvent() {
  const event = rides.from && eventById(rides.from.eventId);
  rides.from = null;
  rides.dialog = null;
  if (!event) {
    rides.screen = { name: 'home' };
    return;
  }
  S.view = 'calendar';
  X.cal.form = null;
  X.cal.sel = event.day;
  X.cal.detail = event.id;
  X._key = null;
}
LAYER.act('rides-back', backToEvent);
LAYER.act('rides-open', (id) => {
  const ride = rideById(id);
  if (!ride) return;
  if (S.view !== 'rides') {
    X.cal.detail = null;
    LAYER.open('rides');
  }
  rides.screen = { name: 'ride', id: ride.id };
  rides.dialog = null;
  X._key = null;
});
LAYER.act('rides-notice-x', (id) => {
  const ride = rideById(id);
  if (ride) ride.noticeClosed = true;
});
LAYER.act('rides-show', () => {
  const ride = focusRide();
  if (ride) ride.noticeClosed = true;
  LAYER.open('rides');
  rides.screen = ride ? { name: 'ride', id: ride.id } : { name: 'home' };
});
const CHOICES = ['now', 'day', 'pickup', 'home', 'homeAt'];

function openChoice(dialog) {
  rides.dialog = dialog;
  rides.before = rides.draft ? Object.fromEntries(CHOICES.map((key) => [key, rides.draft[key]])) : null;
}
LAYER.act('rides-time', () => {
  openChoice('time');
  if (rides.draft && rides.draft.eventId) LAYER.grace(getThereWords(rides.draft));
});
LAYER.act('rides-homeopt', () => openChoice('home'));
LAYER.act('rides-dialog-close', () => {
  rides.dialog = null;
  rides.before = null;
});
LAYER.act('rides-dialog-undo', () => {
  const draft = rides.draft;
  const before = rides.before;
  if (draft && before && CHOICES.some((key) => String(draft[key]) !== String(before[key]))) {
    Object.assign(draft, before);
    draft.quote = null;
    draft.quoting = false;
    startQuote();
  }
  rides.dialog = null;
  rides.before = null;
});
LAYER.act('rides-when', (key) => {
  const draft = rides.draft;
  if (!draft) return;
  if (key === 'another') {
    rides.dialog = null;
    LAYER.grace(WHICH_DAY);
    return;
  }
  draft.now = key === 'now';
  draft.day = key === 'tomorrow' ? addD(D0, 1) : D0;
  draft.pickup = key === 'now' ? nowMinutes() + 6 : key === 'later' ? roundTo(nowMinutes() + 60, 15) : 600;
  settleTimes(draft);
  draft.quote = null;
  startQuote();
});
LAYER.act('rides-shift', (step) => {
  const draft = rides.draft;
  if (!draft) return;
  const earliest = sameD(draft.day, D0) ? nowMinutes() + 15 : 6 * 60;
  const wasLate = draft.eventId && lateBy(draft) >= 0;
  draft.pickup = Math.max(earliest, Math.min(21 * 60, draft.pickup + Number(step)));
  settleTimes(draft);
  if (draft.eventId && lateBy(draft) >= 0 !== wasLate) LAYER.grace(getThereWords(draft));
});
LAYER.act('rides-homeset', (key) => {
  const draft = rides.draft;
  if (!draft) return;
  draft.home = key;
  settleTimes(draft);
  draft.quote = null;
  startQuote();
});
LAYER.act('rides-homeshift', (step) => {
  const draft = rides.draft;
  if (!draft) return;
  draft.homeAt = Math.max(arriveAt(draft) + 30, Math.min(22 * 60, draft.homeAt + Number(step)));
});
const ACTIVE = ['booking', 'asking', 'coming', 'here', 'onWay'];
const activeRideTo = (trip) => rides.list.find((ride) => ACTIVE.includes(ride.phase) && !ride.cancelling && tripKey(ride) === tripKey(trip)) || null;

LAYER.act('rides-book', () => {
  const already = rides.draft && activeRideTo(rides.draft);
  if (already) {
    rides.dialog = { already: already.id };
    return;
  }
  bookDraft('margaret');
});
LAYER.act('rides-book-another', () => {
  rides.dialog = null;
  bookDraft('margaret');
});
function rebook(ride, vendor) {
  Object.assign(ride, { another: anotherFare(ride), anotherCar: vendor === ride.vendor, vendor, now: true, day: D0, pickup: nowMinutes() + ANOTHER_CAR_MINUTES, ref: '', heardAt: nowMinutes(), noticeClosed: true, waitLong: false, needsMinute: false, lastMinute: false, comingOut: false, outDelivered: false, minuteDelivered: false });
  ride.arrive = arriveAt(ride);
  if (S.view !== 'rides') LAYER.open('rides');
  rides.screen = { name: 'ride', id: ride.id };
  X._key = null;
  if (needsSusan(ride)) askSusan(ride);
  else sendToVendor(ride);
}
LAYER.act('rides-again', (id) => {
  const ride = rideById(id);
  if (ride && ride.phase === 'refused') rebook(ride, otherVendor(ride));
});
LAYER.act('rides-cancel', (id) => {
  rides.dialog = { cancel: Number(id) };
});
LAYER.act('rides-cancel-ask', (id) => {
  const ride = rideById(id);
  if (!ride) return;
  if (S.view !== 'rides') LAYER.open('rides');
  rides.screen = { name: 'ride', id: ride.id };
  rides.dialog = { cancel: ride.id };
  X._key = null;
});
LAYER.act('rides-another', (id) => {
  const ride = rideById(id);
  if (ride && ['noCar', 'left'].includes(ride.phase)) rebook(ride, ride.vendor);
});
LAYER.act('rides-cancel-yes', (id) => {
  const ride = rideById(id);
  rides.dialog = null;
  if (!ride || ride.cancelling) return;
  endWithVendor(ride, 'cancel', () => LAYER.tell({ t: bothLegs(ride) ? 'Rides cancelled' : 'Ride cancelled', l: cancelledWords(ride), i: axi('check', 30, 2.6) }));
});
LAYER.act('rides-withdraw', (id) => {
  removeRide(id);
});
LAYER.act('rides-stop', (id) => {
  const ride = rideById(id);
  if (!ride || ride.phase !== 'booking' || ride.cancelling) return;
  endWithVendor(ride, 'stop', (onIt, from) => {
    const { eventId, place, placeKey, now, day, pickup, home, homeAt } = ride;
    if (onIt) openReview({ eventId, place, placeKey, now, day, pickup: now ? nowMinutes() + 6 : pickup, home, homeAt, quote: null, vendor: 'Uber' }, from);
    LAYER.tell({ t: 'Ride not booked', l: `${ride.vendor} says it’s cancelled.`, i: axi('car', 30, 2.2), c: '', trip: tripKey(ride) });
  });
});
function tellDriver(ride, delivered) {
  later(ride, 1500, 'here', (current) => {
    if (G.isOnline()) current[delivered] = true;
    else tellDriver(current, delivered);
  });
}
LAYER.act('rides-out', (id) => {
  const ride = rideById(id);
  if (!ride || ride.phase !== 'here') return;
  ride.comingOut = true;
  tellDriver(ride, 'outDelivered');
  const call = calling() && calling().state().call;
  if (call && call.phase === 'live') {
    LAYER.grace(`Tell ${call.who || 'Susan'} you’re going out. Tap End call when you’re ready.`);
    LAYER.point('#screen [data-t="call-end"]');
  }
});
LAYER.act('rides-minute', (id) => {
  const ride = rideById(id);
  if (!ride || ride.phase !== 'here') return;
  ride.needsMinute = true;
  ride.lastMinute = false;
  tellDriver(ride, 'minuteDelivered');
  later(ride, (WAIT_MINUTES - 1) * MINUTES_PER_TICK, 'here', (current) => {
    if (!current.needsMinute || current.comingOut) return;
    current.lastMinute = true;
    LAYER.wake();
    later(current, MINUTES_PER_TICK, 'here', (still) => {
      if (still.needsMinute && !still.comingOut) driverLeft(still);
    });
  });
});

function driverLeft(ride) {
  heard(ride, 'left');
  ride.needsMinute = false;
  ride.lastMinute = false;
  ride.noticeClosed = false;
  rides.walkedAway.push({ id: ride.id, place: placeOf(ride).label, at: nowMinutes() });
  LAYER.wake();
}
LAYER.act('rides-call-susan', () => {
  videoCallSusan();
  return false;
});
LAYER.act('rides-go-home', () => {
  S.view = 'home';
});

function rideOnScreen(ride) {
  if (!LAYER.isShowing('rides')) return false;
  if (S.view !== 'rides') return true;
  const screen = rides.screen || { name: 'home' };
  return screen.name === 'home' || (screen.name === 'ride' && screen.id === ride.id);
}

const carSoon = () => rides.list.find((candidate) => candidate.phase === 'coming' && candidate.eta <= 10 && !candidate.cancelling) || null;

LAYER.notice('rides-coming', {
  urgent: true,
  order: 5,
  when: () => {
    const ride = carSoon();
    if (!ride || ride.noticeClosed || rideOnScreen(ride)) return null;
    const vendor = vendorOf(ride);
    const said = X.online
      ? { t: `Your car comes in ${minutesWords(ride.eta)}`, say: `Your car comes at ${tLab(ride.pickup)}`, l: `To ${placeOf(ride).label} · ${vendor.driver} · ${vendor.colour} ${vendor.car}` }
      : { t: `Your car ${ride.pickup > nowMinutes() ? 'is' : 'was'} due at ${tLab(ride.pickup)}`, l: `No internet. This is what ${ride.vendor} said at ${tLab(ride.heardAt)}.` };
    return { i: axi('car', 30, 2.2), ...said, b: [['See the car', 'gx-rides-show', 1]], x: `gx-rides-notice-x:${ride.id}` };
  },
});
LAYER.notice('rides-waiting', {
  urgent: true,
  order: 4,
  when: () => {
    const ride = rides.list.find((candidate) => candidate.phase === 'here' && candidate.needsMinute && !candidate.lastMinute && !candidate.comingOut && !candidate.cancelling);
    if (!ride || rideOnScreen(ride)) return null;
    const vendor = vendorOf(ride);
    const car = `${carWords(vendor)} · ${vendor.plate}`;
    return { i: axi('car', 30, 2.2), c: '', t: `${vendor.driver} is waiting outside`, l: ride.minuteDelivered ? `${vendor.driver} knows you need a minute · ${car}` : car, b: [['I’m coming out', `gx-rides-out:${ride.id}`, 1], ['Cancel ride', `gx-rides-cancel-ask:${ride.id}`]], x: 'none' };
  },
});
LAYER.notice('rides-out', {
  urgent: true,
  order: 4,
  when: () => {
    const ride = rides.list.find((candidate) => candidate.phase === 'here' && candidate.comingOut && !candidate.cancelling);
    if (!ride || rideOnScreen(ride)) return null;
    const vendor = vendorOf(ride);
    if (!ride.outDelivered) return { i: LAYER.ui.spinner(), c: '', t: `Telling ${vendor.driver} you’re coming…`, l: `${carWords(vendor)} · ${vendor.plate}`, b: [], x: 'none' };
    return { i: axi('check', 30, 2.6), c: '', t: `${vendor.driver} knows you’re coming`, l: `${carWords(vendor)} · ${vendor.plate}`, b: [['See the car', 'gx-rides-show', 1]], x: 'none' };
  },
});
LAYER.notice('rides-left', {
  urgent: true,
  order: 4,
  when: () => {
    const ride = rides.list.find((candidate) => candidate.phase === 'left' && !candidate.noticeClosed);
    if (!ride || rideOnScreen(ride)) return null;
    return { i: axi('car', 30, 2.2), c: 'err', t: `${vendorOf(ride).driver} left without you`, l: anotherNeedsSusan(ride) ? `No charge yet. Another car is about ${money(anotherFare(ride))}.` : 'No charge yet.', b: [[anotherLabel(ride, 'Get another car'), `gx-rides-another:${ride.id}`, 1], ...(canCallSusan() ? [['Video call Susan', 'gx-rides-call-susan']] : [])], x: `gx-rides-notice-x:${ride.id}` };
  },
});
LAYER.notice('rides-answer', {
  order: 40,
  owner: 'rides',
  when: () => {
    const ride = rides.list.find((candidate) => candidate.phase === 'notNow');
    if (!ride) return null;
    return { i: LAYER.avatar('Susan', 56), t: 'Susan said not now to the ride', l: `To ${placeOf(ride).label}`, b: canCallSusan() ? [['Video call Susan', 'gx-rides-call-susan', 1]] : [] };
  },
});

const carOnItsWay = () => rides.list.find((candidate) => ['coming', 'here'].includes(candidate.phase) && !candidate.cancelling) || null;

function wakeForCar() {
  if (X.sleep && carOnItsWay()) LAYER.wake();
}

LAYER.sleepLine(5, () => {
  const ride = carOnItsWay();
  if (!ride) return null;
  const vendor = vendorOf(ride);
  if (!X.online) return { icon: 'car', text: ride.phase === 'here' ? `${ride.vendor} said your car was here · no internet to check` : `Car due at ${tLab(ride.pickup)} · no internet to check` };
  return { icon: 'car', text: ride.phase === 'here' ? `Your car is here · ${vendor.driver}, ${vendor.colour} ${vendor.car}` : `Your car comes in ${minutesWords(ride.eta)} · ${vendor.driver}, ${vendor.colour} ${vendor.car}` };
});

LAYER.sleepLine(20, () => {
  const ride = rides.list.find((candidate) => candidate.phase === 'booked' && sameD(candidate.day, D0));
  return ride ? { icon: 'car', text: `Your car comes at ${tLab(ride.pickup)}` } : null;
});

LAYER.rule('*', 'Rides: to get Margaret a car, send "ride": {"to": the place or appointment (for example "Dr. Patel", "Riverside Library", "Main St Pharmacy", "Hillside Market", "Susan’s house", or any other place she names, such as "Post office"), "when": "appointment" | "now" | "today" | "tomorrow" | a weekday such as "friday" | a date such as "january 8" | null, "time": "HH:MM" pickup or null, "home": "at" | "call" | "none" | null}. The Rides app opens on the ride for her to check; point at rides-book and she taps it. You never book. "ride": {"cancel": true} only shows her the Cancel ride question; she taps it herself.');
LAYER.rule('rides', 'Rides over Susan’s limit (Susan sets it on her phone; see [Screen now]) need Susan’s OK: the button reads Ask Susan to OK it, and Susan’s Approve books it. Say a ride is booked only when the screen says Your ride is booked (Your rides are booked when the ride home is booked too). When the car is here, tell her to tap I’m coming out; say she is on her way only when the screen says On the way. The tablet places no phone calls; Susan can call the driver from her phone. If she asks about the ride home, say: Tap When I’m ready, and I’ll get your car when you tell me. When she then says she is ready to come home, send "ride": {"to": "home"}. For Somewhere else, ask where and send "ride" with that place.');

LAYER.apply('ride', (value) => {
  if (!rides.setUp) return ['Rides are not set up'];
  if (value && value.cancel) {
    const ride = focusRide();
    if (!ride || !['booked', 'coming', 'here'].includes(ride.phase)) return [];
    S.view = 'rides';
    rides.screen = { name: 'ride', id: ride.id };
    rides.dialog = { cancel: ride.id };
    return [`Showed the ${cancelLabel(ride)} question for the ride to ${placeOf(ride).label}`];
  }
  const draft = draftFromGrace(value || {});
  if (!draft) return [];
  S.view = 'rides';
  openReview(draft);
  X.guide = { target: 'rides-book', kind: 'instruction', title: needsSusan(draft) ? 'Tap to ask Susan' : 'Tap Book ride' };
  return [`Set up a ride to ${placeOf(draft).label} for her to check (not booked)`];
});

const BOOK_IT = /\b(book|yes|go ahead)\b/;
const DROPS_RIDE = /\b(cancel|stop)\b|\b(don(?:'|’)?t|do not) need\b|\bno longer\b|\bnot going\b/;
const SUSAN_DRIVES = /\bsusan\b.*\b(drive|take)\b|\bcan susan (take|drive)\b/;
const ENDABLE = ['booking', 'booked', 'coming', 'here', 'asking'];
const asPlaceWords = (lower) => lower.replace(/\b(doctor|doctor’s|doctor's)\b/g, 'patel');

const isRideTo = (ride, found) => (found.event ? ride.eventId === found.event.id : ride.placeKey === found.key);

function namedRide(lower) {
  const found = findPlace(asPlaceWords(lower));
  if (!found) return { found: null, ride: rides.list.find((candidate) => ENDABLE.includes(candidate.phase) && lower.includes(placeOf(candidate).label.toLowerCase())) || focusRide() };
  const ride = rides.list.find((candidate) => ENDABLE.includes(candidate.phase) && isRideTo(candidate, found)) || null;
  return { found, ride };
}
const ASKS_ABOUT = /\b(is|was|did|when|where|have i|do i have)\b/;

function bookButtonWords(draft) {
  return needsSusan(draft) ? 'Ask Susan to OK it' : 'Book ride';
}

function draftWords(draft) {
  const place = placeOf(draft);
  if (!draft.quote) return `I’m getting the price for this ride to ${place.label}.`;
  return `About ${money(draft.quote.about)}${draft.quote.both ? ' there and back' : ''} to ${place.label}, pickup ${draft.now ? 'now' : pickupWords(draft)}.`;
}

function showRide(ride, target, title) {
  S.view = 'rides';
  X.pop = null;
  rides.screen = { name: 'ride', id: ride.id };
  rides.dialog = null;
  X._key = null;
  X.guide = { target, kind: 'instruction', title };
}

function cancelLine(ride) {
  const place = placeOf(ride).label;
  const them = bothLegs(ride) ? 'them' : 'it';
  const now = ride.phase !== 'booked' ? `Your car to ${place} is ${ride.phase === 'here' ? 'here' : 'coming'}.`
    : bothLegs(ride) ? `Your rides to ${place} are booked: pickup ${pickupSaid(ride)}, ride home ${tLab(ride.homeAt)}.`
      : `Your ride to ${place} is booked: pickup ${pickupSaid(ride)}.`;
  return [now, `To cancel ${them}, tap ${cancelLabel(ride)}.`, feeWords(ride)].filter(Boolean).join(' ');
}

function offerCancel(ride) {
  showRide(ride, 'rides-cancel-yes', `Tap ${cancelLabel(ride)}`);
  rides.dialog = { cancel: ride.id };
  return cancelLine(ride);
}

function cancelAnswer(ride, placeLabel) {
  if (!ride || !ENDABLE.includes(ride.phase)) return placeLabel ? `You don’t have a ride booked to ${placeLabel}, so there’s nothing to cancel.` : 'No ride is booked, so there’s nothing to cancel.';
  if (ride.endQueued) return `There’s no internet, so the ride isn’t cancelled yet. I’ll cancel it when the internet is back.`;
  if (ride.cancelling) return `I’m waiting for ${ride.vendor} to say it’s cancelled.`;
  if (ride.phase === 'asking') {
    showRide(ride, 'rides-withdraw', 'Tap Stop asking Susan');
    return 'Nothing is booked. To stop asking Susan, tap Stop asking Susan.';
  }
  if (ride.phase === 'booking') {
    showRide(ride, 'rides-stop', 'Tap Cancel');
    return 'To cancel it, tap Cancel. I’ll show you.';
  }
  return offerCancel(ride);
}

function namesAnother(draft, words) {
  const asked = askedPlace(words);
  const found = asked && findPlace(asPlaceWords(asked.label.toLowerCase()));
  return !!asked && !(found ? isRideTo(draft, found) : draft.placeKey === namedKey(asked));
}

LAYER.canned((lower, words) => {
  const draft = S.view === 'rides' && rides.screen && rides.screen.name === 'review' ? rides.draft : null;
  if (draft && !namesAnother(draft, words) && BOOK_IT.test(lower) && !DROPS_RIDE.test(lower)) {
    X.guide = { target: 'rides-book', kind: 'instruction', title: needsSusan(draft) ? 'Tap to ask Susan' : 'Tap Book ride' };
    return `${draftWords(draft)} Tap ${bookButtonWords(draft)} when you’re ready.`;
  }
  if (!/\b(rides?|car|uber|lyft|taxi)\b/.test(lower)) return null;
  if (DROPS_RIDE.test(lower)) {
    const { found, ride } = namedRide(lower);
    return cancelAnswer(ride, found && (found.event ? placeForEvent(found.event) : PLACES[found.key]).label);
  }
  const ride = focusRide();
  if (ASKS_ABOUT.test(lower) && !(ride && ride.ref)) {
    const offer = nextOffer();
    return offer ? `No ride is booked yet. Shall I get one for ${placeOf(offer).label} on ${dayName(offer.day)}?` : 'No ride is booked yet.';
  }
  return null;
});

function greeting() {
  const screen = rides.setUp && G.isOnline() ? rides.screen : null;
  if (screen && screen.name === 'review' && rides.draft) return `${draftWords(rides.draft)} Tap ${bookButtonWords(rides.draft)} when you’re ready.`;
  const ride = screen && screen.name === 'ride' && rideById(screen.id);
  return ride ? `Your ride to ${placeOf(ride).label}: ${statusOf(ride)}.` : '';
}

function rideReadBack(draft) {
  const place = placeOf(draft);
  const when = draft.now ? 'now' : `${sameD(draft.day, D0) ? 'today' : `on ${dayName(draft.day)}`}, pickup ${tLab(draft.pickup)}`;
  return `Here’s a ride to ${place.label} ${when}, about ${money(draft.quote.about)}${draft.quote.both ? ' there and back' : ''}. Tap ${bookButtonWords(draft)} when you’re ready.`;
}

function rideByCaregiver(event) {
  if (event.driveAsk === 'asking') return `You’ve asked Susan to drive you to ${event.who || `your ${event.title.toLowerCase()}`} on ${dayName(event.day)}. She’ll answer on her phone.`;
  if (event.getThere === 'caregiver') return `Susan is picking you up for ${event.title.replace(/\s+with Susan$/i, '').toLowerCase()} on ${dayName(event.day)}. Do you need a ride another time?`;
  return `You said you’ll get to ${event.title.toLowerCase()} yourself on ${dayName(event.day)}. Do you need a ride another time?`;
}

function askSusanToDrive(event) {
  S.view = 'calendar';
  X.pop = null;
  X.cal.form = null;
  X.cal.sel = event.day;
  X.cal.anchor = event.day;
  X.cal.detail = event.id;
  X._key = null;
  if (S.open && S.expanded) G.setExpanded(false);
  X.guide = { target: 'cal-getthere-caregiver', kind: 'instruction', title: 'Tap Ask Susan to drive', keepAboveDock: true };
  return 'Tap Ask Susan to drive. She’ll answer on her phone.';
}

function cannedWhen(lower) {
  const day = dayAsked(lower);
  if (day && !sameD(day, D0)) return lower;
  if (/\b(later|this afternoon|this evening|tonight)\b/.test(lower)) return 'today';
  return null;
}

const ASKS_RIDE = /\b(ride|car|uber|lyft|taxi)\b/;
const ASKS_UNDERWAY = /\bwhere am i (going|headed)\b|\b(my|the) (car|ride|driver)\b|\bwhen (is|does) (it|he|the car)\b|\bwho is (coming|picking)/;

function underwayWords(ride) {
  const vendor = vendorOf(ride);
  const place = placeOf(ride).label;
  if (ride.phase === 'here') return `Your car to ${place} is here. ${vendor.driver}, ${vendor.colour} ${vendor.car}. Tap I’m coming out when you’re ready.`;
  if (ride.phase === 'onWay') return `You’re on the way to ${place}. You get there at ${tLab(ride.arrive)}.`;
  return `Your car to ${place} comes at ${tLab(ride.pickup)}. ${vendor.driver}, ${vendor.colour} ${vendor.car}.`;
}

LAYER.canned((lower) => {
  const ride = rides.list.find((candidate) => ['coming', 'here', 'onWay'].includes(candidate.phase) && !candidate.cancelling);
  return ride && ASKS_UNDERWAY.test(lower) ? underwayWords(ride) : null;
});
const lastSaid = () => (S.log[S.log.length - 1] || {}).text;
const listening = () => S.view === 'rides' && [WHERE_TO_GO, WHICH_DAY].includes(lastSaid());

function showForReview(draft, from) {
  draft.quote = fareOf(draft);
  S.view = 'rides';
  openReview(draft, from);
  X.guide = { target: 'rides-book', kind: 'instruction', title: needsSusan(draft) ? 'Tap to ask Susan' : 'Tap Book ride' };
  return rideReadBack(draft);
}

LAYER.canned((lower) => {
  const draft = rides.draft;
  const day = listening() && lastSaid() === WHICH_DAY && !ASKS_RIDE.test(lower) && dayAsked(lower);
  if (!day || !draft || !G.isOnline()) return null;
  Object.assign(draft, { pickup: draft.now || sameD(day, D0) ? usualPickup(day) : draft.pickup, now: false, day });
  return showForReview(draft, rides.from);
});
const ASKS_TAKE_ME = /\b(take|drive|get) me (over )?to\b(?!\s*(call|video|phone))|\bride to\b/;

const READY_FOR_HOME = /\b(ready|want|like|need|time)\b.*\b(come|go|get|be)\b.*\bhome\b|\b(ride|car|uber|lyft|taxi|take me|drive me|bring me|get me)\b.*\bhome\b/;

LAYER.canned((lower) => {
  const away = rides.setUp && G.isOnline() && READY_FOR_HOME.test(lower) && !findPlace(asPlaceWords(lower)) && readyToComeHome();
  return away ? showForReview(draftHome(away)) : null;
});

LAYER.canned((lower, words) => {
  const answers = listening() && lastSaid() === WHERE_TO_GO;
  const asked = ASKS_RIDE.test(lower);
  const found = (asked || answers || ASKS_TAKE_ME.test(lower) || SUSAN_DRIVES.test(lower)) && findPlace(asPlaceWords(lower));
  const place = found ? null : askedPlace(words) || (answers ? namedPlace(words) : null);
  if (!asked && !found && (!place || SUSAN_DRIVES.test(lower))) return null;
  const ride = focusRide();
  if (ride && ['coming', 'here', 'onWay'].includes(ride.phase)) return underwayWords(ride);
  const booked = [ride, ...rides.list].find((candidate) => candidate && candidate.ref && candidate.phase === 'booked' && (found ? isRideTo(candidate, found) : !place || candidate.placeKey === namedKey(place)));
  if (booked) return `Your ride to ${placeOf(booked).label}: ${statusOf(booked)}.`;
  if (found && found.event && needsNoCar(found.event)) return rideByCaregiver(found.event);
  if (found && found.event && SUSAN_DRIVES.test(lower) && !rideForEvent(found.event.id)) return askSusanToDrive(found.event);
  if (!G.isOnline()) return 'I can’t get you a ride without the internet. When it’s back, ask me again.';
  if (!rides.setUp) return LAYER.notSetUpSaid('rides');
  const draft = (found || place) && draftFromGrace({ to: place ? place.label : found.event ? found.event.title : PLACES[found.key].label, when: found && found.event ? 'appointment' : cannedWhen(lower) });
  S.view = 'rides';
  if (!draft) {
    rides.draft = null;
    rides.screen = { name: 'home' };
    X._key = null;
    return 'Tap where you want to go.';
  }
  return showForReview(draft);
});

LAYER.scenario('The car is coming', () => {
  rides.setUp = true;
  rides.list = rides.list.filter((ride) => !['coming', 'here', 'onWay', 'booking'].includes(ride.phase));
  const ride = newRide(draftForPlace('library'), 'margaret');
  ride.ref = nextRef('Uber');
  ride.bookedAt = nowMinutes() - FREE_CANCEL_MINUTES;
  heard(ride, 'coming');
  ride.eta = 6;
  ride.pickup = nowMinutes() + 6;
  ride.arrive = ride.pickup + PLACES.library.trip;
  linkToCalendar(ride);
  countDown(ride);
  showOverBooking(ride);
  wakeForCar();
});

function stateRide(phases) {
  return rides.list.find((ride) => phases.includes(ride.phase) && !ride.cancelling) || null;
}

function stageRide(placeKey) {
  rides.setUp = true;
  const ride = newRide(draftForPlace(placeKey), 'margaret');
  S.view = 'rides';
  rides.screen = { name: 'ride', id: ride.id };
  X._key = null;
  return ride;
}

LAYER.states('Rides', () => {
  const live = stateRide(['booking', 'coming', 'here', 'onWay']);
  const vendorStep = !live ? [] : live.phase === 'booking' ? [{ label: `${live.vendor} books it`, run: () => confirmBooking(live) }, { label: `${live.vendor} can’t take it`, run: () => refuse(live) }]
    : live.phase === 'coming' ? [{ label: 'The car arrives', run: () => carArrived(live) }]
      : live.phase === 'here' ? [{ label: 'Ray starts the trip', run: () => startTrip(live) }]
        : [{ label: 'Uber ends the trip', run: () => endTrip(live) }];
  const asking = stateRide(['asking']);
  const stuck = rides.list.find((ride) => STUCK.includes(ride.phase) && !stuckTooLong(ride));
  return [
    ...vendorStep,
    ...(stuck ? [{ label: 'Ten minutes pass', run: () => { stuck.heardAt -= STUCK_NEEDS_SUSAN_MINUTES; } }] : []),
    { label: 'Uber can’t take the ride', run: () => refuse(stageRide('market')) },
    { label: 'No car came', run: () => noCarCame(stageRide('pharmacy')) },
    { label: 'Susan says not now', run: () => {
      const ride = asking || stageRide('susan');
      heard(ride, 'notNow');
    } },
    rides.setUp ? { label: 'Rides not set up', run: () => { rides.setUp = false; } } : { label: 'Rides set up', run: () => { rides.setUp = true; } },
  ];
});

LAYER.provide('needs:rides', () => (!rides.setUp ? [] : [...rides.walkedAway.map((away) => ({
  id: `left-${away.id}`,
  icon: 'car',
  title: `${LAYER.her()} didn’t come out to the car`,
  detail: `${tLab(away.at)} · Ride to ${away.place} · No charge yet`,
  action: ['Call her phone', 'cp-her-phone'],
})), ...rides.list.filter(stuckTooLong).map((ride) => ({
  id: `stuck-${ride.id}`,
  icon: 'car',
  title: ride.phase === 'noCar' ? `${ride.vendor} says the driver didn’t come for the ride to ${placeOf(ride).label}` : `Ride to ${placeOf(ride).label} wasn’t booked`,
  detail: `${tLab(ride.heardAt)} · ${LAYER.her()} hasn’t booked another car`,
  action: ['Call her phone', 'cp-her-phone'],
}))]));

LAYER.hook('axRender', (original) => () => {
  if (!G.isOnline() && rides.offlineAt === null) rides.offlineAt = nowMinutes();
  if (G.isOnline()) rides.offlineAt = null;
  original();
});

LAYER.provide('rides', {
  draftFor: ({ eventId }) => {
    const event = eventById(eventId);
    if (!event) return;
    const ride = rideForEvent(event.id);
    if (ride && showingRide(ride.id)) return 'showing';
    X.cal.detail = null;
    LAYER.open('rides');
    if (ride) {
      rides.screen = { name: 'ride', id: ride.id };
      rides.from = { eventId: event.id };
    } else openReview(draftOf(event), { eventId: event.id });
  },
  draftTo: (placeKey, back) => {
    if (!PLACES[placeKey]) return;
    LAYER.open('rides');
    openReview(draftForPlace(placeKey), { back });
  },
  isSetUp: () => rides.setUp,
  listening,
  setUp: (value) => {
    rides.setUp = !!value;
    if (concierge()) concierge().setup.asked.rides = null;
    G.render();
  },
  setUpAsked: () => !!concierge() && concierge().setup.asked.rides === 'asked',
  limit: limitDollars,
  cancelLine: (id) => (rideById(id) ? cancelLine(rideById(id)) : ''),
  carSoon: () => !!carSoon(),
  list: () => rides.list.map((ride) => ({ id: ride.id, place: placeOf(ride).label, from: placeOf(ride).from || LAYER.home.street, phase: ride.phase, status: statusOf(ride), phoneStatus: phoneStatus(ride), when: pickupWords(ride), about: money(fareOf(ride).about), range: fareRange(ride), now: companionLine(ride), vendor: ride.vendor, ref: ride.ref, driver: ride.ref ? vendorOf(ride).driver : '', car: ride.ref ? `${vendorOf(ride).colour} ${vendorOf(ride).car} · ${vendorOf(ride).plate}` : '', eventId: ride.eventId, homeAt: ride.home === 'at' ? ride.homeAt : null })),
  cancel: (id, cancelled) => {
    const ride = rideById(id);
    if (!ride || ride.cancelling) return false;
    endWithVendor(ride, 'cancel', () => {
      LAYER.tell({ t: `Susan cancelled your ride to ${placeOf(ride).label}`, l: cancelledWords(ride), i: axi('check', 30, 2.6) });
      if (cancelled) cancelled();
    }, { fromTablet: false });
    return true;
  },
  waitingForSusan: () => rides.list.filter((ride) => ride.phase === 'asking').map((ride) => ({ id: ride.id, title: `Ride to ${placeOf(ride).label}`, total: `About ${money(fareOf(ride).about)}`, lines: [`Pickup · ${pickupWords(ride)}`, `Get there · ${tLab(ride.arrive)}`, ...(placeOf(ride).homeward ? [] : [`Ride home · ${homeWords(ride)}`]), `Fare · ${fareRange(ride)} ${fareOf(ride).both ? 'both ways' : 'one way'}`] })),
  requestHome: (id) => {
    const away = rideById(id);
    if (!away || !rides.setUp || !waitsForHome(away)) return null;
    const ride = newRide(draftHome(away), 'susan');
    askSusan(ride);
    G.render();
    return ride.id;
  },
  requestFor: (eventId) => {
    const event = eventById(eventId);
    const earlier = event && rideForEvent(event.id);
    if (!event || !rides.setUp || (earlier && !['notNow', 'refused'].includes(earlier.phase))) return null;
    const ride = newRide(draftForEvent(event), 'susan');
    askSusan(ride);
    G.render();
    return ride.id;
  },
  approve: (id) => {
    const ride = rideById(id);
    if (!ride || ride.phase !== 'asking') return false;
    ride.by = 'susan';
    sendToVendor(ride);
    G.render();
    return true;
  },
  notNow: (id) => {
    const ride = rideById(id);
    if (!ride || ride.phase !== 'asking') return false;
    ride.phase = 'notNow';
    G.render();
    return true;
  },
});

const style = document.createElement('style');
style.id = 'gx-rides-style';
style.textContent = `
.gx-card[data-app="rides"] .gx-head{right:28px}
#awin:has(.gx-rides-split) #ahdr{background:var(--gx-card)!important}
#awin:has(.gx-rides-split) #ahdr::before{display:none}
.gx-rides-mark{flex:none;border-radius:18px;display:flex;align-items:center;justify-content:center;background:var(--gx-background);color:var(--gx-primary);box-shadow:0 1px 2px color-mix(in oklch,var(--gx-primary) 10%,transparent)}
.gx-rides-page{max-width:1080px}
.gx-rides-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.gx-rides-grid>.a-row,.gx-rides-list>.a-row{margin-top:0;width:100%;border:0;text-align:left;font:inherit;color:inherit;cursor:pointer}
.gx-rides-list{display:flex;flex-direction:column;gap:12px}
.gx-rides-gap{margin:28px 0 14px}
.gx-rides-fact-text{display:flex;flex-direction:column;min-width:0;flex:1}
.gx-rides-split{display:grid;grid-template-columns:minmax(0,500px) minmax(0,1fr);gap:24px;min-height:100%;box-sizing:border-box}
.gx-rides-col{display:flex;flex-direction:column;gap:12px;min-width:0}
.gx-rides-col>.a-row+.a-row{margin-top:0}
.gx-rides-fact{width:100%;border:0;text-align:left;font:inherit;color:inherit;min-height:88px}
button.gx-rides-fact{cursor:pointer}
.gx-rides-fact-icon{display:flex;flex:none;color:var(--gx-primary)}
.gx-rides-fill{flex:1}
.gx-rides-wide{max-width:1082px}
.gx-rides-pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.gx-rides-pair>.a-row{margin-top:0}
.gx-rides-facts{display:flex;flex-direction:column;gap:14px;padding:18px 24px}
.gx-rides-wide>.gx-rides-facts{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.gx-rides-line2{display:flex;align-items:center;gap:16px;min-width:0}
.gx-rides-page>.gx-ask-row{margin-top:12px;width:100%}
.gx-rides-page>h2.a-h{margin:0 0 16px}
.gx-rides-page>h2.gx-rides-gap{margin-top:28px}
.gx-rides-note{margin:0}
.gx-rides-final{align-self:stretch;justify-content:center}
.gx-rides-col>.anch-w{align-self:stretch;display:flex}
.gx-rides-col>.anch-w>.gx-rides-final{flex:1}
.gx-rides-final .a-av{margin-left:-6px}
.gx-rides-map{border-radius:26px;overflow:hidden;background:var(--gx-panel);min-height:560px;position:relative}
.gx-rides-map svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.gx-rides-cal{display:flex;align-items:center;gap:14px;margin-top:8px;color:var(--gx-foreground)}
.gx-rides-cal svg{flex:none;color:var(--gx-primary)}
.gx-rides-centre{max-width:620px;margin:0 auto;padding-top:64px}
.gx-rides-line{margin:0}
.gx-rides-btns{flex-direction:column;align-items:stretch;width:100%;margin-top:28px;gap:16px}
.gx-rides-btns>.a-btn{justify-content:center}
.gx-rides-btns>.a-btn.gx-rides-quiet{background:none;box-shadow:none;color:var(--gx-foreground)}
.gx-rides-summary{text-align:left;margin-bottom:12px}
.gx-rides-art{width:96px;height:96px;border-radius:30px;display:flex;align-items:center;justify-content:center;background:var(--gx-panel);color:var(--gx-primary)}
.gx-rides-art-ok{background:var(--gx-accent);color:var(--gx-primary)}
.gx-rides-status{display:flex;align-items:center;gap:16px;min-height:64px}
.gx-rides-ok{width:56px;height:56px;border-radius:18px;flex:none;display:flex;align-items:center;justify-content:center;background:var(--gx-accent);color:var(--gx-primary)}
.gx-rides-eta{display:flex;align-items:baseline;gap:10px;color:var(--gx-foreground)}
.gx-rides-eta b{font:700 88px/92px Figtree,Arial,sans-serif}
.gx-rides-eta span{font:700 30px/36px Figtree,Arial,sans-serif;color:var(--gx-muted-foreground)}
.gx-rides-driver .a-av{flex:none}
.gx-rides-plate{flex:none;font:800 24px/30px Figtree,Arial,sans-serif;letter-spacing:.08em;padding:6px 14px;border-radius:10px;background:var(--gx-background);color:var(--gx-foreground);box-shadow:inset 0 0 0 2px var(--gx-foreground);white-space:nowrap}
.gx-rides-plate-inline{align-self:flex-start;margin-top:8px}
.gx-rides-sheet-head{display:flex;align-items:center;gap:18px}
.gx-rides-sheet-head .gx-rides-art{width:72px;height:72px;border-radius:22px;flex:none}
.gx-rides-sheet-plate{margin-top:18px}
.gx-rides-sheet-plate .gx-rides-plate{font-size:32px;line-height:40px;padding:8px 18px}
.gx-rides-dlg-line{margin:12px 0 0}
.gx-rides-dlg-title{font-size:28px;line-height:34px}
.gx-rides-seg{margin-top:18px}
.a-dlg .gx-rides-seg{display:grid;grid-template-columns:1fr 1fr}
.gx-rides-seg .spdo{flex:1 1 auto;min-width:0;width:auto;height:auto;min-height:64px}
.gx-rides-stepper{display:flex;align-items:center;justify-content:center;gap:24px;margin-top:22px}
.gx-rides-stepper .a-rb{width:64px;height:64px}
.gx-rides-clock{font:700 40px/48px Figtree,Arial,sans-serif;min-width:200px;text-align:center;color:var(--gx-foreground)}
.gx-rides-options{display:flex;flex-direction:column;gap:12px;margin-top:18px}
.gx-rides-option{width:100%;border:0;text-align:left;font:inherit;cursor:pointer;min-height:72px}
.gx-rides-option+.gx-rides-option{margin-top:0}
.gx-rides-option[aria-pressed="true"]{background:var(--gx-background);box-shadow:inset 0 0 0 2.5px var(--gx-primary)}
.gx-rides-check{margin-left:auto;display:flex;color:var(--gx-primary)}
.gx-rides-setup{margin-top:20px}
.gx-rides-getting{display:flex;align-items:center;gap:16px;margin-top:16px}
.gx-rides-getting-icon{display:flex;color:var(--gx-primary)}
.gx-rides-evline{display:flex;align-items:center;gap:8px}
.gx-rides-row{display:flex;align-items:center;gap:18px;padding:14px 20px;flex:none}
.gx-rides-mark{flex:none}
.gx-rides-when{width:74px;flex:none;text-align:center}
.gx-rides-when b{display:block;font:700 18px/22px Figtree,Arial,sans-serif;letter-spacing:.06em;color:var(--gx-muted-foreground)}
.gx-rides-when span{display:block;font:700 22px/28px Figtree,Arial,sans-serif;color:var(--gx-foreground)}
.gx-rides-bar{width:2px;align-self:stretch;border-radius:1px;background:var(--gx-lavender);flex:none}
.gx-rides-text{min-width:0}
.gx-rides-text b{display:block;font:700 24px/30px Figtree,Arial,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gx-rides-text span{display:block;font:400 20px/26px Figtree,Arial,sans-serif;color:var(--gx-muted-foreground);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gx-rides-cardmap{border-radius:22px;overflow:hidden;flex:none;position:relative;background:var(--gx-panel)}
.gx-rides-cardmap svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.gx-rides-plate-row{display:flex;justify-content:center;padding:16px 20px;flex:none}
.gx-rides-plate-row .gx-rides-plate{font-size:32px;line-height:40px}
`;
document.body.appendChild(style);
