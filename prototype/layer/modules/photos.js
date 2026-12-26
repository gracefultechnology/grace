const { S, X, $, esc, axi, PHOTO } = G;

const SLIDE_MS = 6000;
const READ_LIBRARY_MS = 700;
const CAMILLA_COLLAGE = ['flowers', 'stage', 'garden'];
const FONT = 'Figtree,Arial,sans-serif';
const PICTURES = { stage: 'Lily on stage at her recital', flowers: 'the daisies', garden: 'the garden path', program: 'the recital program', lake: 'the lake at sunset', cake: 'the birthday cake', cat: 'the cat by the window' };

const library = { state: 'reading' };
const seen = new Set();
const state = { size: 100, narrowed: null, damaged: false, slide: null, picker: null, undo: null, undoFails: false, deleting: false, collageReplaced: false, compose: null, result: null };
const camillaCollage = (() => {
  const inner = document.querySelector('#home .lc[data-app="Files"] .hfin');
  if (!inner) return '';
  const copy = inner.cloneNode(true);
  copy.querySelectorAll('.hfdoc').forEach((row) => row.remove());
  return copy.innerHTML;
})();
let slideTimer = null;

function readLibrary() {
  library.state = 'reading';
  setTimeout(() => {
    library.state = 'read';
    G.render();
  }, READ_LIBRARY_MS);
}
readLibrary();
LAYER.states('Photos', () => (library.state === 'failed' ? [] : [{
  label: 'Photos can’t be read',
  run: () => {
    library.state = 'failed';
  },
}, ...(state.undoFails ? [] : [{
  label: 'Undo can’t bring a photo back',
  run: () => {
    state.undoFails = true;
  },
}]), ...(state.damaged ? [] : [{
  label: 'A saved file is damaged',
  run: () => {
    state.damaged = true;
  },
}]), {
  label: 'A photo is too big to add',
  run: () => share().refuseNotice('This file can’t be added because it is over 20 MB.'),
}]));
LAYER.provide('undone:gx-photo-undo', () => (state.undo && state.undoFails ? 'This photo couldn’t be brought back.' : ''));

const photos = () => X.files.photos;
const senderOf = (photo) => {
  const match = /^From ([^·]+?)(?:\s·|$)/.exec(photo.from || '');
  return match ? match[1].trim() : '';
};
const isNew = (photo) => !!senderOf(photo) && !seen.has(photo.k) && photo.unseen !== false;
const whenWords = (photo) => (photo.when === 'This week' ? 'this week' : photo.when);
const tileLabel = (photo) => `${senderOf(photo) ? `Photo from ${senderOf(photo)}` : 'Your photo'}, ${whenWords(photo)}${isNew(photo) ? ', new' : ''}`;
const share = () => LAYER.need('familyShare');
const callablePeople = () => {
  const calling = LAYER.need('calling');
  return calling ? calling.helpers().filter(calling.offers) : [];
};

function markSeen(index) {
  const photo = photos()[index];
  if (photo) seen.add(photo.k);
}

const frame = (inner, extra) => `<span style="display:block;position:relative;height:100%;border-radius:${extra || 16}px;overflow:hidden;box-shadow:0 2px 10px rgba(60,70,110,.12)">${inner}</span>`;
const emptyFrame = (radius) => `<span style="display:block;height:100%;border-radius:${radius || 16}px;background:var(--gx-accent)"></span>`;

function collage(keys) {
  const cells = keys.length ? keys : [null, null, null];
  const big = cells[0] ? frame(PHOTO[cells[0]], 20) : emptyFrame(20);
  const small = cells.slice(1, 3).map((key) => `<span style="min-height:0${cells.length === 2 ? ';grid-column:1/3' : ''}">${key ? frame(PHOTO[key]) : emptyFrame()}</span>`).join('');
  const rows = cells.length === 1 ? '1fr' : '62% 1fr';
  return `<span class="hfbody" style="position:absolute;left:24px;right:24px;top:116px;bottom:24px;display:flex;flex-direction:column;gap:12px"><span class="hfph" style="flex:1;min-height:0;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:${rows};gap:12px"><span style="grid-column:1/3;min-height:0" class="hfbig">${big}</span>${small}</span></span>`;
}

