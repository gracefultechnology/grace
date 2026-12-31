const { S, X, $, esc, axi, tLab } = G;
const CALLING_ON = !!(LAYER.flags && LAYER.flags.videoCalling);
const REMOTE_CONTROL_ON = !!(LAYER.flags && LAYER.flags.remoteControl);

Object.assign(G.AXP, {
  mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>',
  micOff: '<path d="m2 2 20 20"/><path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2"/><path d="M5 10v2a7 7 0 0 0 12 5"/><path d="M15 9.34V5a3 3 0 0 0-5.68-1.33"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12"/><path d="M12 19v3"/>',
  videoOff: '<path d="M10.66 6H14a2 2 0 0 1 2 2v2.5l5.25-3.06a.5.5 0 0 1 .75.43v8.2"/><path d="M16 16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2"/><path d="m2 2 20 20"/>',
  screenShare: '<path d="M13 3H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-3"/><path d="M8 21h8"/><path d="M12 17v4"/><path d="m17 8 5-5"/><path d="M17 3h5v5"/>',
  callEnd: '<path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"/><path d="M22 2 2 22"/>',
  userPlus: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6"/><path d="M22 11h-6"/>',
  headset: '<path d="M3 11h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5Zm0 0a9 9 0 1 1 18 0m0 0v5a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3Z"/><path d="M21 16v2a4 4 0 0 1-4 4h-5"/>',
});

const GRACE_HELP = 'Grace Help';
const HELP_AGENT = 'Ana';
const END_SCREENS = ['unanswered', 'offline', 'dropped'];
const HELP_OPENS_AT = 8 * 60;
const FAMILY = ['Susan', 'David', 'Lily'];
const MAX_IN_CALL = 4;
const RING_FOR_MS = 30000;
const ANSWER_AFTER_MS = 3200;
const NO_ANSWER_AFTER_MS = 9000;
const DELIVERED_AFTER_MS = 1200;
const QUIET_FROM = 22 * 60;
const QUIET_UNTIL = 7 * 60;
const VISIT_AFTER_QUIET = 10 * 60;
const JOIN_AFTER_MS = 2600;
const COUNTDOWN_SECONDS = 6;
const POINTER_FADES_AFTER_MS = 3000;
const LEVELS = [
  { id: 'call', name: 'Video calls only', line: 'Can video call me. Can’t see my screen.', rank: 0 },
  { id: 'see', name: 'Can see my screen', line: 'Sees my screen when I share it.', rank: 1 },
  { id: 'help', name: 'Can help on my screen', line: 'Sees and taps my screen when I say yes.', rank: 2 },
];
const RELATION = { Susan: 'Your daughter', David: 'Your son', Lily: 'Your granddaughter' };
const AWAY = ['Lily'];
const HELPERS = ['Susan', 'David'];
const FINAL_WORDS = /^(submit|sign in|book ride|check out|hire|go to|place order|pay|send|approve|allow|delete|share my screen|let \w+ help|answer|end call|cancel order|cancel ride|cancel visit|report a problem|keep it|get another car|book with)/i;
const HER_ANSWERS = /^(ask susan|i did it|not today|yes|no|no, nothing came|some are missing|take it off|they’ve left|i’m coming out|i need a minute|they’re here|they didn’t come)\b/i;
const FINAL_TARGETS = /^(submit|signin|password|username|share-yes|allow-level|call-answer|rides-out|rides-minute|sv-here)/;

const MARGARET_SCENE = { wall: ['#EFE2D2', '#D3BFA7'], light: 'rgba(255,246,226,.95)', shirt: '#7E6AA3', skin: '#EBC6AE', shade: '#D3A78C', hair: '#E2DED8' };

const calling = {
  setUp: true,
  family: [...FAMILY],
  helpStaffed: true,
  permissions: {
    Susan: { see: false, control: false },
    David: { see: false, control: false },
    Lily: { see: false, control: false },
    [GRACE_HELP]: { see: true, control: false },
  },
  changed: { Susan: 'Default off. Change it any time.', David: 'Default off. Change it any time.' },
  plan: 'Together',
  missed: null,
  missedSaid: false,
  photo: 'initial',
  proposedPhoto: false,
  photoStep: null,
  call: null,
  share: null,
  pointer: null,
  serial: 0,
  graceQuieted: null,
  resumeAfter: null,
  graceWasPaused: false,
  graceWasOpen: false,
  graceCompact: false,
  ringer: null,
  ticker: 0,
};

