const { S, X, esc, axi, tLab } = G;

Object.assign(G.AXP, {
  wind: '<path d="M12.8 19.6A2 2 0 1 0 14 16H2"/><path d="M17.5 8a2.5 2.5 0 1 1 2 4H2"/><path d="M9.8 4.4A2 2 0 1 1 11 8H2"/>',
  droplet: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
});

const KINDS = {
  gas: { label: 'Gas smell', icon: 'wind', told: 'a gas smell', fixingTrade: null },
  water: { label: 'Water won’t stop', icon: 'droplet', told: 'water that won’t stop', fixingTrade: 'Plumber' },
  smoke: { label: 'Smoke or sparks', icon: 'flame', told: 'smoke or sparks', fixingTrade: 'Electrician' },
};
const FIXED_REPLY = 'If you smell gas or smoke, leave the house now. I’m letting Susan know.';
const RECEIPT = 'Susan has your message.';
const NOT_REACHED = 'I couldn’t reach Susan. Please call her from a phone.';
const RELAY_MS = 2200;
const SAID = /\b(smell(s|ing)?( of| like)? (gas|smoke)|gas (smell|leak)|leaking gas|smoke|sparks?|on fire|(something|it).{0,12}burning|water (won.?t|will not|doesn.?t|keeps?|is) (stop|running|pouring|coming)|flood(ing|ed)?)\b/i;

const hazard = { kind: null, at: null, relay: null, choosing: false, safe: false, attempt: 0 };
const minutesNow = () => { const now = new Date(); return now.getHours() * 60 + now.getMinutes(); };
const isActive = () => !!hazard.kind && !hazard.safe;
const kindOf = (text) => /gas/i.test(text) ? 'gas' : /water|flood/i.test(text) ? 'water' : 'smoke';

function graceAnswers(text) {
  if (!S.open) G.openGrace();
  S.log.push({ user: S.lastUser, note: null, text });
  S.liveIdx = S.log.length - 1;
  S.history.push({ role: 'assistant', content: JSON.stringify({ say: text, chips: [] }) });
  G.say(text, true, null);
}

function graceAdds(text) {
  if (!S.open) return;
  S.log.push({ user: null, note: null, text });
  S.liveIdx = S.log.length - 1;
  S.history.push({ role: 'assistant', content: JSON.stringify({ say: text, chips: [] }) });
  G.say(text, true, null);
}

function report(kind) {
  if (!KINDS[kind]) return;
  const repeated = isActive() && hazard.kind === kind && hazard.relay !== 'failed';
  hazard.choosing = false;
  if (repeated) return;
  hazard.kind = kind;
  hazard.at = minutesNow();
  hazard.safe = false;
  hazard.relay = 'sending';
  X.ntc = null;
  const attempt = ++hazard.attempt;
  const services = LAYER.need('services');
  if (services && services.onHazard) services.onHazard(KINDS[kind].fixingTrade);
  setTimeout(() => {
    if (hazard.attempt !== attempt || hazard.relay !== 'sending') return;
    hazard.relay = X.online ? 'delivered' : 'failed';
    if (hazard.relay === 'delivered') {
      LAYER.tell({ t: RECEIPT, i: G.av('susan', 56), c: 'ok' });
      graceAdds(RECEIPT);
    } else {
      graceAdds(NOT_REACHED);
    }
    G.render();
  }, RELAY_MS);
}

LAYER.hook('ask', (original) => (text, isEvent) => {
  if (isEvent || !SAID.test(String(text))) return original(text, isEvent);
  S.history.push({ role: 'user', content: String(text) });
  graceAnswers(FIXED_REPLY);
  report(kindOf(String(text)));
  G.render();
});

LAYER.dialog('hz-choose', () => {
  if (!hazard.choosing) return '';
  const choice = (kind) => `<button class="a-btn" data-ax="gx-hz-report:${kind}" data-t="hz-${kind}">${axi(KINDS[kind].icon, 24, 2.2)}${esc(KINDS[kind].label)}</button>`;
  return `<h3 class="a-h" style="font-size:30px;line-height:38px">Report a problem at home</h3><div class="a-b" style="margin-top:8px;color:var(--gx-muted-foreground)">Grace tells Susan right away.</div><div class="a-btns">${choice('gas')}${choice('water')}${choice('smoke')}<button class="a-btn" data-ax="gx-hz-cancel">Cancel</button></div>`;
});

LAYER.act('hz-choose', () => {
  hazard.choosing = true;
});

LAYER.act('hz-cancel', () => {
  hazard.choosing = false;
});

LAYER.act('hz-report', (kind) => {
  hazard.choosing = false;
  if (!KINDS[kind]) return;
  S.lastUser = KINDS[kind].label;
  graceAnswers(FIXED_REPLY);
  G.setExpanded(false);
  report(kind);
});

LAYER.notice('hz-relay', {
  order: 1,
  when: () => {
    if (!isActive()) return null;
    if (hazard.relay === 'sending') return { t: 'Letting Susan know…', i: LAYER.ui.spinner(), b: [] };
    if (hazard.relay === 'failed') return { t: 'I couldn’t reach Susan.', l: 'Please call her from a phone.', i: axi('alert', 30, 2.2), c: 'err', b: [] };
    return null;
  },
});

LAYER.act('cmp-hz-safe', () => {
  if (!isActive()) return;
  hazard.safe = true;
  LAYER.tell({ t: 'Susan says it’s safe now', i: G.av('susan', 56), c: 'ok' });
  const services = LAYER.need('services');
  if (services && services.onHazard) services.onHazard(null);
});

LAYER.provide('needs:hazard', () => {
  if (!isActive() || hazard.relay !== 'delivered') return [];
  return [{ id: 'hazard', kind: 'hazard', icon: KINDS[hazard.kind].icon, action: ['Video call Mom', 'cp-call'], urgent: true, buttons: [['Safe now', 'gx-cmp-hz-safe', 1]], title: `Mom reported ${KINDS[hazard.kind].told} · ${tLab(hazard.at)}`, detail: 'Grace told her to leave if she smells gas or smoke.', art: axi(KINDS[hazard.kind].icon, 24, 2) }];
});

LAYER.provide('hazard', {
  active: isActive,
  kind: () => isActive() ? hazard.kind : null,
  fixingTrade: () => isActive() ? KINDS[hazard.kind].fixingTrade : null,
  label: () => isActive() ? KINDS[hazard.kind].label : null,
});

LAYER.apply('hazard', (value) => {
  const kind = String(value || '').toLowerCase();
  if (KINDS[kind]) report(kind);
  return [];
});

LAYER.rule('*', 'A problem at home (a gas smell, smoke or sparks, water that won’t stop) is answered on the tablet itself with fixed words before you see it, and Susan is told. If it still reaches you, send "hazard": "gas"|"water"|"smoke" and say only: “If you smell gas or smoke, leave the house now. I’m letting Susan know.” Never say anyone is coming, never give her a number to call, and say Susan got the message only once the tablet shows “Susan has your message.”');

LAYER.scenario('Margaret smells gas', () => {
  G.openGrace();
  G.setExpanded(false);
  S.lastUser = 'I smell gas';
  graceAnswers(FIXED_REPLY);
  report('gas');
});