function cardStatus() {
  const fresh = photos().filter(isNew);
  if (fresh.length) {
    const sender = senderOf(fresh[0]);
    const fromOne = fresh.every((photo) => senderOf(photo) === sender);
    return fromOne ? `${fresh.length} new photo${fresh.length === 1 ? '' : 's'} from ${sender}` : `${fresh.length} new photos`;
  }
  const latest = photos().find(senderOf) || photos()[0];
  return senderOf(latest) ? `${senderOf(latest)} · ${whenWords(latest)}` : `Your photos · ${whenWords(latest)}`;
}

function replacedCollage(body) {
  state.collageReplaced = true;
  return body;
}

LAYER.card('photos', {
  glance: () => {
    if (library.state === 'reading') return { status: '\u00a0', label: 'Photos', body: replacedCollage(collage([])) };
    if (library.state === 'failed') return { status: 'Couldn’t open your photos', body: replacedCollage(`${collage([]).slice(0, -'</span>'.length)}${LAYER.ui.quietLine('Open Photos to try again', 'retry')}</span>`) };
    if (!photos().length) {
      return { status: 'No photos yet', body: replacedCollage(`<span style="position:absolute;left:24px;right:24px;top:116px;bottom:24px;display:flex;flex-direction:column;gap:14px">${LAYER.ui.ghost()}${LAYER.ui.quietLine('Photos your family sends will appear here.', 'image').replace('class="lwait"', 'class="lwait" style="margin-top:auto"')}</span>`) };
    }
    const newest = photos().slice(0, 3).map((photo) => photo.k);
    const sameAsCamilla = newest.length === 3 && CAMILLA_COLLAGE.every((key) => newest.includes(key));
    if (!sameAsCamilla) return { status: cardStatus(), body: replacedCollage(collage(newest)) };
    if (!state.collageReplaced) return { status: cardStatus() };
    state.collageReplaced = false;
    return { status: cardStatus(), body: camillaCollage };
  },
});

LAYER.hook('axHome', (original) => (app) => {
  if (app === 'Files') {
    stopSlideshow();
    state.picker = null;
    state.deleting = false;
    X.files.pdf = null;
    X.files.view = null;
  }
  return original(app);
});

const hintRow = (text) => `<div style="display:flex;align-items:center;gap:16px;margin-bottom:18px"><span style="flex:1"></span><span class="a-s">${esc(text)}</span></div>`;

const fileList = () => LAYER.need('fileList');

const askRow = () => LAYER.ui.askRow('Ask Grace to find a photo', 'gx-photos-ask-grace', fileList().findStory('findFiles'));

function photoFilters() {
  if (photos().length < 2) return '';
  return fileList().listFilters([...new Set(photos().map(senderOf).filter(Boolean))], state.narrowed || fileList().EVERYTHING, 'gx-photo');
}

function fitsNarrowed(photo) {
  const { from, dates } = state.narrowed || fileList().EVERYTHING;
  return (!from || senderOf(photo) === from) && fileList().fitsDates(photo.when || '', dates);
}

function gridView() {
  let html = state.picker ? hintRow('Tap the photo to send to Grace') : `${state.damaged ? fileList().damagedLine : ''}${photoFilters()}`;
  let group = null;
  photos().forEach((photo, index) => {
    if (!state.picker && !fitsNarrowed(photo)) return;
    if (photo.when !== group) {
      if (group !== null) html += '</div>';
      html += `<h3 class="a-h" style="margin:${group === null ? 0 : 22}px 0 ${photo.from ? 4 : 12}px">${esc(photo.when)}</h3>${photo.from ? `<div class="a-s" style="margin:0 0 12px">${esc(photo.from)}</div>` : ''}<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px">`;
      group = photo.when;
    }
    html += `<button data-ax="gx-photo:${index}" data-t="fp-${index}" data-story='spec/app/files.md, "Story: Find and open something I saved"' data-quint="openFile" style="display:block;position:relative;height:200px;padding:0;border:0;border-radius:18px;overflow:hidden;box-shadow:0 2px 10px rgba(60,70,110,.10);cursor:pointer" aria-label="${esc(tileLabel(photo))}">${PHOTO[photo.k]}</button>`;
  });
  if (group === null) return `${html}${fileList().nothingFits('gx-photo')}${askRow()}`;
  return `${html}</div>${state.picker ? '' : askRow()}`;
}