const ensurePerms = (name) => {
  if (!calling.permissions[name]) calling.permissions[name] = { see: false, control: false };
  return calling.permissions[name];
};
const canSeeScreen = (name) => REMOTE_CONTROL_ON && !!ensurePerms(name).see;
const canControlScreen = (name) => REMOTE_CONTROL_ON && !!ensurePerms(name).control;
const levelOf = (name) => (canControlScreen(name) ? LEVELS[2] : canSeeScreen(name) ? LEVELS[1] : LEVELS[0]);
const summaryOf = (name) => {
  const companion = LAYER.need('companion');
  const cal = !!(companion && companion.seesCalendar && companion.seesCalendar(name));
  const parts = [];
  if (canSeeScreen(name)) parts.push('Sees my screen');
  if (canControlScreen(name)) parts.push('Controls my screen');
  if (cal) parts.push('Sees my calendar');
  if (!parts.length) return CALLING_ON ? 'Video calls only' : 'No screen access';
  return parts.join(' · ');
};
const minutesNow = () => {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
};
const listWords = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);
const live = () => calling.call && calling.call.phase === 'live';
const elapsedText = () => {
  const seconds = Math.max(0, Math.floor((Date.now() - calling.call.startedAt) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};
const callable = () => (calling.setUp ? calling.family : []);
const inCallCount = () => 1 + calling.call.members.length + calling.call.joining.length;
const addable = () => callable().filter((name) => !calling.call.members.includes(name) && !calling.call.joining.includes(name));
const canAdd = () => live() && inCallCount() < MAX_IN_CALL && addable().length > 0;
const speakerOf = (current) => (current.members.includes(current.speaker) ? current.speaker : current.members[0]);
const todaysVisit = () => {
  const now = minutesNow();
  return X.cal.events.find((event) => event.video && G.sameD(event.day, G.D0) && now <= event.start + 60) || null;
};

function avatarOf(name, size) {
  if (name === GRACE_HELP) return `<span class="a-av gx-call-help-av" style="width:${size}px;height:${size}px">${axi('headset', Math.round(size * 0.46), 2)}</span>`;
  return LAYER.avatar(name, size);
}

function margaretPhoto(size) {
  if (calling.photo === 'portrait') return `<span class="a-av" style="width:${size}px;height:${size}px">${portrait('face')}</span>`;
  return G.av('M:var(--gx-avatar-1)', size);
}

function portrait(frame) {
  const k = MARGARET_SCENE;
  const box = { land: '14 6 132 100', face: '56 24 48 48' }[frame];
  return `<svg viewBox="${box}" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" aria-hidden="true"><defs><linearGradient id="gxWall${frame}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${k.wall[0]}"/><stop offset="1" stop-color="${k.wall[1]}"/></linearGradient></defs><rect x="0" y="0" width="160" height="160" fill="url(#gxWall${frame})"/><circle cx="30" cy="30" r="40" fill="${k.light}" opacity=".6"/><path d="M22 300V108c4-22 30-31 58-31s54 9 58 31v192z" fill="${k.shirt}"/><path d="M72 62h16v17c-5 4-11 4-16 0z" fill="${k.shade}"/><ellipse cx="80" cy="50" rx="16.5" ry="20.5" fill="${k.skin}"/><circle cx="71" cy="57" r="3.2" fill="#E58C74" opacity=".22"/><circle cx="89" cy="57" r="3.2" fill="#E58C74" opacity=".22"/><ellipse cx="74" cy="50" rx="1.5" ry="1.9" fill="#3A2A26"/><ellipse cx="86" cy="50" rx="1.5" ry="1.9" fill="#3A2A26"/><path d="M75.6 61q4.4 3.2 8.8 0" stroke="#9A4E44" stroke-width="1.2" fill="none" stroke-linecap="round"/><path d="M62.6 50c-3.2-18 6.4-30 17.4-30s20.6 12 17.4 30c-1-7-3.6-12-7.6-14-4.4 3-13.2 4-20.4 1.6-3.6 3-6.2 7.4-6.8 12.4z" fill="${k.hair}"/><g fill="rgba(255,255,255,.12)" stroke="#6B5A7E" stroke-width=".9"><circle cx="74" cy="50.3" r="4.4"/><circle cx="86" cy="50.3" r="4.4"/></g><path d="M78.4 50h3.2" stroke="#6B5A7E" stroke-width=".9"/></svg>`;
}

function selfView(extraClass) {
  const current = calling.call;
  const cameraOff = current && current.cameraOff;
  const muted = current && current.muted;
  const label = `You${cameraOff ? ', camera off' : ''}${muted ? ', muted' : ''}`;
  const inner = cameraOff ? `<span class="gx-call-self-off">${margaretPhoto(76)}</span>` : portrait('land');
  return `<div class="gx-call-self ${extraClass || ''}" role="img" aria-label="${label}">${inner}${muted ? `<span class="gx-call-self-muted">${axi('micOff', 22, 2.4)}</span>` : ''}</div>`;
}

function later(ms, run) {
  const serial = calling.serial;
  setTimeout(() => {
    if (serial !== calling.serial) return;
    run();
    G.render();
  }, ms);
}

function startRing() {
  stopRing();
  if (X.muted || !X.vol) return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  const context = new AudioContextClass();
  const gain = context.createGain();
  gain.gain.value = 0.05 * (X.vol / 100);
  gain.connect(context.destination);
  const chime = () => {
    [659, 523].forEach((frequency, index) => {
      const tone = context.createOscillator();
      tone.frequency.value = frequency;
      tone.connect(gain);
      tone.start(context.currentTime + index * 0.35);
      tone.stop(context.currentTime + index * 0.35 + 0.3);
    });
  };
  chime();
  calling.ringer = { context, timer: setInterval(chime, 2400) };
}

function stopRing() {
  if (!calling.ringer) return;
  clearInterval(calling.ringer.timer);
  calling.ringer.context.close();
  calling.ringer = null;
}

function startTicker() {
  clearInterval(calling.ticker);
  calling.ticker = setInterval(() => {
    if (!live()) {
      clearInterval(calling.ticker);
      return;
    }
    const text = elapsedText();
    document.querySelectorAll('[data-gx-elapsed]').forEach((element) => {
      element.textContent = text;
    });
  }, 1000);
}

function pauseGrace(tag) {
  const state = S.g && S.g.state;
  if (state === 'acting' || state === 'working') {
    $('lcB').click();
    calling.graceWasPaused = true;
  }
  if (calling.graceWasPaused && !$('scur').hidden) $('scurTag').textContent = tag;
}

function quietGrace() {
  silenceGrace();
  if (calling.graceQuieted) return;
  calling.graceQuieted = { sound: S.sound, mic: S.mic };
  S.sound = false;
  S.mic = false;
}

function silenceGrace() {
  if (S.g && S.g.state === 'speaking') G.interrupt(true);
  G.stopTTS();
}

function restoreGrace() {
  if (!calling.graceQuieted) return;
  S.sound = calling.graceQuieted.sound;
  S.mic = calling.graceQuieted.mic;
  calling.graceQuieted = null;
}

function freshCall(fields) {
  calling.serial += 1;
  calling.share = null;
  calling.pointer = null;
  calling.call = { phase: 'calling', direction: 'out', who: null, wantsScreen: false, members: [], joining: [], muted: false, cameraOff: false, startedAt: 0, minimised: false, picker: false, joinAsk: null, note: null, reconnecting: null, dropped: null, speaker: null, ...fields };
}

function clearMissed(name) {
  if (calling.missed && calling.missed.who === name) calling.missed = null;
}

function place(name) {
  if (!CALLING_ON || !calling.setUp || !callable().concat(calling.helpStaffed ? [GRACE_HELP] : []).includes(name)) return;
  if (!X.online) {
    G.notice({ i: axi('wifi', 30, 2.2), c: '', t: 'Video calls need the internet.', l: '', b: [], x: 'ntcx' });
    return;
  }
  if (live()) {
    invite(name, null);
    calling.call.minimised = false;
    return;
  }
  clearMissed(name);
  freshCall({ phase: 'calling', direction: 'out', who: name });
  holdReadBack();
  if (S.open) G.hideGrace();
  if (answersOnCompanion(name)) later(DELIVERED_AFTER_MS, () => {
    if (calling.call.phase === 'calling') calling.call.phase = 'ringing';
  });
  if (AWAY.includes(name) || answersOnCompanion(name)) later(answersOnCompanion(name) ? RING_FOR_MS : NO_ANSWER_AFTER_MS, () => {
    if (calling.call.phase !== 'live') calling.call.phase = 'unanswered';
  });
  else later(ANSWER_AFTER_MS, () => goLive([name]));
}

function answersOnCompanion(name) {
  return name === 'Susan' && !!document.getElementById('gxPhoneScreen');
}

function goLive(members) {
  stopRing();
  const current = calling.call;
  current.phase = 'live';
  if (members.includes(GRACE_HELP)) current.agent = HELP_AGENT;
  current.members = members.slice();
  current.speaker = members[0];
  current.startedAt = Date.now();
  members.forEach(clearMissed);
  startTicker();
}

function incoming(name, wantsScreen, quiet) {
  if (!CALLING_ON || !calling.setUp || calling.call) return;
  const asked = REMOTE_CONTROL_ON && wantsScreen ? (wantsScreen === 'help' ? 'help' : 'see') : null;
  calling.interrupted = { view: S.view, slideshow: !!$('ahdr').querySelector('[data-ax="gx-slideshow-stop"]') };
  freshCall({ phase: 'incoming', direction: 'in', who: name, wantsScreen: asked, quiet: !!quiet });
  if (!quiet) ringAloud();
  later(RING_FOR_MS, () => {
    if (calling.call.phase === 'incoming') missedFrom(name);
  });
}

function ringAloud() {
  calling.call.quiet = false;
  pauseGrace('Paused for a call');
  silenceGrace();
  startRing();
}

function returnToInterrupted() {
  const back = calling.interrupted;
  calling.interrupted = null;
  if (!back || !back.slideshow || S.view !== back.view) return;
  queueMicrotask(() => LAYER.run('slideshow'));
}

function missedFrom(name, declined) {
  stopRing();
  calling.serial += 1;
  calling.call = null;
  restoreGrace();
  returnToInterrupted();
  calling.missed = { who: name, at: minutesNow(), seen: false, declined: !!declined };
  calling.missedSaid = false;
}

function answer(withScreen) {
  const current = calling.call;
  if (!current || current.phase !== 'incoming') return;
  holdReadBack();
  if (S.open) G.hideGrace();
  goLive([current.who]);
  if (!current.wantsScreen || !withScreen) return;
  askToShare(current.who, false, current.wantsScreen);
  if (!calling.share) return;
  calling.share.phase = 'on';
  current.minimised = true;
  if (S.view === 'video') S.view = 'home';
}

function holdReadBack() {
  const g = S.g;
  const text = g && g.text;
  calling.resumeAfter = S.open && text && (X.guide || S.guide || S.resume || (g.chips && g.chips.length) || (!S.expanded && S.view !== 'home')) ? { view: S.view, text, chips: g.chips || null, guide: X.guide, siteGuide: S.guide } : null;
}

function resumeReadBack() {
  const back = calling.resumeAfter;
  calling.resumeAfter = null;
  if (!back || S.view !== back.view) return;
  if (S.resume) G.openGrace();
  else LAYER.grace(`Where we left off: ${back.text}`, back.chips);
  G.setExpanded(false);
  X.guide = back.guide;
  S.guide = back.siteGuide;
  G.render();
}

function endCall() {
  if (calling.share) stopSharing();
  stopRing();
  clearInterval(calling.ticker);
  calling.serial += 1;
  calling.call = null;
  calling.share = null;
  calling.pointer = null;
  restoreGrace();
  resumeReadBack();
  returnToInterrupted();
}

function invite(name, addedBy) {
  const current = calling.call;
  if (!live() || current.members.includes(name) || current.joining.includes(name) || inCallCount() >= MAX_IN_CALL) return;
  current.joining.push(name);
  current.picker = false;
  current.joinAsk = null;
  current.note = addedBy ? { text: `${addedBy} added ${name}`, until: Date.now() + 3000 } : null;
  if (addedBy) later(3000, () => {
    if (calling.call.note && calling.call.note.until <= Date.now()) calling.call.note = null;
  });
  later(JOIN_AFTER_MS, () => {
    const now = calling.call;
    if (!now || !now.joining.includes(name)) return;
    now.joining = now.joining.filter((entry) => entry !== name);
    now.members.push(name);
    now.speaker = name;
    clearMissed(name);
  });
}

function dropConnection(name) {
  const current = calling.call;
  if (!live() || !current.members.includes(name)) return;
  current.reconnecting = name;
  later(4000, () => {
    const now = calling.call;
    if (!now || now.reconnecting !== name) return;
    now.reconnecting = null;
    now.members = now.members.filter((entry) => entry !== name);
    if (calling.share && calling.share.by === name) calling.share = null;
    if (!now.members.length && !now.joining.length) {
      now.phase = 'dropped';
      now.dropped = name;
      clearInterval(calling.ticker);
      return;
    }
    now.note = { text: `${name}’s connection dropped`, again: name, until: Infinity };
  });
}

function grantedLevel(name, asked) {
  const level = levelOf(name).id;
  return asked === 'see' && level === 'help' ? 'see' : level;
}

function askToShare(name, managed, asked) {
  if (!REMOTE_CONTROL_ON || !live() || !calling.call.members.includes(name) || levelOf(name).rank < 1) return;
  calling.share = { by: name, level: levelOf(name).id, asked: managed ? levelOf(name).id : grantedLevel(name, asked || 'see'), phase: managed ? 'countdown' : 'asking', left: COUNTDOWN_SECONDS, control: false, wantsControl: false };
  if (managed) countdown();
}

function beginControl(share) {
  share.control = true;
  share.wantsControl = false;
  pauseGrace(`Paused while ${share.by} helps`);
}

function isManagedHelper(name) {
  return calling.plan === 'Managed' && name === 'Susan';
}

function countdown() {
  later(1000, () => {
    const share = calling.share;
    if (!share || share.phase !== 'countdown') return;
    share.left -= 1;
    if (share.left > 0) countdown();
    else {
      share.phase = 'on';
      showHerScreen();
    }
  });
}

function showHerScreen() {
  if (!stageShowing()) return;
  calling.call.minimised = true;
  if (S.view === 'video') S.view = 'home';
}

function shareMyScreen() {
  if (!REMOTE_CONTROL_ON || !live()) return;
  if (calling.share && calling.share.phase !== 'on') {
    calling.share.phase = 'on';
    showHerScreen();
    return;
  }
  const viewer = calling.call.members.find((name) => levelOf(name).rank >= 1);
  if (!viewer) {
    const names = listWords(calling.call.members);
    inform({ i: axi('lock', 30, 2.2), c: '', t: `${names} can only video call you`, l: 'You can change this in Settings, People who help.' });
    return;
  }
  calling.share = { by: viewer, level: levelOf(viewer).id, asked: levelOf(viewer).id, phase: 'on', left: 0, control: false, wantsControl: false };
  showHerScreen();
}

function stopSharing() {
  const share = calling.share;
  calling.share = null;
  calling.pointer = null;
  if (share) clearTold(`${share.by} is tapping`);
  if (share && share.control) giveBackNotice(share.by);
}

function stageShowing() {
  return !!(live() && !calling.call.minimised && !S.open);
}

function inform(shown, ms) {
  if (stageShowing()) {
    calling.call.note = { text: shown.t, line: shown.l || '', icon: shown.i, button: shown.b && shown.b[0], until: Date.now() + (ms || 8000) };
    later(ms || 8000, () => {
      if (calling.call && calling.call.note && calling.call.note.until <= Date.now()) calling.call.note = null;
    });
    return;
  }
  LAYER.tell(shown, ms);
}

function clearTold(title) {
  if (X.ntc && X.ntc.t === title) G.notice(null, 0);
}

function askBeforeHelpingAgain(share) {
  if (!isManagedHelper(share.by)) share.asked = 'see';
}

function giveBackNotice(name) {
  clearTold(`${name} is tapping`);
  if (!calling.graceWasPaused) return;
  calling.graceWasPaused = false;
  inform({ i: axi('sparkle', 30, 2.2), c: '', t: `${name} gave the screen back to you`, l: 'Grace stopped while they helped.', b: [['Start Grace again', 'gx-call-grace-resume', 1]] }, 12000);
}

function screenKindOf() {
  if (S.view === 'passwords') return 'PasswordsScreen';
  if (S.view === 'settings' && X.set.page === 'People who help') return 'AccessSettings';
  if (document.querySelector('#gxSheet .a-dlg, #axScrim .a-dlg')) return 'ConsentDialog';
  if (S.view === 'browser' && !S.browserClosed) {
    if (S.page === 'signin') return 'PasswordsScreen';
    if (S.page === 'pay' || S.page === 'review') return 'PaymentScreen';
    return 'OrdinaryScreen';
  }
  if (S.view === 'documents' && LAYER.isProtected()) return 'DocumentScreen';
  if (LAYER.isProtected()) return 'PrivateScreen';
  return 'OrdinaryScreen';
}

const screenHidden = () => LAYER.isProtected();

function isTabletOnly(element) {
  if (!element) return true;
  if (element.closest('#gxOverlay, #gxSheet, #gxCallStage, #gxRailTile, #axScrim, .gx-people')) return true;
  const target = element.closest('[data-t]');
  if (target && FINAL_TARGETS.test(target.dataset.t)) return true;
  if (element.closest('[data-final]')) return true;
  const words = (element.closest('button, [role="button"], .a-row') || element).textContent.trim();
  return FINAL_WORDS.test(words) || HER_ANSWERS.test(words);
}

function pointTargets() {
  const screen = $('screen').getBoundingClientRect();
  const onStage = stageShowing();
  return [...document.querySelectorAll(onStage ? '#gxCallStage [data-t]' : '#screen [data-t], #home .hgrid > .lc')].filter((element) => {
    if (element.closest(onStage ? '[hidden]' : '#gxOverlay, #gxCallStage, #gxRailTile, #rail, #gwin, [hidden]')) return false;
    const box = element.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && box.left >= screen.left && box.right <= screen.right + 1 && box.top >= screen.top && box.bottom <= screen.bottom + 1 && getComputedStyle(element).visibility !== 'hidden';
  });
}

function centreOf(element) {
  const screen = $('screen').getBoundingClientRect();
  const scale = screen.width / 1280;
  const box = element.getBoundingClientRect();
  return { x: (box.left + box.width / 2 - screen.left) / scale, y: (box.top + box.height / 2 - screen.top) / scale };
}

function spotOf(tap) {
  return { x: (Math.min(100, Math.max(0, tap.x)) / 100) * 1280, y: (Math.min(100, Math.max(0, tap.y)) / 100) * 800 };
}

function elementAt(spot) {
  const screen = $('screen').getBoundingClientRect();
  const scale = screen.width / 1280;
  const found = document.elementFromPoint(screen.left + spot.x * scale, screen.top + spot.y * scale);
  return found && found.closest('#screen') ? found.closest('button, [role="button"], [data-ax], [data-t], a, input, .lc') : null;
}

function pointAt(element, tapped, spot) {
  const { x, y } = spot || centreOf(element);
  const name = calling.share.by;
  const tag = tapped === 'refused' ? 'Only you can tap this' : calling.share.control ? `${name} is tapping` : name;
  const selector = !element ? null : element.dataset.t ? `[data-t="${element.dataset.t}"]` : element.dataset.app ? `#home .hgrid > .lc[data-app="${element.dataset.app}"]` : null;
  calling.pointer = { x, y, tag, tapped: !!tapped, refused: tapped === 'refused', element, selector, serial: (calling.pointer ? calling.pointer.serial : 0) + 1 };
  const serial = calling.pointer.serial;
  setTimeout(() => {
    if (calling.pointer && calling.pointer.serial === serial) {
      calling.pointer = null;
      G.render();
    }
  }, POINTER_FADES_AFTER_MS + 400);
}

const quietCause = () => 'Quiet hours are on';

const helper = {
  calls: (name, wantsScreen, quiet) => incoming(name || 'Susan', wantsScreen, quiet),
  ringsAnyway: () => {
    if (calling.call && calling.call.phase === 'incoming' && calling.call.quiet) ringAloud();
  },
  hangsUp: () => {
    if (calling.call && calling.call.phase === 'incoming') missedFrom(calling.call.who);
  },
  missedCall: (name) => {
    if (!calling.call) missedFrom(name || 'David');
  },
  asks: (name, asked) => {
    const who = name || (calling.call && calling.call.members.find((member) => levelOf(member).rank >= 1));
    askToShare(who, isManagedHelper(who), asked || 'see');
  },
  answers: () => {
    const current = calling.call;
    if (current && current.direction === 'out' && current.phase !== 'live' && answersOnCompanion(current.who)) goLive([current.who]);
  },
  declines: () => {
    const current = calling.call;
    if (current && current.direction === 'out' && current.phase !== 'live') current.phase = 'unanswered';
  },
  startsManaged: () => askToShare('Susan', true),
  points: (tap) => {
    const share = calling.share;
    if (!share || share.phase !== 'on' || screenHidden()) return;
    if (tap) {
      pointAt(null, false, spotOf(tap));
      return;
    }
    const targets = pointTargets();
    if (!targets.length) return;
    share.cursor = ((share.cursor === undefined ? -1 : share.cursor) + 1) % targets.length;
    pointAt(targets[share.cursor], false);
  },
  takesControl: () => {
    const share = calling.share;
    if (!REMOTE_CONTROL_ON || !share || share.phase !== 'on' || share.level !== 'help' || screenHidden()) return;
    if (share.asked !== 'help') {
      share.wantsControl = true;
      return;
    }
    beginControl(share);
  },
  taps: (tap) => {
    const share = calling.share;
    if (!REMOTE_CONTROL_ON || !share || !share.control || screenHidden()) return;
    const spot = tap ? spotOf(tap) : null;
    const pointed = calling.pointer;
    const element = spot ? elementAt(spot) : pointed && pointed.element ? (pointed.element.isConnected ? pointed.element : pointed.selector && document.querySelector(pointed.selector)) : pointTargets()[0];
    if (!element) {
      if (spot) pointAt(null, true, spot);
      return;
    }
    if (isTabletOnly(element)) {
      pointAt(element, 'refused', spot);
      return;
    }
    pointAt(element, true, spot);
    element.click();
  },
  longPress: (tap) => {
    const share = calling.share;
    if (!REMOTE_CONTROL_ON || !share || !share.control || screenHidden()) return;
    const spot = tap ? spotOf(tap) : null;
    const element = spot ? elementAt(spot) : pointTargets()[0];
    if (element && isTabletOnly(element)) {
      pointAt(element, 'refused', spot);
      return;
    }
    pointAt(element || null, true, spot);
    if (calling.pointer) calling.pointer.tag = `${share.by} held here`;
    if (element) {
      element.dispatchEvent(new Event('contextmenu', { bubbles: true, cancelable: true }));
      element.focus && element.focus();
    }
  },
  scroll: (direction) => {
    const share = calling.share;
    if (!REMOTE_CONTROL_ON || !share || !share.control || screenHidden()) return;
    const delta = direction === 'up' ? -240 : 240;
    const scroller = S.view === 'browser' ? $('site') : S.view === 'home' ? $('home') : $('apg');
    if (scroller && typeof scroller.scrollBy === 'function') scroller.scrollBy({ top: delta, behavior: 'smooth' });
    pointAt(null, true, { x: 640, y: direction === 'up' ? 240 : 560 });
    if (calling.pointer) calling.pointer.tag = `${share.by} scrolled ${direction === 'up' ? 'up' : 'down'}`;
  },
  typeText: (text) => {
    const share = calling.share;
    if (!REMOTE_CONTROL_ON || !share || !share.control || screenHidden()) return false;
    const value = String(text || '');
    if (!value) return false;
    const target = document.activeElement && document.activeElement.closest && document.activeElement.closest('#screen input, #screen textarea')
      ? document.activeElement
      : document.querySelector('#screen input:not([type="password"]):not([disabled]), #screen textarea:not([disabled])');
    if (!target || target.type === 'password' || /password|pin|card|cvv|routing/i.test(`${target.name || ''} ${target.id || ''} ${target.getAttribute('aria-label') || ''}`)) {
      pointAt(target || null, 'refused', { x: 640, y: 400 });
      return false;
    }
    target.focus();
    target.value = `${target.value || ''}${value}`;
    target.dispatchEvent(new Event('input', { bubbles: true }));
    pointAt(target, true);
    if (calling.pointer) calling.pointer.tag = `${share.by} typed`;
    return true;
  },
  pressKey: (key) => {
    const share = calling.share;
    if (!REMOTE_CONTROL_ON || !share || !share.control || screenHidden()) return;
    if (key === 'Home') {
      S.view = 'home';
      G.render();
      return;
    }
    if (key === 'Back') {
      const backBtn = document.querySelector('#ahdr [data-ax="back"], #ahdr [data-ax^="gx-"][data-ax*="back"], #bwin [data-b="back"]');
      if (backBtn && !isTabletOnly(backBtn)) backBtn.click();
      else {
        S.view = 'home';
        G.render();
      }
      return;
    }
    const target = document.activeElement && document.activeElement.closest && document.activeElement.closest('#screen input, #screen textarea')
      ? document.activeElement
      : null;
    if (key === 'Backspace' && target && target.type !== 'password') {
      target.value = String(target.value || '').slice(0, -1);
      target.dispatchEvent(new Event('input', { bubbles: true }));
      pointAt(target, true);
      return;
    }
    if (key === 'Enter' && target && target.type !== 'password') {
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      pointAt(target, true);
    }
  },
  givesBack: () => {
    const share = calling.share;
    if (!share || !share.control) return;
    share.control = false;
    askBeforeHelpingAgain(share);
    calling.pointer = null;
    giveBackNotice(share.by);
  },
  stopsSeeing: () => stopSharing(),
  adds: (by, name) => invite(name, by),
  asksToJoin: (name) => {
    if (live() && !calling.call.members.includes(name) && inCallCount() < MAX_IN_CALL) calling.call.joinAsk = name;
  },
  drops: (name) => dropConnection(name),
  plansVisit: (name) => {
    const who = name || 'Susan';
    X.cal.events = X.cal.events.filter((event) => !event.video);
    const next = (Math.floor(minutesNow() / 60) + 1) * 60;
    const late = next >= QUIET_FROM;
    const start = late || next < QUIET_UNTIL ? VISIT_AFTER_QUIET : next;
    X.cal.events.push({ id: 'gx-visit', title: `Video visit with ${who}`, day: late ? G.addD(G.D0, 1) : G.D0, start, end: start + 30, where: `${who} will video call you`, remind: '10 minutes before', repeat: 'Never', video: who });
  },
  suggestsPhoto: () => {
    calling.proposedPhoto = true;
  },
  withdrawsPhoto: () => {
    calling.proposedPhoto = false;
    if (calling.photoStep === 'proposed') calling.photoStep = null;
  },
  suggestedPhoto: (size) => `<span class="a-av" style="width:${size}px;height:${size}px">${portrait('face')}</span>`,
};

function cardBody(ctx) {
  const current = calling.call;
  const ringed = (name) => (ctx.online && current && current.members.includes(name) ? ' gx-call-ring-ok' : calling.missed && calling.missed.who === name ? ' gx-call-ring-warn' : '');
  const faces = callable().slice(0, 3).map((name) => `<span class="gx-call-card-face"><span class="gx-call-ring${ringed(name)}">${avatarOf(name, ctx.compact ? 64 : 120)}</span><span>${esc(name)}</span></span>`).join('');
  const visit = ctx.compact ? null : todaysVisit();
  return `<div class="gx-call-card-faces${ctx.compact ? ' gx-call-card-compact' : ''}">${faces}</div>${visit ? LAYER.ui.quietLine(`Video visit with ${visit.video} · ${tLab(visit.start)}`, 'video') : ''}`;
}

const missedTitle = (missed) => (missed.declined ? `${missed.who} called · ${tLab(missed.at)}` : `Missed call from ${missed.who} · ${tLab(missed.at)}`);

function cardStatus(ctx) {
  const current = calling.call;
  if (ctx.online && current && current.phase === 'live') return `On a call with ${listWords(current.members)}`;
  if (ctx.online && current && (current.phase === 'calling' || current.phase === 'ringing') && current.direction === 'out') return `Calling ${current.who}…`;
  if (calling.missed) return missedTitle(calling.missed);
  const visit = todaysVisit();
  if (visit && ctx.compact) return `Video visit with ${visit.video} at ${tLab(visit.start)}`;
  return listWords(callable());
}

if (CALLING_ON) LAYER.card('video', {
  glance(ctx) {
    if (!calling.setUp) return LAYER.ui.notSetUpCard(ctx, '', `<div class="gx-ghost gx-call-card-faces${ctx.compact ? ' gx-call-card-compact' : ''}" aria-hidden="true">${'<span class="gx-ghost-mark gx-call-ghost-face"></span>'.repeat(3)}</div>`);
    if (!callable().length) return { status: 'No one to call yet', body: LAYER.ui.ghost(true, 3) + LAYER.ui.quietLine('Susan can add family from her phone.') };
    const status = cardStatus(ctx);
    const visit = todaysVisit();
    const plain = !calling.missed && !(calling.call && ['live', 'calling', 'ringing'].includes(calling.call.phase));
    return { status, body: cardBody(ctx), label: visit && plain && ctx.online ? `Video calling: Video visit with ${visit.video} at ${tLab(visit.start)}` : undefined };
  },
});

const helpOpensWords = () => `opens ${minutesNow() >= HELP_OPENS_AT ? 'tomorrow ' : ''}at ${tLab(HELP_OPENS_AT)}`;

function faceLine(name) {
  const missed = calling.missed && calling.missed.who === name;
  const visit = todaysVisit();
  if (!X.online) return name === GRACE_HELP ? 'Needs the internet' : '';
  if (name === GRACE_HELP) return calling.helpStaffed ? 'Help with the tablet' : `Closed now · ${helpOpensWords()}`;
  if (missed) return `${calling.missed.declined ? 'Called' : 'Missed call'} ${tLab(calling.missed.at)}`;
  return visit && visit.video === name ? `Visit at ${tLab(visit.start)}` : '';
}

function faceButton(name) {
  const missed = calling.missed && calling.missed.who === name;
  const unstaffed = name === GRACE_HELP && !calling.helpStaffed;
  const off = unstaffed || !X.online;
  const line = faceLine(name);
  const label = !X.online ? `${name}: video calls need the internet` : unstaffed ? `${name}: closed now, ${helpOpensWords()}` : missed ? `Video call ${name}. ${calling.missed.declined ? 'Called' : 'Missed call'} at ${tLab(calling.missed.at)}` : `Video call ${name}`;
  const storyAttr = name === GRACE_HELP
    ? `data-story='spec/shared/calling.md, "Story: Get help from Grace Help"' data-quint="placeCall"`
    : `data-story='spec/shared/calling.md, "Story: Call someone from the tablet"' data-quint="placeCall"`;
  return `<button class="gx-call-face${off ? ' gx-call-face-off' : ''}" data-ax="gx-call-place:${esc(name)}" data-t="call-${esc(name.replace(/\s+/g, '-'))}" ${storyAttr} aria-label="${esc(label)}"${off ? ' aria-disabled="true"' : ''}><span class="gx-call-ring">${avatarOf(name, 200)}</span><span class="gx-call-face-name">${esc(name)}</span>${line ? `<span class="gx-call-face-line">${esc(line)}</span>` : ''}</button>`;
}

function helpRow() {
  const off = !X.online || !calling.helpStaffed;
  return `<button class="a-row gx-call-help-row${off ? ' gx-call-face-off' : ''}" data-ax="gx-call-place:${esc(GRACE_HELP)}" data-t="call-Grace-Help" data-story='spec/shared/calling.md, "Story: Get help from Grace Help"' data-quint="placeCall"${off ? ' aria-disabled="true"' : ''}><span class="gx-grace-mark">${axi('headset', 28, 2)}</span><div style="min-width:0"><div class="a-ttl">${esc(GRACE_HELP)}</div><div class="a-sub">${esc(faceLine(GRACE_HELP))}</div></div></button>`;
}

function videoApp() {
  if (!calling.setUp) return LAYER.ui.notSetUpPage('video');
  if (live() && !S.open) calling.call.minimised = false;
  const offline = X.online ? '' : LAYER.ui.quietLine('Video calls need the internet.', 'wifi');
  const faces = `<div class="gx-call-faces">${[...callable(), GRACE_HELP].map(faceButton).join('')}</div>`;
  const askRow = X.online ? LAYER.ui.askRow('Ask Grace to call someone', 'gx-call-ask-grace') : '';
  if (!callable().length) return `${offline}${LAYER.ui.empty({ icon: 'video', title: 'No one to call yet', line: 'Susan can add family from her phone.' })}${helpRow()}`;
  return `${offline}${faces}${askRow}`;
}

if (CALLING_ON) LAYER.view('video', {
  title: 'Video calling',
  icon: 'video',
  render: videoApp,
  greeting: () => {
    const current = calling.call;
    if (!current || !['calling', 'ringing', 'live'].includes(current.phase)) return '';
    return { text: current.phase === 'live' ? `You’re on a call with ${current.who}. To call someone else, tap End call first.` : `You’re calling ${current.who} now. To call someone else, tap Cancel first.`, point: 'call-end' };
  },
  state: () => {
    if (!calling.setUp) return 'Video calling: not set up.';
    const missed = calling.missed ? ` ${missedTitle(calling.missed)}.` : '';
    return `Video calling: Margaret can call ${listWords(callable()) || 'no one yet'}, and Grace Help for help with the tablet.${missed}`;
  },
});

function tile(name) {
  const current = calling.call;
  const joining = current.joining.includes(name);
  const reconnecting = current.reconnecting === name;
  const speaking = !joining && !reconnecting && current.members.length > 1 && speakerOf(current) === name;
  const agent = name === GRACE_HELP && current.agent;
  const shown = agent ? `${current.agent} · ${GRACE_HELP}` : name;
  const video = name === 'Susan' && !joining ? `<span class="gx-call-tile-video" aria-hidden="true"><span class="gx-call-tile-blur">${G.av('susan', 0)}</span><span class="gx-call-tile-photo">${G.av('susan', 0)}</span></span>` : `<span class="gx-call-tile-face">${agent ? LAYER.avatar(current.agent, 180) : avatarOf(name, 180)}</span>`;
  const state = joining ? 'Calling…' : reconnecting ? 'Reconnecting…' : '';
  return `<div class="gx-call-tile${speaking ? ' gx-call-speaking' : ''}${joining || reconnecting ? ' gx-call-dim' : ''}" role="img" aria-label="${esc(shown)}${state ? `, ${state.replace('…', '')}` : ''}${speaking ? ', speaking' : ''}">${video}${reconnecting ? '<span class="gx-call-tile-spin" aria-hidden="true"></span>' : ''}<span class="gx-call-tile-name">${esc(shown)}${state ? ` · ${state}` : ''}</span></div>`;
}

function callBar(withControls) {
  const current = calling.call;
  if (!withControls) return `<div class="gx-call-bar"><button class="pill main gx-call-end-button" data-ax="gx-call-end" data-t="call-end" aria-label="${esc(`Cancel the call to ${current.who}`)}">${axi('callEnd', 24, 2.2)}Cancel</button></div>`;
  const sharing = calling.share && calling.share.phase === 'on';
  const support = current.members.includes(GRACE_HELP);
  const shareStoryAttr = sharing
    ? `data-story='spec/shared/calling.md, "Story: Stop sharing at once and keep talking"' data-quint="stopSharing"`
    : `data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="startSharing"`;
  return `<div class="gx-call-bar">
<button class="pill main${current.muted ? ' gx-call-pressed' : ''}" data-ax="gx-call-mute" data-t="call-mute" data-story='spec/shared/calling.md, "Story: Answer a call"' data-quint="setMic" aria-pressed="${current.muted}">${axi(current.muted ? 'micOff' : 'mic', 24, 2.2)}${current.muted ? 'Unmute' : 'Mute'}</button>
${support ? '' : `<button class="pill main${current.cameraOff ? ' gx-call-pressed' : ''}" data-ax="gx-call-camera" data-t="call-camera" data-story='spec/shared/calling.md, "Story: Answer a call"' data-quint="setCamera" aria-pressed="${current.cameraOff}">${axi(current.cameraOff ? 'videoOff' : 'video', 24, 2.2)}${current.cameraOff ? 'Turn camera on' : 'Camera off'}</button>`}
${REMOTE_CONTROL_ON ? `<button class="pill main" data-ax="gx-call-share" data-t="call-share" ${shareStoryAttr}>${axi('screenShare', 24, 2.2)}${sharing ? 'Stop sharing' : 'Share my screen'}</button>` : ''}
${canAdd() && !support ? `<button class="pill main" data-ax="gx-call-add" data-t="call-add" data-story='spec/shared/calling.md, "Story: Call someone from the tablet"' data-quint="invitePerson">${axi('userPlus', 24, 2.2)}Add someone</button>` : ''}
<button class="pill main gx-call-end-button" data-ax="gx-call-end" data-t="call-end" data-story='spec/shared/calling.md, "Story: Answer a call"' data-quint="leaveCall">${axi('callEnd', 24, 2.2)}End call</button></div>`;
}

function callNotes() {
  const current = calling.call;
  const notes = [];
  if (current.joinAsk) notes.push(`<div class="gx-call-note" role="status">${avatarOf(current.joinAsk, 56)}<b>${esc(current.joinAsk)} wants to join</b><button class="a-btn prom" data-ax="gx-call-join-yes" data-t="call-join-yes">Add</button><button class="a-btn" data-ax="gx-call-join-no">Not now</button></div>`);
  if (current.note && current.note.again) notes.push(`<div class="gx-call-note" role="status">${avatarOf(current.note.again, 56)}<b>${esc(current.note.text)}</b><button class="a-btn prom" data-ax="gx-call-place:${esc(current.note.again)}">Video call ${esc(current.note.again)} again</button><button class="a-btn" data-ax="gx-call-note-close">Close</button></div>`);
  else if (current.note && current.note.until > Date.now()) notes.push(`<div class="gx-call-note" role="status">${current.note.icon || axi('userPlus', 28, 2.2)}<span class="gx-call-note-words"><b>${esc(current.note.text)}</b>${current.note.line ? `<span>${esc(current.note.line)}</span>` : ''}</span>${current.note.button ? `<button class="a-btn prom" data-ax="${current.note.button[1]}">${esc(current.note.button[0])}</button>` : ''}</div>`);
  if (current.muted) notes.push(`<div class="gx-call-note gx-call-quiet" role="status">${axi('micOff', 26, 2.2)}<span>${esc(listWords(current.members))} can’t hear you</span></div>`);
  return { count: notes.length, html: notes.length ? `<div class="gx-call-notes">${notes.join('')}</div>` : '' };
}

function picker() {
  return `<div class="a-scrim gx-call-scrim"><div class="a-dlg gx-call-pick" role="dialog" aria-modal="true" aria-labelledby="gxPickTitle"><h2 class="a-h" id="gxPickTitle">Add someone to the call</h2><div class="gx-call-pick-faces">${addable().map((name) => `<button class="gx-call-face gx-call-face-small" data-ax="gx-call-invite:${esc(name)}" data-t="add-${esc(name)}" aria-label="Add ${esc(name)}">${avatarOf(name, 160)}<span class="gx-call-face-name">${esc(name)}</span></button>`).join('')}</div><div class="a-btns"><button class="a-btn" data-ax="gx-call-picker-close">Not now</button></div></div></div>`;
}

function waitScreen(name, words, buttons) {
  return `<div class="gx-call-stage" role="region" aria-label="Video call with ${esc(name)}"><div class="gx-call-wait"><span class="gx-call-wait-face">${words.rings ? '<span class="gx-call-rings" aria-hidden="true"><i></i><i></i><i></i></span>' : ''}${avatarOf(name, 200)}</span><h2>${esc(words.title)}</h2><p role="status">${esc(words.line)}</p>${buttons ? `<div class="gx-call-wait-btns">${buttons}</div>` : ''}</div>${selfView()}${buttons ? '' : callBar(false)}</div>`;
}

function stage() {
  const current = calling.call;
  if (!current || current.phase === 'incoming') return '';
  if (current.phase === 'calling') return waitScreen(current.who, { title: current.who, line: 'Calling…', rings: true });
  if (current.phase === 'ringing') return waitScreen(current.who, { title: current.who, line: 'Ringing', rings: true });
  if (current.phase === 'unanswered') return waitScreen(current.who, { title: `${current.who} didn’t answer`, line: `${current.who}’s phone shows your missed call.` }, `<button class="a-btn prom" data-ax="gx-call-place:${esc(current.who)}">Video call ${esc(current.who)} again</button><button class="a-btn" data-ax="gx-call-end">Close</button>`);
  if (current.phase === 'offline') return waitScreen(current.who, { title: X.cause === 'inet' ? 'Connected, but no internet' : 'Not connected to the internet', line: 'The call ended.' }, `<button class="a-btn prom" data-ax="fixwifi">${X.cause === 'inet' ? 'Get help' : 'Connect'}</button><button class="a-btn" data-ax="gx-call-end">Close</button>`);
  if (current.phase === 'dropped') return waitScreen(current.dropped, { title: `${current.dropped}’s connection dropped`, line: 'The call ended.' }, `<button class="a-btn prom" data-ax="gx-call-place:${esc(current.dropped)}">Video call ${esc(current.dropped)} again</button><button class="a-btn" data-ax="gx-call-end">Close</button>`);
  if (current.minimised || S.open) return '';
  const people = [...current.members, ...current.joining];
  const selfInGrid = people.length === 3;
  const notes = callNotes();
  return `<div class="gx-call-stage" role="region" aria-label="Video call with ${esc(listWords(current.members))}" style="--gx-notes:${notes.count}"><div class="gx-call-tiles gx-call-n${people.length}">${people.map(tile).join('')}${selfInGrid ? selfView('gx-call-self-cell') : ''}</div>${selfInGrid ? '' : selfView()}${notes.html}${callBar(true)}${current.picker ? picker() : ''}</div>`;
}

function incomingScreen() {
  const current = calling.call;
  if (!current || current.phase !== 'incoming' || current.quiet) return '';
  const line = current.wantsScreen === 'help' ? 'wants to help on your screen' : current.wantsScreen ? 'wants to see your screen' : 'Video call';
  const notNow = `<button class="a-btn warn" data-ax="gx-call-decline" data-t="call-decline" data-story='spec/shared/calling.md, "Story: Answer a call"' data-quint="declineCall">${axi('callEnd', 26, 2.2)}Not now</button>`;
  const yes = current.wantsScreen
    ? `<span class="gx-call-incoming-yes"><button class="a-btn" data-ax="gx-call-answer" data-t="call-answer" data-story='spec/shared/calling.md, "Story: Answer a call"' data-quint="answerCall" data-final>${axi('video', 26, 2.2)}Just talk</button><button class="a-btn prom" data-ax="gx-call-answer-share" data-t="call-answer-share" data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="startSharing" data-final>${axi('screenShare', 26, 2.2)}${current.wantsScreen === 'help' ? `Let ${esc(current.who)} help` : 'Share my screen'}</button></span>`
    : `<button class="a-btn prom" data-ax="gx-call-answer" data-t="call-answer" data-story='spec/shared/calling.md, "Story: Answer a call"' data-quint="answerCall" data-final>${axi('video', 26, 2.2)}Answer</button>`;
  return `<div class="gx-call-incoming" role="dialog" aria-modal="true" aria-labelledby="gxIncomingName"><div class="gx-call-incoming-who"><span class="gx-call-wait-face"><span class="gx-call-rings" aria-hidden="true"><i></i><i></i><i></i></span>${avatarOf(current.who, 200)}</span><h2 id="gxIncomingName">${esc(current.who)}</h2><p>${esc(line)}</p></div><div class="gx-call-incoming-btns${current.wantsScreen ? ' gx-call-three' : ''}">${notNow}${yes}</div></div>`;
}

function shareStatus() {
  const share = calling.share;
  if (!share || share.phase !== 'on' || !live()) return '';
  const name = share.by;
  if (screenHidden()) return `${name} can’t see this screen`;
  if (share.control) return `${name} is controlling your screen`;
  return share.asked === 'help' ? `${name} can help on your screen` : `${name} sees your screen`;
}

function stopCap() {
  const share = calling.share;
  if (!share || !live() || share.phase !== 'on') return '';
  const icon = screenHidden() ? axi('lock', 24, 2.2) : axi('screenShare', 24, 2.2);
  return `<button class="gx-call-cap gx-call-cap-stop" data-ax="gx-share-stop" data-t="share-stop" data-story='spec/shared/calling.md, "Story: Stop sharing at once and keep talking"' data-quint="stopSharing" aria-label="${esc(shareStatus())}. Stop sharing">${icon}<span class="gx-call-pill-words"><span>${esc(shareStatus())}</span><span class="gx-call-pill-dot" aria-hidden="true">·</span><b>Stop sharing</b></span></button>`;
}

function stopPart(withFace) {
  const share = calling.share;
  if (!share || !live()) return '';
  if (!withFace && share.phase === 'on') return '';
  const name = share.by;
  const face = withFace ? avatarOf(name, 48) : '';
  if (share.phase === 'countdown') {
    if (!callAway()) return '';
    return `<button class="gx-call-pill-part" data-ax="gx-share-no" data-t="share-stop">${face}<span class="gx-call-pill-words"><span>${esc(name)} in ${share.left} s</span><span class="gx-call-pill-dot" aria-hidden="true">·</span><b>Not now</b></span></button>`;
  }
  if (share.phase !== 'on') return '';
  const hidden = screenHidden();
  const mark = hidden ? `<span class="gx-call-top-lock">${axi('lock', 28, 2.2)}</span>` : face;
  const text = shareStatus();
  if (stageShowing()) return `<span class="gx-call-pill-part gx-call-pill-status" role="status">${mark}<span class="gx-call-pill-words"><span>${esc(text)}</span></span></span>`;
  return `<button class="gx-call-pill-part" data-ax="gx-share-stop" data-t="share-stop" data-story='spec/shared/calling.md, "Story: Stop sharing at once and keep talking"' data-quint="stopSharing">${mark}<span class="gx-call-pill-words"><span>${esc(text)}</span><span class="gx-call-pill-dot" aria-hidden="true">·</span><b>Stop sharing</b></span></button>`;
}

function callPart() {
  if (!callAway()) return '';
  const current = calling.call;
  const speaker = speakerOf(current);
  const back = `<button class="gx-call-pill-part gx-call-pill-call" data-ax="gx-call-show" data-t="call-tile" aria-label="Back to your call with ${esc(listWords(current.members))}"><span class="gx-call-ring gx-call-ring-ok">${avatarOf(speaker, 48)}</span><span class="gx-call-pill-who">${esc(speaker.split(' ')[0])} · <span data-gx-elapsed>${elapsedText()}</span></span></button>`;
  const mute = `<button class="gx-call-cap${current.muted ? ' gx-call-pressed' : ''}" data-ax="gx-call-mute" data-t="call-mute" aria-pressed="${current.muted}">${axi(current.muted ? 'micOff' : 'mic', 24, 2.2)}${current.muted ? 'Unmute' : 'Mute'}</button>`;
  const end = `<button class="gx-call-cap gx-call-cap-end" data-ax="gx-call-end" data-t="call-end" aria-label="End call">${axi('callEnd', 24, 2.2)}End</button>`;
  return `<span class="gx-call-pill-group">${back}${stopCap()}${mute}${end}</span>`;
}

function topPill() {
  const call = callPart();
  const stop = stopPart(!call);
  if (!call && !stop) return '';
  const divider = '<span class="gx-call-pill-divider" aria-hidden="true"></span>';
  return `<div class="gx-call-top">${[call, stop].filter(Boolean).join(divider)}</div>`;
}

function helperPointer() {
  const pointer = calling.pointer;
  const share = calling.share;
  if (!pointer || !share || share.phase !== 'on' || screenHidden()) return '';
  return `<div class="gcur gx-call-pointer" style="left:${pointer.x.toFixed(0)}px;top:${pointer.y.toFixed(0)}px" data-serial="${pointer.serial}" aria-hidden="true">${pointer.tapped ? '<span class="rip"></span>' : ''}<span class="orb"><span class="ring"><span class="disc">${avatarOf(share.by, 46)}</span></span></span><span class="ctag${pointer.y < 96 ? ' gx-tag-below' : ''}${pointer.x > $('screen').offsetWidth - 360 ? ' gx-tag-left' : ''}">${esc(pointer.tag)}</span></div>`;
}

function callAway() {
  return live() && (calling.call.minimised || S.open);
}

function consentSheet() {
  const share = calling.share;
  if (!share || !live() || (share.phase === 'on' && !share.wantsControl)) return '';
  if (share.phase === 'countdown' && (calling.call.minimised || S.open)) return '';
  const name = share.by;
  const helps = share.asked === 'help' || share.wantsControl;
  if (share.phase === 'countdown') return `<div class="gx-call-consent">${avatarOf(name, 160)}</div><h2 class="a-h">${esc(name)} will see your screen</h2><p class="a-s">Starts by itself in ${share.left} seconds</p><div class="a-btns"><button class="a-btn" data-ax="gx-share-no" data-t="share-no">Not now</button></div>`;
  const title = helps ? `${name} wants to help on your screen` : `${name} wants to see your screen`;
  const yes = helps ? `Let ${name === GRACE_HELP ? 'them' : name} help` : 'Share my screen';
  return `<div class="gx-call-consent">${avatarOf(name, 160)}</div><h2 class="a-h">${esc(title)}</h2><div class="a-btns"><button class="a-btn prom" data-ax="gx-share-yes" data-t="share-yes" data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="startSharing" data-final>${esc(yes)}</button><button class="a-btn" data-ax="gx-share-no" data-t="share-no" data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="refuseShare">Not now</button></div>`;
}

function photoDialog() {
  const step = calling.photoStep;
  if (!step) return '';
  const big = (inner) => `<div class="gx-call-consent"><span class="a-av" style="width:200px;height:200px">${inner}</span></div>`;
  if (step === 'proposed') return `${big(portrait('face'))}<h2 class="a-h">Susan suggested a photo for your calls</h2><p class="a-s">Family sees it when your camera is off.</p><div class="a-btns"><button class="a-btn prom" data-ax="gx-photo-use" data-t="photo-use">Use this photo</button><button class="a-btn" data-ax="gx-photo-close">Not now</button></div>`;
  if (step === 'camera') return `<div class="gx-call-photo-camera">${portrait('land')}</div><h2 class="a-h">Use this photo?</h2><div class="a-btns"><button class="a-btn prom" data-ax="gx-photo-use" data-t="photo-use">Use this photo</button><button class="a-btn" data-ax="gx-photo-take">Take another</button></div>`;
  return `<div class="gx-call-consent">${margaretPhoto(200)}</div><h2 class="a-h">Your photo</h2><p class="a-s">Family sees it when your camera is off.</p><div class="a-btns"><button class="a-btn prom" data-ax="gx-photo-take" data-t="photo-take">${axi('camera', 24, 2.2)}Take a new photo</button><button class="a-btn" data-ax="gx-photo-close">Close</button></div>`;
}

if (CALLING_ON) {
  LAYER.overlay('call-incoming', incomingScreen);
  LAYER.overlay('top-pill', topPill);
  LAYER.overlay('helper-pointer', helperPointer);
  LAYER.sheet('share-consent', { rank: 0.5, render: consentSheet });
  LAYER.dialog('your-photo', photoDialog);

  LAYER.notice('missed-call', {
    order: 10,
    when: () => (calling.missed && !calling.missed.seen && !calling.call && S.view !== 'video' ? { i: avatarOf(calling.missed.who, 56), c: '', t: missedTitle(calling.missed), b: [[`Video call ${calling.missed.who}`, `gx-call-place:${calling.missed.who}`, 1]], x: 'gx-call-missed-seen' } : null),
  });
  LAYER.notice('quiet-call', {
    order: 5,
    when: () => (calling.call && calling.call.phase === 'incoming' && calling.call.quiet ? { i: avatarOf(calling.call.who, 56), c: '', t: `${calling.call.who} is calling`, l: 'It’s quiet hours, so the tablet didn’t ring.', b: [['Not now', 'gx-call-decline'], ['Answer', 'gx-call-answer', 1]], x: 'none' } : null),
  });
  LAYER.notice('suggested-photo', {
    order: 20,
    when: () => (calling.proposedPhoto && !calling.photoStep ? { i: avatarOf('Susan', 56), c: '', t: 'Susan suggested a photo for your calls', l: 'Family sees it when your camera is off.', b: [['See it', 'gx-photo-proposed', 1]] } : null),
  });
}

LAYER.act('call-place', (name) => place(name));
LAYER.act('call-answer', () => answer(false));
LAYER.act('call-answer-share', () => answer(true));
LAYER.act('call-missed-seen', () => {
  if (calling.missed) calling.missed.seen = true;
});
LAYER.act('call-ask-grace', () => {
  const current = calling.call;
  LAYER.grace(LAYER.greeting() || 'Who would you like to call?');
});
LAYER.act('call-decline', () => {
  const current = calling.call;
  const companion = LAYER.need('companion');
  if (current && current.direction === 'in' && current.who === 'Susan' && companion && companion.callDeclined) companion.callDeclined();
  if (current && current.phase === 'incoming') {
    missedFrom(current.who, true);
    return;
  }
  stopRing();
  endCall();
});
LAYER.act('call-end', () => endCall());
LAYER.act('call-mute', () => {
  calling.call.muted = !calling.call.muted;
});
LAYER.act('call-camera', () => {
  calling.call.cameraOff = !calling.call.cameraOff;
});
LAYER.act('call-share', () => (calling.share && calling.share.phase === 'on' ? stopSharing() : shareMyScreen()));
LAYER.act('call-add', () => {
  if (canAdd()) calling.call.picker = true;
});
LAYER.act('call-invite', (name) => invite(name, null));
LAYER.act('call-picker-close', () => {
  calling.call.picker = false;
});
LAYER.act('call-join-yes', () => invite(calling.call.joinAsk, null));
LAYER.act('call-join-no', () => {
  calling.call.joinAsk = null;
});
LAYER.act('call-note-close', () => {
  calling.call.note = null;
});
LAYER.act('call-show', () => {
  calling.call.minimised = false;
  if (S.open) G.hideGrace();
});
LAYER.act('share-yes', () => {
  const share = calling.share;
  if (!share) return;
  if (share.wantsControl) {
    share.phase = 'on';
    share.asked = 'help';
    beginControl(share);
    return;
  }
  share.phase = 'on';
  showHerScreen();
});
LAYER.act('share-no', () => {
  const share = calling.share;
  if (share && share.wantsControl) {
    share.wantsControl = false;
    return;
  }
  calling.share = null;
});
LAYER.act('share-stop', () => stopSharing());
LAYER.act('call-grace-resume', () => {
  if (S.g && S.g.state === 'workPaused') $('lcB').click();
  X.ntc = null;
  if (calling.call) calling.call.note = null;
});
LAYER.act('photo-open', () => {
  calling.photoStep = 'view';
});
LAYER.act('photo-take', () => {
  calling.photoStep = 'camera';
});
LAYER.act('photo-proposed', () => {
  calling.photoStep = 'proposed';
  X.ntc = null;
});
LAYER.act('photo-use', () => {
  calling.photo = 'portrait';
  calling.proposedPhoto = false;
  calling.photoStep = null;
  LAYER.tell({ t: 'Your call photo is updated', l: 'Family sees it when your camera is off.' });
});
LAYER.act('photo-close', () => {
  if (calling.photoStep === 'proposed') calling.proposedPhoto = false;
  calling.photoStep = null;
});

function endWhenOffline() {
  const current = calling.call;
  if (X.online || !current || !['calling', 'ringing', 'live', 'incoming'].includes(current.phase)) return;
  if (current.phase === 'incoming') {
    missedFrom(current.who);
    return;
  }
  const who = current.phase === 'live' ? speakerOf(current) : current.who;
  if (calling.share) stopSharing();
  stopRing();
  clearInterval(calling.ticker);
  calling.serial += 1;
  calling.call = { ...current, phase: 'offline', who, minimised: false };
  restoreGrace();
  queueMicrotask(() => G.render());
}

function paintStage() {
  endWhenOffline();
  let container = document.getElementById('gxCallStage');
  if (!container) {
    $('gxSheet').insertAdjacentHTML('beforebegin', '<div id="gxCallStage"></div>');
    container = document.getElementById('gxCallStage');
  }
  const current = calling.call;
  if (live() && S.open) {
    current.minimised = true;
    if (!calling.graceQuieted) quietGrace();
    if (!calling.graceCompact) {
      calling.graceCompact = true;
      if (S.expanded) {
        G.setExpanded(false, true);
        queueMicrotask(() => G.render());
      }
    }
  } else if (!S.open) calling.graceCompact = false;
  const html = stage();
  if (container.__gxHtml !== html) {
    container.innerHTML = html;
    container.__gxHtml = html;
  }
  const covering = !!html || !!(current && current.phase === 'incoming' && !current.quiet);
  $('screen').classList.toggle('gx-call-covers', covering);
}

function graceSaysMissedOnce() {
  const opened = S.open && !calling.graceWasOpen;
  calling.graceWasOpen = S.open;
  if (!opened || !calling.missed || calling.missedSaid || calling.call) return;
  calling.missedSaid = true;
  const who = calling.missed.who;
  const at = tLab(calling.missed.at);
  const pronoun = who === 'David' ? 'him' : 'her';
  setTimeout(() => LAYER.grace(`${who} tried to video call you at ${at}. You can call ${pronoun} back from Video calling.`, [`Video call ${who}`]), 600);
}

function screenBox(element) {
  const screen = $('screen').getBoundingClientRect();
  const scale = screen.width / 1280;
  const box = element.getBoundingClientRect();
  return { left: (box.left - screen.left) / scale, right: (box.right - screen.left) / scale, top: (box.top - screen.top) / scale, bottom: (box.bottom - screen.top) / scale, width: box.width / scale };
}

function textBox(element) {
  const range = document.createRange();
  range.selectNodeContents(element);
  const box = range.getBoundingClientRect();
  return { getBoundingClientRect: () => box };
}

function placeTopPill() {
  const pill = document.querySelector('#gxOverlay .gx-call-top');
  const page = $('apg');
  if (page.dataset.gxPillRoom) {
    page.style.removeProperty('padding-top');
    delete page.dataset.gxPillRoom;
  }
  if (!pill) return;
  const band = { top: 8, bottom: 86 };
  const blockers = [...document.querySelectorAll('#ahdr .hgrp, #ahdr > button, #ahdr > .aptl, .bz-strip .bz-tw, .bz-strip .bz-ic, .bz-strip .bz-close, #gwin .hdr .hgrp, #gwin .hdr #closeG, .a-split > .a-nav')]
    .filter((element) => !element.closest('[hidden]'))
    .concat([...document.querySelectorAll('#home:not([hidden]) .hgr h2')].map(textBox))
    .map(screenBox)
    .filter((box) => box.width > 0 && box.bottom > band.top && box.top < band.bottom);
  let free = [[150, 1268]];
  for (const box of blockers) free = free.flatMap(([from, to]) => [[from, Math.min(to, box.left - 12)], [Math.max(from, box.right + 12), to]]).filter(([from, to]) => to - from > 0);
  const preferred = 709;
  pill.classList.remove('gx-call-top-stacked');
  let centre = centreIn(free, pill.offsetWidth, preferred);
  if (centre === undefined) {
    pill.classList.add('gx-call-top-stacked');
    centre = centreIn(free, pill.offsetWidth, preferred);
  }
  if (centre === undefined) pill.classList.remove('gx-call-top-stacked');
  pill.style.left = `${centre === undefined ? preferred : centre}px`;
  pill.style.top = centre === undefined ? '96px' : '14px';
  if (centre === undefined && S.view !== 'home') {
    const scale = page.getBoundingClientRect().height / page.offsetHeight || 1;
    const below = (pill.getBoundingClientRect().bottom - page.getBoundingClientRect().top) / scale + 16;
    page.style.setProperty('padding-top', `${Math.max(parseFloat(getComputedStyle(page).paddingTop) || 0, below)}px`, 'important');
    page.dataset.gxPillRoom = '1';
  }
}

function centreIn(free, width, preferred) {
  return free.filter(([from, to]) => to - from >= width).map(([from, to]) => Math.min(Math.max(preferred, from + width / 2), to - width / 2)).sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred))[0];
}

