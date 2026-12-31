const { S, X, esc, axi, tLab, D0, addD } = G;
const C = LAYER.need('concierge');

Object.assign(G.AXP, {
  zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
  leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
  broom: '<path d="m13 11 9-9"/><path d="M14.6 12.6c.8.8.9 2.1.2 3L10 22l-8-8 6.4-4.8c.9-.7 2.2-.6 3 .2Z"/><path d="m6.8 10.4 6.8 6.8"/><path d="m5 17 1.4-1.4"/>',
  hand: '<path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>',
  door: '<path d="M13 4h3a2 2 0 0 1 2 2v14"/><path d="M2 20h3"/><path d="M13 20h9"/><path d="M10 12v.01"/><path d="M13 4.56v16.88a.5.5 0 0 1-.6.49l-6.4-1.42A1.5 1.5 0 0 1 5 19.04V5.56a1.5 1.5 0 0 1 1.2-1.47l6.18-1.37a.5.5 0 0 1 .62.49Z"/>',
  phoneOff: '<path d="M10.1 13.9a14 14 0 0 0 3.732 2.668 1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2 18 18 0 0 1-12.728-5.272"/><path d="M22 2 2 22"/><path d="M4.76 13.582A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 .244.473"/>',
});

const TRADES = [
  { id: 'Plumber', one: 'plumber', many: 'plumbers', icon: 'droplet', problems: ['Kitchen sink is leaking', 'Toilet keeps running', 'Drain is slow'] },
  { id: 'Electrician', one: 'electrician', many: 'electricians', icon: 'zap', problems: ['An outlet stopped working', 'Hall light flickers'] },
  { id: 'Handyman', one: 'handyman', many: 'handymen', icon: 'wrench', problems: ['Hang two shelves', 'Fix a sticking door'] },
  { id: 'Cleaner', one: 'cleaner', many: 'cleaners', icon: 'broom', problems: ['Clean before the holidays', 'Clean every week'] },
  { id: 'Yard work', one: 'yard crew', many: 'yard crews', icon: 'leaf', problems: ['Rake the leaves', 'Clear the gutters'] },
  { id: 'Errands and help', one: 'helper', many: 'helpers', icon: 'hand', problems: ['Pick up my dry cleaning', 'Carry boxes to the basement'] },
];

const soonToday = () => Math.min(20 * 60, Math.max(9 * 60, Math.ceil((C.minutesNow() + 60) / 60) * 60));
const BUSINESSES = {
  mike: { name: 'Mike’s Plumbing', short: 'Mike’s', phone: '(555) 010-4417', avatar: 'M:#5B6B8C', trusted: true, worker: { name: 'Mike', vehicle: 'Blue truck', his: 'his', him: 'him' } },
  oak: { name: 'Oak Street Plumbing', short: 'Oak Street', phone: '(555) 010-3380', avatar: 'O:#3F7F6B' },
  lake: { name: 'Lakeside Drain Co.', short: 'Lakeside', phone: '(555) 010-2231', avatar: 'L:#7A5A2E', worker: { name: 'Dan', vehicle: 'White van', his: 'his', him: 'him' } },
  bolt: { name: 'Bolt Electric', short: 'Bolt', avatar: 'B:#B5643F' },
  volt: { name: 'Volt Brothers', short: 'Volt Brothers', avatar: 'V:#5E8C6A' },
  spark: { name: 'Spark Line Electric', short: 'Spark Line', avatar: 'S:#8A5FB0' },
  hometown: { name: 'Hometown Electric', short: 'Hometown', avatar: 'H:#3F6FB5' },
  frank: { name: 'Fix-It Frank', short: 'Frank', avatar: 'F:#B5643F', trusted: true },
  ace: { name: 'Ace Home Repair', short: 'Ace', avatar: 'A:#5E8C6A' },
  bright: { name: 'Bright Home Cleaning', short: 'Bright Home', avatar: 'B:#3F7F6B' },
  shine: { name: 'Shine Cleaning', short: 'Shine', avatar: 'S:#8A5FB0' },
  green: { name: 'Greenway Yards', short: 'Greenway', avatar: 'G:#5E8C6A' },
  leafy: { name: 'Leafy Lawn Care', short: 'Leafy', avatar: 'L:#3F6FB5' },
  river: { name: 'Riverside Helpers', short: 'Riverside', avatar: 'R:#7A5A2E' },
  hands: { name: 'Helping Hands', short: 'Helping Hands', avatar: 'H:#B5643F' },
};
const QUOTES = {
  Plumber: () => [
    { id: 'mike', answer: 'priced', price: { kind: 'total', a: 18000 }, slot: { day: 1, start: 600 } },
    { id: 'oak', answer: 'priced', price: { kind: 'range', a: 15000, b: 22000 }, slot: { day: 2, start: 780 }, laterSlot: { day: 4, start: 540 } },
    { id: 'lake', answer: 'priced', price: { kind: 'visit', a: 8900 }, slot: { day: 0, start: soonToday() } },
  ],
  Electrician: () => [{ id: 'bolt', answer: 'noAnswer' }, { id: 'volt', answer: 'saidNo' }, { id: 'spark', answer: 'noAnswer' }],
  Handyman: () => [
    { id: 'frank', answer: 'priced', price: { kind: 'total', a: 9000 }, slot: { day: 1, start: 540 } },
    { id: 'ace', answer: 'priced', price: { kind: 'visit', a: 7900 }, slot: { day: 3, start: 660 } },
  ],
  Cleaner: () => [
    { id: 'bright', answer: 'priced', price: { kind: 'range', a: 12000, b: 14000 }, slot: { day: 3, start: 600 } },
    { id: 'shine', answer: 'priced', price: { kind: 'total', a: 13500 }, slot: { day: 2, start: 540 } },
  ],
  'Yard work': () => [
    { id: 'green', answer: 'priced', price: { kind: 'total', a: 8500 }, slot: { day: 2, start: 540 } },
    { id: 'leafy', answer: 'priced', price: { kind: 'range', a: 7000, b: 9500 }, slot: { day: 5, start: 600 } },
  ],
  'Errands and help': () => [
    { id: 'river', answer: 'priced', price: { kind: 'range', a: 6000, b: 9000 }, slot: { day: 1, start: 600 } },
    { id: 'hands', answer: 'priced', price: { kind: 'total', a: 7500 }, slot: { day: 2, start: 660 } },
  ],
};
const TEAM_QUOTE = { id: 'hometown', answer: 'priced', price: { kind: 'total', a: 16000 }, slot: { day: 3, start: 540 }, fromTeam: true };
const CALL_STEP_MS = 1100;
const BOOK_MS = 2600;
const TEAM_MS = 3600;

const services = { view: 'start', trade: null, problem: null, job: null, hire: null, cancelAsk: false, offer: null, hazardTrade: null };
const LIVE_STAGES = ['asking', 'booking', 'booked', 'cancelling', 'arrived'];
const susanSaidNotNow = (job) => job.stage === 'asking' && job.wait.answer === 'notNow';
const liveJob = () => (services.job && LIVE_STAGES.includes(services.job.stage) && !susanSaidNotNow(services.job) ? services.job : null);
const tradeOf = (id) => TRADES.find((trade) => trade.id === id) || TRADES[0];
const business = (id) => BUSINESSES[id];
const slotDate = (slot) => addD(D0, slot.day);
const slotWhen = (slot) => C.whenWords({ day: slotDate(slot), start: slot.start });
const slotTitle = (slot) => C.whenTitle({ day: slotDate(slot), start: slot.start });
const ceiling = (price) => price.kind === 'range' ? price.b : price.a;
const priceText = (price) => price.kind === 'total' ? `${C.money(price.a)} total` : price.kind === 'range' ? `${C.money(price.a)}–${C.money(price.b).slice(1)} total` : `${C.money(price.a)} to come out`;
const priceSaid = (price) => price.kind === 'total' ? `${C.money(price.a)} in total` : price.kind === 'range' ? `${C.money(price.a)} to ${C.money(price.b)}` : `${C.money(price.a)} to come out, plus the repair`;
const payLine = (who) => `${who || 'You'} pay${who ? 's' : ''} after the work is done.`;
const VISIT_DAY = [9 * 60, 18 * 60];
const OPEN_HOURS = [8 * 60, 18 * 60];
const OPEN_CHECK_MS = 30000;
const isOpen = () => C.minutesNow() >= OPEN_HOURS[0] && C.minutesNow() < OPEN_HOURS[1];
const opensAt = () => tLab(OPEN_HOURS[0]);
const closedWords = (trade) => `${trade.many.replace(/^./, (first) => first.toUpperCase())} are closed now.`;
const getPricesLabel = () => (isOpen() ? 'Get prices' : `Call them at ${opensAt()}`);
const getPricesWords = (trade) => (isOpen()
  ? `Tap Get prices, and I’ll call ${QUOTES[trade.id]().length} ${trade.many} for prices. Nothing is booked until you choose one.`
  : `${closedWords(trade)} Tap ${getPricesLabel()}, and I’ll call ${QUOTES[trade.id]().length} of them then for prices. Nothing is booked until you choose one.`);
