const { X, esc, axi } = G;
const PAGE = 'People who help';
const people = { open: null, asking: null };
const calling = () => LAYER.need('calling');

function levelRow(name, level, current) {
  const chosen = level.id === current.id;
  return `<div class="a-row gx-people-level-row" role="radio" aria-checked="${chosen}" tabindex="0" data-ax="gx-people-level:${esc(name)}|${level.id}" data-t="level-${level.id}"><div><div class="a-ttl">${esc(level.name)}</div><div class="a-sub">${esc(level.line)}</div></div><span class="gx-people-radio${chosen ? ' gx-people-radio-on' : ''}" aria-hidden="true"></span></div>`;
}

function personPage(name) {
  const api = calling();
  const current = api.levelOf(name);
  G.hdr(name, { back: [PAGE, 'gx-people-back'] });
  return `<div class="gx-people"><div class="gx-people-head">${api.avatarOf(name, 120)}<div class="a-ttl">${esc(api.relation(name))}<div class="a-sub">Helps from ${name === 'David' ? 'his' : 'her'} phone</div></div></div>
<div class="a-h2 gx-people-gap">What ${esc(name)} can do</div>
<div class="gx-people-levels" role="radiogroup" aria-label="What ${esc(name)} can do">${api.levels.map((level) => levelRow(name, level, current)).join('')}</div>
<div class="a-s gx-people-gap">${esc(api.changedLine(name))}</div>${calendarRow(name)}</div>`;
}

function calendarRow(name) {
  const shared = LAYER.need('companion');
  if (!shared || !shared.seesCalendar) return '';
  const on = shared.seesCalendar(name);
  return `<div class="a-row gx-people-gap" role="switch" aria-checked="${on}" tabindex="0" data-ax="gx-people-calendar:${esc(name)}" data-t="calendar-${esc(name)}"><div><div class="a-ttl">Can see and add to my calendar</div></div><span class="a-sw${on ? '' : ' off'}"></span></div>`;
}

LAYER.act('people-calendar', (name) => {
  const shared = LAYER.need('companion');
  if (shared && shared.setCalendar) shared.setCalendar(name, !shared.seesCalendar(name));
});

function circle() {
  const shared = LAYER.need('companion');
  const members = shared && shared.circle ? shared.circle() : calling().family();
  return { members: members.filter((name) => calling().family().includes(name)), invites: shared && shared.invites ? shared.invites() : [] };
}

function listPage() {
  const api = calling();
  const helpers = api.helpers();
  const { members, invites } = circle();
  if (!members.length && !invites.length) return `<div class="gx-people"><div class="a-panel gx-people-empty"><div class="a-ttl">No one helps yet</div><div class="a-sub">Susan adds people from her phone.</div></div></div>`;
  const rows = members.map((name) => (helpers.includes(name)
    ? `<div class="a-row" data-ax="gx-people-open:${esc(name)}" data-t="person-${esc(name)}">${api.avatarOf(name, 64)}<div><div class="a-ttl">${esc(name)}</div><div class="a-sub">${esc(api.levelOf(name).name)}</div></div><span class="chev">${axi('chevR', 26, 2.2)}</span></div>`
    : `<div class="a-row" data-t="person-${esc(name)}">${api.avatarOf(name, 64)}<div><div class="a-ttl">${esc(name)}</div><div class="a-sub">${esc(api.levelOf(name).name)}</div></div></div>`)).join('');
  const waiting = invites.map((name) => `<div class="a-row" data-t="person-${esc(name)}">${LAYER.avatar(name, 64)}<div><div class="a-ttl">${esc(name)}</div><div class="a-sub">Invited by Susan · not joined yet</div></div></div>`).join('');
  return `<div class="gx-people">${rows}${waiting}<div class="a-s gx-people-gap">To add someone, ask Susan. She adds people from her phone.</div></div>`;
}

LAYER.settings(PAGE, {
  icon: 'users',
  nav: 'Helpers',
  render: () => (people.open ? personPage(people.open) : listPage()),
});

LAYER.settingsAddition('Account', () => {
  if (!X.me.signed || X.me.step !== 'done') return '';
  return `<div class="a-row gx-people-photo-row" data-ax="gx-photo-open" data-t="your-photo">${calling().margaretPhoto(64)}<div><div class="a-ttl">Your photo</div><div class="a-sub">Family sees it when your camera is off.</div></div><span class="chev">${axi('chevR', 26, 2.2)}</span></div>`;
});