function placeholderGrid() {
  const tiles = Array.from({ length: 6 }, () => '<span style="display:block;height:200px;border-radius:18px;background:var(--gx-accent)"></span>').join('');
  return `<div class="a-s" role="status" style="display:flex;align-items:center;gap:14px;margin-bottom:18px;color:var(--gx-foreground)">${LAYER.ui.spinner()}Opening your photos…</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px" aria-hidden="true">${tiles}</div>`;
}


function senderCapsule(photo) {
  const sender = senderOf(photo);
  const words = sender ? `${sender} · ${photo.when}` : `Your photo · ${photo.when}`;
  const face = sender ? LAYER.avatar(sender, 48) : `<span style="display:flex;width:48px;height:48px;align-items:center;justify-content:center;color:var(--gx-primary)">${axi('image', 26, 2)}</span>`;
  return `<span style="position:absolute;left:18px;bottom:18px;display:flex;align-items:center;gap:12px;height:64px;padding:0 24px 0 8px;border-radius:999px;background:color-mix(in oklch,var(--gx-glass) 86%,transparent);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);font:700 20px/1 ${FONT};color:var(--gx-foreground)">${face}${esc(words)}</span>`;
}

function viewerView(index) {
  const all = photos();
  const photo = all[index];
  const nav = (step, label, icon, shown) => `<button class="nav" data-ax="gx-photo-step:${step}" data-story='spec/app/files.md, "Story: Look at my photos and have my papers read to me"' data-quint="movePhoto" aria-label="${label}"${shown ? '' : ' style="visibility:hidden"'}>${axi(icon, 30, 2.4)}</button>`;
  const sender = senderOf(photo);
  const call = callablePeople().includes(sender) ? `<button class="a-btn prom" data-ax="gx-photo-call:${esc(sender)}" data-t="photo-call" data-story='spec/shared/calling.md, "Story: Call someone from the tablet"' data-quint="placeCall">${axi('video', 22, 2.2)}Video call ${esc(sender)}</button>` : '';
  const buttons = `<div class="a-btns" style="justify-content:center;gap:24px;margin:18px 0 0">${call}<button class="a-btn" data-ax="gx-photo-share" data-t="photo-share" data-story='spec/app/files.md, "Story: Save, share and remove the chosen file"' data-quint="isWrite">${axi('fwd', 22, 2.2)}Share</button><button class="a-btn warn" data-ax="gx-photo-delete" data-t="photo-delete" data-story='spec/app/files.md, "Story: Save, share and remove the chosen file"' data-quint="isWrite">${axi('trash', 22, 2.2)}Delete</button></div>`;
  const result = state.result && state.result.key === photo.k ? `<div class="lwait" role="status" style="justify-content:center;margin-top:14px"><span style="display:flex;color:var(--gx-ok)">${axi('check', 26, 2.6)}</span><span>${esc(state.result.text)}</span></div>` : '';
  const sized = `<div style="display:flex;justify-content:center;margin-top:14px">${LAYER.need('fileSize').sizeButtons(state.size, 'gx-photo-size')}</div>`;
  return `<div style="display:flex;flex-direction:column;height:100%"><div class="a-view" style="flex:1;min-height:0;height:auto">${nav(-1, 'Previous photo', 'chevL', index > 0)}<div class="img" data-t="photo" style="position:relative;height:auto;max-height:100%;aspect-ratio:3/2" role="img" aria-label="${esc(tileLabel(photo))}"><div style="width:100%;height:100%;overflow:auto"><div style="width:${state.size}%;height:${state.size}%">${PHOTO[photo.k]}</div></div>${senderCapsule(photo)}</div>${nav(1, 'Next photo', 'chevR', index < all.length - 1)}</div>${sized}${result}${buttons}</div>`;
}

function slideView() {
  const all = photos();
  const photo = all[state.slide % all.length];
  return `<div class="a-view"><div class="img" data-ax="gx-slideshow-stop" role="button" tabindex="0" aria-label="Stop the slideshow. ${esc(tileLabel(photo))}" style="position:relative;cursor:pointer">${PHOTO[photo.k]}${senderCapsule(photo)}</div></div>`;
}

const viewerIndex = () => {
  const index = X.files.view;
  return index !== null && index !== undefined && photos()[index] ? index : null;
};

const PHOTOS_FAILED = 'I can’t open your photos right now. Tap Try again.';