const busyAt = (slot) => { const calendar = LAYER.need('calendar'); return calendar ? calendar.busyAt(slotDate(slot), slot.start, slot.start + 60, 'gx-sv-visit') : null; };
const clashOf = (pro) => (pro && pro.slot ? busyAt(pro.slot) : null);
const clashWords = (event) => event.who ? `You’re at ${event.who} then` : `You have ${event.title.replace(/^./, (first) => first.toLowerCase())} then`;
const refOf = (id) => `#${business(id).short[0].toUpperCase()}-${4471 + Object.keys(BUSINESSES).indexOf(id)}`;
const avatar = (id, size) => G.av(business(id).avatar, size);
const priced = (job) => job.pros.filter((pro) => pro.answer === 'priced');
const stillCalling = (job) => job.pros.some((pro) => pro.answer === 'calling');
const pickedPro = (job) => job && job.pick ? job.pros.find((pro) => pro.id === job.pick) : null;
const hazardApi = () => LAYER.need('hazard');
const hazardActive = () => !!hazardApi() && hazardApi().active();
const urgentTrade = () => (hazardActive() ? hazardApi().fixingTrade() : null);
const hazardBlocks = (tradeId) => hazardActive() && tradeId !== urgentTrade();

function freeSlot(slot) {
  let next = { ...slot };
  for (let tries = 0; tries < 24; tries += 1) {
    if (!busyAt(next)) return next;
    next = { day: next.day, start: Math.floor(next.start / 60) * 60 + 60 };
    if (next.start + 60 > VISIT_DAY[1]) next = { day: next.day + 1, start: VISIT_DAY[0] };
  }
  return next;
}

function withFreeSlots(quote) {
  return { ...quote, ...(quote.slot ? { slot: freeSlot(quote.slot) } : {}), ...(quote.laterSlot ? { laterSlot: freeSlot(quote.laterSlot) } : {}) };
}

function gracePick(job) {
  const list = priced(job).filter((pro) => !clashOf(pro));
  if (!list.length) return null;
  const at = (pro) => pro.slot.day * 1440 + pro.slot.start;
  if (job.urgent) return list.slice().sort((a, b) => at(a) - at(b))[0];
  const most = (pro) => (pro.price.kind === 'visit' ? Infinity : ceiling(pro.price));
  return list.find((pro) => business(pro.id).trusted) || list.slice().sort((a, b) => most(a) - most(b))[0];
}

function pickWords(job) {
  const pro = gracePick(job);
  if (!pro) return '';
  const why = job.urgent ? 'They can come soonest.' : business(pro.id).trusted ? 'Susan has used them.' : 'They cost the least for the whole job.';
  return `I suggest ${business(pro.id).short}: ${priceSaid(pro.price)}, ${slotWhen(pro.slot)}. ${why} Tap ${business(pro.id).name} to hire them.`;
}

function whyAskSusan(pro) {
  if (!business(pro.id).trusted) return `Susan hasn’t used ${business(pro.id).short} before, so she OKs it first.`;
  if (C.spendLimitCents('services') === 0) return 'Susan OKs every hire first.';
  if (ceiling(pro.price) > C.spendLimitCents('services')) return `Over ${C.money(C.spendLimitCents('services'))}, so Susan OKs it first.`;
  return null;
}

function startJob(tradeId, problem, urgent) {
  const trade = tradeOf(tradeId);
  const quotes = QUOTES[trade.id]().map(withFreeSlots);
  const run = {};
  const open = isOpen();
  services.job = { run, trade: trade.id, problem, urgent: !!urgent, stage: open ? 'calling' : 'waiting', pros: quotes.map((quote) => ({ ...quote, answer: open ? 'calling' : 'waiting' })), pick: null, wait: null, note: '', tappedBy: null, saidAt: null, arrivedAt: null, notFixed: false };
  services.view = 'job';
  services.hire = null;
  X._key = null;
  whenOpen(() => services.job && services.job.run === run, () => callAll(services.job, quotes));
}

function whenOpen(still, go) {
  if (!still()) return;
  if (isOpen()) {
    go();
    return;
  }
  setTimeout(() => whenOpen(still, go), OPEN_CHECK_MS);
}

function callAll(started, quotes) {
  const run = started.run;
  if (started.stage === 'waiting') {
    started.stage = 'calling';
    started.pros.forEach((pro) => { pro.answer = 'calling'; });
    G.render();
  }
  quotes.forEach((quote, index) => setTimeout(() => {
    const job = services.job;
    if (!job || job.run !== run) return;
    const pro = job.pros.find((entry) => entry.id === quote.id);
    if (pro.answer !== 'calling') return;
    pro.answer = X.online ? quote.answer : 'noAnswer';
    settleCalls(job);
    G.render();
  }, CALL_STEP_MS * (index + 1.2)));
}

function settleCalls(job) {
  if (stillCalling(job) || !['calling', 'team'].includes(job.stage)) return;
  job.stage = priced(job).length ? 'prices' : 'none';
  pointAtPick(job);
}

function pointAtPick(job) {
  const pro = job.stage === 'prices' && gracePick(job);
  if (pro && S.view === 'services') X.guide = { target: `sv-pro-${pro.id}`, kind: 'instruction', title: `Tap ${business(pro.id).name}` };
}

function askTeam() {
  const job = services.job;
  if (!job || job.stage !== 'none') return;
  job.stage = 'team';
  const run = job.run;
  job.pros.push({ ...withFreeSlots(TEAM_QUOTE), answer: 'calling' });
  setTimeout(() => {
    if (services.job !== job || job.run !== run) return;
    job.pros.find((pro) => pro.id === TEAM_QUOTE.id).answer = 'priced';
    settleCalls(job);
    G.render();
  }, TEAM_MS);
}

function placeVisitEvent(job) {
  const pro = pickedPro(job);
  removeVisitEvent();
  X.cal.events.push({ id: 'gx-sv-visit', title: business(pro.id).name, day: slotDate(pro.slot), start: pro.slot.start, end: pro.slot.start + 60, where: job.problem, atHome: true, remind: 'No', repeat: 'Never' });
}

function removeVisitEvent() {
  X.cal.events = X.cal.events.filter((event) => event.id !== 'gx-sv-visit');
}

function book(proId, tappedBy) {
  const job = services.job;
  if (!job) return;
  job.pick = proId;
  job.stage = 'booking';
  job.tappedBy = tappedBy;
  job.note = '';
  services.hire = null;
  X._key = null;
  const run = job.run = {};
  whenOnline(() => services.job === job && job.run === run && job.stage === 'booking', () => {
    const pro = pickedPro(job);
    if (pro.laterSlot) {
      const asked = slotWhen(pro.slot).replace(/ at .*/, '');
      pro.slot = pro.laterSlot;
      delete pro.laterSlot;
      job.note = `${business(pro.id).short} can’t do ${asked}. They offered ${slotWhen(pro.slot)}, same price.`;
      job.stage = 'prices';
      job.pick = null;
      job.tappedBy = null;
    } else {
      job.stage = 'booked';
      job.saidAt = C.minutesNow();
      job.ref = refOf(pro.id);
      placeVisitEvent(job);
    }
  });
}

function whenOnline(still, finish) {
  setTimeout(() => {
    if (!still()) return;
    if (!X.online || !isOpen()) {
      whenOnline(still, finish);
      return;
    }
    finish();
    G.render();
  }, BOOK_MS);
}

function cancelVisit() {
  const job = services.job;
  if (!job || job.stage !== 'booked') return;
  services.cancelAsk = false;
  job.stage = 'cancelling';
  const run = job.run = {};
  whenOnline(() => services.job === job && job.run === run && job.stage === 'cancelling', () => {
    job.stage = 'cancelled';
    removeVisitEvent();
  });
}

const isVisitDay = (job) => { const pro = pickedPro(job); return !!pro && pro.slot.day === 0; };

function servicesGlance(context) {
  const art = toolboxArt(CARD_ART_WIDTH);
  if (!C.setup.services) return LAYER.ui.notSetUpCard(context, art);
  const job = services.job;
  const row = (lead, title, sub) => `<div class="lpanel gx-c-card-row">${lead}<div style="min-width:0"><b>${esc(title)}</b>${sub ? `<span class="s">${esc(sub)}</span>` : ''}</div></div>`;
  if (!job || ['fixed', 'cancelled'].includes(job.stage)) return { status: 'Nothing booked', art, body: '' };
  const trade = tradeOf(job.trade);
  const pro = pickedPro(job);
  switch (job.stage) {
    case 'waiting': return { status: `Grace calls ${job.pros.length} ${trade.many} at ${opensAt()}`, art, body: row(`<span class="gx-c-row-art">${axi(trade.icon, 30, 2)}</span>`, job.problem, '') };
    case 'calling': return { status: `Grace is calling ${job.pros.length} ${trade.many}`, art, body: row(`<span class="gx-c-row-art">${axi(trade.icon, 30, 2)}</span>`, job.problem, '') };
    case 'team': return { status: 'Grace’s team is calling around', art, body: row(`<span class="gx-c-row-art">${axi(trade.icon, 30, 2)}</span>`, job.problem, '') };
    case 'none': return { status: 'No prices yet', art, body: row(`<span class="gx-c-row-art">${axi(trade.icon, 30, 2)}</span>`, job.problem, '') };
    case 'prices': {
      const pick = gracePick(job) || priced(job)[0];
      return { status: `${priced(job).length} ${priced(job).length === 1 ? trade.one : trade.many} can come`, art, body: row(avatar(pick.id, 52), `${business(pick.id).short} · ${priceText(pick.price)}`, clashOf(pick) ? clashWords(clashOf(pick)) : 'Grace suggests') };
    }
    case 'asking': return { status: job.wait.answer === 'notNow' ? 'Susan said not now' : 'Waiting for Susan’s OK', art, body: row(C.susan(52), `${business(pro.id).short} · ${priceText(pro.price)}`, '') };
    case 'booking': return { status: isOpen() ? `Booking ${business(pro.id).short}` : `Grace calls ${business(pro.id).short} at ${opensAt()}`, art, body: row(avatar(pro.id, 52), business(pro.id).name, slotTitle(pro.slot)) };
    case 'cancelling': return { status: `Cancelling ${business(pro.id).short}`, art, body: row(avatar(pro.id, 52), business(pro.id).name, slotTitle(pro.slot)) };
    case 'arrived': return { status: job.notFixed ? 'Not fixed yet' : job.left ? `${business(pro.id).short} left` : job.arrivedBy === 'vendor' ? `${business(pro.id).short} says they’re here` : `${business(pro.id).short} is here`, art, body: row(avatar(pro.id, 52), job.problem, job.left ? '' : `Since ${tLab(job.arrivedAt)}`) };
    default: return { status: `${business(pro.id).name} · ${slotTitle(pro.slot)}`, art, body: row(avatar(pro.id, 52), job.problem, priceText(pro.price)) };
  }
}

