const { S, X, D0, esc, axi, tLab, dLong, dRel, addD, sameD } = G;

Object.assign(G.AXP, {
  wifiOff: '<path d="M12 20h.01"/><path d="M8.5 16.43a5 5 0 0 1 7 0"/><path d="M5 12.86a10 10 0 0 1 5.17-2.69"/><path d="M19 12.86a10 10 0 0 0-2-1.52"/><path d="M2 8.82a15 15 0 0 1 4.18-2.64"/><path d="M22 8.82a15 15 0 0 0-11.29-3.76"/><path d="m2 2 20 20"/>',
});

const remindersStyle = document.createElement('style');
remindersStyle.textContent = `
#awin .a-when.gx-rem-when{width:132px;white-space:nowrap}
#home .lc .lpanel > div.gx-rem-cardtime{width:6.6em!important;min-width:0;flex:none;text-align:center;white-space:nowrap}
#awin .gx-rem-form .fv{min-height:64px}
#awin .gx-rem-form .fv .a-btn{height:64px;min-width:64px;padding:0 22px;font-size:20px}
#awin .gx-rem-form .frow input.axin{height:64px;font-size:24px}
#awin .gx-rem-form .gx-rem-what{display:flex;align-items:center;gap:14px}
#awin .gx-rem-form .gx-rem-what input{flex:1;min-width:0}
#awin .gx-rem-form .a-seg .spdo{min-height:64px}
#awin .gx-rem-form .gx-rem-tell{display:flex;align-items:center;gap:16px;min-height:64px;padding:0 26px;cursor:pointer}
#awin .gx-rem-form .gx-rem-note{margin:10px 0 0;font:600 20px/26px Figtree,Arial,sans-serif;color:var(--gx-destructive)}
#awin .gx-rem-form .gx-rem-timebtns{display:flex;gap:16px;margin-left:auto}
#awin .gx-rem-form .gx-rem-timebtns .a-btn{margin:0}
#awin .gx-rem-main{width:var(--gx-action-w);max-width:100%;align-self:center;height:72px;justify-content:center;margin:0;font-size:22px}
#awin .gx-rem-acts{display:flex;flex-direction:column;gap:16px;margin-top:22px}
#awin .gx-rem-status{display:flex;align-items:center;gap:16px;min-height:72px;padding:0 24px;border-radius:22px;background:var(--gx-ok-soft);font:600 24px/30px Figtree,Arial,sans-serif;color:var(--gx-foreground)}
#awin .gx-rem-status .a-btn{margin:0 0 0 auto}
#awin .gx-rem-more{display:flex;align-items:center;gap:16px}
#awin .gx-rem-more .a-btn{margin:0}
#awin .gx-rem-more .a-btn.gx-rem-red{background:transparent!important;color:var(--gx-destructive)!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
#awin .a-row .gx-rem-did{height:64px;min-width:64px;margin:0 0 0 auto;padding:0 22px;border-radius:32px;flex:none}
`;
document.head.append(remindersStyle);

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const REPEATS = [['Daily', 'Every day'], ['OnDays', 'Some days'], ['Once', 'Once']];
const FIRST_PICK_TIME = 360;
const LAST_PICK_TIME = 1320;
const MAX_TIMES = 6;
const MISSED_AFTER = 60;
const SNOOZE = 15;
const LISTEN_FOR = 20000;
const CAREGIVER = 'Susan';

const R = {
  chime: true,
  aloud: true,
  unanswered: {},
  plans: [
    { id: 'plants', title: 'Water the plants', times: [480], repeat: { kind: 'Daily' }, tellCaregiver: false },
    { id: 'water', title: 'Glass of water', times: [600, 900], repeat: { kind: 'Daily' }, tellCaregiver: false },
    { id: 'walk', title: 'Evening walk', times: [1050], repeat: { kind: 'Daily' }, tellCaregiver: false },
    { id: 'trash', title: 'Take out the trash', times: [420], repeat: { kind: 'OnDays', days: [1] }, tellCaregiver: false },
  ],
  kept: [{ id: 'card', title: 'Pay the Chase card', site: 'chase', plan: null }],
  offer: null,
  outcomes: {},
  snoozes: {},
  laters: {},
  asked: {},
  askedAt: {},
  setAside: {},
  draft: null,
  draftAsks: null,
  detail: null,
  form: null,
  pick: null,
  deleting: null,
  undo: null,
  family: null,
  showing: null,
  formStart: null,
  formNote: null,
  discarding: false,
  offlineSince: null,
  nextId: 1,
};

const realMinutes = () => {
  const date = new Date();
  return date.getHours() * 60 + date.getMinutes();
};
const now = realMinutes;
const quarterBefore = (minutes) => minutes - (minutes % 15);
const herName = () => LAYER.her();
const listWords = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);
const planOf = (id) => R.plans.find((plan) => plan.id === id) || null;
const occurrenceId = (plan, at) => `${plan.id}@${at}`;
const targetOf = (occurrence) => `rem-${occurrence.plan.id}-${occurrence.at}`;
const relativeDay = (day) => {
  const words = dRel(day);
  return words === 'Today' || words === 'Tomorrow' ? words.toLowerCase() : words;
};
const dayShort = (day) => (sameD(day, D0) ? 'Today' : dLong(day).slice(0, 3));
const withCapital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

function occursOn(plan, day) {
  if (plan.since && day < plan.since && !sameD(day, new Date(plan.since))) return false;
  if (plan.repeat.kind === 'Daily') return true;
  if (plan.repeat.kind === 'OnDays') return plan.repeat.days.includes(day.getDay());
  return sameD(new Date(plan.repeat.day), day);
}

function stateOf(occurrence, time = now()) {
  const outcome = R.outcomes[occurrence.id];
  if (outcome && outcome.at <= time) return outcome.state;
  if (R.unanswered[occurrence.id]) return 'Missed';
  if (time >= occurrence.due + MISSED_AFTER) return 'Missed';
  if (R.snoozes[occurrence.id] && time < R.snoozes[occurrence.id]) return 'Snoozed';
  if (time >= occurrence.due) return 'Reminded';
  return 'Pending';
}

function occurrencesOn(day, plans = R.plans) {
  const list = [];
  for (const plan of plans) {
    if (!occursOn(plan, day)) continue;
    for (const at of plan.times) {
      if (sameD(day, D0) && (plan.notToday || []).includes(at)) continue;
      const id = occurrenceId(plan, at);
      const moved = sameD(day, D0) && plan.movedToday && plan.movedToday[at] !== undefined ? plan.movedToday[at] : at;
      list.push({ id, plan, at: moved, day, due: moved });
    }
  }
  return list.sort((a, b) => a.at - b.at);
}

function today(plans) {
  return occurrencesOn(D0, plans).map((occurrence) => ({ ...occurrence, state: stateOf(occurrence) }));
}

const isOpen = (occurrence) => ['Reminded', 'Snoozed', 'Missed'].includes(occurrence.state);

function tabletWord(occurrence) {
  const outcome = R.outcomes[occurrence.id];
  switch (occurrence.state) {
    case 'Done': return outcome.by === CAREGIVER ? `Done at ${tLab(outcome.at)} · ${CAREGIVER} marked it` : `Done at ${tLab(outcome.at)}`;
    case 'Skipped': return outcome && outcome.by === CAREGIVER ? `Skipped today · ${CAREGIVER}` : 'Skipped today';
    case 'Missed': return 'Not done yet';
    case 'Snoozed': return `Asks again at ${tLab(R.snoozes[occurrence.id])}`;
    case 'Reminded': return 'Due now';
    default: return tLab(occurrence.at);
  }
}

function knownSince(tabletOnline) {
  if (tabletOnline) R.offlineSince = null;
  else if (R.offlineSince === null) R.offlineSince = now();
  return R.offlineSince;
}

function familyReceipt(occurrence) {
  const family = R.family;
  if (!family || family.planId !== occurrence.plan.id || occurrence.plan.addedBy !== CAREGIVER) return null;
  if (family.state === 'Told') return family.shownAt !== undefined ? `Asking ${herName()} to keep it` : `Grace will tell ${herName()}`;
  if (family.state === 'Kept') return `${herName()} kept it · ${tLab(family.at)}`;
  return family.state === 'TakenOff' ? null : `${herName()} saw it · ${tLab(family.at)}`;
}

function companionWord(occurrence, tabletOnline) {
  const offlineSince = knownSince(tabletOnline);
  const state = offlineSince === null ? occurrence.state : stateOf(occurrence, offlineSince);
  if (offlineSince !== null && occurrence.due >= offlineSince && state === 'Pending' && occurrence.due <= now()) return 'Not known · tablet offline';
  if (offlineSince !== null && ['Reminded', 'Snoozed'].includes(state)) return 'Not known · tablet offline';
  const outcome = R.outcomes[occurrence.id];
  switch (state) {
    case 'Done': return outcome.by === CAREGIVER ? `Done at ${tLab(outcome.at)} · you marked it` : `Done at ${tLab(outcome.at)}`;
    case 'Skipped': return outcome && outcome.by === CAREGIVER ? 'Skipped today · you marked it' : 'Skipped today';
    case 'Missed': return 'Not done yet';
    case 'Snoozed': return `Asks again at ${tLab(R.snoozes[occurrence.id])}`;
    case 'Reminded': return askingNow(occurrence) ? `On ${herName()}’s screen now` : 'Not done yet';
    default: return tLab(occurrence.at);
  }
}

function repeatWords(plan) {
  const repeat = plan.repeat;
  if (repeat.kind === 'Daily') return 'Every day';
  if (repeat.kind === 'Once') return dRel(new Date(repeat.day));
  const days = [...repeat.days].sort((a, b) => WEEK_ORDER.indexOf(a) - WEEK_ORDER.indexOf(b));
  if (days.length === 7) return 'Every day';
  if (days.length === 5 && [1, 2, 3, 4, 5].every((day) => days.includes(day))) return 'Weekdays';
  if (days.length === 2 && days.includes(0) && days.includes(6)) return 'Weekends';
  return listWords(days.map((day) => `${WEEKDAYS[day]}s`));
}

function repeatSentence(plan) {
  const words = repeatWords(plan);
  if (words === 'Every day') return 'every day';
  if (words === 'Weekdays' || words === 'Weekends') return `on ${words.toLowerCase()}`;
  return `every ${listWords([...plan.repeat.days].sort((a, b) => WEEK_ORDER.indexOf(a) - WEEK_ORDER.indexOf(b)).map((day) => WEEKDAYS[day]))}`;
}

const scheduleWords = (plan) => `${repeatWords(plan)} at ${listWords(plan.times.map(tLab))}`;

function tile(size) {
  return `<span aria-hidden="true" style="display:flex;flex:none;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:${Math.round(size * 0.28)}px;background:var(--gx-lavender-soft);color:var(--gx-primary)">${axi('bell', Math.round(size * 0.5), 2)}</span>`;
}

function snapshot() {
  return JSON.stringify({ plans: R.plans, kept: R.kept, outcomes: R.outcomes, snoozes: R.snoozes, laters: R.laters, family: R.family });
}