LAYER.view('photos', {
  title: 'Photos',
  icon: 'image',
  header: () => {
    if (state.slide !== null) return { title: 'Slideshow', actions: [{ t: 'Stop', ic: 'stop', prom: 1, k: 'gx-slideshow-stop' }] };
    if (state.picker) return { title: 'Choose a photo', back: ['Close', 'gx-photo-pick-cancel'], actions: [] };
    const index = viewerIndex();
    if (index !== null) {
      return { title: `Photo ${index + 1} of ${photos().length}`, back: ['Photos', 'gx-photo-back'], actions: [] };
    }
    const canShow = library.state === 'read' && photos().length > 1;
    return { title: 'Photos', actions: canShow ? [{ t: 'Slideshow', ic: 'play', k: 'gx-slideshow' }] : [] };
  },
  render: () => {
    if (library.state === 'reading') return placeholderGrid();
    if (library.state === 'failed') return LAYER.ui.empty({ icon: 'image', tone: 'warn', title: 'Couldn’t open your photos', line: 'The tablet can’t open them right now. Try again in a moment.', action: `<button class="a-btn prom" data-ax="gx-photos-retry" data-t="photos-retry">${axi('retry', 22, 2.2)}Try again</button>` });
    if (!photos().length) return LAYER.ui.empty({ icon: 'image', title: 'No photos yet', line: 'Photos your family sends will appear here.' });
    if (state.slide !== null) return slideView();
    const index = state.picker ? null : viewerIndex();
    if (index !== null) return viewerView(index);
    X.files.view = null;
    return gridView();
  },
  greeting: () => {
    if (library.state === 'failed') return PHOTOS_FAILED;
    const index = state.picker || state.slide !== null ? null : viewerIndex();
    if (index === null) return '';
    const photo = photos()[index];
    const sender = senderOf(photo);
    const next = index < photos().length - 1 ? ' Tap the arrow to see the next one.' : '';
    return `This is ${sender ? `${sender}’s` : 'your'} photo from ${String(photo.when || 'before').replace(/^(This|Last|Yesterday|Today)\b/, (word) => word.toLowerCase())}.${next}`;
  },
  state: () => {
    if (library.state !== 'read') return library.state === 'failed' ? 'Photos app: the photos could not be opened. A “Try again” button is on screen.' : 'Photos app: opening her photos.';
    if (state.slide !== null) return 'Photos app: a slideshow is playing. A Stop button is at the top; a tap anywhere stops it.';
    const index = viewerIndex();
    if (index !== null && !state.picker) {
      const photo = photos()[index];
      const sender = senderOf(photo);
      return `Photos app: photo ${index + 1} of ${photos().length} is open full size (${photo.k}, ${photo.when}${sender ? `, from ${sender}` : ', her own'}). Under the photo: ${callablePeople().includes(sender) ? `Video call ${sender} (photo-call), ` : ''}Share (photo-share) and Delete (photo-delete), which asks first.`;
    }
    return `Photos app${state.picker ? ', choosing a photo to send to Grace' : ''}. Photos you can point at: ${photos().map((photo, position) => `fp-${position} = ${photo.k} (${photo.when}${photo.from ? `, ${photo.from}` : ''}${isNew(photo) ? ', new' : ''})`).join('; ') || 'none'}.`;
  },
});

const narrow = (change) => {
  state.narrowed = { ...(state.narrowed || fileList().EVERYTHING), ...change };
};
LAYER.act('photo-from', (from) => narrow({ from: from || '' }));
LAYER.act('photo-dates', (dates) => narrow({ dates }));
LAYER.act('photo-all', () => {
  state.narrowed = null;
});
LAYER.act('photo', (index) => {
  const position = Number(index);
  if (state.picker) {
    choosePhoto(position);
    return;
  }
  X.files.view = position;
  state.size = 100;
  markSeen(position);
  X._key = null;
});
LAYER.act('photo-step', (step) => {
  const index = viewerIndex();
  if (index === null) return;
  const next = Math.max(0, Math.min(photos().length - 1, index + Number(step)));
  if (next !== index) state.size = 100;
  X.files.view = next;
  markSeen(next);
});
LAYER.act('photo-size', (step) => {
  state.size = LAYER.need('fileSize').nextSize(state.size, step);
});
LAYER.act('photo-back', () => {
  X.files.view = null;
  X._key = null;
});
LAYER.act('photos-retry', () => readLibrary());

