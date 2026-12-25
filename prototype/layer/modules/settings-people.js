const { X, esc, axi } = G;
const PAGE = 'People who help';
const people = { open: null, asking: null };
const calling = () => LAYER.need('calling');
const callingEnabled = () => !!(LAYER.flags && LAYER.flags.videoCalling);
const remoteControlEnabled = () => !!(LAYER.flags && LAYER.flags.remoteControl);

function permissionSwitch(name, key, label, sub, on) {
  const quint = key === 'control' ? 'setScreenControl' : 'setScreenView';
  return `<div class="a-row gx-people-switch-row" role="switch" aria-checked="${on}" tabindex="0" data-ax="gx-people-perm:${esc(name)}|${key}" data-t="perm-${key}" data-story='spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"' data-quint="${quint}"><div><div class="a-ttl">${esc(label)}</div><div class="a-sub">${esc(sub)}</div></div><span class="a-sw${on ? '' : ' off'}" aria-hidden="true"></span></div>`;
}

function personPage(name) {
  const api = calling();
  const canSee = api.canSeeScreen(name);
  const canControl = api.canControlScreen(name);
  G.hdr(name, { back: [PAGE, 'gx-people-back'] });
  const screenSwitches = remoteControlEnabled()
    ? `<div class="gx-people-levels">${permissionSwitch(name, 'see', 'Can see my screen', 'Sees my screen only when I share it. Off by default.', canSee)}${permissionSwitch(name, 'control', 'Can control my screen', 'Can tap my screen when I allow it. Off by default.', canControl)}</div>
<div class="a-s gx-people-gap">${esc(api.changedLine(name))}</div>`
    : '';
  return `<div class="gx-people"><div class="gx-people-head">${api.avatarOf(name, 120)}<div class="a-ttl">${esc(api.relation(name))}<div class="a-sub">Helps from ${name === 'David' ? 'his' : 'her'} phone</div></div></div>
<div class="a-h2 gx-people-gap">What ${esc(name)} can do</div>
${screenSwitches}${calendarRow(name)}</div>`;
}

function calendarRow(name) {
  const shared = LAYER.need('companion');
  if (!shared || !shared.seesCalendar) return '';
  const on = shared.seesCalendar(name);
  return `<div class="a-row gx-people-gap" role="switch" aria-checked="${on}" tabindex="0" data-ax="gx-people-calendar:${esc(name)}" data-t="calendar-${esc(name)}" data-story='spec/shared/careCircle.md, "Story: Enforce role permissions and senior autonomy veto"' data-quint="hasPermission"><div><div class="a-ttl">Can see and change my calendar</div></div><span class="a-sw${on ? '' : ' off'}"></span></div>`;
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
    ? `<div class="a-row" data-ax="gx-people-open:${esc(name)}" data-t="person-${esc(name)}">${api.avatarOf(name, 64)}<div><div class="a-ttl">${esc(name)}</div><div class="a-sub">${esc(api.summaryOf(name))}</div></div><span class="chev">${axi('chevR', 26, 2.2)}</span></div>`
    : `<div class="a-row" data-t="person-${esc(name)}">${api.avatarOf(name, 64)}<div><div class="a-ttl">${esc(name)}</div><div class="a-sub">${esc(api.summaryOf(name))}</div></div></div>`)).join('');
  const waiting = invites.map((name) => `<div class="a-row" data-t="person-${esc(name)}">${LAYER.avatar(name, 64)}<div><div class="a-ttl">${esc(name)}</div><div class="a-sub">Invited by Susan · not joined yet</div></div></div>`).join('');
  return `<div class="gx-people">${rows}${waiting}<div class="a-s gx-people-gap">To add someone, ask Susan. She adds people from her phone.</div></div>`;
}

LAYER.settings(PAGE, {
  icon: 'users',
  nav: 'Helpers',
  render: () => (people.open ? personPage(people.open) : listPage()),
});