function remember(label) {
  R.undo = { label, state: snapshot() };
}

function tellWithUndo(title, line) {
  LAYER.tell({ t: title, l: line, b: [['Undo', 'gx-rem-undo', 1]] }, 10000);
}

function closeNotice() {
  X.ntc = null;
  X._nk = '';
}

function markDone(occurrence, by) {
  remember('done');
  R.outcomes[occurrence.id] = { state: 'Done', at: now(), by };
  delete R.snoozes[occurrence.id];
  R.kept = R.kept.filter((thing) => thing.plan !== occurrence.plan.id);
  tellWithUndo(`${occurrence.plan.title} · Done at ${tLab(now())}`, '');
  G.axTell(`Margaret said she did “${occurrence.plan.title}” (${tLab(occurrence.at)}).`, `${occurrence.plan.title}: done at ${tLab(now())}.`);
}

function laterUntil(occurrence) {
  const until = now() + SNOOZE;
  return (R.laters[occurrence.id] || 0) < 2 && until < occurrence.due + MISSED_AFTER ? until : null;
}

function findOccurrence(id) {
  return today().find((occurrence) => occurrence.id === id) || null;
}

function dueOccurrence() {
  const snoozeOver = (occurrence) => R.snoozes[occurrence.id] !== undefined && now() >= R.snoozes[occurrence.id];
  return today().find((occurrence) => occurrence.state === 'Reminded' && (R.asked[occurrence.id] || snoozeOver(occurrence)) && !R.setAside[occurrence.id]) || null;
}

function answerable(plan) {
  return today().find((occurrence) => occurrence.plan === plan && isOpen(occurrence)) || null;
}

function spokenLine(occurrence) {
  if (R.laters[occurrence.id]) return `Reminder: ${occurrence.plan.title}.`;
  return `Margaret, it’s time for: ${occurrence.plan.title}.`;
}

const reviewShowing = () => !!document.querySelector('#apg [data-final]') || (S.view === 'browser' && LAYER.isProtected());
const dueWords = (plan) => `${plan.title} is due`;

function sheetOccurrence() {
  const occurrence = dueOccurrence();
  return occurrence && !heldOccurrence() ? occurrence : null;
}

function pointAtDone(occurrence) {
  const showing = sheetOccurrence();
  if (!(showing && showing.id === occurrence.id) && !formDirty()) {
    R.detail = occurrence.plan.id;
    R.form = null;
    if (S.view !== 'reminders') LAYER.open('reminders');
  }
  X._key = null;
  X.guide = { target: 'rem-done', kind: 'point' };
}

function inCall() {
  const calling = LAYER.need('calling');
  return !!(calling && calling.state().call);
}

function heldOccurrence() {
  const occurrence = dueOccurrence();
  return occurrence && (inCall() || (R.showing !== occurrence.id && (reviewShowing() || carSoon()))) ? occurrence : null;
}

const carSoon = () => { const rides = LAYER.need('rides'); return !!rides && rides.carSoon(); };

const DID_IT = new Set(['i did it', 'yes i did it', 'i did', 'i already did it', 'i did that', 'did it', 'done', 'it\'s done', 'all done', 'i\'m done']);
const NOT_TODAY = new Set(['not today', 'skip it', 'skip it today', 'skip today']);
const plainWords = (text) => String(text).toLowerCase().replace(/’/g, '\'').replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
const askingKey = (occurrence) => `${occurrence.id}/${R.laters[occurrence.id] || 0}`;

function spokenAnswer(text) {
  const occurrence = sheetOccurrence();
  if (!occurrence) return null;
  if (NOT_TODAY.has(plainWords(text))) return 'To skip it today, tap Not today.';
  if (!DID_IT.has(plainWords(text))) return null;
  if (Date.now() - (R.askedAt[askingKey(occurrence)] || 0) > LISTEN_FOR) {
    pointAtDone(occurrence);
    return 'Tap I did it, and I’ll note it.';
  }
  markDone(occurrence, 'Margaret');
  return `I wrote down “${occurrence.plan.title}” as done.`;
}

function askingNow(occurrence) {
  const showing = sheetOccurrence();
  return !!showing && showing.id === occurrence.id;
}

const KEEP_STORY = `data-story='spec/app/intents.md, "Story: Come back to something I asked for"'`;
const keptBy = (planId) => R.kept.find((thing) => thing.plan === planId) || null;

function keptRows() {
  if (!R.kept.length) return '';
  return `<h3 class="a-h" style="margin:30px 0 14px">Things for later</h3>${R.kept.map((thing) => {
    const plan = planOf(thing.plan);
    return `<div class="a-row" role="group" aria-label="${esc(thing.title)}" data-t="rem-kept-${esc(thing.id)}"><div style="min-width:0;flex:1"><div class="a-ttl">${esc(thing.title)}</div><div class="a-sub">${esc(`${thing.site}.com · ${plan ? withCapital(whenWords(plan)) : 'No reminder'}`)}</div></div><button class="a-btn prom" ${KEEP_STORY} data-quint="openThing" data-ax="gx-rem-openthing:${esc(thing.id)}">Open</button><button class="a-btn" ${KEEP_STORY} data-quint="removeThing" data-ax="gx-rem-removething:${esc(thing.id)}">Remove</button></div>`;
  }).join('')}`;
}

function dueSheet() {
  const occurrence = dueOccurrence();
  if (!occurrence || heldOccurrence()) return '';
  const plan = occurrence.plan;
  const until = laterUntil(occurrence);
  R.askedAt[askingKey(occurrence)] ??= Date.now();
  const voice = X.online
    ? `<div style="display:flex;align-items:flex-start;gap:12px;padding:14px 20px;border-radius:22px;background:var(--gx-bubble);font:500 22px/30px Figtree,Arial,sans-serif;color:var(--gx-grace-ink)"><span style="display:flex;flex:none;margin-top:2px;color:var(--gx-primary)">${axi('sparkle', 24, 2)}</span><span>${esc(spokenLine(occurrence))}</span></div>`
    : `<div style="display:flex;align-items:flex-start;gap:12px;padding:14px 20px;border-radius:22px;background:var(--gx-bubble-system);font:500 22px/30px Figtree,Arial,sans-serif;color:var(--gx-foreground)"><span style="display:flex;flex:none;margin-top:2px;color:var(--gx-muted-foreground)">${axi('wifiOff', 24, 2.2)}</span><span>${esc(spokenLine(occurrence))}</span></div>`;
  const second = until
    ? `<button class="a-btn" data-story='spec/app/calendar.md, "Story: See a reminder and choose what to do"' data-quint="snooze" data-ax="gx-rem-later:${esc(occurrence.id)}" data-t="rem-later">${axi('clock', 22, 2.2)}Remind me in ${SNOOZE} minutes</button>`
    : `<button class="a-btn" data-ax="gx-rem-setaside:${esc(occurrence.id)}">Not now</button>`;
  return `${voice}<div style="display:flex;align-items:center;gap:22px;margin-top:22px">${tile(120)}<div style="min-width:0"><h3 class="a-h" style="font-size:30px;line-height:38px">${esc(plan.title)}</h3><div class="a-s" style="margin-top:4px">${esc(now() - occurrence.at >= SNOOZE ? `Due at ${tLab(occurrence.at)}` : tLab(occurrence.at))}</div></div></div><div class="a-btns"><button class="a-btn prom" data-story='spec/app/calendar.md, "Story: Be reminded at the time and say I did it"' data-quint="markDone" data-ax="gx-rem-done:${esc(occurrence.id)}" data-t="rem-done">${axi('check', 22, 2.4)}I did it</button>${keptBy(plan.id) ? `<button class="a-btn" ${KEEP_STORY} data-quint="openThing" data-ax="gx-rem-openthing:${esc(keptBy(plan.id).id)}">Open ${esc(keptBy(plan.id).site)}.com</button>` : ''}${second}<button class="a-btn" data-story='spec/app/calendar.md, "Story: Be reminded at the time and say I did it"' data-quint="skipReminder" data-ax="gx-rem-skipone:${esc(occurrence.id)}">Not today</button></div>`;
}

const CARD_ROWS = 3;

function cardRow(occurrence) {
  const late = occurrence.state === 'Missed';
  return `<div class="lpanel" style="display:flex;align-items:center;gap:18px;padding:16px 20px"><div class="gx-rem-cardtime"><span style="display:block;font-size:22px;line-height:28px;font-weight:700;color:${late ? 'var(--gx-destructive)' : 'var(--gx-foreground)'}">${esc(tLab(occurrence.at))}</span></div><div aria-hidden="true" style="width:2px;align-self:stretch;border-radius:1px;background:${late ? 'var(--gx-destructive)' : 'var(--gx-lavender)'}"></div><div style="min-width:0"><b style="display:block;font-size:24px;line-height:30px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(occurrence.plan.title)}</b><span style="display:block;font-size:20px;line-height:26px;color:var(--gx-muted-foreground);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(occurrence.state === 'Pending' ? 'Later today' : tabletWord(occurrence))}</span></div></div>`;
}

function nextAfterToday() {
  for (let offset = 1; offset <= 7; offset += 1) {
    const day = addD(D0, offset);
    const first = occurrencesOn(day)[0];
    if (first) return { ...first, day };
  }
  return null;
}

function glance() {
  if (!R.plans.length) return { status: 'No reminders yet', body: LAYER.ui.ghost() + LAYER.ui.graceLine('Ask Grace to set a reminder.') };
  const list = today();
  const later = nextAfterToday();
  const laterLine = later ? LAYER.ui.quietLine(`Next: ${later.plan.title}, ${relativeDay(later.day)} at ${tLab(later.at)}`, 'cal') : '';
  if (!list.length) return { status: 'Nothing today', body: LAYER.ui.ghost() + laterLine };
  const focus = ['Reminded', 'Missed', 'Snoozed', 'Pending'].map((state) => list.find((occurrence) => occurrence.state === state)).find(Boolean);
  if (!focus) {
    const doneCount = list.filter((occurrence) => occurrence.state === 'Done').length;
    const check = `<div class="lpanel" style="display:flex;align-items:center;gap:18px;padding:22px 24px"><span aria-hidden="true" style="display:flex;align-items:center;justify-content:center;width:72px;height:72px;flex:none;border-radius:50%;background:var(--gx-ok-soft);color:var(--gx-ok)">${axi('check', 40, 3)}</span><b style="font-size:26px;line-height:32px">${doneCount} of ${list.length} done</b></div>`;
    return { status: 'All done', body: check + laterLine };
  }
  const open = list.filter(isOpen);
  const status = focus.state === 'Pending' ? `Next at ${tLab(focus.at)}` : open.some((occurrence) => occurrence.state === 'Missed') ? `${open.length} not done yet` : tabletWord(focus);
  const ahead = list.filter((occurrence) => isOpen(occurrence) || occurrence.state === 'Pending');
  const shown = ahead.slice(0, CARD_ROWS);
  const more = ahead.length - shown.length;
  return { status, body: shown.map(cardRow).join('') + (more > 0 ? LAYER.ui.quietLine(`And ${more} more today`, 'bell') : '') };
}