LAYER.act('photo-call', (name) => {
  if (!X.online) {
    G.notice({ i: axi('wifi', 30, 2.2), c: '', t: 'Video calls need the internet.', l: '', b: [], x: 'ntcx' });
    return;
  }
  const calling = LAYER.need('calling');
  if (calling) calling.place(name);
});

LAYER.act('photo-share', () => {
  const index = viewerIndex();
  if (index === null) return;
  const photo = photos()[index];
  share().open({
    title: 'Share this photo',
    email: () => {
      X.files.view = null;
      S.view = 'email';
      X.mail.read = null;
      X.mail.compose = { to: '', cc: [], bcc: [], subj: 'A photo', body: '', att: [photo.k], picker: true };
      state.compose = { compose: X.mail.compose, key: photo.k, ids: new Set(X.mail.items.map((item) => item.id)) };
      state.result = null;
    },
  });
});

LAYER.act('photo-delete', () => {
  if (viewerIndex() !== null) state.deleting = true;
});
LAYER.act('photo-keep', () => {
  state.deleting = false;
});
LAYER.act('photo-delete-yes', () => {
  state.deleting = false;
  const index = viewerIndex();
  if (index === null) return;
  state.undo = { index, photo: photos().splice(index, 1)[0] };
  X.files.view = null;
  X._key = null;
  share().undoNotice('Photo deleted', 'gx-photo-undo');
});
LAYER.act('photo-undo', () => {
  const undo = state.undo;
  X.ntc = null;
  if (!undo) return;
  if (state.undoFails) {
    state.undoFails = false;
    share().undoFailNotice('This photo couldn’t be brought back', 'gx-photo-undo');
    return;
  }
  photos().splice(Math.min(undo.index, photos().length), 0, undo.photo);
  state.undo = null;
});

LAYER.dialog('photo-delete', () => {
  const index = S.view === 'photos' && state.deleting ? viewerIndex() : null;
  if (index === null) return '';
  return `<h3 class="a-h" style="font-size:30px;line-height:38px">Delete this photo?</h3><div class="a-btns"><button class="a-btn warn" data-ax="gx-photo-delete-yes" data-t="photo-delete-yes">${axi('trash', 22, 2.2)}Delete it</button><button class="a-btn" data-ax="gx-photo-keep">Keep it</button></div>`;
});

function stopSlideshow() {
  clearInterval(slideTimer);
  slideTimer = null;
  state.slide = null;
}

function otherOverlayShowing() {
  const overlay = $('gxOverlay');
  return !!overlay && overlay.children.length > 0;
}

function startSlideshow() {
  if (photos().length < 2) return;
  stopSlideshow();
  state.slide = 0;
  X.files.view = null;
  X._key = null;
  slideTimer = setInterval(() => {
    if (S.view !== 'photos' || otherOverlayShowing() || state.slide === null) {
      stopSlideshow();
      G.render();
      return;
    }
    state.slide = (state.slide + 1) % photos().length;
    G.render();
  }, SLIDE_MS);
}

LAYER.act('slideshow', startSlideshow);
LAYER.act('photos-ask-grace', () => {
  if (library.state === 'failed') {
    LAYER.grace(PHOTOS_FAILED);
    queueMicrotask(() => LAYER.pointAtNamed(PHOTOS_FAILED));
    return;
  }
  LAYER.grace('Which photos would you like to see?', ['Show Susan’s photos']);
});
LAYER.act('slideshow-stop', () => {
  stopSlideshow();
  X._key = null;
});

function choosePhoto(index) {
  const photo = photos()[index];
  const picker = state.picker;
  state.picker = null;
  S.view = picker.returnTo;
  X._key = null;
  if (!photo) return;
  const sender = senderOf(photo);
  const picture = PICTURES[photo.k] || 'your photo';
  if (!share().attach({ name: photo.k, picture: true })) return;
  share().graceEvent(`Margaret chose a photo from Photos to show you: ${photo.k} (${picture}), ${photo.when}${sender ? `, from ${sender}` : ', one of her own'}. Say in one sentence which photo it is, then ask what she would like to do with it.`, 'You chose a photo. I need the internet to look at it with you.', `That’s ${picture}${sender ? `, from ${sender}` : ''}. What would you like to do with it?`);
}

