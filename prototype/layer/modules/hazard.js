const { S, X, esc, axi, tLab } = G;
const callingEnabled = () => !!(LAYER.flags && LAYER.flags.videoCalling);

Object.assign(G.AXP, {
  wind: '<path d="M12.8 19.6A2 2 0 1 0 14 16H2"/><path d="M17.5 8a2.5 2.5 0 1 1 2 4H2"/><path d="M9.8 4.4A2 2 0 1 1 11 8H2"/>',
  droplet: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
});

const KINDS = {
  gas: { label: 'Gas smell', icon: 'wind', title: (her) => `${her} reported a gas smell`, told: 'a gas smell', handled: 'the gas smell', act: 'Leave the house now.', said: 'Grace told her to leave the house.', fixingTrade: null, atHome: true },
  water: { findNow: 'Find a plumber now', findWhen: 'When the water is off, tap Find a plumber now.', label: 'Water won’t stop', icon: 'droplet', title: (her) => `${her} reported water that won’t stop`, told: 'water that won’t stop', handled: 'the water leak', act: 'If you can, turn off the water at the main valve.', said: 'Grace told her to turn off the water if she can.', fixingTrade: 'Plumber', atHome: true },
  smoke: { label: 'Smoke or sparks', icon: 'flame', title: (her) => `${her} reported smoke or sparks`, told: 'smoke or sparks', handled: 'the smoke or sparks', act: 'Leave the house now.', said: 'Grace told her to leave the house.', fixingTrade: 'Electrician', atHome: true },
  urgent: { label: 'Asked for help', icon: 'alert', title: (her, words) => (words ? `${her} said: “${words}”` : `${her} asked for help`), told: 'that she needs help', act: 'I can’t call for help from this tablet. Please use your phone now.', said: `Grace told her to use her phone. Call her now.`, fixingTrade: null, atHome: false, chips: ['Video call Susan'] },
};
const LETTING = 'I’m letting Susan know.';
const RECEIPT = 'Susan’s phone got your message.';
const NOT_REACHED = 'I couldn’t reach Susan. Please call her from a phone.';
const NO_INTERNET = 'There’s no internet, so I can’t reach Susan. Call her from your phone.';
const URGENT_OFFLINE = 'I can’t call for help from this tablet, and there’s no internet to reach Susan. Please use your phone now.';
const BACK_ONLINE = 'The internet is back. Susan’s phone has your message now.';
const CHOOSE_ONLINE = 'Grace tells Susan right away.';
const CHOOSE_OFFLINE = 'There’s no internet, so Grace can’t reach Susan. Call her from your phone.';
const LEAVE_NOW = 'If you smell gas or smoke, leave the house now.';
const RELAY_MS = 2200;
const SAID = /\b(smell(s|ing)?( of| like)? (gas|smoke)|gas (smell|leak)|leaking gas|smoke|sparks?|on fire|(something|it).{0,12}burning|water (won.?t|will not|doesn.?t|keeps?|is) (stop|running|pouring|coming)|flood(ing|ed)?)\b/i;
const URGENT = /\b(i (just )?fell|i(['’]ve| have) fallen|fell down|can.?t get up|9\s*1\s*1|nine one one|ambulance|chest pains?|can.?t breathe|i(['’]m| am) hurt|emerg\w*|police|bleeding|stroke|heart attack|call (for )?help)\b/i;
const BARE_HELP = /^\s*(please\s+)?(help|help me|i need help)\s*(now|please)?[.!]*\s*$/i;
const TABLET_HELP = /\bhelp (me )?with (the|this|my) tablet\b/i;
const WHICH_HELP = 'Are you hurt, or do you need help with the tablet?';
const HURT = 'I’m hurt';
const WITH_TABLET = 'Help with the tablet';
const TABLET_REPLY = 'Someone can see your screen on a video call. Who would you like to call?';
const TABLET_REPLY_NO_CALLING = 'I can help you right here on this tablet, or you can call or text Susan from your phone.';
const SAYS_TABLET = /\b(the )?tablet\b|screen|computer/i;
const SAYS_HURT = /\b(hurt|fell|yes|i am|i['’]m)\b/i;
const ASKS_SAFE = /\b(safe(?! to (?!go|come|get|be|return|stay|use|turn))|go (back )?in|back inside|okay now|ok now|all clear)\b|\bcan i (go|come)( now)?( (back|home)\b|\s*[.?!]*$)/i;
const GOT_OUT = /\b(i(['’]m| am) (now )?(outside|out(?! of (?!(the|my) (house|home)|here|there))|safe)\b|i (just )?(left|got out|went out)\b|i(['’]ve| have) (left|got out|gone out)\b)/i;
const WATER_OFF = /\b(turned (it|the water) off|turned off the (water|valve)|water is off|it(['’]s| is) off)\b/i;
const ASKS_SUSAN = /\b(did|has|does|have) susan\b.*\b(know( yet| about (it|this|that))?\s*[.?!]*$|(get|got|see|seen|read) (it|that|((my|the|your) )?message)\b)|\b(did|have) you (tell|told|let|message|messaged) (susan|her)\b|\bdid (it|(my|the|your) message) (go|get|reach|send)\b/i;
const FOLLOW_UP_MINUTES = 30;

const hazard = { kind: null, words: null, at: null, relay: null, choosing: false, handled: false, attempt: 0, confirming: false, handledAt: null };
const minutesNow = () => { const now = new Date(); return now.getHours() * 60 + now.getMinutes(); };
const isActive = () => !!hazard.kind && !hazard.handled;
const followUpsOver = () => hazard.handled && (minutesNow() - hazard.handledAt + 1440) % 1440 >= FOLLOW_UP_MINUTES;
const atHome = () => isActive() && KINDS[hazard.kind].atHome;
const askedWhich = () => {
  const last = S.history[S.history.length - 1];
  return !!last && last.role === 'assistant' && last.content.includes(WHICH_HELP);
};
const kindOf = (text) => URGENT.test(text) || (askedWhich() && !SAYS_TABLET.test(text) && SAYS_HURT.test(text)) ? 'urgent' : !SAID.test(text) ? null : /gas/i.test(text) ? 'gas' : /water|flood/i.test(text) ? 'water' : 'smoke';
const replyOf = (kind) => X.online ? `${KINDS[kind].act} ${LETTING}` : kind === 'urgent' ? URGENT_OFFLINE : `${KINDS[kind].act} ${NO_INTERNET}`;
const RELAY_WORDS = { delivered: RECEIPT, sending: 'I’m still sending it to Susan.', failed: NOT_REACHED };

function safetyAnswer() {
  const wait = KINDS[hazard.kind].act === KINDS.gas.act ? 'Stay outside until someone has checked the house.' : 'Wait until someone has checked the house.';
  return `I can’t tell if it’s safe. ${wait} ${hazard.handled ? 'Susan saw your message.' : RELAY_WORDS[hazard.relay]}`;
}

function gotOutAnswer(text) {
  const susan = hazard.handled ? 'Susan saw your message.' : RELAY_WORDS[hazard.relay];
  if (hazard.kind !== 'water') return `Good. Stay outside. ${susan}`;
  if (!canFindNow()) return `Good. ${susan}`;
  return WATER_OFF.test(text) ? `Good. Tap ${KINDS.water.findNow}.` : `Good. ${KINDS.water.findWhen}`;
}

function susanAnswer() {
  if (hazard.handled) return 'Yes. Susan saw your message.';
  return hazard.relay === 'delivered' ? `Yes. ${RECEIPT}` : RELAY_WORDS[hazard.relay];
}

function fixedAnswer(text) {
  if (BARE_HELP.test(text)) return [WHICH_HELP, [HURT, WITH_TABLET]];
  const cleaned = text.trim().replace(/[.!]$/, '').toLowerCase();
  if (cleaned === 'help me here') return ['Tell me what you’d like to do on the tablet and I’ll walk you through it step by step.'];
  if (cleaned === 'call susan from my phone') return ['Please use your phone to call Susan.'];
  if (cleaned === 'text susan') return ['Please use your phone to send Susan a text message.'];
  if (X.online && (TABLET_HELP.test(text) || cleaned === WITH_TABLET.toLowerCase() || (askedWhich() && SAYS_TABLET.test(text)))) {
    return callingEnabled()
      ? [TABLET_REPLY, ['Video call Grace Help', 'Video call Susan']]
      : [TABLET_REPLY_NO_CALLING, ['Help me here', 'Call Susan from my phone', 'Text Susan']];
  }
  if (!hazard.kind || !KINDS[hazard.kind].atHome || followUpsOver()) return null;
  if (GOT_OUT.test(text) || (hazard.kind === 'water' && WATER_OFF.test(text))) return [gotOutAnswer(text)];
  if (ASKS_SAFE.test(text)) return [safetyAnswer()];
  if (ASKS_SUSAN.test(text)) return [susanAnswer()];
  return null;
}

function record(text, chips, user) {
  S.log.push({ user: user === undefined ? S.lastUser : user, note: null, text });
  S.liveIdx = S.log.length - 1;
  S.history.push({ role: 'assistant', content: JSON.stringify({ say: text, chips: chips || [] }) });
}

function graceSays(text, chips, user) {
  if (!S.open) G.openGrace();
  record(text, chips, user);
  G.say(text, true, chips || null);
}

const canCallSusan = () => {
  const calling = LAYER.need('calling');
  return callingEnabled() && !!calling && X.online && calling.state().setUp && calling.family().includes('Susan');
};
const chipsOf = (kind) => {
  if (kind === 'urgent' && !callingEnabled()) return ['Call Susan from my phone', 'Text Susan'];
  return canCallSusan() ? KINDS[kind].chips || null : null;
};
const wordsOf = (words) => (words ? String(words).trim().replace(/[.!]+$/, '') : null);
const isRepeat = (kind) => isActive() && hazard.kind === kind && hazard.relay !== 'failed';
const ALREADY = { delivered: 'Susan’s phone already has your message.', sending: 'I’m still sending it to Susan.' };

function answer(kind, words) {
  const same = isRepeat(kind) && wordsOf(words) === hazard.words;
  graceSays(same ? `${KINDS[kind].act} ${ALREADY[hazard.relay]}` : replyOf(kind), chipsOf(kind));
  report(kind, words);
}

function settle(attempt) {
  if (hazard.attempt !== attempt || hazard.relay !== 'sending') return;
  if (S.user || (S.queue || []).length) {
    setTimeout(() => settle(attempt), RELAY_MS / 2);
    return;
  }
  hazard.relay = X.online ? 'delivered' : 'failed';
  const kind = KINDS[hazard.kind];
  const delivered = hazard.relay === 'delivered';
  const words = `${hazard.resent && delivered ? BACK_ONLINE : RELAY_WORDS[hazard.relay]}${delivered && canFindNow() ? ` ${kind.findWhen}` : ''}`;
  if (S.open) graceSays(words, delivered ? chipsOf(hazard.kind) : null, null);
  else if (delivered) {
    record(words, chipsOf(hazard.kind), null);
    LAYER.tell({ t: hazard.resent ? `${RECEIPT.replace(/\.$/, '')} now` : RECEIPT, i: G.av('susan', 56), c: 'ok' });
  }
  G.render();
}

function report(kind, words) {
  if (!KINDS[kind]) return;
  const repeated = isRepeat(kind);
  hazard.choosing = false;
  if (repeated && wordsOf(words) === hazard.words) return;
  hazard.earlier = repeated && hazard.words ? { words: hazard.words, at: hazard.at } : null;
  hazard.kind = kind;
  hazard.words = wordsOf(words);
  hazard.at = minutesNow();
  hazard.handled = false;
  hazard.confirming = false;
  hazard.resent = false;
  X.ntc = null;
  const attempt = ++hazard.attempt;
  if (!X.online) {
    hazard.relay = 'failed';
    return;
  }
  send(attempt);
}

function send(attempt) {
  hazard.relay = 'sending';
  hazard.sentAt = minutesNow();
  const services = LAYER.need('services');
  if (services && services.onHazard) services.onHazard(KINDS[hazard.kind].fixingTrade);
  setTimeout(() => settle(attempt), RELAY_MS);
}

LAYER.hook('ask', (original) => (text, isEvent) => {
  const calling = LAYER.need('calling');
  if (!isEvent && isActive() && /^video call susan\.?$/i.test(String(text).trim())) {
    if (canCallSusan()) calling.place('Susan');
    else {
      S.history.push({ role: 'user', content: String(text) });
      graceSays('Video calling isn’t set up. Please call Susan from your phone.');
    }
    G.render();
    return;
  }
  if (isEvent || !X.online || !answerTyped(text)) return original(text, isEvent);
  G.render();
});

function answerTyped(text) {
  const kind = kindOf(String(text));
  const fixed = kind ? null : fixedAnswer(String(text));
  if (!kind && !fixed) return false;
  S.history.push({ role: 'user', content: String(text) });
  if (kind) answer(kind, kind !== 'urgent' || URGENT.test(String(text)) ? text : HURT);
  else graceSays(fixed[0], fixed[1]);
  return true;
}

LAYER.hook('axRender', (original) => () => {
  if (X.online && hazard.kind && hazard.relay === 'failed' && !hazard.handled) {
    hazard.resent = true;
    send(hazard.attempt);
  }
  const queued = X.online ? (S.queue || []).findIndex((text) => kindOf(String(text))) : -1;
  if (queued >= 0) {
    const [text] = S.queue.splice(queued, 1);
    if (!S.queue.length) S.sys = null;
    S.lastUser = String(text);
    S.history.push({ role: 'user', content: String(text) });
    answer(kindOf(String(text)), text);
  }
  original();
});

const hazardStyle = document.createElement('style');
hazardStyle.id = 'gx-hazard';
hazardStyle.textContent = '.a-dlg .gx-hz-close-row{margin-top:16px!important}.a-dlg .gx-hz-close-row .a-btn.gx-hz-close:not(.prom):not(.warn){background:none!important;box-shadow:none!important;color:var(--gx-primary)!important;height:64px;min-height:64px}';
document.head.append(hazardStyle);

LAYER.dialog('hz-choose', () => {
  if (!hazard.choosing) return '';
  const choice = (kind) => `<button class="a-btn" data-ax="gx-hz-report:${kind}" data-t="hz-${kind}" data-story='spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"' data-quint="reportHomeHazard">${axi(KINDS[kind].icon, 24, 2.2)}${esc(KINDS[kind].label)}</button>`;
  const leave = X.online ? '' : `<div class="a-caution" data-t="hz-leave" style="margin-bottom:16px">${axi('alert', 28, 2.2)}<span>${esc(LEAVE_NOW)}</span></div>`;
  return `${leave}<h3 class="a-h" style="font-size:30px;line-height:38px">Report a problem at home</h3><div class="a-b" style="margin-top:8px;color:var(${X.online ? '--gx-muted-foreground' : '--gx-destructive'})">${esc(X.online ? CHOOSE_ONLINE : CHOOSE_OFFLINE)}</div><div class="a-btns">${choice('gas')}${choice('water')}${choice('smoke')}</div><div class="a-btns gx-hz-close-row"><button class="a-btn gx-hz-close" data-ax="gx-hz-cancel">Close</button></div>`;
});

LAYER.act('hz-choose', () => {
  hazard.choosing = true;
});

LAYER.act('hz-cancel', () => {
  hazard.choosing = false;
});

LAYER.act('hz-report', (kind) => {
  hazard.choosing = false;
  if (!KINDS[kind] || !KINDS[kind].atHome) return;
  if (!X.online) {
    report(kind);
    return;
  }
  S.lastUser = KINDS[kind].label;
  answer(kind);
  G.setExpanded(false);
});

LAYER.notice('hz-relay', {
  order: 1,
  when: () => {
    if (!isActive() || S.open) return null;
    if (hazard.relay === 'sending') return { t: 'Letting Susan know…', i: LAYER.ui.spinner(), b: [] };
    if (hazard.relay === 'failed') return { t: 'I couldn’t reach Susan.', l: 'Please call her from a phone.', i: axi('alert', 30, 2.2), c: 'err', b: [] };
    return null;
  },
});

LAYER.act('cmp-hz-handled', () => {
  if (!isActive()) return;
  if (!hazard.confirming && KINDS[hazard.kind].atHome) {
    hazard.confirming = true;
    return;
  }
  const kind = KINDS[hazard.kind];
  hazard.handled = true;
  hazard.handledAt = minutesNow();
  hazard.confirming = false;
  const companion = LAYER.need('companion');
  if (companion) companion.log('check', kind.atHome ? `You marked ${kind.handled} handled` : 'You marked her ask for help handled');
  LAYER.tell({ t: 'Susan saw your message', l: kind.atHome ? `About ${kind.handled}` : '', i: G.av('susan', 56), c: '' });
});

LAYER.act('cmp-hz-keep', () => {
  hazard.confirming = false;
});

LAYER.provide('needs:hazard', () => {
  if (!isActive() || hazard.relay !== 'delivered') return [];
  const kind = KINDS[hazard.kind];
  const buttons = hazard.confirming
    ? [['Yes, mark handled', 'gx-cmp-hz-handled', 0], ['Keep it', 'gx-cmp-hz-keep', 0]]
    : [['Mark handled', 'gx-cmp-hz-handled', 0]];
  const detail = hazard.confirming && kind.atHome ? 'Only do this once someone has checked the house.' : hazard.earlier ? `${tLab(hazard.at)} · Earlier: “${hazard.earlier.words}” · ${tLab(hazard.earlier.at)}` : `${tLab(hazard.at)} · ${hazard.resent ? `sent at ${tLab(hazard.sentAt)} when ${LAYER.herPossessive()} tablet came back online · ` : ''}${kind.said}`;
  return [{ id: 'hazard', kind: 'hazard', icon: kind.icon, action: hazard.confirming ? null : callingEnabled() ? [`Video call ${LAYER.her()}`, 'cp-call'] : [`Call ${LAYER.herPossessive()} phone`, 'cp-her-phone'], urgent: true, buttons, title: kind.title(LAYER.her(), hazard.kind === 'urgent' ? hazard.words : null), at: hazard.at, detail, art: axi(kind.icon, 24, 2) }];
});

LAYER.provide('hazard', {
  answerTyped,
  kindOf: (text) => kindOf(String(text)) || (fixedAnswer(String(text)) ? 'fixed' : null),
  active: atHome,
  kind: () => atHome() ? hazard.kind : null,
  fixingTrade: () => atHome() ? KINDS[hazard.kind].fixingTrade : null,
  label: () => atHome() ? KINDS[hazard.kind].label : null,
});

LAYER.apply('hazard', (value) => {
  const kind = String(value || '').toLowerCase();
  if (KINDS[kind]) report(kind);
  return [];
});

LAYER.rule('*', 'A problem at home (a gas smell, smoke or sparks, water that won’t stop) or a fall or someone hurt is answered on the tablet itself with fixed words before you see it, and Susan is told. If it still reaches you, send "hazard": "gas"|"water"|"smoke"|"urgent" and say only the fixed words: gas or smoke “Leave the house now. I’m letting Susan know.”; water “If you can, turn off the water at the main valve. I’m letting Susan know.”; a fall or someone hurt “I can’t call for help from this tablet. Please use your phone now. I’m letting Susan know.” Never say anyone is coming, never give her a number to call, never say it is safe, and say Susan got the message only once the tablet shows “Susan’s phone got your message.”');

LAYER.scenario('Margaret smells gas', () => {
  if (!X.online) {
    LAYER.open('services');
    hazard.choosing = true;
    return;
  }
  G.openGrace();
  G.setExpanded(false);
  S.lastUser = 'I smell gas';
  answer('gas');
});

let safetySheetClosedFor = 0;
const canFindNow = () => {
  const services = LAYER.need('services');
  return X.online && !!KINDS[hazard.kind].findNow && !!services && services.isSetUp();
};
LAYER.sheet('hazard-safety', {
  rank: -1,
  render: () => {
    if (!hazard.kind || !KINDS[hazard.kind].atHome || safetySheetClosedFor === hazard.attempt) return '';
    const kind = KINDS[hazard.kind];
    const leave = hazard.kind === 'gas' || hazard.kind === 'smoke';
    const findNow = canFindNow() ? kind.findNow : '';
    const relay = hazard.handled
      ? `<div class="lwait" role="status">${G.av('susan', 40)}<span>Susan saw your message</span></div>`
      : hazard.relay === 'sending'
      ? LAYER.ui.pendingLine('Letting Susan know…')
      : hazard.relay === 'delivered'
        ? `<div class="lwait" role="status"><span style="display:flex;color:var(--gx-ok)">${axi('check', 26, 2.6)}</span><span>${esc(RECEIPT)}</span></div>`
        : `<div class="lwait" role="alert"><span style="display:flex;color:var(--gx-destructive)">${axi('alert', 26, 2.2)}</span><span>${esc(NOT_REACHED)}</span></div>`;
    return `<h3 class="a-h" style="font-size:36px;line-height:44px" data-story='spec/platform/nonSamdGuardrails.md, "Story: Answer a fall, a call for help or a problem at home without calling anyone"' data-quint="escalationOutputFor">${esc(leave ? 'Leave the house now' : kind.act)}</h3>${hazard.kind === 'gas' ? '<div class="a-b" style="margin-top:10px;font-size:26px;line-height:34px">Don’t switch lights on or off.</div>' : ''}<div style="margin-top:18px">${relay}</div>${findNow ? `<div class="a-btns"><button class="a-btn prom" data-ax="gx-hz-find-now" data-t="hz-find-now" data-story='spec/concierge/homeServices.md, "Story: A problem at home pauses other visits and keeps the job that fixes it"' data-quint="fixingTrade">${axi('wrench', 24, 2.2)}${esc(findNow)}</button></div>` : ''}<div class="a-btns${findNow ? ' gx-hz-close-row' : ''}"><button class="a-btn${findNow ? ' gx-hz-close' : ''}" data-ax="gx-hz-safety-close" data-t="hz-close">Close</button></div>`;
  },
});
LAYER.act('hz-safety-close', () => {
  safetySheetClosedFor = hazard.attempt;
});
LAYER.act('hz-find-now', () => {
  safetySheetClosedFor = hazard.attempt;
  LAYER.open('services');
  LAYER.run('sv-find-now');
});