function row(occurrence, dueNowId) {
  const word = tabletWord(occurrence);
  const done = occurrence.state === 'Done';
  const sub = occurrence.state === 'Pending' ? '' : word;
  const mark = done ? `<span style="display:inline-flex;vertical-align:-3px;margin-right:6px;color:var(--gx-ok)">${axi('check', 20, 3)}</span>` : '';
  const trailing = isOpen(occurrence)
    ? `<button class="a-btn${occurrence.id === dueNowId ? ' prom' : ''} gx-rem-did" data-ax="gx-rem-done:${esc(occurrence.id)}" data-t="rem-did-${esc(occurrence.plan.id)}-${occurrence.at}">${axi('check', 22, 2.4)}I did it</button>`
    : `<span class="chev">${axi('chevR', 26, 2.4)}</span>`;
  return `<div class="a-row" data-ax="gx-rem-open:${esc(occurrence.plan.id)}" data-t="${esc(targetOf(occurrence))}"><div class="a-when gx-rem-when"><span>${esc(tLab(occurrence.at))}</span></div><span class="a-bar${occurrence.state === 'Missed' ? ' red' : ''}"></span><div style="min-width:0"><div class="a-ttl">${esc(occurrence.plan.title)}</div>${sub ? `<div class="a-sub">${mark}${esc(sub)}</div>` : ''}</div>${trailing}</div>`;
}

const draftStartsTomorrow = (plan) => plan.repeat.kind !== 'Once' && occursOn(plan, D0) && plan.times.every((at) => at <= now());
const draftIsToday = (plan) => occursOn(plan, D0) && !draftStartsTomorrow(plan);

function draftRows() {
  if (!R.draft) return '';
  const plan = R.draft;
  return `<div class="a-row a-new" data-t="rem-draft"><div class="a-when gx-rem-when">${plan.repeat.kind === 'Once' && !sameD(new Date(plan.repeat.day), D0) ? `<b>${esc(dayShort(new Date(plan.repeat.day)))}</b>` : ''}<span>${esc(tLab(plan.times[0]))}</span></div><span class="a-bar"></span><div style="min-width:0"><div class="a-ttl">${esc(plan.title)}</div><div class="a-sub">${plan.repeat.kind === 'Once' ? '' : `${esc(repeatWords(plan))}${draftStartsTomorrow(plan) ? ', starting tomorrow' : ''} · `}Not added yet · Grace is asking you</div></div><button class="a-btn prom" style="margin:0 0 0 auto;flex:none" data-ax="gx-rem-draft-add" data-t="rem-add" data-final>${axi('check', 22, 2.4)}Yes, add it</button></div>`;
}

function listView() {
  if (!R.plans.length && !R.draft && !R.kept.length) {
    return LAYER.ui.empty({ icon: 'bell', title: 'No reminders yet', line: 'Ask Grace to set a reminder.' });
  }
  const list = today();
  const plans = [...R.plans].sort((a, b) => a.times[0] - b.times[0]);
  const dueNowRow = list.find((occurrence) => occurrence.state === 'Reminded');
  const draftToday = R.draft && draftIsToday(R.draft);
  const todayRows = [...list.map((occurrence) => ({ at: occurrence.at, html: row(occurrence, dueNowRow && dueNowRow.id) })), ...(draftToday ? [{ at: R.draft.times[0], html: draftRows() }] : [])]
    .sort((a, b) => a.at - b.at).map((entry) => entry.html).join('');
  const allRows = plans.map((plan) => `<div class="a-row" data-ax="gx-rem-open:${esc(plan.id)}" data-t="rem-plan-${esc(plan.id)}">${tile(56)}<div style="min-width:0"><div class="a-ttl">${esc(plan.title)}</div><div class="a-sub">${esc(planLine(plan))}</div></div><span class="chev">${axi('chevR', 26, 2.4)}</span></div>`).join('') + (R.draft && !draftToday ? draftRows() : '');
  return `<div><div style="display:flex;align-items:baseline;gap:14px;margin:8px 0 14px"><h3 class="a-h">Today</h3><span class="a-s">${list.length ? '' : 'Nothing today'}</span></div>${todayRows}<h3 class="a-h" style="margin:30px 0 14px">All reminders</h3>${allRows}${keptRows()}${chimeRow()}${aloudRow()}</div>`;
}

function chimeRow() {
  return `<div class="a-row" style="margin-top:30px" role="switch" aria-checked="${R.chime}" aria-label="Play a chime for my reminders" tabindex="0" data-ax="gx-rem-chime" data-t="rem-chime" data-story='spec/app/notices.md, "Story: A due reminder wakes the tablet into its sheet"' data-quint="setChimeReminders"><div><div class="a-ttl">Play a chime for my reminders</div></div><span class="a-sw${R.chime ? '' : ' off'}"></span></div>`;
}

function aloudRow() {
  return `<div class="a-row" role="switch" aria-checked="${R.aloud}" aria-label="Say my reminders out loud" tabindex="0" data-ax="gx-rem-aloud" data-t="rem-aloud" data-story='spec/app/notices.md, "Story: A due reminder wakes the tablet into its sheet"' data-quint="setSpeakReminders"><div><div class="a-ttl">Say my reminders out loud</div></div><span class="a-sw${R.aloud ? '' : ' off'}"></span></div>`;
}

function firstTime(plan) {
  const todays = occurrencesOn(D0).filter((occurrence) => occurrence.plan === plan);
  if (todays.length) return null;
  for (let offset = 1; offset <= 7; offset += 1) {
    const day = addD(D0, offset);
    const first = occurrencesOn(day).find((occurrence) => occurrence.plan === plan);
    if (first) return { day: relativeDay(day), at: tLab(first.at) };
  }
  return null;
}

const startsLater = (plan) => ((plan.notToday || []).length && plan.repeat.kind !== 'Once' ? firstTime(plan) : null);

function planLine(plan) {
  const starts = startsLater(plan);
  return starts ? `${scheduleWords(plan)} · starts ${starts.day}` : scheduleWords(plan);
}

function tellReason() {
  const companion = LAYER.need('companion');
  return ({
    NoPhoneForAlerts: `${CAREGIVER} can’t be told yet. ${CAREGIVER}’s phone isn’t set up for Grace’s alerts.`,
    AlertsTurnedOff: `${CAREGIVER} isn’t told. Missed reminder alerts are off on ${CAREGIVER}’s phone.`,
  })[companion && companion.alertsMissing()] || '';
}

function detailRow(icon, text, extra) {
  return `<div style="display:flex;align-items:center;gap:16px;margin-top:16px" class="a-b"><span style="color:var(--gx-primary);display:flex;flex:none">${axi(icon, 28, 2)}</span><span style="min-width:0">${esc(text)}</span>${extra || ''}</div>`;
}

function detailView(plan) {
  const open = answerable(plan);
  const todays = today().filter((occurrence) => occurrence.plan === plan);
  const lastDone = !open && [...todays].reverse().find((occurrence) => occurrence.state === 'Done');
  const canSkip = todays.some((occurrence) => occurrence.state === 'Pending' || isOpen(occurrence));
  const snoozeUntil = open && laterUntil(open);
  const rows = [
    detailRow('repeat', scheduleWords(plan)),
    detailRow('bell', 'Grace says it out loud'),
    plan.tellCaregiver ? detailRow('users', tellReason() || `Tell ${CAREGIVER} if it’s not done`) : '',
  ].join('');
  const undo = lastDone && R.outcomes[lastDone.id].by === 'Margaret' ? `<button class="a-btn" data-ax="gx-rem-undodone:${esc(lastDone.id)}" data-t="rem-undo">Undo</button>` : '';
  const main = open
    ? `<button class="a-btn prom gx-rem-main" data-ax="gx-rem-done:${esc(open.id)}" data-t="rem-done">${axi('check', 24, 2.4)}I did it</button>`
    : lastDone ? `<div class="gx-rem-status" role="status" data-t="rem-status"><span style="display:flex;color:var(--gx-ok)">${axi('check', 28, 3)}</span><span>${esc(tabletWord(lastDone))}</span>${undo}</div>` : '';
  const secondary = [
    snoozeUntil ? `<button class="a-btn" data-ax="gx-rem-later:${esc(open.id)}" data-t="rem-snooze">${axi('clock', 22, 2.2)}Snooze ${SNOOZE}m</button>` : '',
    canSkip ? `<button class="a-btn" data-ax="gx-rem-skip:${esc(plan.id)}" data-t="rem-skip">${axi('x', 22, 2.2)}Not today</button>` : '',
    `<button class="a-btn" data-ax="gx-rem-edit:${esc(plan.id)}" data-t="rem-edit">${axi('pencil', 22, 2.2)}Edit</button>`,
    `<button class="a-btn gx-rem-red" data-ax="gx-rem-delete:${esc(plan.id)}" data-t="rem-delete">${axi('trash', 22, 2.2)}Delete</button>`,
  ].join('');
  return `<div class="a-panel" style="padding-top:8px;display:flex;gap:24px;align-items:flex-start"><div style="flex:1;min-width:0">${rows}</div></div><div class="gx-rem-acts">${main}<div class="gx-rem-more">${secondary}</div></div>`;
}

function blankForm() {
  const nextHour = Math.max(FIRST_PICK_TIME, Math.min(LAST_PICK_TIME, Math.floor(now() / 60) * 60 + 60));
  return { id: null, title: '', times: [nextHour], repeat: 'Daily', days: [1, 2, 3, 4, 5], day: +addD(D0, 1), tellCaregiver: false };
}

function formFromPlan(plan) {
  return {
    id: plan.id,
    title: plan.title,
    times: [...plan.times],
    repeat: plan.repeat.kind,
    days: plan.repeat.kind === 'OnDays' ? [...plan.repeat.days] : [1, 2, 3, 4, 5],
    day: plan.repeat.kind === 'Once' ? plan.repeat.day : +addD(D0, 1),
    tellCaregiver: !!plan.tellCaregiver,
  };
}

const formProblem = (form) => (!form.title.trim() ? 'Say or type what to remind you about.' : form.repeat === 'OnDays' && !form.days.length ? 'Pick at least one day.' : null);
const formReady = (form) => !formProblem(form);
const formDirty = () => !!R.form && JSON.stringify(R.form) !== R.formStart;

function startForm(form) {
  R.form = form;
  R.formStart = JSON.stringify(form);
  R.formNote = null;
  R.pick = null;
  X._key = null;
}

function endForm() {
  R.form = null;
  R.formStart = null;
  R.formNote = null;
  R.pick = null;
  R.discarding = false;
  X._key = null;
}

function pickList(items) {
  return `<div class="apop" style="left:0;top:76px;max-height:360px;overflow:auto">${items.join('')}</div>`;
}