function closeEndScreenOnOtherApp() {
  const current = calling.call;
  if (!current || !END_SCREENS.includes(current.phase)) return;
  if (current.shownOn === undefined) current.shownOn = S.view;
  else if (current.shownOn !== S.view) endCall();
}

LAYER.hook('axRender', (original) => () => {
  closeEndScreenOnOtherApp();
  original();
  paintStage();
  placeTopPill();
  requestAnimationFrame(placeTopPill);
  graceSaysMissedOnce();
  if (calling.share && calling.share.control && screenHidden()) {
    calling.share.control = false;
    calling.pointer = null;
  }
});

function greetForScreen() {
  const status = shareStatus();
  const line = status ? `${status}. To end it, tap Stop sharing, at the top.` : LAYER.greeting();
  const entry = S.log[S.liveIdx];
  if (!line || !entry || !S.g || S.g.state !== 'speaking' || !/^Welcome back, Margaret/.test(S.g.text) || entry.text !== S.g.text) return;
  entry.text = line;
  G.say(line, false, status ? null : LAYER.greetingChips());
  if (!status) LAYER.pointAtGreeting();
  LAYER.pointAtNamed(line);
}

addEventListener('click', (event) => {
  if (event.target.closest('#askB') && S.open) greetForScreen();
});

addEventListener('click', (event) => {
  const asking = !!event.target.closest('#askB');
  if (!live() || !event.target.closest('#rail [data-rail], #askB')) return;
  if (asking && !S.open) quietGrace();
  if (calling.call.minimised) return;
  calling.call.minimised = true;
  queueMicrotask(() => G.render());
}, true);