const CARD_ART_WIDTH = 123;

function toolboxArt(width) {
  return `<svg width="${width}" height="${Math.round(width * 0.78)}" viewBox="0 0 200 156" aria-hidden="true" style="display:block;filter:drop-shadow(0 14px 18px rgba(59,47,99,.2))"><defs><linearGradient id="gx-toolbox" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8E7BEE"/><stop offset="1" stop-color="#4B3C8C"/></linearGradient></defs><path d="M70 52V36a10 10 0 0 1 10-10h40a10 10 0 0 1 10 10v16" stroke="#3B2F63" stroke-width="10" fill="none"/><g transform="rotate(-38 150 40)"><rect x="132" y="8" width="16" height="78" rx="8" fill="#B9C1D0"/><path d="M122 6a18 18 0 0 0 36 0l-8 0-4 8h-12l-4-8z" fill="#CDD3DF"/></g><rect x="14" y="50" width="172" height="98" rx="20" fill="url(#gx-toolbox)"/><rect x="14" y="50" width="172" height="30" rx="14" fill="#fff" opacity=".12"/><rect x="86" y="72" width="28" height="18" rx="5" fill="#F3C443"/></svg>`;
}

LAYER.card('services', { glance: servicesGlance });
LAYER.act('sv-ask-grace', () => {
  services.askedElse = true;
  X.guide = null;
  LAYER.grace(fixes(tradeOf(services.trade)) ? 'Tell me what needs fixing, and I’ll find someone.' : 'Tell me what you need, and I’ll find someone.');
  X.guide = null;
});

const reportRow = () => `<button class="a-row gx-sv-report" data-ax="gx-hz-choose" data-t="sv-report" data-story='spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"' data-quint="reportHomeHazard">${C.icon('home', 30)}<div><div class="a-ttl">Report a problem at home</div></div><span class="chev">${axi('chevR', 26, 2.4)}</span></button>`;

function startView() {
  const job = services.job;
  const current = job && !['fixed', 'cancelled'].includes(job.stage)
    ? `<div class="a-row" data-ax="gx-sv-view:job" data-t="sv-current">${job.pick ? avatar(job.pick, 64) : `<span class="gx-c-row-art">${axi(tradeOf(job.trade).icon, 32, 2)}</span>`}<div><div class="a-ttl">${esc(job.stage === 'asking' ? `${business(job.pick).name} · ${servicesGlance().status}` : servicesGlance().status)}</div><div class="a-sub">${esc(job.problem)}</div></div><span class="chev">${axi('chevR', 26, 2.4)}</span></div>`
    : '';
  const tiles = TRADES.map((trade) => `<button class="a-person gx-sv-trade" data-ax="gx-sv-trade:${esc(trade.id)}" data-t="sv-${esc(trade.id.split(' ')[0].toLowerCase())}" data-story='spec/concierge/homeServices.md, "Story: Find and hire help"' data-quint="askForHelp"><span class="gx-sv-trade-ic">${axi(trade.icon, 40, 2)}</span>${esc(trade.id)}</button>`).join('');
  return `<div class="gx-c-col">${afterHazardRow()}${current}${current ? '' : '<h2 class="a-h">What do you need help with?</h2>'}<div class="a-people gx-sv-trades">${tiles}</div>${reportRow()}</div>`;
}

function afterHazardRow() {
  const job = services.job;
  if (!services.hazardTrade || (job && !['fixed', 'cancelled'].includes(job.stage))) return '';
  const trade = tradeOf(services.hazardTrade);
  return `<div class="a-row" data-ax="gx-sv-after-hazard" data-t="sv-after-hazard">${C.icon(trade.icon, 30)}<div><div class="a-ttl">${esc(`Find ${/^[aeiou]/.test(trade.one) ? 'an' : 'a'} ${trade.one}`)}</div><div class="a-sub">${esc(`Susan marked it handled · ${hazardProblem(trade.id)}`)}</div></div><span class="chev">${axi('chevR', 26, 2.4)}</span></div>`;
}

const hazardProblem = (tradeId) => tradeId === 'Plumber' ? 'Water won’t stop' : 'Smoke or sparks';

const urgentJobGoing = (job) => !!job && job.trade === urgentTrade() && job.urgent && !['fixed', 'cancelled'].includes(job.stage);

function clearFirstWords(job, trade) {
  const soonest = `I can find ${/^[aeiou]/.test(trade.one) ? 'an' : 'a'} ${trade.one} who can come now`;
  if (job.stage === 'booked') return `To find someone sooner, tap Cancel visit. Then ${soonest}.`;
  if (job.stage === 'asking') return `To find someone sooner, tap Stop asking Susan. Then ${soonest}.`;
  if (job.stage === 'cancelling') return `Once ${business(job.pick).short} knows it’s cancelled, ${soonest}.`;
  if (job.stage === 'arrived') return `${visitWords(job)} Finish that first. Then ${soonest}.`;
  return visitWords(job);
}

const findNowLabel = (trade) => `Find ${/^[aeiou]/.test(trade.one) ? 'an' : 'a'} ${trade.one} now`;

function hazardView() {
  const leave = hazardApi().kind() === 'water' ? 'If you can, turn off the water at the main valve.' : 'If you smell gas or smoke, leave the house now.';
  const caution = `<div class="a-caution" data-t="sv-hazard">${axi('alert', 28, 2.2)}<span>${esc(leave)}</span></div>`;
  const tradeId = urgentTrade();
  if (!tradeId) return `<div class="gx-c-col">${caution}<p class="a-s">Stay outside. Call Susan from your phone when you’re safe.</p></div>`;
  const job = services.job;
  const trade = tradeOf(tradeId);
  if (urgentJobGoing(job) || liveJob()) return `<div class="gx-c-col" style="margin-bottom:12px">${caution}${urgentJobGoing(job) ? '' : C.graceLine(clearFirstWords(job, trade))}</div>${jobView()}`;
  const find = X.online ? `<div class="a-row" data-ax="gx-sv-find-now" data-t="sv-find-now">${C.icon(trade.icon, 30)}<div><div class="a-ttl">${esc(findNowLabel(trade))}</div><div class="a-sub">Grace calls for the soonest</div></div><span class="chev">${axi('chevR', 26, 2.4)}</span></div>` : LAYER.ui.needsInternet(`Finding ${/^[aeiou]/.test(trade.one) ? 'an' : 'a'} ${trade.one} needs the internet.`);
  return `<div class="gx-c-col">${caution}${find}</div>`;
}

function problemView() {
  const trade = tradeOf(services.trade);
  const rows = trade.problems.map((problem) => `<div class="a-row" data-ax="gx-sv-problem:${esc(problem)}" data-t="sv-problem">${C.icon(trade.icon, 30)}<div><div class="a-ttl">${esc(problem)}</div></div><span class="chev">${axi('chevR', 26, 2.4)}</span></div>`).join('');
  return `<div class="gx-c-col"><h2 class="a-h">${esc(askWhat(trade))}</h2><div class="gx-sv-list">${rows}</div>${LAYER.ui.askRow('Something else? Tell Grace', 'gx-sv-ask-grace')}</div>`;
}

function confirmView() {
  const trade = tradeOf(services.trade);
  const live = liveJob();
  if (live) {
    const pro = pickedPro(live);
    return C.decision({ art: avatar(pro.id, 96), title: visitWords(live), lines: ['Finish or cancel that first.'], primary: { label: 'Open the visit', key: 'gx-sv-view:job', target: 'sv-open-visit' } });
  }
  const count = QUOTES[trade.id]().length;
  const title = isOpen() ? `I’ll call ${count} ${trade.many} for prices.` : `${closedWords(trade)} I’ll call ${count} of them at ${opensAt()}.`;
  return C.decision({ art: `<span class="gx-empty-art">${axi(trade.icon, 44, 2)}</span>`, title, lines: ['Nothing is booked until you choose one.'], primary: { label: getPricesLabel(), key: 'gx-sv-get-prices', target: 'sv-get-prices', icon: 'phone' } });
}