function formView() {
  const form = R.form;
  if (R.formNote) R.formNote = formProblem(form);
  const pick = R.pick;
  const segment = (key, options) => `<div class="a-seg">${options.map(([value, label]) => `<button class="spdo${form[key] === value ? ' sel' : ''}" data-ax="gx-rem-f-${key}:${value}" aria-pressed="${form[key] === value}">${esc(label)}</button>`).join('')}</div>`;
  const timeRows = form.times.map((at, index) => {
    const list = pick === `time:${index}` ? pickList(Array.from({ length: (LAST_PICK_TIME - FIRST_PICK_TIME) / 30 + 1 }, (_, step) => FIRST_PICK_TIME + step * 30).map((minutes) => `<button class="spdo${minutes === at ? ' sel' : ''}" data-ax="gx-rem-f-time:${index}:${minutes}">${esc(tLab(minutes))}</button>`)) : '';
    const remove = form.times.length > 1 ? `<button class="a-btn" data-ax="gx-rem-f-untime:${index}" aria-label="Remove ${esc(tLab(at))}">Remove</button>` : '';
    return `<div class="frow"><span class="l">${index ? 'Another time' : 'Time'}</span><span class="fv">${axi('clock', 24, 2)}${esc(tLab(at))}<span class="gx-rem-timebtns">${remove}<button class="a-btn" data-ax="gx-rem-f-pick:time:${index}">Change</button></span></span>${list}</div>`;
  }).join('');
  const addTime = form.times.length < MAX_TIMES ? `<div class="frow"><span class="fv"><button class="a-btn" style="margin:0" data-ax="gx-rem-f-addtime">${axi('plus', 22, 2.4)}Add another time</button></span></div>` : '';
  const days = form.repeat === 'OnDays' ? `<div class="frow"><span class="l">Which days</span><div class="a-seg" style="margin-top:8px;gap:6px;padding:6px">${WEEK_ORDER.map((day) => `<button class="spdo${form.days.includes(day) ? ' sel' : ''}" style="padding:0 6px" data-ax="gx-rem-f-day:${day}" aria-pressed="${form.days.includes(day)}" aria-label="${WEEKDAYS[day]}">${WEEKDAYS[day].slice(0, 3)}</button>`).join('')}</div></div>` : '';
  const onceList = pick === 'day' ? pickList(Array.from({ length: 14 }, (_, offset) => addD(D0, offset)).map((day) => `<button class="spdo${sameD(day, new Date(form.day)) ? ' sel' : ''}" data-ax="gx-rem-f-date:${+day}">${esc(dRel(day) === dLong(day) ? dLong(day) : `${dRel(day)} · ${dLong(day).split(', ')[1]}`)}</button>`)) : '';
  const once = form.repeat === 'Once' ? `<div class="frow"><span class="l">Day</span><span class="fv">${axi('cal', 24, 2)}${esc(dLong(new Date(form.day)))}<button class="a-btn" data-ax="gx-rem-f-pick:day">Change</button></span>${onceList}</div>` : '';
  const tell = `<div class="fgrp"><div class="frow gx-rem-tell" data-ax="gx-rem-f-tell" role="switch" aria-checked="${form.tellCaregiver}"${tellReason() && !form.tellCaregiver ? ' aria-disabled="true"' : ''} tabindex="0" data-story='spec/app/calendar.md, "Story: Be reminded at the time and say I did it"' data-quint="mayChooseTellFamily"><span class="a-b" style="flex:1">Tell ${CAREGIVER} if it’s not done${tellReason() ? `<span class="a-s" style="display:block">${esc(tellReason())}</span>` : ''}</span><span class="a-sw${form.tellCaregiver ? '' : ' off'}"></span></div></div>`;
  return `<div class="fcol gx-rem-form"><div class="fgrp"><div class="frow"><span class="l">What</span><div class="gx-rem-what"><input class="axin" data-axin="gxRemTitle" data-t="rem-what" enterkeyhint="done" value="${esc(form.title)}" placeholder="For example: Water the plants"${R.formNote ? ' aria-invalid="true" aria-describedby="gxRemNote"' : ''}></div>${R.formNote ? `<p class="gx-rem-note" id="gxRemNote" role="alert">${esc(R.formNote)}</p>` : ''}</div></div><div class="fgrp">${timeRows}${addTime}<div class="frow"><span class="l">Repeats</span><div style="margin:8px 0 4px">${segment('repeat', REPEATS)}</div></div>${days}${once}</div>${tell}</div>`;
}

function render() {
  if (R.form) return formView();
  const plan = R.detail && planOf(R.detail);
  if (plan) return detailView(plan);
  R.detail = null;
  return listView();
}

function header() {
  if (R.form) return { title: R.form.id ? 'Edit reminder' : 'New reminder', back: ['Reminders', 'gx-rem-formcancel'], actions: [{ t: 'Save', ic: 'check', prom: 1, k: 'gx-rem-save' }] };
  const plan = R.detail && planOf(R.detail);
  if (plan) return { title: plan.title, back: ['Reminders', 'gx-rem-back'] };
  return { title: 'Reminders', ...(R.from ? { back: [R.from.label, 'gx-rem-from'] } : {}), actions: [{ t: 'Add', ic: 'plus', prom: 1, k: 'gx-rem-add' }] };
}

function screenState() {
  if (R.form) {
    const form = R.form;
    return `Reminders app: the ${form.id ? 'Edit' : 'New'} reminder form is open (What: “${form.title}”, times ${form.times.map(tLab).join(', ')}, repeats ${REPEATS.find(([kind]) => kind === form.repeat)[1]}${form.repeat === 'OnDays' ? ` (${form.days.map((day) => WEEKDAYS[day]).join(', ')})` : ''}, tell ${CAREGIVER} ${form.tellCaregiver ? 'on' : 'off'}). Targets: rem-what = the What box. Margaret taps Save herself.`;
  }
  const plan = R.detail && planOf(R.detail);
  if (plan) return `Reminders app showing one reminder: ${plan.title}, ${scheduleWords(plan)}. Buttons: ${answerable(plan) ? 'I did it (rem-done), ' : ''}Not today (rem-skip), Edit (rem-edit), Delete (rem-delete).`;
  const list = today();
  return `Reminders app. Today: ${list.map((occurrence) => `${targetOf(occurrence)} = ${occurrence.plan.title} ${tLab(occurrence.at)} (${tabletWord(occurrence)})`).join('; ') || 'nothing'}. All reminders: ${R.plans.map((entry) => `rem-plan-${entry.id} = ${entry.title}, ${scheduleWords(entry)}`).join('; ')}.${R.draft ? ` Draft waiting for her yes: rem-draft = ${R.draft.title}.` : ''}`;
}

function todayLine() {
  const list = today();
  if (!list.length) return 'Reminders today: none.';
  return `Reminders today (kept apart from appointments): ${list.map((occurrence) => `${occurrence.plan.title} ${tLab(occurrence.at)} (${tabletWord(occurrence)})`).join('; ')}.`;
}

function summaryFor(day) {
  const list = occurrencesOn(day).map((occurrence) => ({ ...occurrence, state: sameD(day, D0) ? stateOf(occurrence) : 'Pending' }));
  if (!list.length) return null;
  if (day < D0) return { sub: `${list.length === 1 ? '1 reminder' : `${list.length} reminders`} · No recorded answers` };
  if (!sameD(day, D0)) return { sub: `${list.length === 1 ? '1 reminder' : `${list.length} reminders`} · First at ${tLab(list[0].at)}` };
  const open = list.filter(isOpen);
  const pending = list.find((occurrence) => occurrence.state === 'Pending');
  if (open.some((occurrence) => occurrence.state === 'Missed')) return { sub: `${open.length} not done yet${pending ? ` · Next: ${tLab(pending.at)} ${pending.plan.title}` : ''}`, alert: true };
  const answered = list.filter((occurrence) => occurrence.state === 'Done' || occurrence.state === 'Skipped').length;
  if (answered === list.length) return { sub: 'All done' };
  const next = list.find((occurrence) => occurrence.state !== 'Done' && occurrence.state !== 'Skipped');
  return { sub: `${answered} of ${list.length} done · Next: ${next.plan.title} ${next.state === 'Pending' ? `at ${tLab(next.at)}` : tabletWord(next).toLowerCase()}` };
}

function savePlan(form, addedBy) {
  const data = {
    title: form.title.trim(),
    times: [...new Set(form.times)].sort((a, b) => a - b),
    repeat: form.repeat === 'OnDays' ? { kind: 'OnDays', days: [...form.days] } : form.repeat === 'Once' ? { kind: 'Once', day: form.day } : { kind: 'Daily' },
    tellCaregiver: !!form.tellCaregiver,
  };
  if (data.repeat.kind === 'Once' && sameD(new Date(data.repeat.day), D0) && data.times.every((at) => at <= now())) data.repeat.day = +addD(D0, 1);
  const existing = form.id && planOf(form.id);
  const before = existing ? existing.times : [];
  data.notToday = [...(existing && existing.notToday ? existing.notToday.filter((at) => data.times.includes(at)) : []), ...data.times.filter((at) => at <= now() && !before.includes(at))];
  if (existing) {
    Object.assign(existing, data);
    return existing;
  }
  const plan = { id: `plan${R.nextId++}`, addedBy, since: +D0, ...data };
  R.plans.push(plan);
  return plan;
}

function minutesFrom(text) {
  if (typeof text === 'number') return Math.max(0, Math.min(1439, Math.round(text)));
  const match = /^(\d{1,2})(?::(\d{2}))?$/.exec(String(text || '').trim());
  if (!match) return null;
  return Math.min(1439, Number(match[1]) * 60 + Number(match[2] || 0));
}

function fillForm(form, value) {
  if (value.title) form.title = String(value.title).trim();
  const times = (Array.isArray(value.times) ? value.times : value.time !== undefined ? [value.time] : []).map(minutesFrom).filter((minutes) => minutes !== null);
  if (times.length) form.times = times.slice(0, MAX_TIMES);
  const repeat = REPEATS.find(([kind, label]) => label === value.repeat || kind === value.repeat);
  if (repeat) form.repeat = repeat[0];
  if (Array.isArray(value.days)) {
    const days = value.days.map((day) => (typeof day === 'number' ? day : WEEKDAYS.findIndex((name) => name.toLowerCase().startsWith(String(day).toLowerCase().slice(0, 3))))).filter((day) => day >= 0 && day <= 6);
    if (days.length) {
      form.days = days;
      if (!repeat) form.repeat = 'OnDays';
    }
  }
  const [year, month, date] = String(value.date || '').split('-').map(Number);
  if (year) {
    form.day = +new Date(year, month - 1, date);
    if (!repeat) form.repeat = 'Once';
  }
  if (value.tellCaregiver !== undefined) form.tellCaregiver = !!value.tellCaregiver && (form.tellCaregiver || !tellReason());
  return form;
}

const formFromSpoken = (value) => fillForm(blankForm(), value);

function planPreview(form) {
  return {
    id: 'draft',
    title: form.title,
    times: [...form.times].sort((a, b) => a - b),
    repeat: form.repeat === 'OnDays' ? { kind: 'OnDays', days: form.days } : form.repeat === 'Once' ? { kind: 'Once', day: form.day } : { kind: 'Daily' },
    tellCaregiver: !!form.tellCaregiver,
    form,
  };
}