LAYER.act('photo-pick-cancel', () => {
  const picker = state.picker;
  state.picker = null;
  if (picker) S.view = picker.returnTo;
});

LAYER.takeover('#addPop [data-add="photo"]', () => {
  $('addPop').hidden = true;
  $('addB').setAttribute('aria-expanded', 'false');
  stopSlideshow();
  state.picker = { returnTo: S.view === 'photos' ? 'home' : S.view };
  X.files.view = null;
  LAYER.open('photos');
});

function composeResult(started) {
  const added = X.mail.items.find((item) => !started.ids.has(item.id));
  if (!added) return null;
  if (added.folder === 'sent') return `Sent to ${started.compose.to}`;
  if (added.folder === 'outbox') return added.gxWaitsFor ? `Not sent yet. ${added.gxWaitsFor} needs you to sign in again.` : 'Waiting in Outbox until you’re back online';
  return added.folder === 'drafts' ? 'Saved to Drafts' : null;
}

function returnFromCompose() {
  const started = state.compose;
  if (!started || X.mail.compose === started.compose) return;
  state.compose = null;
  if (S.view !== 'email') return;
  const index = photos().findIndex((photo) => photo.k === started.key);
  const text = composeResult(started);
  S.view = 'photos';
  X.files.view = index >= 0 ? index : null;
  state.result = text && index >= 0 ? { key: started.key, text } : null;
  lastView = 'photos';
}

LAYER.hook('mailView', (original) => () => {
  const html = original();
  const started = state.compose;
  const compose = X.mail.compose;
  if (S.view !== 'email' || !started || compose !== started.compose || compose.pickFor) return html;
  if (compose.picker) G.hdr('New email', { back: ['Photo', 'cdiscard'] });
  else G.hdr('New email', { back: ['Photo', 'cback'], actions: [{ t: 'Discard', ic: 'trash', k: 'cdiscard' }] });
  return html;
});

let lastView = S.view;
LAYER.hook('axRender', (original) => () => {
  returnFromCompose();
  if (lastView === 'photos' && S.view !== 'photos') {
    stopSlideshow();
    state.narrowed = null;
    state.picker = null;
    state.deleting = false;
    state.result = null;
  }
  if (state.undo && (S.view !== 'photos' || viewerIndex() !== null || state.slide !== null)) {
    state.undo = null;
    share().endUndo('gx-photo-undo');
  }
  lastView = S.view;
  original();
  if (state.slide !== null && otherOverlayShowing()) stopSlideshow();
});

LAYER.rule('photos', 'Photos shows Margaret’s pictures in her date groups, newest first. Ring a photo with its target (fp-0, fp-1, …). To open one full size, send "photos": {"open": "fp-N"}; to start the slideshow, send "photos": {"slideshow": true}. Sharing and deleting are her own taps on Share and Delete; never say a photo was sent until the tablet shows “Sent to …”.');

LAYER.apply('photos', (value) => {
  const said = [];
  if (!value || library.state !== 'read') return said;
  if (value.open != null) {
    const match = /^fp-(\d+)$/.exec(String(value.open));
    const index = match ? Number(match[1]) : photos().findIndex((photo) => photo.k === String(value.open));
    if (photos()[index]) {
      stopSlideshow();
      state.picker = null;
      S.view = 'photos';
      X.files.view = index;
      markSeen(index);
      said.push(`Opened photo ${index + 1}`);
    }
  }
  if (value.slideshow === true && photos().length > 1) {
    S.view = 'photos';
    state.picker = null;
    startSlideshow();
    said.push('Started the slideshow');
  }
  return said;
});

LAYER.canned((lower) => {
  if (!/\b(photos?|pictures?|pics)\b/.test(lower) || /\b(remind|email|document)\b/.test(lower)) return null;
  const fresh = photos().filter(isNew);
  const senders = [...new Set(fresh.map(senderOf))];
  const news = fresh.length ? ` ${senders.join(' and ')} sent ${fresh.length === 1 ? 'a new one' : `${fresh.length} new ones`} this week.` : '';
  stopSlideshow();
  state.picker = null;
  X.files.view = null;
  LAYER.open('photos');
  if (library.state === 'failed') return PHOTOS_FAILED;
  if (library.state === 'reading') return 'I’m opening your photos.';
  if (!photos().length) return 'You don’t have any photos yet. Photos your family sends will appear here.';
  return `Here are your photos.${news}`;
});