function visitWords(job) {
  const pro = pickedPro(job);
  const name = business(pro.id).name;
  if (job.stage === 'asking') return `${name} is waiting for Susan’s OK.`;
  if (job.stage === 'booking') return isOpen() ? `I’m booking ${name}.` : `I’ll call ${name} at ${opensAt()} to book. Nothing is booked yet.`;
  if (job.stage === 'arrived') return `${name} came ${problemNoun(job.problem)}.`;
  return `${name} comes ${slotWhen(pro.slot)} ${problemNoun(job.problem)}.`;
}

function problemNoun(problem) {
  const thing = /^(?:an? |the )?(.+?) (?:is|keeps|stopped|flickers)\b/i.exec(problem);
  if (thing) return `for the ${thing[1].toLowerCase()}`;
  if (/^(hang|fix|clean|rake|clear|pick|carry)\b/i.test(problem)) return `to ${problem.toLowerCase().replace(/\bmy\b/g, 'your')}`;
  return `about “${problem}”`;
}

const DIM = { noAnswer: 'Didn’t answer', saidNo: 'Said no', didntCome: 'Didn’t come' };

function proRow(pro, chosen) {
  const name = business(pro.id).name;
  if (pro.answer === 'waiting') return `<div class="a-row">${avatar(pro.id, 64)}<div><div class="a-ttl">${esc(name)}</div><div class="a-sub">${esc(`Waiting for ${opensAt()}`)}</div></div></div>`;
  if (pro.answer === 'calling') return `<div class="a-row">${avatar(pro.id, 64)}<div><div class="a-ttl">${esc(name)}</div><div class="a-sub">Calling…</div></div><span style="margin-left:auto">${LAYER.ui.spinner()}</span></div>`;
  if (pro.answer !== 'priced') return `<div class="a-row gx-sv-dim">${avatar(pro.id, 64)}<div><div class="a-ttl">${esc(name)}</div><div class="a-sub">${DIM[pro.answer]}</div></div>${pro.answer === 'didntCome' ? '' : `<span class="gx-c-amt" style="color:var(--gx-muted-foreground)">${axi('phoneOff', 26, 2.2)}</span>`}</div>`;
  const clash = clashOf(pro);
  const sub = [slotTitle(pro.slot), clash ? clashWords(clash) : '', pro.price.kind === 'visit' ? 'Repair costs extra' : '', business(pro.id).trusted ? 'Susan has used them' : '', pro.fromTeam ? 'Found by Grace’s team' : ''].filter(Boolean).join(' · ');
  return `<div class="a-row${chosen ? ' gx-sv-chosen' : ''}" data-ax="gx-sv-hire-open:${pro.id}" data-t="sv-pro-${pro.id}">${avatar(pro.id, 64)}<div style="min-width:0"><div class="a-ttl">${esc(name)}</div><div class="a-sub">${esc(sub)}</div></div><span class="gx-c-amt">${esc(priceText(pro.price))}</span><span class="chev" style="margin-left:0">${axi('chevR', 26, 2.4)}</span></div>`;
}

function jobView() {
  const job = services.job;
  if (!job) return startView();
  const trade = tradeOf(job.trade);
  const pro = pickedPro(job);
  switch (job.stage) {
    case 'asking':
      return C.cosignPanel({ wait: job.wait, art: avatar(pro.id, 64), title: business(pro.id).name, sub: `${slotTitle(pro.slot)} · ${job.problem}`, amount: priceText(pro.price), cancelKey: 'gx-sv-cancel-request', changeKey: 'gx-sv-cancel-request', changeLabel: `Choose another ${trade.one}`, nothingYet: 'Nothing is booked yet.' });
    case 'booking':
      return `<div class="gx-c-center">${avatar(pro.id, 120)}<div class="gx-c-big">${esc(isOpen() ? `Booking ${business(pro.id).short}…` : `${business(pro.id).short} isn’t booked yet`)}</div><div class="a-s">${esc(slotTitle(pro.slot))} · ${esc(priceText(pro.price))}</div>${bookingLine(job, pro)}</div>`;
    case 'booked':
    case 'cancelling':
    case 'arrived':
    case 'fixed':
    case 'cancelled':
      return visitView(job, pro);
    default: {
      const pick = job.stage === 'prices' ? gracePick(job) : null;
      if (job.missedBy && job.stage === 'prices') return missedView(job, pick);
      const head = job.stage === 'waiting' ? C.graceLine(`${closedWords(trade)} I’ll call ${job.pros.length} of them at ${opensAt()}. Nothing is booked until you choose one.`)
        : job.stage === 'team' ? C.pendingLine('A person from Grace’s team is calling around for you.')
        : job.stage === 'calling' ? C.pendingLine(`I’m calling ${job.pros.length} ${trade.many}`)
        : '';
      const foot = job.stage === 'none'
        ? `<div class="gx-c-grace">${axi('sparkle', 26, 2)}<span>No one can come yet. Shall a person from Grace’s team find someone?</span><button class="a-btn prom" style="margin-left:auto" data-ax="gx-sv-team" data-t="sv-team">Yes</button></div>`
        : job.note ? C.graceLine(job.note)
        : pick ? C.graceLine(pickWords(job))
        : job.stage === 'prices' ? C.graceLine(allClashWords(job)) : '';
      return `<div class="gx-c-col">${head}<div class="gx-sv-list">${job.pros.map((pro) => proRow(pro, Boolean(pick) && pro === pick)).join('')}</div>${foot}</div>`;
    }
  }
}

function missedView(job, pick) {
  const chosen = job.held ? null : pick;
  const rest = job.pros.filter((pro) => pro !== chosen && pro.answer !== 'didntCome');
  const missed = job.pros.filter((pro) => pro.answer === 'didntCome');
  const missedName = business(job.missedBy).short;
  const said = C.graceLine(chosen ? `${missedName} didn’t come. Nothing is booked yet.` : `${missedName} didn’t come. Tap a ${tradeOf(job.trade).one} when you want one. Nothing is booked.`);
  const rows = [chosen, ...rest, ...missed].filter(Boolean).map((pro) => proRow(pro, pro === chosen)).join('');
  const hire = chosen ? `<button class="a-btn prom gx-sv-wide" data-ax="gx-sv-hire-open:${chosen.id}" data-t="sv-hire-next" data-story='spec/concierge/homeServices.md, "Story: Find and hire help"' data-quint="recordVendorQuote">${esc(`Hire ${business(chosen.id).name}`)}</button>${services.hire ? '' : '<button class="a-btn gx-sv-quiet" data-ax="gx-sv-not-now" data-t="sv-not-now">Not now</button>'}` : '';
  return `<div class="gx-c-col">${said}<div class="gx-sv-list">${rows}</div>${hire}</div>`;
}

function bookingLine(job, pro) {
  const short = business(pro.id).short;
  const said = job.tappedBy === 'susan' ? 'Susan said yes. ' : '';
  if (!isOpen()) return C.graceLine(`${said}I’ll call ${short} at ${opensAt()}. Nothing is booked yet.`);
  return C.pendingLine(`${said}I’m calling ${short}.`);
}

function allClashWords(job) {
  const event = clashOf(priced(job)[0]);
  return event ? `That’s during your ${event.title.replace(/^./, (first) => first.toLowerCase())}. Tap a row to ask for another time.` : '';
}

function visitView(job, pro) {
  const name = business(pro.id).name;
  if (job.stage === 'cancelled') return `<div class="gx-c-center"><span class="gx-c-mark">${axi('check', 52, 2.6)}</span><div class="gx-c-big">${esc(business(pro.id).short)} knows</div><div class="a-s">The visit is cancelled and off your calendar.</div><button class="a-btn" data-ax="gx-sv-new">Find help</button></div>`;
  if (job.stage === 'fixed') return `<div class="gx-c-center"><span class="gx-c-mark ok">${axi('check', 52, 2.6)}</span><div class="gx-c-big">Fixed</div><div class="a-s">${esc(name)} · ${esc(job.problem)}</div><div class="a-s">${esc(payLine())}</div><button class="a-btn" data-ax="gx-sv-new">Find help</button></div>`;
  if (job.stage === 'arrived') {
    const short = business(pro.id).short;
    if (!job.left) return arrivalView(job, pro);
    if (!job.notFixed) return C.decision({ art: avatar(pro.id, 96), title: `${short} left`, lines: [`${job.problem}. Is it fixed now?`], primary: { label: 'Yes, it’s fixed', key: 'gx-sv-fixed:yes', target: 'sv-fixed', icon: 'check' }, secondary: { label: 'Not yet', key: 'gx-sv-fixed:no' } });
    const back = job.comeBack === 'calling' ? C.pendingLine(`I’m calling ${short}…`) : job.comeBack === 'yes' ? C.graceLine(`${short} said they’ll come back. They’ll call you to pick a time.`) : `<button class="a-btn" data-ax="gx-sv-come-back" data-t="sv-come-back">${axi('phone', 22, 2.2)}Ask ${esc(short)} to come back</button>`;
    const callSusan = C.canCallSusan() ? `<button class="a-btn prom" data-ax="gx-ds-call-susan">${axi('video', 22, 2.2)}Video call Susan</button>` : '';
    return `<div class="gx-c-center">${avatar(pro.id, 120)}<div class="gx-c-big">Not fixed yet</div><div class="a-s">${esc(`${job.problem} · Susan can see it on her phone`)}</div><div class="gx-c-btns">${callSusan}${job.comeBack ? '' : back}<button class="a-btn" data-ax="gx-sv-fixed:yes" data-t="sv-fixed">${axi('check', 22, 2.4)}It’s fixed</button><button class="a-btn" data-ax="gx-sv-new" data-t="sv-find-else">Find someone else</button></div>${job.comeBack ? back : ''}</div>`;
  }

  const today = isVisitDay(job) && job.stage === 'booked';
  const cancel = `<button class="a-btn warn" data-ax="gx-sv-cancel" data-t="sv-cancel" data-story='spec/concierge/homeServices.md, "Story: Visit day"' data-quint="isOpenJob">${axi('x', 22, 2.2)}Cancel visit</button>`;
  const actions = job.stage === 'cancelling'
    ? (isOpen() ? C.pendingLine(`Calling ${business(pro.id).short} to cancel…`) : C.graceLine(`I’ll call ${business(pro.id).short} at ${opensAt()} to cancel.`))
    : today
      ? `<div class="gx-c-btns"><button class="a-btn prom" data-ax="gx-sv-here" data-t="sv-here" data-story='spec/concierge/homeServices.md, "Story: Visit day"' data-quint="isOpenJob">${axi('door', 22, 2.2)}They’re here</button><button class="a-btn" data-ax="gx-sv-no-show" data-story='spec/concierge/homeServices.md, "Story: Visit day"' data-quint="isOpenJob">They didn’t come</button>${cancel}</div>`
      : `<div class="gx-c-btns">${cancel}</div>`;
  return `<div class="gx-c-center">${avatar(pro.id, 120)}<div class="gx-c-big gx-sv-result">${esc(`${name} comes ${slotWhen(pro.slot)}`)}</div><div class="a-s">${esc(`${priceText(pro.price)} · You pay after the work · On your calendar`)}</div><div class="gx-sv-after">${actions}</div></div>`;
}