LAYER.dialog('raise-level', () => {
  if (!people.asking) return '';
  const { name, id } = people.asking;
  const level = calling().levels.find((entry) => entry.id === id);
  const title = id === 'help' ? `Let ${name} help on your screen?` : `Let ${name} see your screen?`;
  return `<h2 class="a-h">${esc(title)}</h2><p class="a-b">${esc(level.line)} You can change this any time.</p><div class="a-btns"><button class="a-btn prom" data-ax="gx-people-allow" data-t="allow-level" data-final>Allow</button><button class="a-btn" data-ax="gx-people-not-now">Not now</button></div>`;
});

LAYER.act('people-open', (name) => {
  people.open = name;
  X._key = null;
});
LAYER.act('people-back', () => {
  people.open = null;
  X._key = null;
});
LAYER.act('people-level', (value) => {
  const [name, id] = value.split('|');
  const api = calling();
  const from = api.levelOf(name);
  const to = api.levels.find((entry) => entry.id === id);
  if (!to || to.id === from.id) return;
  if (to.rank > from.rank) {
    people.asking = { name, id };
    return;
  }
  api.setLevel(name, id);
  LAYER.tell({ i: api.avatarOf(name, 56), c: '', t: to.id === 'call' ? `${name} can now only video call you` : `${name} can now only see your screen` });
});
LAYER.act('people-allow', () => {
  const { name, id } = people.asking;
  people.asking = null;
  calling().setLevel(name, id);
  LAYER.tell({ i: calling().avatarOf(name, 56), c: 'ok', t: id === 'help' ? `${name} can help on your screen` : `${name} can see your screen`, l: 'Only when you share it.' });
});
LAYER.act('people-not-now', () => {
  people.asking = null;
});

LAYER.hook('setView', (original) => () => {
  const html = original();
  if (G.S.view !== 'settings' || X.set.page !== 'About this tablet') return html;
  return html.replace('Grace tablet · Prototype</div><div class="a-s" style="margin-top:6px">Everything is up to date.</div>', 'Grace tablet · version 0.1</div>');
});

LAYER.hook('axRender', (original) => () => {
  if (G.S.view !== 'settings' || X.set.page !== PAGE) people.open = null;
  original();
});

LAYER.apply('people', (value) => {
  const name = String(value.open || '');
  G.S.view = 'settings';
  X.set.page = PAGE;
  people.open = calling().helpers().includes(name) ? name : null;
  X._key = null;
  if (people.open) X.guide = { target: `level-${calling().levelOf(name).id}`, kind: 'instruction' };
  return [people.open ? `Opened ${name}’s page in People who help` : 'Opened People who help'];
});

LAYER.rule('settings', 'PEOPLE WHO HELP (Settings): Susan and David help from their phones. Each has one level: "Video calls only", "Can see my screen" or "Can help on my screen". To show Margaret someone’s page, put "people":{"open":"Susan"} in your answer; then point at the level she wants with guide target "level-call", "level-see" or "level-help". Only Margaret changes a level, with her own tap, and raising one asks her first. Her calling photo is the "Your photo" row on the Account page (guide target "your-photo").');

const style = document.createElement('style');
style.id = 'gx-settings-people';
style.textContent = `
.gx-people .a-row .a-av{flex:none}
.gx-people .gx-people-gap{margin-top:28px}
.gx-people .a-row+.a-row{margin-top:12px}
.gx-people .a-h2.gx-people-gap{margin-bottom:14px}
.gx-people-head{display:flex;align-items:center;gap:24px}
.gx-people-levels{display:flex;flex-direction:column;gap:12px}
.gx-people-levels .a-row+.a-row{margin-top:0}
.gx-people-level-row{cursor:pointer}
.gx-people-level-row[aria-checked="true"]{background:var(--gx-background);box-shadow:inset 0 0 0 2.5px var(--gx-primary)}
.gx-people-radio{margin-left:auto;width:36px;height:36px;flex:none;border-radius:50%;box-shadow:inset 0 0 0 2.5px var(--gx-input)}
.gx-people-radio-on{box-shadow:inset 0 0 0 11px var(--gx-primary)}
.gx-people-photo-row{margin-top:22px;cursor:pointer}
.gx-people-empty{margin-top:4px}
`;
document.head.appendChild(style);