if (callingEnabled()) {
  LAYER.settingsAddition('Account', () => {
    if (!X.me.signed || X.me.step !== 'done') return '';
    return `<div class="a-row gx-people-photo-row" data-ax="gx-photo-open" data-t="your-photo" data-story='spec/shared/careCircle.md, "Story: Set my calling photo"' data-quint="setPhoto">${calling().margaretPhoto(64)}<div><div class="a-ttl">Your photo</div><div class="a-sub">Family sees it when your camera is off.</div></div><span class="chev">${axi('chevR', 26, 2.2)}</span></div>`;
  });
}

LAYER.dialog('raise-level', () => {
  if (!people.asking) return '';
  const { name, key } = people.asking;
  const isControl = key === 'control';
  const title = isControl ? `Let ${name} control your screen?` : `Let ${name} see your screen?`;
  const line = isControl ? `${name} can tap your screen only when you allow it.` : `${name} can see your screen only when you share it.`;
  return `<h2 class="a-h">${esc(title)}</h2><p class="a-b">${esc(line)} You can change this any time.</p><div class="a-btns"><button class="a-btn prom" data-ax="gx-people-allow" data-t="allow-level" data-story='spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"' data-quint="maySetAccess" data-final>Allow</button><button class="a-btn" data-ax="gx-people-not-now">Not now</button></div>`;
});

LAYER.act('people-open', (name) => {
  people.open = name;
  X._key = null;
});
LAYER.act('people-back', () => {
  people.open = null;
  X._key = null;
});
LAYER.act('people-perm', (value) => {
  const [name, key] = value.split('|');
  const api = calling();
  if (!remoteControlEnabled()) return;
  const isOn = key === 'control' ? api.canControlScreen(name) : api.canSeeScreen(name);
  if (!isOn) {
    people.asking = { name, key };
    return;
  }
  if (key === 'control') {
    api.setCanControlScreen(name, false);
    LAYER.tell({ i: api.avatarOf(name, 56), c: '', t: `${name} can no longer control your screen` });
  } else {
    api.setCanSeeScreen(name, false);
    LAYER.tell({ i: api.avatarOf(name, 56), c: '', t: `${name} can no longer see your screen` });
  }
});
LAYER.act('people-allow', () => {
  if (!remoteControlEnabled() || !people.asking) return;
  const { name, key } = people.asking;
  people.asking = null;
  if (key === 'control') {
    calling().setCanControlScreen(name, true);
    LAYER.tell({ i: calling().avatarOf(name, 56), c: 'ok', t: `${name} can control your screen`, l: 'Only when you allow it.' });
  } else {
    calling().setCanSeeScreen(name, true);
    LAYER.tell({ i: calling().avatarOf(name, 56), c: 'ok', t: `${name} can see your screen`, l: 'Only when you share it.' });
  }
});
LAYER.act('people-not-now', () => {
  people.asking = null;
});

LAYER.hook('setView', (original) => () => {
  const html = original();
  if (G.S.view !== 'settings' || X.set.page !== 'About this tablet') return html;
  return html.replace('Grace tablet · Prototype</div><div class="a-s" style="margin-top:6px">Everything is up to date.</div>', 'Grace tablet · version 0.1</div><div class="a-s" style="margin-top:6px">Updates are not set up on this tablet.</div>');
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
  if (people.open) X.guide = { target: remoteControlEnabled() ? 'perm-see' : `calendar-${people.open}`, kind: 'instruction' };
  return [people.open ? `Opened ${name}’s page in People who help` : 'Opened People who help'];
});

LAYER.rule('settings', 'PEOPLE WHO HELP (Settings): Susan and David help from their phones. Screen viewing ("Can see my screen", target perm-see) and screen control ("Can control my screen", target perm-control) are separate switches, both off by default and shown only when both video calling and remote control are enabled. To show Margaret someone’s page, put "people":{"open":"Susan"} in your answer. Only Margaret changes a switch, with her own tap, and turning one on asks her first.');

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
.gx-people-switch-row{cursor:pointer}
.gx-people-photo-row{margin-top:22px;cursor:pointer}
.gx-people-empty{margin-top:4px}
`;
document.head.appendChild(style);