function costWords(price) {
  return price.kind === 'visit' ? `${C.money(price.a)} to come out, repair costs extra` : priceText(price);
}

function arrivalView(job, pro) {
  const { short, worker } = business(pro.id);
  const saidBy = job.arrivedBy === 'vendor';
  const who = worker ? `${worker.name} from ${short}` : short;
  const title = !X.online ? `${who} arrived at ${tLab(job.arrivedAt)}` : saidBy ? `${short} says ${worker ? worker.name : 'they'} ${worker ? 'is' : 'are'} here` : `${who} is here`;
  const check = worker ? `${worker.vehicle}. Ask to see ${worker.name}’s ${short} ID before you let ${worker.him} in.` : `${short} didn’t say who is coming. Ask to see their ID before you let them in.`;
  const lines = [check, X.online ? '' : saidBy ? `No internet. This is what ${short} said at ${tLab(job.arrivedAt)}.` : 'No internet right now.'].filter(Boolean);
  const art = worker ? LAYER.avatar(worker.name, 88) : avatar(pro.id, 88);
  const callSusan = C.canCallSusan() ? `<button class="a-btn" data-ax="gx-ds-call-susan">${axi('video', 22, 2.2)}Video call Susan</button>` : '';
  const left = `<button class="a-btn" ${X.online ? 'data-ax="gx-sv-left"' : 'aria-disabled="true"'} data-t="sv-left">${axi('door', 22, 2.2)}${worker ? `${worker.name} is finished` : 'They’re finished'}</button>`;
  return `<div class="gx-empty gx-rides-centre">${art}<h2 class="a-h">${esc(title)}</h2>${lines.map((line) => `<p class="a-s gx-rides-line">${esc(line)}</p>`).join('')}<div class="a-btns gx-rides-btns">${callSusan}${left}</div></div>`;
}

const visitInHome = () => { const job = services.job; return !!job && job.stage === 'arrived' && !job.left && services.view === 'job'; };

function servicesRender() {
  if (hazardActive()) return hazardView();
  if (!C.setup.services) return `${C.notSetUpView('services', 'wrench')}<div class="gx-c-col" style="margin-top:28px">${reportRow()}</div>`;
  if (!X.online && visitInHome()) return arrivalView(services.job, pickedPro(services.job));
  if (!X.online) return `${LAYER.ui.needsInternet('Services needs the internet.')}<div class="gx-c-col" style="margin-top:12px">${reportRow()}</div>`;
  if (services.view === 'problem' && services.trade) return problemView();
  if (services.view === 'confirm' && services.trade && services.problem) return confirmView();
  if (services.view === 'job' && services.job) return jobView();
  return startView();
}

LAYER.view('services', {
  title: 'Services',
  icon: 'wrench',
  header: () => {
    if (!C.setup.services || (!X.online && !visitInHome()) || hazardActive()) return {};
    if (services.view === 'problem') return { title: services.trade, back: ['Services', 'gx-sv-view:start'] };
    if (services.view === 'confirm') return { title: services.problem, back: [services.trade, `gx-sv-trade:${services.trade}`] };
    if (services.view === 'job' && services.job) return { title: services.job.problem, back: ['Services', 'gx-sv-view:start'] };
    return {};
  },
  render: servicesRender,
  greeting: servicesGreeting,
  protected: () => !!services.hire,
  state: servicesState,
});

function servicesGreeting() {
  if (!C.setup.services || !X.online || hazardActive()) return '';
  const live = liveJob();
  if (live) return `${visitWords(live)} What can I help with?`;
  if (services.view === 'problem' && services.trade && !services.askedElse) return problemsAsk(tradeOf(services.trade));
  return '';
}

const fixes = (trade) => ['Plumber', 'Electrician', 'Handyman'].includes(trade.id);
const askWhat = (trade) => fixes(trade) ? 'What needs fixing?' : 'What do you need?';

function problemsAsk(trade) {
  return fixes(trade) ? 'Tap what’s wrong, or tell me.' : 'Tap what you need, or tell me.';
}

function servicesState() {
  if (!C.setup.services) return 'Services app: Not set up (target ask-setup). The row Report a problem at home (target sv-report) still works.';
  const job = services.job;
  if (hazardActive() && !urgentTrade()) return 'Services: a gas smell is open, so only the caution and “Stay outside. Call Susan from your phone when you’re safe.” are shown; nothing can be started until Susan marks it handled.';
  if (hazardActive() && liveJob() && !urgentJobGoing(job)) return `Services: the caution is shown with the visit that is already there. ${clearFirstWords(job, tradeOf(urgentTrade()))} (target ${job.stage === 'asking' ? 'cosign-cancel' : 'sv-cancel'}). A new search never starts while it is there.`;
  if (hazardActive() && !urgentJobGoing(job)) return `Services: the caution is shown with one row, ${findNowLabel(tradeOf(urgentTrade()))} (target sv-find-now); her tap starts urgent calls for the soonest ${tradeOf(urgentTrade()).one}. Nothing is booked until she hires one.`;
  if (services.view === 'problem') return `Services, ${services.trade}: ${askWhat(tradeOf(services.trade))} Rows: ${tradeOf(services.trade).problems.join('; ')} (target sv-problem).`;
  if (services.view === 'confirm') return liveJob() ? `Services, “${services.problem}”: ${visitWords(liveJob())} A new search waits until that is finished or cancelled (target sv-open-visit).` : `Services, “${services.problem}”: ${isOpen() ? '' : `${closedWords(tradeOf(services.trade))} `}Grace will call ${tradeOf(services.trade).many} for prices ${isOpen() ? '' : `at ${opensAt()} `}once Margaret taps ${getPricesLabel()} (target sv-get-prices). Nothing is booked.`;
  if (services.view === 'job' && job) {
    const rows = job.pros.map((pro) => `${business(pro.id).name}: ${pro.answer === 'priced' ? `${priceText(pro.price)}, ${slotWhen(pro.slot)} (target sv-pro-${pro.id})` : DIM[pro.answer] || (pro.answer === 'waiting' ? `waiting for ${opensAt()}` : 'calling now')}`).join('; ');
    return `Services, ${job.trade} for “${job.problem}”: ${servicesGlance().status}. ${rows}. ${job.stage === 'prices' ? `Grace suggests: ${pickWords(job)}` : ''} She hires by tapping a row, then Hire in the box that opens; that is always her own tap.`;
  }
  return 'Services: tiles Plumber, Electrician, Handyman, Cleaner, Yard work, Errands and help; and the row Report a problem at home (target sv-report).';
}

LAYER.hook('axHome', (original) => (app) => {
  if (app === 'services' && services.job && !['fixed', 'cancelled'].includes(services.job.stage)) services.view = 'job';
  else if (app === 'services') services.view = 'start';
  return original(app);
});

LAYER.dialog('sv-hire', () => {
  const job = services.job;
  if (!services.hire || !job || S.view !== 'services') return '';
  const pro = job.pros.find((entry) => entry.id === services.hire);
  if (!pro || pro.answer !== 'priced') return '';
  const why = whyAskSusan(pro);
  const clash = clashOf(pro);
  const head = `${priceText(pro.price)}${pro.price.kind === 'visit' ? ', plus the repair' : ''} · ${slotWhen(pro.slot).replace(/^./, (first) => first.toUpperCase())}`;
  const lines = clash ? [head, `${clashWords(clash)}. Ask ${business(pro.id).short} for another time?`] : [head, 'They’ll get your address and phone number.', payLine(), 'It goes on your calendar.', why].filter(Boolean);
  const button = clash
    ? `<button class="a-btn prom" data-ax="gx-sv-ask-time:${pro.id}" data-t="sv-ask-time">Ask for another time</button>`
    : why
    ? `<button class="a-btn prom" data-ax="gx-sv-ask-susan" data-t="sv-ask-susan" data-final>Ask Susan to OK it</button>`
    : `<button class="a-btn prom" data-ax="gx-sv-hire" data-t="sv-hire" data-final>Hire</button>`;
  return `<div style="display:flex;align-items:center;gap:16px">${avatar(pro.id, 72)}<h3 class="a-h" style="font-size:30px;line-height:38px">Hire ${esc(business(pro.id).name)}?</h3></div><div class="a-b" style="margin-top:14px;display:flex;flex-direction:column;gap:8px">${lines.map((line, index) => `<div${index ? ' style="color:var(--gx-muted-foreground)"' : ' style="font-weight:700"'}>${esc(line)}</div>`).join('')}</div><div class="a-btns">${button}<button class="a-btn" data-ax="gx-sv-hire-close">Not now</button></div>`;
});