addEventListener('pointerdown', (event) => {
  const share = calling.share;
  if (!share || !share.control || !event.isTrusted || !event.target.closest('#screen') || event.target.closest('.gx-call-top')) return;
  share.control = false;
  askBeforeHelpingAgain(share);
  calling.pointer = null;
  giveBackNotice(share.by);
  G.render();
}, true);

function matchName(lower) {
  const names = [...callable(), ...(calling.helpStaffed ? [GRACE_HELP] : [])];
  return names.filter((name) => lower.includes(name.toLowerCase()));
}

function lonelyCall(lower) {
  if (!X.online) return 'Video calls need the internet. You can still call Susan from your phone.';
  if (!calling.setUp) return LAYER.notSetUpSaid('video');
  const name = matchName(lower).find((entry) => callable().includes(entry)) || callable()[0];
  if (!name) return 'No one to call yet. Susan can add family from her phone.';
  LAYER.open('video');
  X.guide = { target: `call-${name.replace(/\s+/g, '-')}`, kind: 'point' };
  return `Would you like to video call ${name}? Tap ${name}.`;
}

function voiceCall(lower) {
  if (/\b(stop sharing|stop showing)\b/.test(lower) && calling.share) {
    stopSharing();
    return 'I’ve stopped sharing your screen.';
  }
  if (/\b(end|hang up|finish)\b.*\bcall\b|\bhang up\b/.test(lower) && calling.call) {
    endCall();
    return 'The call has ended.';
  }
  if (/^\s*answer\b/.test(lower) && calling.call && calling.call.phase === 'incoming') {
    answer(false);
    return 'Answering.';
  }
  if (/\b(remind|reminder|later|tomorrow|tonight)\b|\bat \d|\d\s*(am|pm)\b/.test(lower)) return null;
  const add = /\badd\b/.test(lower) && live();
  const lonely = /\b(lonely|miss (susan|david|lily|my family))\b/.test(lower) && !/\bcalls?\b|’s\b|'s\b/.test(lower) && !/^\W*(did|do|does|is|are|was|what|when|who|how|where|have)\b/.test(lower);
  if (lonely && !add) return lonelyCall(lower);
  const question = /^\W*((hey |ok |okay )?grace\W+)?(did|do|does|is|are|was|what|when|who|why|how|where|has|have|should|will|can \w+ see)\b/.test(lower);
  const talk = /\b(talk (to|with)|see) (susan|david|lily)\b/.test(lower) && !question;
  if (!add && !talk && !/\b(video ?call|call|ring)\b/.test(lower)) return null;
  const refused = /\b(\w+n[’']t|dont|not|never)\b[^,.;?!]*\b(call|ring)\b/.test(lower);
  if (!add && (refused || (question && !talk && !/^\W*((hey |ok |okay )?grace\W+)?will you\b/.test(lower)))) return null;
  if (!/\b(susan|david|lily|grace help|someone|family|daughter|son)\b/.test(lower) && !add) return null;
  if (!X.online) return 'Video calls need the internet. You can still call Susan from your phone.';
  if (!calling.setUp) return LAYER.notSetUpSaid('video');
  const choices = callable();
  const names = matchName(lower);
  if (!choices.length && !names.includes(GRACE_HELP)) return 'No one to call yet. Susan can add family from her phone. You can still call Grace Help for help with the tablet.';
  if (names.length !== 1) {
    LAYER.open('video');
    return `Who would you like to ${add ? 'add' : 'call'}? ${choices.length > 1 ? `${choices.slice(0, -1).join(', ')} or ${choices[choices.length - 1]}` : choices[0]}?`;
  }
  const [name] = names;
  if (add) {
    invite(name, null);
    return `Adding ${name} to the call.`;
  }
  setTimeout(() => {
    G.hideGrace();
    place(name);
    G.render();
  }, 600);
  return `Calling ${name}.`;
}

const RINGING = ['calling', 'ringing', 'incoming'];
const APP_TASK = /\b(need|book|order|refill|find|open|show|play|watch|remind|write|email|send|pay|scan|buy|take me|get me)\b/;

function busyRinging(lower) {
  const current = calling.call;
  if (!current || !RINGING.includes(current.phase) || (current.phase !== 'incoming' && S.view === 'video') || !APP_TASK.test(lower) || /\b(call|answer|hang up|not now)\b/.test(lower) || /^\W*(did|do|does|is|are|was|what|when|who|how|where)\b/.test(lower)) return null;
  return current.phase === 'incoming' ? `${current.who} is calling. Tap Answer or Not now first, and then I’ll help with that.` : `You’re calling ${current.who} now. Ask me again when the call ends.`;
}

function lastUserText() {
  const entry = [...S.history].reverse().find((item) => item.role === 'user');
  return entry ? String(entry.content).split('\n\n[Screen now]')[0].toLowerCase() : '';
}

if (CALLING_ON) {
  LAYER.canned((lower) => busyRinging(lower) || voiceCall(lower));

  LAYER.apply('call', (value) => {
    const asked = lastUserText();
    const action = String(value.action || 'call');
    const name = String(value.who || '');
    if (action === 'stop sharing' && calling.share) {
      stopSharing();
      return ['Stopped sharing your screen'];
    }
    if (action === 'end' && calling.call) {
      endCall();
      return ['Ended the call'];
    }
    if ((action === 'call' || action === 'add') && name && asked.includes(name.toLowerCase()) && matchName(name.toLowerCase()).length === 1) {
      if (action === 'add') invite(name, null);
      else setTimeout(() => {
        G.hideGrace();
        place(name);
        G.render();
      }, 900);
      return [action === 'add' ? `Adding ${name}` : `Calling ${name}`];
    }
    LAYER.open('video');
    return ['Opened Video calling'];
  });

  LAYER.rule('*', 'VIDEO CALLING: Margaret can video call Susan, David and Lily, and "Grace Help" for help with the tablet. Ring someone only when Margaret herself names them in this message ("call Susan", "add David"): put "call":{"action":"call","who":"Susan"} (or "action":"add" during a call) in your answer. If the name matches no one or more than one person, ask "Which one?" and leave "call" out. "call":{"action":"stop sharing"} stops sharing her screen and "call":{"action":"end"} ends the call, only when she asks. Never ring anyone on your own. Never claim a call connected; the screen shows it.');
  LAYER.rule('*', 'SHARING HER SCREEN: Susan or David may ask to see her screen during a call. Only Margaret answers with her own tap on "Share my screen" (or "Let Susan help" when they ask to help) or "Not now". The top-centre pill "Stop sharing" ends it at any time. When she touches her screen she takes control back, and they must ask again. Private screens are hidden whole: her passwords, documents, the People who help page, a website’s payment and review pages and password keyboard, and anything else marked private; on other website pages only password and card fields are hidden. A helper can never tap Submit, Book, Hire, Check out or an Allow button for her.');
  LAYER.rule('video', 'The Video calling screen shows a face for each person; tapping a face calls them. Point at a face with guide target "call-Susan", "call-David", "call-Lily" or "call-Grace-Help".');

  LAYER.scenario('Susan calls', () => helper.calls('Susan', false));
}

LAYER.canned((lower) => {
  if (!/\bwho\b.*\b(see|help (on|with)|control|tap)\b.*\bscreen\b/.test(lower)) return null;
  const viewers = REMOTE_CONTROL_ON ? listWords(callable().filter(canSeeScreen)) : '';
  const controllers = REMOTE_CONTROL_ON ? listWords(callable().filter(canControlScreen)) : '';
  const parts = [];
  if (viewers) parts.push(`${viewers} can see your screen when you share it`);
  if (controllers) parts.push(`${controllers} can control your screen when you allow it`);
  if (!parts.length) return 'No one can see or control your screen.';
  return `${parts.join('. ')}.`;
});

LAYER.protect(() => !!calling.photoStep);
LAYER.protect(() => S.view === 'settings' && X.set.page === 'People who help');

function helperButtons() {
  const current = calling.call;
  const share = calling.share;
  const buttons = [];
  const add = (label, run) => buttons.push({ label, run });
  if (!current) {
    add('Susan calls to help with the screen', () => helper.calls('Susan', 'help'));
    add('David called, no answer', () => helper.missedCall('David'));
    add('Susan calls in quiet hours', () => helper.calls('Susan', false, true));
    add('Susan plans a video visit', () => helper.plansVisit('Susan'));
    add('Susan suggests a photo', () => helper.suggestsPhoto());
    add(calling.setUp ? 'Video calling not set up' : 'Video calling set up', () => {
      calling.setUp = !calling.setUp;
    });
    add(calling.helpStaffed ? 'Grace Help is closed' : 'Grace Help is open', () => {
      calling.helpStaffed = !calling.helpStaffed;
    });
    return buttons;
  }
  if (current.phase === 'incoming') {
    if (current.quiet && current.who === 'Susan') add('Susan rings anyway', () => helper.ringsAnyway());
    add(`${current.who} hangs up`, () => helper.hangsUp());
    return buttons;
  }
  if (current.phase !== 'live') return buttons;
  const viewer = current.members.find((name) => levelOf(name).rank >= 1);
  if (!share && viewer) add(`${viewer} asks to see the screen`, () => helper.asks(viewer, 'see'));
  if (!share && current.members.includes('Susan')) add('Susan starts helping (Managed plan)', () => helper.startsManaged());
  if (share && share.phase === 'on') {
    add(`${share.by} points`, () => helper.points());
    if (share.level === 'help' && !share.control) add(`${share.by} takes control`, () => helper.takesControl());
    if (share.by === GRACE_HELP && share.level !== 'help') add('Grace Help asks to tap', () => {
      calling.share = { ...share, level: 'help', wantsControl: true };
    });
    if (share.control) add(`${share.by} taps there`, () => helper.taps());
    if (share.control) add(`${share.by} gives back control`, () => helper.givesBack());
    add(`${share.by} stops seeing`, () => helper.stopsSeeing());
  }
  if (current.members.includes('Susan') && addable().includes('David') && inCallCount() < MAX_IN_CALL) add('Susan adds David', () => helper.adds('Susan', 'David'));
  if (!current.members.includes('David') && !current.joining.includes('David') && inCallCount() < MAX_IN_CALL) add('David asks to join', () => helper.asksToJoin('David'));
  const last = current.members[current.members.length - 1];
  if (last) add(`${last}’s connection drops`, () => helper.drops(last));
  return buttons;
}

if (CALLING_ON) LAYER.states('Calls', helperButtons);

LAYER.provide('screenKindOf', screenKindOf);
LAYER.provide('screenHidden', screenHidden);
LAYER.provide('calling', {
  enabled: CALLING_ON,
  remoteControlEnabled: REMOTE_CONTROL_ON,
  quietCause,
  levels: LEVELS,
  relation: (name) => RELATION[name] || '',
  helpers: () => HELPERS.filter((name) => callable().includes(name)),
  family: () => callable(),
  offers: (name) => CALLING_ON && callable().includes(name),
  levelOf,
  canSeeScreen,
  canControlScreen,
  setCanSeeScreen(name, on) {
    if (!REMOTE_CONTROL_ON) return;
    const perms = ensurePerms(name);
    perms.see = !!on;
    calling.changed[name] = `You changed this today at ${tLab(minutesNow())}`;
    if (!perms.see && calling.share && calling.share.by === name && !canControlScreen(name)) stopSharing();
  },
  setCanControlScreen(name, on) {
    if (!REMOTE_CONTROL_ON) return;
    const perms = ensurePerms(name);
    perms.control = !!on;
    calling.changed[name] = `You changed this today at ${tLab(minutesNow())}`;
    if (perms.control || !calling.share || calling.share.by !== name) return;
    if (!canSeeScreen(name)) {
      stopSharing();
      return;
    }
    Object.assign(calling.share, { level: 'see', asked: 'see', control: false, wantsControl: false });
    calling.pointer = null;
  },
  summaryOf,
  avatarOf,
  margaretPhoto,
  setLevel(name, id) {
    if (!REMOTE_CONTROL_ON) return;
    const perms = ensurePerms(name);
    perms.see = id === 'see' || id === 'help';
    perms.control = id === 'help';
    calling.changed[name] = `You changed this today at ${tLab(minutesNow())}`;
    if (calling.share && calling.share.by === name && levelOf(name).rank < (calling.share.level === 'help' ? 2 : 1)) stopSharing();
  },
  changedLine: (name) => calling.changed[name] || '',
  openPhoto: () => {
    calling.photoStep = 'view';
  },
  photo: () => calling.photo,
  setPlan: (plan) => {
    calling.plan = plan;
  },
  setSetUp: (value) => {
    calling.setUp = !!value;
  },
  joins: (name, relation) => {
    if (!calling.family.includes(name)) calling.family.push(name);
    RELATION[name] = `Your ${relation.toLowerCase()}`;
  },
  state: () => ({ call: calling.call, share: calling.share, pointer: calling.pointer, missed: calling.missed, setUp: calling.setUp, plan: calling.plan, photo: calling.photo, proposedPhoto: calling.proposedPhoto }),
  place,
  answer,
  endCall,
  helper,
  screenKindOf,
  isTabletOnly,
});

const style = document.createElement('style');
style.id = 'gx-calling';
style.textContent = `
.gx-call-faces{display:grid;grid-template-columns:repeat(4,1fr);gap:20px 16px;padding:16px 0 40px}
.gx-call-face{display:flex;flex-direction:column;align-items:center;gap:12px;min-width:0;padding:26px 8px 24px;border:0;border-radius:30px;background:var(--gx-panel);font-family:Figtree,Arial,sans-serif;color:var(--gx-foreground);cursor:pointer}
.gx-call-face:active{transform:scale(.98)}
.gx-call-face[aria-disabled="true"]{cursor:default}
.gx-call-face-off .gx-call-ring,.gx-call-face-off .gx-grace-mark{opacity:.45}
.gx-call-help-row.gx-call-face-off .a-ttl{color:var(--gx-muted-foreground)}
.gx-call-face-off .gx-call-face-name{color:var(--gx-muted-foreground)}
.gx-call-help-row{max-width:760px;margin:0 auto;width:100%;text-align:left;justify-content:flex-start}
.gx-call-help-row>div{flex:1}
.gx-call-help-row[aria-disabled="true"]{opacity:.6}
.gx-call-face-name{font:700 26px/32px Figtree,Arial,sans-serif;text-align:center}
.gx-call-face-line{font:500 20px/26px Figtree,Arial,sans-serif;color:var(--gx-muted-foreground);text-align:center}
.gx-call-ring{display:inline-flex;border-radius:50%;padding:5px;box-shadow:inset 0 0 0 0 transparent}
.gx-call-ring-ok{box-shadow:inset 0 0 0 5px var(--gx-ok)}
.gx-call-ring-warn{box-shadow:inset 0 0 0 5px var(--gx-destructive)}
.gx-call-help-av{background:var(--gx-accent);color:var(--gx-primary)}
.gx-call-card-faces{flex:1;display:flex;justify-content:center;gap:16px;align-items:center}
.gx-call-card-face{display:flex;flex-direction:column;align-items:center;gap:6px;font:700 22px/28px Figtree,Arial,sans-serif;color:var(--gx-foreground)}
.gx-call-card-compact{gap:12px}
.gx-ghost.gx-call-card-faces{flex-direction:row;flex:none}
.gx-ghost .gx-call-ghost-face{width:120px;height:120px;border-radius:50%}
.gx-call-card-compact .gx-call-ghost-face{width:64px;height:64px}
.gx-call-card-compact .gx-call-card-face{font-size:18px;line-height:24px}
#gxCallStage{position:absolute;left:144px;top:6px;width:1130px;bottom:6px;z-index:30;pointer-events:none}
#gxCallStage:empty{display:none}
.gx-call-stage{position:absolute;inset:0;border-radius:26px;overflow:hidden;pointer-events:auto;font-family:Figtree,Arial,sans-serif;color:var(--gx-foreground);background:linear-gradient(160deg,var(--gx-frame-from),var(--gx-frame-via) 55%,var(--gx-frame-to))}
.gx-call-tiles{position:absolute;left:16px;right:16px;top:16px;bottom:calc(112px + var(--gx-notes,0) * 92px * var(--ts,1));display:grid;gap:12px;grid-template-columns:1fr}
.gx-call-tiles.gx-call-n2{grid-template-columns:1fr 1fr}
.gx-call-tiles.gx-call-n3,.gx-call-tiles.gx-call-n4{grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr}
.gx-call-tile{position:relative;min-height:0;border-radius:26px;overflow:hidden;background:color-mix(in oklch,var(--gx-glass) 55%,transparent);display:flex;align-items:center;justify-content:center}
.gx-call-tile.gx-call-speaking{box-shadow:inset 0 0 0 5px var(--gx-ok)}
.gx-call-tile-video{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;overflow:hidden}
.gx-call-tile-blur{position:absolute;inset:-40px;filter:blur(28px) saturate(1.2);opacity:.85}
.gx-call-tile-blur .a-av,.gx-call-tile-photo .a-av{width:100%!important;height:100%!important;border-radius:0}
.gx-call-tile-photo{position:relative;height:min(86%,420px);aspect-ratio:4/5;border-radius:26px;overflow:hidden;box-shadow:0 12px 40px color-mix(in oklch,var(--gx-shade) 26%,transparent)}
.gx-call-tile.gx-call-dim .gx-call-tile-face,.gx-call-tile.gx-call-dim .gx-call-tile-video{opacity:.45}
.gx-call-tile-spin{position:absolute;width:208px;height:208px;border-radius:50%;border:6px solid color-mix(in oklch,var(--gx-lavender) 30%,transparent);border-top-color:var(--gx-lavender);box-sizing:border-box;animation:gxCallSpin 1.1s linear infinite}
@keyframes gxCallSpin{to{transform:rotate(360deg)}}
.gx-call-tile-name{position:absolute;left:16px;bottom:16px;height:48px;display:flex;align-items:center;gap:8px;padding:0 18px;border-radius:999px;background:color-mix(in oklch,var(--gx-glass) 78%,transparent);font:700 22px/1 Figtree,Arial,sans-serif;white-space:nowrap}
.gx-call-self{position:absolute;right:32px;top:32px;width:220px;height:140px;border-radius:22px;overflow:hidden;background:var(--gx-accent);box-shadow:0 0 0 3px var(--gx-glass),0 8px 24px color-mix(in oklch,var(--gx-shade) 22%,transparent);display:flex;align-items:center;justify-content:center}
.gx-call-self svg{display:block}
.gx-call-self.gx-call-self-cell{position:relative;right:auto;top:auto;width:auto;height:auto;border-radius:26px;box-shadow:none}
.gx-call-self-muted{position:absolute;left:10px;bottom:10px;width:40px;height:40px;border-radius:50%;background:var(--gx-glass);color:var(--gx-destructive);display:flex;align-items:center;justify-content:center}
.gx-call-bar{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);display:flex;gap:16px;padding:8px;border-radius:40px;background:color-mix(in oklch,var(--gx-glass) 62%,transparent);-webkit-backdrop-filter:blur(16px) saturate(160%);backdrop-filter:blur(16px) saturate(160%);box-shadow:inset 0 0 0 1px var(--gx-glass),0 4px 14px color-mix(in oklch,var(--gx-shade) 16%,transparent)}
.gx-call-bar .pill{background:color-mix(in oklch,var(--gx-glass) 70%,transparent)}
.gx-call-bar .pill.gx-call-pressed{background:var(--gx-accent);color:var(--gx-primary)}
.gx-call-bar .pill.gx-call-end-button{background:var(--gx-destructive);color:var(--gx-destructive-foreground)}
.gx-call-bar .pill.gx-call-end-button:not(:only-child){margin-left:16px}
.gx-call-notes{position:absolute;left:50%;bottom:112px;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:10px}
.gx-call-note{display:flex;align-items:center;gap:14px;min-height:80px;padding:8px 10px 8px 12px;border-radius:30px;background:var(--gx-glass);box-shadow:0 12px 32px color-mix(in oklch,var(--gx-shade) 24%,transparent);font:700 22px/28px Figtree,Arial,sans-serif;white-space:nowrap}
.gx-call-note>b{padding-right:8px}
.gx-call-note-words{display:flex;flex-direction:column;padding-right:14px}
.gx-call-note-words span{font:500 20px/26px Figtree,Arial,sans-serif;color:var(--gx-subtle)}
.gx-call-note.gx-call-quiet{min-height:56px;padding:0 22px;font-weight:600;color:var(--gx-subtle)}
.gx-call-note .a-btn{height:64px}
.gx-call-scrim{z-index:2}
.gx-call-pick{width:640px}
.gx-call-pick-faces{display:flex;justify-content:center;gap:20px;margin-top:20px}
.gx-call-face-small{padding:18px 14px 16px;flex:1}
.gx-call-wait{position:absolute;left:0;right:0;top:0;bottom:112px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px}
.gx-call-wait h2,.gx-call-incoming h2{margin:22px 0 0;font:700 40px/48px Figtree,Arial,sans-serif;color:var(--gx-foreground);text-align:center}
.gx-call-wait p,.gx-call-incoming p{margin:0;font:500 24px/32px Figtree,Arial,sans-serif;color:var(--gx-subtle)}
.gx-call-wait-btns{display:flex;gap:16px;margin-top:28px}
.gx-call-wait-face{position:relative;display:flex}
.gx-call-rings i{position:absolute;inset:0;border-radius:50%;border:4px solid var(--gx-lavender);animation:gxCallRing 2.4s ease-out infinite}
.gx-call-rings i:nth-child(2){animation-delay:.8s}.gx-call-rings i:nth-child(3){animation-delay:1.6s}
@keyframes gxCallRing{from{transform:scale(1);opacity:.8}to{transform:scale(1.5);opacity:0}}
.gx-call-incoming{position:absolute;left:144px;top:6px;width:1130px;bottom:6px;border-radius:26px;overflow:hidden;pointer-events:auto;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:Figtree,Arial,sans-serif;background:linear-gradient(160deg,var(--gx-frame-from),var(--gx-frame-via) 55%,var(--gx-frame-to))}
.gx-call-incoming-who{display:flex;flex-direction:column;align-items:center;margin-top:-80px}
.gx-call-incoming-btns{position:absolute;left:64px;right:64px;bottom:56px;display:flex;justify-content:space-between}
.gx-call-incoming-yes{display:flex;gap:16px}
.gx-call-three{justify-content:center;gap:16px}
.gx-call-three .gx-call-incoming-yes{display:contents}
.gx-call-three .a-btn{flex:0 0 300px;min-width:0}
.gx-call-incoming-btns .a-btn{height:88px;min-width:280px;justify-content:center;font-size:26px;border:0;cursor:pointer}
.gx-call-incoming-btns .a-btn.warn{background:var(--gx-destructive-soft)!important;color:var(--gx-destructive)!important}
.gx-call-top{position:absolute;top:14px;left:709px;transform:translateX(-50%);height:64px;display:flex;align-items:center;padding:0;border-radius:999px;background:var(--gx-glass);box-shadow:0 0 0 1px color-mix(in oklch,var(--gx-shade) 10%,transparent),0 12px 32px color-mix(in oklch,var(--gx-shade) 26%,transparent);z-index:2}
.gx-call-pill-part{height:64px;display:flex;align-items:center;gap:12px;padding:0 26px 0 8px;border:0;border-radius:999px;background:transparent;color:var(--gx-foreground);font:600 20px/1 Figtree,Arial,sans-serif;white-space:nowrap;cursor:pointer;text-align:left}
.gx-call-pill-part b{color:var(--gx-destructive);font-weight:700}
.gx-call-pill-part .a-av{width:48px;height:48px}
.gx-call-pill-call{padding:0 18px 0 6px;gap:10px}
.gx-call-pill-status{cursor:default;padding-left:8px}
.gx-call-pill-call .gx-call-ring{padding:3px}
.gx-call-pill-call [data-gx-elapsed]{color:var(--gx-ok);font-weight:700;font-variant-numeric:tabular-nums}
.gx-call-pill-group{display:flex;align-items:center}
.gx-call-pill-call .a-av{width:48px;height:48px}
.gx-call-pill-who{font-weight:700}
.gx-call-cap{height:64px;min-width:64px;display:flex;align-items:center;gap:8px;margin-left:16px;padding:0 24px;border:0;border-radius:999px;background:var(--gx-accent);color:var(--gx-foreground);font:700 20px/1 Figtree,Arial,sans-serif;cursor:pointer}
.gx-call-cap.gx-call-pressed{background:var(--gx-primary);color:var(--gx-primary-foreground)}
.gx-call-cap-end{margin-left:24px;background:var(--gx-destructive);color:var(--gx-destructive-foreground)}
.gx-call-cap-stop{margin-left:8px;white-space:nowrap;background:var(--gx-stop-ink);color:var(--gx-stop-ink-foreground)}
.gx-call-pill-divider{width:1.5px;align-self:stretch;margin:14px 0;background:color-mix(in oklch,var(--gx-shade) 16%,transparent)}
.gx-call-top .gx-call-pill-call+.gx-call-pill-divider+.gx-call-pill-part{padding-left:18px}
.gx-call-pill-words{display:flex;align-items:center;gap:12px}
.gx-call-top.gx-call-top-stacked .gx-call-pill-words{flex-direction:column;align-items:flex-start;gap:2px;line-height:1.1}
.gx-call-top.gx-call-top-stacked .gx-call-pill-dot{display:none}
.gx-call-top-lock{width:48px;height:48px;border-radius:50%;background:var(--gx-accent);color:var(--gx-primary);display:flex;align-items:center;justify-content:center}
.gx-call-pointer{pointer-events:none;transition:none;animation:gxCallFade .4s ease ${POINTER_FADES_AFTER_MS}ms forwards}
.gx-call-pointer .disc{overflow:hidden;padding:0}
.gx-call-pointer .rip{animation-iteration-count:2}
.gcur.gx-call-pointer .ctag{left:44px;top:-60px;right:auto;border-radius:22px 22px 22px 6px}
.gcur.gx-call-pointer .ctag.gx-tag-below{top:48px;border-radius:6px 22px 22px 22px}
.gcur.gx-call-pointer .ctag.gx-tag-left{left:auto;right:44px;border-radius:22px 22px 6px 22px}
.gcur.gx-call-pointer .ctag.gx-tag-below.gx-tag-left{border-radius:22px 6px 22px 22px}
@keyframes gxCallFade{to{opacity:0}}
.gx-call-consent{display:flex;justify-content:center;margin-bottom:22px}
.gx-call-photo-camera{height:240px;border-radius:22px;overflow:hidden;margin-bottom:22px}
#screen.gx-call-covers .harrow,#screen.gx-call-covers .hpager{visibility:hidden}
@media (prefers-reduced-motion:reduce){.gx-call-rings i,.gx-call-pointer .rip,.gx-call-tile-spin{animation:none}}
`;
document.head.appendChild(style);