function setDraft(form) {
  R.draft = planPreview(form);
  R.draftAsks = null;
  if (formDirty()) return;
  R.form = null;
  R.detail = null;
  R.from = null;
  if (S.view !== 'reminders') LAYER.open('reminders');
  X._key = null;
  X.guide = { target: 'rem-add', kind: 'point', title: 'Tap Yes, add it' };
}

function addDraft() {
  const form = R.draft.form;
  remember('add');
  const plan = savePlan(form, 'Margaret');
  const added = snapshot();
  LAYER.justAdded('gx-rem-undo', { name: `${plan.title}, ${scheduleWords(plan).replace(/^\w/, (first) => first.toLowerCase())}`, redo: () => Object.assign(R, JSON.parse(added)) });
  R.draft = null;
  R.draftAsks = null;
  if (S.view === 'reminders') X.guide = { target: `rem-plan-${plan.id}`, kind: 'confirm' };
  return plan;
}

function dueNow(occurrence) {
  if (R.outcomes[occurrence.id]) return;
  for (const key of [R.snoozes, R.laters, R.setAside, R.unanswered]) delete key[occurrence.id];
  R.asked[occurrence.id] = true;
  R.showing = null;
}

const SUSANS_REMINDER = { title: 'Stretch and drink water', time: 1140, repeat: { kind: 'Daily' }, tellCaregiver: false };

function addGenericPlan(asked, addedBy) {
  const times = Array.isArray(asked.times) && asked.times.length ? asked.times : [asked.time !== undefined ? asked.time : 600];
  const existing = R.plans.find((entry) => entry.title === asked.title && entry.addedBy === addedBy && entry.times.includes(times[0]));
  if (existing) return { plan: existing, added: false };
  const repeat = asked.repeat || { kind: 'Daily' };
  const plan = {
    id: `plan${R.nextId++}`,
    title: asked.title,
    times: [...new Set(times)].sort((a, b) => a - b),
    repeat,
    tellCaregiver: !!asked.tellCaregiver && !tellReason(),
    addedBy,
    since: +D0,
    notToday: times.filter((at) => at <= now()),
  };
  R.plans.push(plan);
  return { plan, added: true };
}

function nextDueCandidate() {
  const list = today().filter((occurrence) => occurrence.state !== 'Missed');
  const open = list.find((occurrence) => isOpen(occurrence) && occurrence.id in R.asked) || list.find(isOpen);
  if (open) return open;
  const at = quarterBefore(now());
  const later = list.find((occurrence) => occurrence.state === 'Pending');
  if (later) {
    const original = Number(later.id.split('@')[1]);
    later.plan.movedToday = { ...(later.plan.movedToday || {}), [original]: Math.min(at, later.at) };
    return today().find((occurrence) => occurrence.id === later.id) || null;
  }
  if (R.plans.some((plan) => plan.id === 'dueNow')) return null;
  R.plans.push({ id: 'dueNow', title: 'Check the mail', times: [at], repeat: { kind: 'Once', day: +D0 }, tellCaregiver: false, since: +D0 });
  return today().find((occurrence) => occurrence.plan.id === 'dueNow') || null;
}

function reminderIsDue() {
  const target = nextDueCandidate();
  if (!target) return;
  if (target.state === 'Snoozed' && R.asked[target.id] === false) {
    delete R.snoozes[target.id];
    R.asked[target.id] = true;
    delete R.setAside[target.id];
    return;
  }
  if (target.state === 'Reminded' && R.asked[target.id]) {
    R.unanswered[target.id] = true;
    return;
  }
  dueNow(target);
}

function susanAddsReminder(spec) {
  const { plan } = addGenericPlan({ ...SUSANS_REMINDER, ...(spec || {}) }, CAREGIVER);
  if (plan.addedBy !== CAREGIVER) return plan;
  R.family = { planId: plan.id, title: plan.title, line: scheduleWords(plan), state: 'Told', at: now() };
  G.axTell(`${CAREGIVER} added the reminder “${plan.title}” (${scheduleWords(plan)}) from her phone. Mention it only if Margaret opens you or asks what’s new.`, `${CAREGIVER} added ${plan.title}.`);
  return plan;
}

LAYER.card('reminders', { glance });

LAYER.view('reminders', { title: 'Reminders', icon: 'bell', render, header, state: screenState, greeting: () => (R.form && !R.form.id ? 'What should I remind you about? Say it, or type it under What.' : ''), live: formDirty, reset: () => { endForm(); R.detail = null; R.from = null; } });
LAYER.act('rem-from', () => {
  const back = R.from;
  R.from = null;
  if (back) LAYER.open(back.view);
});

function dueSheetGrace() {
  const occurrence = sheetOccurrence();
  if (!occurrence) return null;
  return { text: `It’s time for ${occurrence.plan.title}. Tap I did it when you’ve done it.`, point: 'rem-done' };
}

LAYER.sheet('reminder-due', { rank: 2, render: dueSheet, grace: dueSheetGrace });

LAYER.dialog('reminder-delete', () => {
  const plan = S.view === 'reminders' && R.deleting && planOf(R.deleting);
  if (!plan) return '';
  const repeats = plan.repeat.kind !== 'Once';
  const buttons = `<button class="a-btn warn" data-ax="gx-rem-delall:${esc(plan.id)}">${axi('trash', 22, 2.2)}${repeats ? 'Delete every one' : 'Delete it'}</button>`;
  return `<h3 class="a-h" style="font-size:30px;line-height:38px">Delete “${esc(plan.title)}”?</h3><div class="a-b" style="margin-top:8px;color:var(--gx-muted-foreground)">${repeats ? `It repeats ${esc(repeatSentence(plan))}.` : `${esc(dLong(new Date(plan.repeat.day)))} at ${esc(tLab(plan.times[0]))}.`}</div><div class="a-btns">${buttons}<button class="a-btn" data-ax="gx-rem-keep">Keep it</button></div>`;
});

LAYER.dialog('reminder-discard', () => {
  if (S.view !== 'reminders' || !R.discarding || !R.form) return '';
  const editing = !!R.form.id;
  return `<h3 class="a-h" style="font-size:30px;line-height:38px">${editing ? 'Throw away your changes?' : 'Throw away this reminder?'}</h3><div class="a-b" style="margin-top:8px;color:var(--gx-muted-foreground)">${editing ? 'The reminder stays as it was.' : 'What you typed will be gone.'}</div><div class="a-btns"><button class="a-btn prom" data-ax="gx-rem-keepwriting" data-t="rem-keepwriting">Keep writing</button><button class="a-btn" data-ax="gx-rem-discard" data-t="rem-discard">Throw away</button></div>`;
});

LAYER.notice('reminder-held', {
  order: 10,
  when: () => {
    const occurrence = heldOccurrence();
    if (!occurrence) return null;
    if (inCall()) return { t: dueWords(occurrence.plan), l: 'After your call', i: axi('bell', 30, 2.2) };
    return { t: dueWords(occurrence.plan), l: carSoon() ? 'After your ride' : tLab(occurrence.due), i: axi('bell', 30, 2.2), b: [['Show', `gx-rem-show:${occurrence.id}`, 1]], waiting: carSoon() ? '' : `${occurrence.plan.title} is waiting. I’ll show it when you finish here.` };
  },
});

LAYER.notice('reminder-family', {
  order: 20,
  when: () => {
    const plan = R.family && R.family.state === 'Told' && planOf(R.family.planId);
    if (!plan) return null;
    if (X.online && R.family.shownAt === undefined) R.family.shownAt = now();
    const twin = R.plans.find((entry) => entry !== plan && entry.title.toLowerCase() === plan.title.toLowerCase());
    const line = twin ? `You already have ${twin.title} at ${listWords(twin.times.map(tLab))}. Keep both?` : R.family.line;
    return { t: R.family.again ? `${CAREGIVER} added it again: ${R.family.title}` : `${CAREGIVER} added a reminder: ${R.family.title}`, l: line, i: axi('bell', 30, 2.2), b: [[twin ? 'Keep both' : 'Keep it', 'gx-rem-family-keep', 1], ['Take it off', 'gx-rem-family-off']], x: 'none' };
  },
});

LAYER.sleepLine(10, () => {
  const waiting = today().find(isOpen);
  return waiting ? { text: `${waiting.plan.title} · not done yet`, icon: 'bell' } : null;
});

const act = (name, handler) => LAYER.act(`rem-${name}`, handler);

act('chime', () => {
  R.chime = !R.chime;
  X._key = null;
});

act('aloud', () => {
  R.aloud = !R.aloud;
  X._key = null;
});

function changeForm(change) {
  if (R.form) change(R.form);
}