LAYER.dialog('sv-cancel', () => {
  const job = services.job;
  if (!services.cancelAsk || !job || job.stage !== 'booked' || S.view !== 'services') return '';
  const pro = pickedPro(job);
  return `<h3 class="a-h" style="font-size:30px;line-height:38px">Cancel ${esc(business(pro.id).short)} visit?</h3><div class="a-b" style="margin-top:8px;color:var(--gx-muted-foreground)">${esc(slotTitle(pro.slot))}. I’ll call ${esc(business(pro.id).short)} and tell them.</div><div class="a-btns"><button class="a-btn warn" data-ax="gx-sv-cancel-yes" data-t="sv-cancel-yes">${axi('x', 22, 2.2)}Cancel visit</button><button class="a-btn" data-ax="gx-sv-cancel-keep">Keep it</button></div>`;
});

LAYER.act('sv-view', (view) => {
  services.view = view === 'job' && services.job ? 'job' : 'start';
  X._key = null;
});

LAYER.act('sv-trade', (tradeId) => {
  services.trade = tradeOf(tradeId).id;
  services.view = 'problem';
  services.askedElse = false;
  X._key = null;
});

function openProblem(tradeId, problem) {
  services.trade = tradeOf(tradeId).id;
  services.problem = problem;
  services.view = 'confirm';
  services.hire = null;
  X._key = null;
}

function pointAtGetPrices() {
  X.guide = { target: 'sv-get-prices', kind: 'instruction', title: `Tap ${getPricesLabel()}` };
}

LAYER.act('sv-problem', (problem) => openProblem(services.trade, problem));
LAYER.act('sv-get-prices', () => {
  if (!services.problem || liveJob() || hazardActive()) return;
  startJob(services.trade, services.problem, false);
});
LAYER.act('sv-team', () => askTeam());

LAYER.act('sv-hire-open', (id) => {
  const job = services.job;
  if (!job || !['prices', 'none', 'team'].includes(job.stage)) return;
  services.hire = id;
});

LAYER.act('sv-hire-close', () => {
  services.hire = null;
});

LAYER.act('sv-hire', () => {
  const job = services.job;
  const pro = job && job.pros.find((entry) => entry.id === services.hire);
  if (!pro || whyAskSusan(pro) || clashOf(pro) || hazardBlocks(job.trade)) return;
  book(pro.id, 'margaret');
});

LAYER.act('sv-ask-susan', () => {
  const job = services.job;
  const pro = job && job.pros.find((entry) => entry.id === services.hire);
  if (!pro || clashOf(pro)) return;
  job.pick = pro.id;
  job.stage = 'asking';
  job.wait = C.startCosign();
  services.hire = null;
  X._key = null;
  LAYER.companion.go('gx-needs');
});

LAYER.act('sv-ask-time', (id) => {
  const job = services.job;
  const pro = job && job.pros.find((entry) => entry.id === id);
  if (!pro || pro.answer !== 'priced' || !clashOf(pro)) return;
  services.hire = null;
  pro.answer = 'calling';
  job.note = '';
  const run = job.run;
  setTimeout(() => {
    if (services.job !== job || job.run !== run || pro.answer !== 'calling') return;
    pro.answer = X.online ? 'priced' : 'noAnswer';
    pro.slot = freeSlot(pro.slot);
    job.note = X.online ? `${business(pro.id).short} can come ${slotWhen(pro.slot)} instead.` : '';
    G.render();
  }, CALL_STEP_MS * 2);
});

LAYER.act('sv-not-now', () => {
  const job = services.job;
  if (!job || !job.missedBy || job.stage !== 'prices') return;
  job.held = true;
  services.hire = null;
  services.view = 'start';
  S.view = 'home';
  X._key = null;
});

LAYER.act('sv-cancel-request', () => {
  const job = services.job;
  if (!job || job.stage !== 'asking') return;
  job.stage = 'prices';
  job.pick = null;
  job.wait = null;
  X._key = null;
});

LAYER.act('sv-cancel', () => {
  services.cancelAsk = true;
});

LAYER.act('sv-cancel-keep', () => {
  services.cancelAsk = false;
});

LAYER.act('sv-cancel-yes', () => cancelVisit());

LAYER.act('sv-here', () => {
  const job = services.job;
  if (!job || job.stage !== 'booked' || !isVisitDay(job)) return;
  markArrived(job, 'margaret');
  X._key = null;
});

function markArrived(job, arrivedBy) {
  job.stage = 'arrived';
  job.arrivedBy = arrivedBy;
  job.arrivedAt = C.minutesNow();
  const event = X.cal.events.find((entry) => entry.id === 'gx-sv-visit');
  if (event) event.where = arrivedBy === 'vendor' ? `Says they arrived ${tLab(job.arrivedAt)}` : `Arrived ${tLab(job.arrivedAt)}`;
}

LAYER.act('sv-no-show', () => noShow(services.job));

function noShow(job) {
  if (!job || job.stage !== 'booked') return;
  const pro = pickedPro(job);
  pro.answer = 'didntCome';
  job.pick = null;
  job.tappedBy = null;
  removeVisitEvent();
  const next = gracePick(job);
  const missed = business(pro.id).short;
  job.stage = next ? 'prices' : 'none';
  job.missedBy = pro.id;
  job.note = next ? `${missed} didn’t come. ${business(next.id).name} can come ${slotWhen(next.slot)} for ${next.price.kind === 'total' ? C.money(next.price.a) : priceSaid(next.price)}. Nothing is booked yet.` : `${missed} didn’t come.`;
  job.held = false;
  X._key = null;
}

LAYER.act('sv-find-now', () => {
  const tradeId = urgentTrade();
  if (!tradeId || !X.online || liveJob()) return;
  services.hazardTrade = null;
  startJob(tradeId, hazardProblem(tradeId), true);
});

LAYER.act('sv-after-hazard', () => {
  const tradeId = services.hazardTrade;
  if (!tradeId || hazardActive() || liveJob()) return;
  services.hazardTrade = null;
  startJob(tradeId, hazardProblem(tradeId), true);
});

LAYER.act('sv-fixed', (answer) => {
  const job = services.job;
  if (!job || job.stage !== 'arrived') return;
  if (answer === 'yes') {
    job.stage = 'fixed';
    removeVisitEvent();
  } else {
    job.notFixed = true;
  }
});

LAYER.act('sv-left', () => {
  const job = services.job;
  if (job && job.stage === 'arrived' && X.online) job.left = true;
});

LAYER.act('sv-come-back', () => {
  const job = services.job;
  if (!job || job.stage !== 'arrived' || !job.notFixed || job.comeBack) return;
  job.comeBack = 'calling';
  setTimeout(() => {
    if (services.job !== job || job.comeBack !== 'calling') return;
    job.comeBack = 'yes';
    G.render();
  }, 2400);
});

LAYER.act('sv-new', () => {
  removeVisitEvent();
  services.job = null;
  services.view = 'start';
  X._key = null;
});

LAYER.act('cmp-sv-approve', (id) => {
  const job = services.job;
  if (!job) return;
  if (job.stage === 'asking' && !job.wait.answer && job.pick === id) {
    job.wait.answer = 'yes';
    book(id, 'susan');
  }
});

LAYER.act('cmp-sv-not-now', () => {
  const job = services.job;
  if (job && job.stage === 'asking' && !job.wait.answer) job.wait.answer = 'notNow';
});

LAYER.notice('sv-answer', {
  order: 40,
  owner: 'services',
  when: () => {
    const job = services.job;
    if (!job || !job.pick) return null;
    const pro = pickedPro(job);
    if (job.stage === 'booked' && job.tappedBy === 'susan') return { t: `${business(pro.id).name} is booked`, l: [slotWhen(pro.slot).replace(/^./, (first) => first.toUpperCase()), 'Susan said yes', job.ref ? `Confirmation ${job.ref.replace('#', '')}` : ''].filter(Boolean).join(' · '), i: avatar(pro.id, 56), b: [] };
    if (job.stage === 'asking' && job.wait.answer === 'notNow') return { t: `Susan said not now to ${business(pro.id).short}`, i: C.susan(56), b: C.canCallSusan() ? [['Video call Susan', 'gx-ds-call-susan', 1]] : [] };
    return null;
  },
});

LAYER.provide('needs:services', () => {
  const job = services.job;
  if (!job) return [];
  const pro = pickedPro(job);
  if (job.stage === 'asking' && !job.wait.answer) {
    const clash = clashOf(pro);
    return [{ id: `sv-cosign-${job.wait.id}`, kind: 'cosign', icon: 'wrench', action: ['Approve', `cmp-sv-approve:${pro.id}`], title: `${business(pro.id).name} for ${LAYER.her()}`, detail: `Needs your OK · ${slotTitle(pro.slot)}`, ...(business(pro.id).trusted ? {} : { reason: `You haven’t used ${business(pro.id).short} before` }), amount: priceText(pro.price), lines: `${clash ? `${LAYER.her()} has ${clash.title} at ${tLab(clash.start)}. ` : ''}${job.problem}. They’ll get ${LAYER.herPossessive()} address and phone number. ${payLine(LAYER.her())}`, art: avatar(pro.id, 40), buttons: [['Approve', `gx-cmp-sv-approve:${pro.id}`, 1], ['Not now', 'gx-cmp-sv-not-now']] }];
  }
  return [];
});

LAYER.provide('now:services', () => {
  const job = services.job;
  if (job && job.stage === 'prices' && job.missedBy) {
    const missed = job.pros.find((pro) => pro.id === job.missedBy);
    const next = gracePick(job);
    const contact = next && business(next.id).phone ? { name: business(next.id).name, short: business(next.id).short, phone: business(next.id).phone } : null;
    return [{ icon: 'wrench', title: `${business(missed.id).short} didn’t come`, contact, callHer: true, detail: `Was due at ${tLab(missed.slot.start)} · ${job.held ? `${C.herName()} hasn’t chosen another ${tradeOf(job.trade).one} yet` : `${C.herName()} is choosing another ${tradeOf(job.trade).one}`}` }];
  }
  if (job && job.stage === 'prices') {
    const trade = tradeOf(job.trade);
    return [{ icon: 'wrench', title: `${C.herName()} is choosing ${/^[aeiou]/.test(trade.one) ? 'an' : 'a'} ${trade.one}`, detail: `${priced(job).length} ${priced(job).length === 1 ? trade.one : trade.many} can come · ${job.problem}` }];
  }
  const pro = pickedPro(job);
  if (!pro) return [];
  if (job.stage === 'arrived' && job.left) return [{ icon: 'wrench', title: `${business(pro.id).short} left${job.notFixed ? ' · not fixed yet' : ''}`, detail: job.problem }];
  if (job.stage === 'arrived') {
    const { name, short, worker } = business(pro.id);
    return [{ icon: 'wrench', title: job.arrivedBy === 'vendor' ? `${short} says ${worker ? `${worker.name} is` : 'they’re'} there · ${tLab(job.arrivedAt)}` : `${C.herName()} says ${short} arrived · ${tLab(job.arrivedAt)}`, detail: job.notFixed ? `${C.herName()} says it isn’t fixed yet` : job.problem, worker: worker ? { ...worker, business: name, short } : null }];
  }
  if (job.stage === 'booked' && isVisitDay(job)) return [{ icon: 'wrench', title: business(pro.id).name, detail: `Today ${tLab(pro.slot.start)} · ${job.problem}` }];
  return [];
});

LAYER.provide('services', {
  isSetUp: () => C.setup.services,
  job: () => (services.job ? { stage: services.job.stage, pick: services.job.pick, tappedBy: services.job.tappedBy, note: services.job.note, ref: services.job.ref || null, opensAt: isOpen() ? null : opensAt(), when: pickedPro(services.job) ? slotTitle(pickedPro(services.job).slot) : null } : null),
  status: () => servicesGlance().status,
  onHazard: (fixingTrade) => {
    services.hazardTrade = fixingTrade || null;
    services.hire = null;
    services.offer = null;
  },
});

const STYLE = `
#apg .gx-sv-trades{grid-template-columns:repeat(3,1fr)}
.gx-sv-trade{border:0;cursor:pointer;min-height:150px;justify-content:center}
.gx-sv-trade-ic{width:76px;height:76px;border-radius:24px;background:var(--gx-background);display:flex;align-items:center;justify-content:center;color:var(--gx-primary)}
.gx-sv-dim{opacity:.6}
#apg .gx-sv-list>.a-row.gx-sv-chosen{background:#fff;box-shadow:0 0 0 3px var(--gx-lavender),0 4px 14px rgba(59,47,99,.12)}
.gx-sv-quiet{background:transparent;box-shadow:none;margin:0 auto;justify-content:center}
.gx-sv-list{display:flex;flex-direction:column;gap:12px}
#apg .gx-sv-list>.a-row{margin-top:0}
#apg button.gx-sv-report{width:100%;border:0;text-align:left;font:inherit;color:inherit;cursor:pointer}
.gx-sv-wide{width:var(--gx-action-w);max-width:100%;height:72px;justify-content:center;margin:0 auto;font-size:22px}
#apg .gx-sv-result{max-width:820px;font-size:34px;line-height:42px;text-wrap:balance}
.gx-sv-after{margin-top:4px}
`;
document.head.appendChild(Object.assign(document.createElement('style'), { id: 'gx-services-style', textContent: STYLE }));

const TRADE_WORDS = [
  [/plumb|leak|sink|toilet|drain|faucet|pipe/i, 'Plumber'],
  [/\b(outlet|flicker|light switch|lights? (went|are|is) out|no power|electrician)/i, 'Electrician'],
  [/handyman|shel(f|ves)|sticking door|door (sticks|is stuck)|hang (a|two|some|the|my)/i, 'Handyman'],
  [/errand|dry cleaning|carry|helper/i, 'Errands and help'],
  [/\bclean(er|ers|ing)?\b|\bmaids?\b/i, 'Cleaner'],
  [/\byard\b|lawn|leaves|gutter|garden/i, 'Yard work'],
];
const tradeIn = (text) => (TRADE_WORDS.find(([pattern]) => pattern.test(text)) || [])[1] || null;

LAYER.rule('services', 'Services: Grace calls businesses for prices; she discloses she is an AI. When she asks for help at home, send "service": {"trade": "Plumber"|"Electrician"|"Handyman"|"Cleaner"|"Yard work"|"Errands and help", "problem": "Kitchen sink is leaking"}; that only opens the problem with its Get prices button, and you say “Tap Get prices, and I’ll call 3 plumbers for prices. Nothing is booked until you choose one.” Businesses are open 8 am to 6 pm; outside those hours the button reads Call them at 8 am, and you say the plumbers are closed now and you’ll call them at 8 am. Her tap on Get prices starts the calls. If a visit is already booked or waiting for Susan, say so first (who, when, for what) and never start a second search; to cancel, point at Cancel visit. While a gas smell is open, never start Services. While water won’t stop or there is smoke or sparks, Services shows one row, Find a plumber now (Find an electrician now for smoke); point at it and say “Tap Find a plumber now.” Margaret hires by tapping a row and then Hire herself; you never hire. If Susan must OK it, the box says Ask Susan to OK it. Never say a visit is booked until Services shows it.');
LAYER.rule('*', 'Help at home (plumber, electrician, handyman, cleaner, yard work, errands) is the Services app. When she asks for one, send "service" with the trade and her problem in her words. Paying a bill (electric, gas, water or any other) is never Services.');

LAYER.apply('service', (value) => {
  if (!C.setup.services || !value || hazardActive()) return [];
  const trade = TRADES.find((entry) => entry.id === value.trade) || tradeOf(tradeIn(String(value.problem || '')) || 'Plumber');
  if (liveJob()) return [];
  S.view = 'services';
  if (namesOnlyTrade(value.problem, trade)) {
    askProblem(trade);
    return [`Opened ${trade.id}: ${askWhat(trade)} Rows: ${trade.problems.join('; ')}. Say “${fixes(trade) ? 'Tap what’s wrong, or tell me.' : 'Tap what you need, or tell me.'}” and offer no chips.`];
  }
  openProblem(trade.id, String(value.problem).replace(/^./, (first) => first.toUpperCase()));
  pointAtGetPrices();
  return [];
});

function namesOnlyTrade(problem, trade) {
  const asked = String(problem || '').trim().toLowerCase().replace(/^(a|an|some)\s+/, '').replace(/\s+(please|now|today)$/, '');
  return !asked || [trade.id, trade.many, trade.id.replace(/s$/, '') + 's'].map((word) => word.toLowerCase()).includes(asked) || /^(plumber|electrician|handyman|cleaner|helper)s?$/.test(asked);
}

function askProblem(trade) {
  services.trade = trade.id;
  services.problem = null;
  services.view = 'problem';
  services.askedElse = false;
  services.hire = null;
  X._key = null;
  return problemsAsk(trade);
}

function offerChips(reply, chips) {
  queueMicrotask(() => {
    if (!S.g || S.g.text !== reply) return;
    S.g.chips = chips;
    G.render();
  });
  return reply;
}

function showChaseBill(lead) {
  const documents = LAYER.need('documents');
  const bill = LAYER.need('chaseBill').bill;
  if (S.paid) return `${lead}${LAYER.need('chaseBill').scheduled()}`;
  if (!documents || !documents.open('Chase statement.pdf')) return `${lead}Your Chase bill is ${bill.amount}, ${bill.dueWords()}.`;
  S.expanded = false;
  X.guide = { target: 'paybill', kind: 'instruction', title: 'Tap Help me pay this bill' };
  return `${lead}Here’s your Chase bill: ${bill.amount}, ${bill.dueWords()}. Tap Help me pay this bill when you’re ready.`;
}

function showJobView() {
  S.view = 'services';
  services.view = 'job';
  services.hire = null;
  X._key = null;
}