act('add', () => startForm(blankForm()));
act('draft-add', () => {
  if (!R.draft) return;
  const by = R.draft.form.by;
  const plan = addDraft();
  LAYER.grace(`Added. I’ll remind you ${remindPhrase(plan, by)} ${whenWords(plan)}.`);
});
act('open', (id) => {
  R.detail = id;
  if (R.family && R.family.planId === id && R.family.state === 'Told') R.family = { ...R.family, state: 'Seen', at: now() };
  X._key = null;
});
act('back', () => {
  R.detail = null;
  X._key = null;
});
act('undodone', (id) => {
  const outcome = R.outcomes[id];
  const occurrence = findOccurrence(id);
  if (!occurrence || !outcome || outcome.state !== 'Done' || outcome.by !== 'Margaret') return;
  delete R.outcomes[id];
  R.undo = null;
  closeNotice();
  G.axTell(`Margaret undid “${occurrence.plan.title}” (${tLab(occurrence.at)}); it is not marked done.`, `${occurrence.plan.title} isn’t marked done anymore.`);
});
act('done', (id) => {
  const occurrence = findOccurrence(id);
  if (occurrence && isOpen(occurrence)) {
    closeNotice();
    markDone(occurrence, 'Margaret');
  }
});
act('later', (id) => {
  const occurrence = findOccurrence(id);
  const until = occurrence && laterUntil(occurrence);
  if (!until) return;
  R.snoozes[id] = until;
  R.laters[id] = (R.laters[id] || 0) + 1;
  R.asked[id] = false;
  LAYER.tell({ t: occurrence.plan.title, l: `I’ll ask again at ${tLab(until)}`, i: axi('clock', 30, 2.2) });
});
act('show', (id) => {
  R.showing = id;
  closeNotice();
});
act('setaside', (id) => {
  R.setAside[id] = true;
});
act('skipone', (id) => {
  const occurrence = sheetOccurrence();
  if (!occurrence || occurrence.id !== id) return;
  remember('skip');
  R.outcomes[id] = { state: 'Skipped', at: now(), by: 'Margaret' };
  tellWithUndo(`${occurrence.plan.title} skipped today`, '');
});
act('skip', (planId) => {
  const plan = planOf(planId);
  const open = today().filter((occurrence) => occurrence.plan === plan && (occurrence.state === 'Pending' || isOpen(occurrence)));
  if (!open.length) return;
  remember('skip');
  for (const occurrence of open) R.outcomes[occurrence.id] = { state: 'Skipped', at: now(), by: 'Margaret' };
  tellWithUndo(`${plan.title} skipped today`, '');
  G.axTell(`Margaret said not today to “${plan.title}”.`, `You skipped ${plan.title.toLowerCase()} today.`);
});
act('undo', () => {
  if (!R.undo) return;
  Object.assign(R, JSON.parse(R.undo.state));
  R.undo = null;
  closeNotice();
});
act('openthing', (id) => {
  const thing = R.kept.find((entry) => entry.id === id);
  if (!thing) return;
  if (!X.online) {
    LAYER.tell({ t: 'No internet right now', l: 'It stays on your list.', i: axi('wifiOff', 30, 2.2), c: 'err' });
    return;
  }
  const due = sheetOccurrence();
  if (due && due.plan.id === thing.plan) R.setAside[due.id] = true;
  LAYER.need('browserPages').open(thing.site);
});
act('removething', (id) => {
  const thing = R.kept.find((entry) => entry.id === id);
  if (!thing) return;
  remember('delete');
  R.kept = R.kept.filter((entry) => entry !== thing);
  R.plans = R.plans.filter((plan) => plan.id !== thing.plan);
  X._key = null;
  tellWithUndo('Removed', thing.title);
});
act('edit', (id) => {
  const plan = planOf(id);
  if (!plan) return;
  startForm(formFromPlan(plan));
});
act('delete', (id) => {
  R.deleting = id;
});
act('keep', () => {
  R.deleting = null;
});
act('delall', (id) => {
  const plan = planOf(id);
  R.deleting = null;
  if (!plan) return;
  remember('delete');
  R.plans = R.plans.filter((entry) => entry !== plan);
  if (plan.addedBy === CAREGIVER) R.family = { planId: plan.id, title: plan.title, line: scheduleWords(plan), state: 'TakenOff', at: now(), plan };
  R.detail = null;
  X._key = null;
  tellWithUndo('Deleted', plan.title);
  G.axTell(`Margaret deleted the reminder “${plan.title}”.`, `You deleted ${plan.title}.`);
});
act('formcancel', () => {
  if (formDirty()) R.discarding = true;
  else endForm();
});
act('keepwriting', () => {
  R.discarding = false;
  R.closing = false;
});
act('discard', () => {
  const closing = R.closing;
  R.closing = false;
  endForm();
  if (closing) LAYER.open('home');
});

LAYER.takeover('#ahdr [data-ax="close"]:not([data-gx-pass])', (element) => {
  if (S.view !== 'reminders' || !formDirty()) {
    element.dataset.gxPass = '1';
    element.click();
    return;
  }
  R.discarding = true;
  R.closing = true;
  G.render();
});
act('save', () => {
  const form = R.form;
  if (!form) return;
  if (!formReady(form)) {
    R.formNote = formProblem(form);
    R.pick = null;
    G.render();
    const input = document.querySelector('#apg [data-axin="gxRemTitle"]');
    if (input && !form.title.trim()) input.focus();
    return false;
  }
  const plan = savePlan(form, 'Margaret');
  endForm();
  R.detail = form.id ? plan.id : null;
  X._key = null;
  if (!form.id) X.guide = { target: `rem-plan-${plan.id}`, kind: 'confirm' };
  const starts = startsLater(plan);
  LAYER.tell({ t: 'Saved', l: `${plan.title} · ${starts ? `starts ${starts.day} at ${starts.at}` : whenWords(plan)}` });
  G.axTell(`Margaret ${form.id ? 'changed' : 'added'} the reminder “${plan.title}” (${scheduleWords(plan)}) herself.`, `You saved ${plan.title}.`);
});
act('f-repeat', (repeat) => changeForm((form) => {
  form.repeat = repeat;
  R.pick = null;
}));
act('f-day', (value) => changeForm((form) => {
  const day = Number(value);
  form.days = form.days.includes(day) ? form.days.filter((entry) => entry !== day) : [...form.days, day];
}));
act('f-pick', (which) => {
  R.pick = R.pick === which ? null : which;
  G.render();
  const page = document.getElementById('apg');
  const list = page.querySelector('.apop');
  if (list) {
    const below = list.getBoundingClientRect().bottom - page.getBoundingClientRect().bottom;
    const scale = page.getBoundingClientRect().height / page.offsetHeight || 1;
    if (below > 0) page.scrollTop += below / scale + 24;
  }
  return false;
});
act('f-time', (value) => changeForm((form) => {
  const [index, minutes] = value.split(':').map(Number);
  form.times[index] = minutes;
  R.pick = null;
}));
act('f-untime', (index) => changeForm((form) => {
  form.times.splice(Number(index), 1);
  R.pick = null;
}));
act('f-addtime', () => changeForm((form) => {
  const last = form.times[form.times.length - 1];
  form.times.push(Math.min(LAST_PICK_TIME, last + 240));
  R.pick = null;
}));
act('f-date', (value) => changeForm((form) => {
  form.day = Number(value);
  R.pick = null;
}));
act('f-tell', () => changeForm((form) => {
  form.tellCaregiver = !form.tellCaregiver;
}));
act('reopen', () => {
  LAYER.open('reminders');
  return false;
});
act('family-keep', () => {
  if (R.family && R.family.state === 'Told') R.family = { ...R.family, state: 'Kept', at: now() };
});
act('family-off', () => {
  if (!R.family) return;
  remember('family');
  const plan = planOf(R.family.planId);
  R.plans = R.plans.filter((entry) => entry !== plan);
  R.family = { ...R.family, state: 'TakenOff', at: now(), plan, delivered: X.online };
  tellWithUndo('Taken off', plan ? plan.title : R.family.title);
  G.axTell(`Margaret took off the reminder “${R.family.title}” that ${CAREGIVER} added.`, `You took off ${R.family.title}.`);
});
act('family-again', () => {
  const family = R.family;
  if (!family || family.state !== 'TakenOff' || !family.plan) return;
  if (!planOf(family.plan.id)) R.plans.push(family.plan);
  R.family = { planId: family.plan.id, title: family.plan.title, line: scheduleWords(family.plan), state: 'Told', at: now(), again: true };
  G.axTell(`${CAREGIVER} added the reminder “${family.plan.title}” (${scheduleWords(family.plan)}) again from her phone. Mention it only if Margaret opens you or asks what’s new.`, `${CAREGIVER} added ${family.plan.title} again.`);
});

function removalHeld() {
  const family = R.family;
  if (!family || family.state !== 'TakenOff' || !family.plan || family.plan.addedBy !== CAREGIVER) return false;
  if (X.online) family.delivered = true;
  return !family.delivered;
}

const TAKEN_OFF_SHOWN_MINUTES = 60;

LAYER.provide('undone:gx-rem-undo', () => {
  const plan = R.undo && R.undo.label === 'family' && R.family && R.family.plan;
  return plan ? `I’ve put ${plan.title} back. It’s ${scheduleWords(plan).replace(/^\w/, (first) => first.toLowerCase())}.` : '';
});

LAYER.provide('now:reminders', () => {
  const family = R.family;
  if (!family || family.state !== 'TakenOff' || !family.plan || family.plan.addedBy !== CAREGIVER || removalHeld() || now() - family.at > TAKEN_OFF_SHOWN_MINUTES) return [];
  return [{ icon: 'bell', title: family.title, detail: `${herName()} took it off · ${tLab(family.at)}`, ref: family.line, callHer: true, actions: [['Add it again', 'gx-rem-family-again']] }];
});

document.addEventListener('input', (event) => {
  const input = event.target.closest && event.target.closest('[data-axin="gxRemTitle"]');
  if (!input || !R.form) return;
  R.form.title = input.value;
  if (R.formNote && input.value.trim()) {
    R.formNote = null;
    input.removeAttribute('aria-invalid');
    document.querySelectorAll('#gxRemNote').forEach((note) => note.remove());
  }
});

document.addEventListener('click', (event) => {
  if (!R.pick || !event.target.isConnected || event.target.closest('.apop') || event.target.closest('[data-ax^="gx-rem-f-pick"]')) return;
  R.pick = null;
  G.render();
});

LAYER.scenario('Reminder is due', reminderIsDue);
LAYER.scenario('Susan adds a reminder', susanAddsReminder);

LAYER.hook('axState', (original) => function reminderContext() {
  return `${original.apply(this, arguments)} ${todayLine()}`;
});

LAYER.rule('*', 'Generic reminders live in Reminders ("reminders"). Calendar shows a summary for the chosen day. Do not duplicate them as appointments. Every reminder has a plain free-text title, time(s), repeat ("Every day", "Some days", or "Once"), and an optional "Tell Susan if it’s not done" switch (default off). There is no special medicine category. To set one, draft it: "reminder": {"draft": {"title": "Water the plants", "times": ["08:00"], "repeat": "Every day" | "Some days" | "Once", "days": ["Monday"] (Some days only), "date": "YYYY-MM-DD" (Once only)}}. Repeat is "Once" (today, or tomorrow if the time has passed) unless she says every, daily, each or names repeating days. Keep her capital letters for names ("Call David"). It shows as "Not added yet"; read it back with chips "Yes, add it", "Change it", "Not now". Only after she says yes send "reminder": {"add": true}; after no, {"cancel": true}. Never say a reminder is set before it is added.');
LAYER.rule('*', 'You never decide that a reminder is done. While its sheet is on the screen and all she says is a plain “I did it” or “Not today”, send "reminder": {"did": "her exact words"}: the tablet records “I did it” within 20 seconds of asking, and always asks her to tap Not today. Any other time she says she did one, send "reminder": {"point": true} and say "Tap I did it, and I’ll note it." If it is already marked done, say so with its time. "later" or "remind me again" while one is due: {"later": true}. A reminder already marked done today is never raised again that day. Reminders keep working without the internet.');
LAYER.rule('*', 'When she wants a website task done later ("Pay the Chase card on Friday"), or wants a reminder moved or deleted, send "reminder": {"ask": "her exact words"}. The tablet shows one button that names the thing, its website and its time, or asks which reminder she means. Only her tap on it changes anything; never say it is done before. A kept thing waits under Things for later in Reminders until she removes it or it is done, and only she opens it.');
LAYER.rule('reminders', 'Rows: tapping a row opens that reminder. In one reminder, “I did it” (rem-done) answers today’s, “Not today” (rem-skip) skips today, Edit and Delete change it. Point at what she should tap; never delete for her.');
LAYER.rule('reminders', 'With the New or Edit reminder form open you may fill it: "reminder": {"form": {"title", "times", "repeat", "days"}} (same values as a draft); then point at Save (kind "instruction", "Tap Save"). Margaret taps Save herself.');