LAYER.takeover('[data-ax^="ev:gx-sv-visit"]', () => {
  LAYER.open('services');
  showJobView();
  G.render();
});

function answerAboutJob(lower, trade) {
  const cancel = /\b(cancel|call off|don’t need|don't need)\b/.test(lower);
  const status = /\b(coming|come|when|booked|is the|did .* (come|book))\b/.test(lower);
  if (!cancel && !status) return null;
  const job = services.job && !['fixed', 'cancelled'].includes(services.job.stage) ? services.job : null;
  const live = liveJob();
  if (!job) {
    if (cancel) return `No ${trade.id.toLowerCase()} is booked, so there’s nothing to cancel.`;
    services.offer = { trade: trade.id, problem: null };
    return offerChips(`No ${trade.id.toLowerCase()} is booked. Shall I find one?`, ['Yes, find one', 'Not now']);
  }
  showJobView();
  if (!live) return cancel ? `Nothing is booked yet, so there’s nothing to cancel. ${servicesGlance().status}.` : `Not yet. ${servicesGlance().status}.`;
  const name = business(live.pick).name;
  if (cancel && live.stage === 'booked') {
    X.guide = { target: 'sv-cancel', kind: 'instruction', title: 'Tap Cancel visit' };
    return `Tap Cancel visit if you want to cancel ${name}.`;
  }
  if (cancel && live.stage === 'asking') {
    X.guide = { target: 'cosign-cancel', kind: 'instruction', title: 'Tap Stop asking Susan' };
    return `Tap Stop asking Susan if you don’t want ${name}.`;
  }
  return live.stage === 'booked' && /^\s*(is|are|did|has)\b/.test(lower) ? `Yes. ${visitWords(live)}` : visitWords(live);
}

function hireAnswer(lower) {
  if (!/\b(hire|book)\b/.test(lower) || /\b(ride|car|appointment|visit)\b/.test(lower)) return null;
  if (S.view === 'services' && services.view === 'confirm' && !liveJob()) return `I can’t hire for you. ${getPricesWords(tradeOf(services.trade))}`;
  const job = services.job;
  if (!job || !['calling', 'prices'].includes(job.stage)) return null;
  const choices = priced(job);
  const named = choices.find((pro) => new RegExp(`\\b${business(pro.id).short.split(/[’']/)[0].toLowerCase()}`).test(lower));
  if (!named && !/\bhire\b|\b(cheap\w*|one|them|him|her)\b/.test(lower)) return null;
  showJobView();
  if (!choices.length) return 'I can’t hire for you. Once the prices are in, tap the one you want.';
  const pro = named || (/\bcheap/.test(lower) ? choices.slice().sort((a, b) => ceiling(a.price) - ceiling(b.price))[0] : pickedPro(job) || choices[0]);
  X.guide = { target: `sv-pro-${pro.id}`, kind: 'instruction', title: `Tap ${business(pro.id).name}` };
  return `I can’t hire for you. Tap ${business(pro.id).name}, then ${whyAskSusan(pro) ? 'Ask Susan to OK it' : 'Hire'}.`;
}

const WATER = /\b(leak\w*|water|flood\w*|burst|pipe)\b/;

function notSetUpAnswer(lower) {
  S.view = 'services';
  const water = WATER.test(lower) ? ' If water won’t stop, tap Report a problem at home.' : '';
  if (LAYER.setupAsked('services')) {
    X.guide = { target: 'sv-report', kind: 'point', title: 'Tap Report a problem at home' };
    return `${LAYER.notSetUpSaid('services')}${water}`;
  }
  X.guide = { target: water ? 'sv-report' : 'ask-setup', kind: 'point', title: water ? 'Tap Report a problem at home' : 'Tap Ask Susan to set this up' };
  return offerChips(`${LAYER.notSetUpSaid('services')}${water}`, ['Ask Susan to set this up']);
}

LAYER.canned((lower, text) => {
  if (!C.setup.services && S.view === 'services' && /^\s*ask susan to set (this|it) up\b/.test(lower)) {
    if (!LAYER.setupAsked('services')) LAYER.run('ask-setup', 'services:wrench');
    return LAYER.setupAsked('services') ? 'Susan’s phone already has your message about Services.' : 'Sending it to Susan now. Her phone will get your message.';
  }
  const offer = services.offer;
  services.offer = null;
  if (offer && /^\s*(yes|yeah|ok|okay|sure|please)\b/.test(lower)) {
    S.view = 'services';
    if (!offer.problem) {
      return askProblem(tradeOf(offer.trade));
    }
    openProblem(offer.trade, offer.problem);
    pointAtGetPrices();
    return getPricesWords(tradeOf(offer.trade));
  }
  if (offer && /^\s*(no|not now)\b/.test(lower)) return 'All right. I won’t call anyone.';
  if (S.view === 'services' && services.view === 'confirm' && !liveJob() && /^\s*(yes|yeah|yep|ok|okay|sure|please|go ahead)\b/.test(lower)) {
    pointAtGetPrices();
    return `Tap ${getPricesLabel()}.`;
  }
  if (/^\s*help me pay the chase bill\b/.test(lower)) {
    queueMicrotask(() => LAYER.run('pay-bill', 'Home'));
    return 'Opening Chase for you.';
  }
  if (/\b(bills?|pay|paying|payment|owe)\b/.test(lower)) {
    if (/\belectric/.test(lower)) return showChaseBill('I don’t have an electric bill yet. ');
    if (/\bchase\b|^\s*(yes,? )?pay (it|my bills?)\b|\bpay my bills?\b/.test(lower)) return showChaseBill('');
    return null;
  }
  const hiring = hireAnswer(lower);
  if (hiring) return hiring;
  const tradeId = tradeIn(lower);
  if (!tradeId || /\b(remind|ride|calendar|email)\b/.test(lower)) return null;
  if (!C.setup.services) return notSetUpAnswer(lower);
  const trade = tradeOf(tradeId);
  const about = answerAboutJob(lower, trade);
  if (about) return about;
  if (hazardActive() && !urgentTrade()) return 'Stay outside. Call Susan from your phone when you’re safe.';
  if (hazardActive() && liveJob() && !urgentJobGoing(services.job)) {
    showJobView();
    return clearFirstWords(services.job, tradeOf(urgentTrade()));
  }
  if (hazardActive() && trade.id === urgentTrade()) {
    S.view = 'services';
    if (urgentJobGoing(services.job)) return 'I’m already finding the soonest one. It’s in Services.';
    X.guide = { target: 'sv-find-now', kind: 'instruction', title: `Tap ${findNowLabel(trade)}` };
    return `Tap ${findNowLabel(trade)}.`;
  }
  if (hazardActive()) return `Let’s fix the problem at home first. Tap ${findNowLabel(tradeOf(urgentTrade()))} in Services.`;
  const live = liveJob();
  if (live) {
    showJobView();
    return `${visitWords(live)} Once that’s done, I can find help with this too.`;
  }
  const problem = trade.problems.find((entry) => lower.includes(entry.split(' ').slice(-2).join(' ').toLowerCase())) || String(text).trim().replace(/^(should i|can you|could you|please)\s+/i, '').replace(/^(i need|i want|find me|find|get me|call)\s+(a|an|some)?\s*/i, '').replace(/[.!?]+$/, '');
  S.view = 'services';
  if (namesOnlyTrade(problem, trade)) return askProblem(trade);
  openProblem(trade.id, problem.replace(/^./, (first) => first.toUpperCase()));
  pointAtGetPrices();
  return getPricesWords(trade);
});

const pastQuarter = (minutesAgo) => Math.max(0, Math.floor((C.minutesNow() - minutesAgo) / 15) * 15);

function stageJob(stage, pickId, slotStart) {
  C.setup.services = true;
  startJob('Plumber', 'Kitchen sink is leaking', false);
  const job = services.job;
  job.run = {};
  const quotes = QUOTES.Plumber();
  job.pros.forEach((pro) => { pro.answer = quotes.find((quote) => quote.id === pro.id).answer; });
  job.stage = 'prices';
  if (!pickId) return job;
  job.pick = pickId;
  if (slotStart !== undefined) pickedPro(job).slot = { day: 0, start: slotStart };
  if (stage === 'asking') {
    job.stage = 'asking';
    job.wait = C.startCosign();
    return job;
  }
  job.stage = 'booked';
  job.tappedBy = 'margaret';
  job.saidAt = C.minutesNow();
  job.ref = refOf(pickId);
  placeVisitEvent(job);
  return job;
}

function showJob() {
  S.view = 'services';
  services.view = 'job';
  X._key = null;
}

LAYER.states('Services', () => [
  { label: 'Plumber is here', run: () => {
    markArrived(stageJob('booked', 'lake', pastQuarter(15)), 'vendor');
    showJob();
  } },
  { label: 'Plumber didn’t come', run: () => {
    noShow(stageJob('booked', 'lake', pastQuarter(60)));
    showJob();
  } },
  { label: 'Susan says not now', run: () => {
    const job = services.job && services.job.stage === 'asking' && !services.job.wait.answer ? services.job : stageJob('asking', 'oak');
    job.wait.answer = 'notNow';
    showJob();
  } },
]);

LAYER.scenario('A service isn’t set up', () => {
  C.setup.services = false;
  C.setup.delivery.groceries = false;
  C.setup.delivery.pharmacy = false;
  services.job = null;
  services.view = 'start';
  LAYER.showPage('services');
});