LAYER.apply('reminder', (value) => {
  const said = [];
  if (value.form && R.form && S.view === 'reminders') {
    fillForm(R.form, value.form);
    X.guide = { target: 'rem-what', kind: 'point' };
  }
  if (value.draft && value.draft.title) setDraft(formFromSpoken(value.draft));
  if (value.cancel && R.draft) R.draft = null;
  if (value.add && R.draft) said.push(`Added ${addDraft().title}`);
  if (value.did) said.push(spokenAnswer(value.did) || '');
  if (value.ask) said.push(askedFor(value.ask) || '');
  if (value.point || value.done) {
    const open = sheetOccurrence() || today().find(isOpen);
    if (open) pointAtDone(open);
  }
  if (value.later) {
    const due = dueOccurrence();
    const until = due && laterUntil(due);
    if (until) {
      R.snoozes[due.id] = until;
      R.laters[due.id] = (R.laters[due.id] || 0) + 1;
      R.asked[due.id] = false;
      said.push(`Asks again at ${tLab(until)}`);
    }
  }
  return said.filter(Boolean);
});

const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, noon: 12 };

const HOUR_WORDS = '(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon)(?::(\\d{2}))?';
const HALF_OF_DAY = "\\s*(a\\.?m\\.?|p\\.?m\\.?|o['’]?clock)";
const SAID_WITH_HALF = new RegExp(`\\b${HOUR_WORDS}${HALF_OF_DAY}\\b`, 'i');
const SAID_AFTER_AT = new RegExp(`\\b(?:at|by|around)\\s+${HOUR_WORDS}\\b`, 'i');
const SAID_BARE = new RegExp(`\\b${HOUR_WORDS}\\b`, 'i');

function spokenTime(text) {
  const bare = /\bat\b|time/i.test(text) || /^\s*\S+\s*$/.test(text);
  const match = SAID_WITH_HALF.exec(text) || SAID_AFTER_AT.exec(text) || (bare ? SAID_BARE.exec(text) : null);
  if (!match) return null;
  let hour = NUMBER_WORDS[match[1].toLowerCase()] || Number(match[1]);
  if (hour < 1 || hour > 12) return null;
  const half = String(match[3] || '').toLowerCase();
  const said = !!half && !/^o/.test(half);
  if (half.startsWith('p') && hour < 12) hour += 12;
  else if (half.startsWith('a') && hour === 12) hour = 0;
  else if (!said && hour < 12 && /\b(night|nightly|tonight|evening|afternoon)\b/i.test(text)) hour += 12;
  else if (!said && hour < 7 && !/\bmorning\b/i.test(text)) hour += 12;
  return hour * 60 + Number(match[2] || 0);
}

const onceDay = (time) => +(time > now() ? D0 : addD(D0, 1));

const WHEN_PHRASES = [
  /\b(?:every|each)\s+(?:day|morning|afternoon|evening|night|week|(?:mon|tues|wednes|thurs|fri|satur|sun)day)s?\b/gi,
  /\b(?:daily|nightly|weekdays|weekends)\b/gi,
  /\b(?:at|by|around)\s+(?:\d{1,2}(?::\d{2})?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon)(?:\s*(?:a\.?m\.?|p\.?m\.?|o['’]?clock))?/gi,
  /\b\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?|o['’]?clock)/gi,
  /\b(?:on\s+)?(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b/gi,
  /\b(?:today|tomorrow|tonight|this (?:morning|afternoon|evening))\b/gi,
  /\b(?:just )?once\b/gi,
];

const LATER_WORDS = /\b(later|again|in a bit|in a while|not now|snooze|not yet)\b/;
const LATER_ONLY = /^(?:(?:me|it|that|please|ok(?:ay)?|again|later|soon|snooze|in a (?:bit|while|minute|few minutes)|a (?:bit|while)|not (?:now|yet))\s*)*$/i;

function subjectFrom(text) {
  const after = /\bremind me\b(.*)$/i.exec(text);
  if (!after) return null;
  const rest = WHEN_PHRASES.reduce((words, phrase) => words.replace(phrase, ' '), after[1]).replace(/[.?!,]+/g, ' ').replace(/\s+/g, ' ').trim();
  const named = /^(?:.*?\b)?(to|about)\s+(.+)$/i.exec(rest);
  const words = (named ? named[2] : rest).replace(/^(?:my|the)\s+/i, '').replace(/\bmy\b/gi, 'your').trim();
  if (LATER_ONLY.test(words)) return null;
  return { words, by: named ? named[1].toLowerCase() : null };
}

function draftFromWords(text) {
  const appointment = X.cal.events.find((event) => event.id === 1);
  if (/glasses/i.test(text) && appointment) {
    return formFromSpoken({ title: `Bring your glasses to ${appointment.who || 'the doctor'}`, times: ['09:00'], repeat: 'Once', date: `${appointment.day.getFullYear()}-${appointment.day.getMonth() + 1}-${appointment.day.getDate()}` });
  }
  const subject = subjectFrom(text);
  if (!subject) return null;
  const form = blankForm();
  form.title = withCapital(subject.words);
  form.by = subject.by;
  const time = spokenTime(text);
  if (time !== null) form.times = [time];
  const days = WEEKDAYS.map((name, day) => (new RegExp(`\\b${name}s?\\b`, 'i').test(text) ? day : -1)).filter((day) => day >= 0);
  if (/\b(every day|daily|each day)\b|\b(every|each)\s+(night|evening|morning|afternoon)\b|\bnightly\b/i.test(text)) form.repeat = 'Daily';
  else if (days.length && /\b(every|each)\b/i.test(text)) {
    form.repeat = 'OnDays';
    form.days = days;
  } else {
    form.repeat = 'Once';
    const ahead = days.length ? Array.from({ length: 7 }, (_, offset) => addD(D0, offset + 1)).find((day) => day.getDay() === days[0]) : null;
    form.day = ahead ? +ahead : /tomorrow/i.test(text) ? +addD(D0, 1) : onceDay(form.times[0]);
  }
  return form;
}

const GENERIC_WORDS = new Set(['glass', 'short', 'take', 'out', 'the', 'of', 'my', 'your']);

function namedOccurrences(lower) {
  const list = today();
  const words = (title) => title.toLowerCase().split(/\s+/).filter((word) => word.length > 2 && !GENERIC_WORDS.has(word));
  const byTitle = list.filter((occurrence) => words(occurrence.plan.title).some((word) => new RegExp(`\\b${word}`).test(lower)));
  return byTitle.length ? byTitle : list;
}

const whenWords = (plan) => (plan.repeat.kind === 'Once' ? `${relativeDay(new Date(plan.repeat.day))} at ${tLab(plan.times[0])}` : lowerFirst(scheduleWords(plan)));
const lowerFirst = (text) => text.charAt(0).toLowerCase() + text.slice(1);
const DRAFT_CHIPS = ['Yes, add it', 'Change it', 'Not now'];
const startingWords = (plan) => (draftStartsTomorrow(plan) ? ', starting tomorrow' : '');
const remindPhrase = (plan, by) => ((by || 'to') === 'to' ? `to ${lowerFirst(plan.title)}` : `about ${lowerFirst(plan.title)}`);

const withChips = LAYER.withChips;

function readBack(saidToday = false) {
  G.render();
  const passed = saidToday && R.draft.repeat.kind === 'Once' && !sameD(new Date(R.draft.repeat.day), D0);
  const before = passed ? `${tLab(R.draft.times[0])} has passed today. ` : '';
  return withChips(`${before}${R.draft.title}, ${whenWords(R.draft)}${passed ? ', just once' : startingWords(R.draft)}. Shall I add it? Tap Yes, add it.`, DRAFT_CHIPS);
}

function todayAnswer() {
  const list = today();
  if (!list.length) return 'You have no reminders today.';
  const left = list.filter((occurrence) => isOpen(occurrence) || occurrence.state === 'Pending');
  const done = list.filter((occurrence) => occurrence.state === 'Done');
  const still = left.length ? `Still to do today: ${listWords(left.map((occurrence) => `${lowerFirst(occurrence.plan.title)} at ${tLab(occurrence.at)}`))}.` : 'Everything is done for today.';
  const did = done.map((occurrence) => `You did ${lowerFirst(occurrence.plan.title)} at ${tLab(R.outcomes[occurrence.id].at)}.`);
  return [still, ...did].join(' ');
}

function draftReply(lower, text) {
  if (!R.draft) return null;
  if (/^\s*(yes|yes, add it|add it|please do)\b/.test(lower)) {
    const by = R.draft.form.by;
    const plan = addDraft();
    G.render();
    return `Added. I’ll remind you ${remindPhrase(plan, by)} ${whenWords(plan)}.`;
  }
  if (/^\s*change it\b/.test(lower)) {
    R.draftAsks = null;
    return withChips('What should I change: the time, or how often?', ['Change the time', R.draft.repeat.kind === 'Once' ? 'Every day' : 'Just once']);
  }
  if (/\b(just once|once|only today|today only)\b/.test(lower)) {
    R.draft.form.repeat = 'Once';
    R.draft.form.day = onceDay(R.draft.form.times[0]);
    setDraft(R.draft.form);
    return readBack(/\btoday\b/.test(lower));
  }
  if (/\b(every day|daily)\b/.test(lower)) {
    R.draft.form.repeat = 'Daily';
    setDraft(R.draft.form);
    return readBack();
  }
  if (/^\s*(no|not now|don.t|never mind)\b/.test(lower)) {
    R.draft = null;
    G.render();
    return 'All right, I won’t add it.';
  }
  if (/change the time/.test(lower)) {
    R.draftAsks = 'time';
    return 'What time should I remind you?';
  }
  const time = R.draftAsks === 'time' ? spokenTime(`at ${text}`) : null;
  if (time !== null) {
    R.draft.form.times = [time];
    if (R.draft.form.repeat === 'Once') R.draft.form.day = onceDay(time);
    setDraft(R.draft.form);
    return readBack();
  }
  return null;
}

function laterReply(lower) {
  const due = dueOccurrence();
  if (!due || heldOccurrence() || !LATER_WORDS.test(lower) || !LATER_ONLY.test(lower.replace(/\b(remind|ask|tell) me\b/g, ' ').replace(/[^a-z\s]/g, ' ').trim())) return null;
  const until = laterUntil(due);
  if (!until) {
    LAYER.run('rem-setaside', due.id);
    return `All right. ${due.plan.title} stays on your list for today.`;
  }
  LAYER.run('rem-later', due.id);
  return `All right. I’ll ask again at ${tLab(until)}.`;
}

const CHANGE_WORDS = /\b(move|change|reschedule)\b/;
const DELETE_WORDS = /\b(delete|remove)\b/;

function offered(label, line, run) {
  R.offer = { label, run };
  return withChips(line, [label, 'Not now']);
}

function keepOffer(lower, text) {
  const hasTime = spokenTime(text) !== null || /\b(tomorrow|tonight|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/.test(lower);
  if (/\bremind me\b/.test(lower) || !/\bpay\b.*\b(chase|card)\b/.test(lower) || !(hasTime || /\blater\b/.test(lower))) return null;
  const title = 'Pay the Chase card';
  const form = hasTime ? { ...draftFromWords(`remind me to ${text}`), title, repeat: 'Once' } : null;
  if (form && spokenTime(text) === null) form.times = [540];
  const when = form ? `, ${relativeDay(new Date(form.day))} at ${tLab(form.times[0])}` : '';
  return offered(`Keep for later: ${title} on chase.com${when}`, 'Tap the button and I’ll keep it in Reminders. Nothing is paid until you do it yourself.', () => {
    if (form && sameD(new Date(form.day), D0) && form.times[0] <= now()) return 'That time has passed, so I didn’t keep it.';
    remember('add');
    const before = R.kept.find((thing) => thing.title === title);
    R.plans = R.plans.filter((plan) => !before || plan.id !== before.plan);
    R.kept = [...R.kept.filter((thing) => thing !== before), { id: `kept${R.nextId++}`, title, site: 'chase', plan: form ? savePlan(form, 'Margaret').id : null }];
    return `Kept for later. ${title} is in Reminders.`;
  });
}

function planOffer(lower, text) {
  const time = CHANGE_WORDS.test(lower) ? spokenTime(text) : null;
  if (R.form || (time === null && !DELETE_WORDS.test(lower))) return null;
  const words = (title) => title.toLowerCase().split(/\s+/).filter((word) => word.length > 2 && !GENERIC_WORDS.has(word));
  const fitting = R.plans.filter((plan) => words(plan.title).some((word) => new RegExp(`\\b${word}\\b`).test(lower)));
  if (!fitting.length) return /\breminder\b/.test(lower) ? 'I didn’t find that reminder.' : null;
  if (fitting.length > 1) return `Which one do you mean: ${listWords(fitting.map((plan) => plan.title))}?`;
  const [plan] = fitting;
  const named = JSON.stringify([plan.title, plan.times, plan.repeat]);
  const whenStillTrue = (run) => () => {
    const held = planOf(plan.id);
    return held && JSON.stringify([held.title, held.times, held.repeat]) === named ? run() : 'That reminder has changed since, so I left it as it is.';
  };
  if (time === null) return offered(`Delete ${plan.title}`, 'Tap the button to delete it.', whenStillTrue(() => { LAYER.run('rem-delall', plan.id); return `${plan.title} is deleted.`; }));
  const changed = { ...plan, times: [time] };
  return offered(`Change ${plan.title}: ${scheduleWords(changed)}`, 'Tap the button to change it.', whenStillTrue(() => {
    remember('change');
    savePlan({ ...formFromPlan(plan), times: [time] }, 'Margaret');
    return `Changed. ${plan.title}, ${lowerFirst(scheduleWords(plan))}.`;
  }));
}

function askedFor(text) {
  const { offer } = R;
  const lower = String(text).toLowerCase();
  R.offer = null;
  if (offer && plainWords(text) === plainWords(offer.label)) {
    const said = offer.run();
    X._key = null;
    G.render();
    return said;
  }
  return keepOffer(lower, String(text)) || planOffer(lower, String(text));
}

const NUMBER_NAMES = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

function missedReply(lower) {
  if (!/\b(what did i miss|did i miss|have i missed|what have i missed|what i missed)\b/.test(lower)) return null;
  const late = today().filter((occurrence) => (isOpen(occurrence) || occurrence.state === 'Pending') && occurrence.at <= now());
  const mail = X.mail.items.filter((item) => item.unread && item.folder === 'inbox');
  const parts = [];
  if (late.length) parts.push(`your ${listWords(late.map((occurrence) => `${tLab(occurrence.at)} ${lowerFirst(occurrence.plan.title)}`))} ${late.length === 1 ? 'isn’t' : 'aren’t'} marked done yet`);
  if (mail.length) parts.push(mail.length === 1 ? `you have one new email, from ${mail[0].from}` : `you have ${NUMBER_NAMES[mail.length] || mail.length} new emails, ${listWords(mail.map((item) => `one from ${item.from}`))}`);
  return parts.length ? `${withCapital(parts.join(', and '))}.` : 'You haven’t missed anything today.';
}

LAYER.hook('canned', (original) => (text) => {
  const lower = String(text).toLowerCase();
  return spokenAnswer(text) || laterReply(lower) || draftReply(lower, String(text)) || askedFor(text) || missedReply(lower) || original(text);
});

function whatNowHere() {
  if (R.form) return 'Say or type what to remind you about, then tap Save.';
  const plan = R.detail && planOf(R.detail);
  if (plan) return answerable(plan) ? `You’re looking at ${plan.title}. Tap I did it once it’s done.` : `You’re looking at ${plan.title}. Tap Reminders to go back.`;
  return today().some(isOpen) ? 'You’re in Reminders. Tap I did it on one you’ve done, or tap Add for a new one.' : 'You’re in Reminders. Tap a reminder to see it, or tap Add for a new one.';
}

LAYER.canned((lower, text) => {
  if (S.view === 'reminders' && /\bwhat (do i do|now|next|should i do)\b/.test(lower)) return whatNowHere();
  if (/remind me|glasses/.test(lower)) {
    const form = draftFromWords(text);
    if (!form || !form.title) return 'What should I remind you about?';
    setDraft(form);
    return readBack(/\btoday\b/.test(lower));
  }
  if (/\b(i did it|i(?:'ve|’ve| have)? (?:done|finished|completed|had|drank|drunk) (?:them|it|my|the|a)\b)/.test(lower)) {
    const tapHere = 'Tap I did it, and I’ll note it.';
    const named = namedOccurrences(lower);
    const showing = sheetOccurrence();
    if (showing && named.includes(showing)) {
      pointAtDone(showing);
      return tapHere;
    }
    const open = named.find(isOpen);
    if (open) {
      pointAtDone(open);
      G.render();
      return tapHere;
    }
    const done = named.length < today().length && [...named].reverse().find((occurrence) => occurrence.state === 'Done');
    if (done) return `You already did ${done.plan.title.toLowerCase()}, at ${tLab(R.outcomes[done.id].at)}.`;
    return 'I don’t see that one due right now.';
  }
  if (/\b(open|show|go to|take me to)\b.*\breminders\b/.test(lower)) {
    R.detail = null;
    R.form = null;
    R.from = null;
    LAYER.open('reminders');
    const left = today().filter((occurrence) => isOpen(occurrence) || occurrence.state === 'Pending').length;
    return `Here are your reminders. ${left ? `${left} ${left === 1 ? 'is' : 'are'} still to do today.` : 'Everything is done for today.'}`;
  }
  if (/\breminders?\b/.test(lower)) return todayAnswer();
  return null;
});

LAYER.provide('reminders', {
  today: () => today(removalHeld() ? [...R.plans, R.family.plan] : R.plans).map((occurrence) => ({ id: occurrence.id, planId: occurrence.plan.id, title: occurrence.plan.title, at: occurrence.at, due: occurrence.due, state: occurrence.state, tablet: tabletWord(occurrence), companion: companionWord(occurrence, X.online), receipt: familyReceipt(occurrence), tellCaregiver: !!occurrence.plan.tellCaregiver })),
  plans: () => R.plans.map((plan) => ({ ...plan, schedule: scheduleWords(plan), repeats: repeatWords(plan), timeWords: listWords(plan.times.map(tLab)) })),
  addFromCaregiver: susanAddsReminder,
  remindOnce: ({ title, day, at }) => {
    const id = `once-${R.plans.length}-${+day}`;
    R.plans.push({ id, title, times: [at], repeat: { kind: 'Once', day: +day }, tellCaregiver: false, since: +D0 });
    return id;
  },
  forget: (id) => { R.plans = R.plans.filter((plan) => plan.id !== id); },
  editByCaregiver: (planId, spec) => {
    const plan = planOf(planId);
    if (!plan || !spec) return false;
    if (spec.title && String(spec.title).trim()) plan.title = String(spec.title).trim();
    if (Array.isArray(spec.times) && spec.times.length) plan.times = [...new Set(spec.times)].sort((a, b) => a - b);
    else if (typeof spec.time === 'number') plan.times = [spec.time];
    if (spec.repeat) plan.repeat = spec.repeat;
    if (spec.tellCaregiver !== undefined) plan.tellCaregiver = !!spec.tellCaregiver;
    LAYER.tell({ t: `${CAREGIVER} updated ${plan.title}`, l: scheduleWords(plan), i: G.av('susan', 56), c: '' });
    G.axTell(`${CAREGIVER} updated the reminder “${plan.title}” (${scheduleWords(plan)}) from her phone.`, `${CAREGIVER} updated ${plan.title}.`);
    return true;
  },
  doneByCaregiver: (id) => {
    const occurrence = findOccurrence(id);
    if (occurrence && (isOpen(occurrence) || occurrence.state === 'Pending')) {
      R.outcomes[id] = { state: 'Done', at: now(), by: CAREGIVER };
      delete R.snoozes[id];
      return true;
    }
    return false;
  },
  skipByCaregiver: (planId) => {
    const plan = planOf(planId);
    if (!plan) return false;
    const open = today().filter((occurrence) => occurrence.plan === plan && (occurrence.state === 'Pending' || isOpen(occurrence)));
    if (!open.length) return false;
    for (const occurrence of open) R.outcomes[occurrence.id] = { state: 'Skipped', at: now(), by: CAREGIVER };
    LAYER.tell({ t: `${CAREGIVER} skipped ${plan.title} today`, l: '', i: G.av('susan', 56), c: '' });
    return true;
  },
  snoozeByCaregiver: (id) => {
    const occurrence = findOccurrence(id);
    const until = occurrence && laterUntil(occurrence);
    if (!until) return false;
    R.snoozes[id] = until;
    R.laters[id] = (R.laters[id] || 0) + 1;
    R.asked[id] = false;
    LAYER.tell({ t: occurrence.plan.title, l: `${CAREGIVER} snoozed until ${tLab(until)}`, i: axi('clock', 30, 2.2) });
    return true;
  },
  takeOffByCaregiver: (planId) => {
    const plan = planOf(planId);
    if (!plan) return false;
    R.plans = R.plans.filter((entry) => entry !== plan);
    if (R.family && R.family.planId === plan.id) R.family = null;
    if (R.detail === plan.id) R.detail = null;
    LAYER.tell({ t: `${CAREGIVER} removed ${plan.title}`, l: scheduleWords(plan), i: G.av('susan', 56), c: '' });
    G.axTell(`${CAREGIVER} removed the reminder “${plan.title}” from her phone.`, `${CAREGIVER} removed ${plan.title}.`);
    return true;
  },
  retimeByCaregiver: (planId, time) => {
    const plan = planOf(planId);
    if (!plan) return false;
    plan.times = [time];
    LAYER.tell({ t: `${CAREGIVER} moved ${plan.title}`, l: scheduleWords(plan), i: G.av('susan', 56), c: '' });
    G.axTell(`${CAREGIVER} moved the reminder “${plan.title}” to ${scheduleWords(plan)}.`, `${CAREGIVER} moved ${plan.title}.`);
    return true;
  },
  family: () => R.family,
  summary: summaryFor,
  open: (planId, from) => {
    R.detail = planId || null;
    R.form = null;
    R.from = from || null;
    LAYER.open('reminders');
  },
});
