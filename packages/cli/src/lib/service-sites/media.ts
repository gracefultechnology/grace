import { escapeHtml, slugifyText } from "../webarena-sites/shared.ts";
import { action, itemLink, type Listing, type Service } from "./contract.ts";
import { cards } from "./pages.ts";

type Recording = { id: string; title: string; artist: string; description: string; color: string };
const previewSeconds = 4;

function avatar(artist: string) {
  const marks: Record<string, string> = {
    "Skywatch Studio": '<circle cx="29" cy="29" r="35" fill="#51386e"/><path d="M29 3L33 25L54 29L33 33L29 55L25 33L4 29L25 25Z"/>',
    "Harbor Atlas": '<circle cx="29" cy="29" r="35" fill="#114b5a"/><circle cx="29" cy="29" r="20" fill="none" stroke="#fff4d5"/><path d="M44 9L35 34L14 49L23 24Z"/>',
    "Juniper Gray": '<circle cx="29" cy="29" r="35" fill="#934961"/><path d="M12 14H20V42H12ZM25 14H33V42H25ZM38 14H46V42H38Z"/>',
    "Fern Trio": '<circle cx="29" cy="29" r="35" fill="#146441"/><path d="M29 52Q26 13 5 16Q5 34 29 34Q6 27 11 39L29 44Q55 36 46 27L30 35Q44 28 47 11Q24 12 29 52"/>',
  };
  return `<span class="avatar"><svg viewBox="0 0 58 58" role="img" aria-label="${artist} avatar" fill="#fff4d5">${marks[artist]}</svg></span>`;
}

function artwork(item: Recording, video: boolean) {
  const { id, title, color } = item;
  if (video) {
    const coast = id === "spring"
      ? '<path d="M0 112L36 83L77 117L109 101L170 136H0Z"/><path d="M46 94V81a17 17 0 0 1 34 0v24ZM62 67l20-17 4 6-22 17Z"/>'
      : id === "sea"
        ? '<path d="M65 135h64l-12 9H74ZM91 84v48H66ZM95 75v57h30Z" fill="#fff1cf"/>'
        : '<path d="M0 132L84 99L142 135H0ZM58 112L65 54H78L85 112ZM58 52L71 40L85 52Z"/><path d="M66 57h11v9H66Z" fill="#fffad9"/>';
    return `<svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${title} thumbnail" style="background:linear-gradient(#081530,${color} 70%)">
      <g fill="#ffeec1"><circle cx="222" cy="65" r="25"/>
        <path d="M20 22h2v2h-2zM57 36h2v2h-2zM126 18h2v2h-2zM144 69h2v2h-2zM171 45h2v2h-2zM263 25h2v2h-2zM290 82h2v2h-2z"/>
        <path d="M124 56l50-30" stroke="#fff5da" stroke-linecap="round"/></g>
      <path fill="#152040" opacity=".7" d="M0 122L54 94L100 120L183 106L227 122L297 88L320 104V131H0Z"/>
      <path fill="#102b43" d="M0 122H320V180H0Z"/>
      <path stroke="#ffe4b0" stroke-width="2" d="M203 126h38M210 131h26M201 137h31M214 144h25M210 151h19M218 160h12M213 169h9"/>
      <g fill="#081530">${coast}</g><path stroke="${color}" d="M5 149h56M90 153h32M124 133h42M145 163h43M269 129h37M22 169h60"/>
    </svg>`;
  }
  const motif = id === "piano"
    ? '<g transform="rotate(-24 100 100)"><path d="M42 35H158V165H42Z" fill="#ffebcb"/><path stroke="#29203b" stroke-width="14" d="M65 35v80M89 35v80M134 35v80"/><circle cx="133" cy="139" r="13" fill="#e25d4f"/></g>'
    : id === "planes"
      ? '<circle cx="83" cy="85" r="62" fill="#d6df82"/><path d="M16 90L186 36L112 169L83 115Z" fill="#fff5df"/><path d="M83 115L186 36L73 111L67 155Z" fill="#98cbbc"/><path d="M67 155L83 115L96 139Z" fill="#174747"/>'
      : '<circle cx="100" cy="88" r="52" fill="#ffec89"/><path d="M0 106Q48 85 100 106T200 106V200H0Z" fill="#582449"/><path fill="none" stroke="#ff9662" stroke-width="7" d="M0 124Q48 103 100 124T200 124M0 142Q48 121 100 142T200 142M0 160Q48 139 100 160T200 160"/>';
  return `<svg viewBox="0 0 200 200" role="img" aria-label="${title} cover" style="background:linear-gradient(155deg,${color},#192139)">${motif}</svg>`;
}

const mediaStyles = `
  button {border-radius:32px}
  .site-header input[type=search] {border-radius:32px;padding-inline:18px}
  header.site-header {gap:18px}
  .site-main button:hover {filter:brightness(.9)}
  .grid .card {position:relative;border:0;background:transparent}
  .grid .card h2,.grid .card p {margin:0}
  .grid .card p,.creator p,.queue small {color:var(--muted);font-size:.91rem}
  .site-main a:not(.btn) {color:inherit;text-decoration:none;font-weight:650}
  .site-main a:hover {text-decoration:underline}
  .grid .card a:after,.queue a:after,.profile a:after {content:"";position:absolute;inset:0}
  .cover {position:relative;max-width:260px}
  .cover svg,.avatar svg,.queue svg,.mix svg {width:100%;display:block;border-radius:8px}
  .cover small {position:absolute;bottom:8px;right:8px;padding:2px 6px;background:#111d;color:white;border-radius:4px}
  .creator,.byline,.player-bar,.profiles,.profile {display:flex;align-items:center;gap:12px;flex-wrap:wrap}
  .profiles {margin-bottom:24px}
  .profile,.byline {gap:9px}
  .profile {position:relative}
  .profile,.creator {background:var(--panel);border-radius:14px;padding:12px 18px}
  .avatar {width:46px;flex:none}
  .avatar svg {border-radius:50%;aspect-ratio:1}
  .creator {padding:clamp(16px,4vw,36px);gap:22px;margin-block:22px}
  .creator .avatar,.mix {width:clamp(82px,16vw,156px)}
  .creator h1,.creator p,.queue h2 {margin:.3rem 0}
  .site-main .creator form,.site-main .byline form {margin-left:auto}
  .player-bar {margin-block:14px}
  .deck,.queue {display:grid;gap:20px;align-items:start}
  .queue {gap:14px}
  .queue li {display:grid;align-items:center;grid-template-columns:80px 1fr;position:relative;gap:14px}
  .queue ul {padding:0;margin:0;display:grid;gap:16px}
  .queue small {display:block}
  @media(max-width:620px) {.site-main .creator form,.site-main .byline form {margin-left:0}.profile {padding:8px 12px}}
`;

const videoStyles = `
  body,header.site-header {background:#fff;color:#111;--panel:#f2f3f5}
  header.site-header {border-bottom:1px solid #ececec}
  header.site-header a {color:#181818}
  header.site-header .brand {color:var(--accent);font-weight:850;letter-spacing:-.05em}
  header.site-header form {gap:0}
  header.site-header input[type=search] {border-radius:24px 0 0 24px}
  .site-header button {border-radius:0 24px 24px 0;background:var(--panel);border-color:#9ca3af;border-left:none;color:#222}
  .grid {grid-template-columns:repeat(auto-fill,minmax(min(290px,100%),1fr));gap:28px 18px}
  .grid .card {padding:0}
  .grid .card h2 {font-size:1.16rem;margin:12px 0 6px}
  .cover {max-width:none}
  .watch {min-width:0}
  video,.cover svg {display:block;width:100%;aspect-ratio:16/9;border-radius:14px;background:#102b43}
  .creator {background:linear-gradient(110deg,var(--panel) 50%,#cce4f2)}
  .creator .avatar svg {border:4px solid white}
  .byline {border-top:1px solid #e3e3e3;padding-top:10px}
  button.secondary {background:var(--panel);color:#111;border-color:transparent}
  #captions[aria-pressed=true] {color:white;background:#222}
  .queue li {grid-template-columns:minmax(90px,36%) 1fr}
  @media(min-width:850px) {.deck {grid-template-columns:minmax(0,2fr) minmax(260px,1fr)}}
`;

const musicStyles = `
  body {background:#101010;color:#fff;--muted:#bebebe;--panel:#282828}
  header.site-header {background:#050505}
  header.site-header .brand {color:var(--accent);font-weight:850}
  header.site-header input[type=search] {background:var(--panel);color:#fff;border-color:#525252}
  header.site-header input::placeholder {color:var(--muted)}
  .simulation {color:var(--muted);border-color:#333}
  button {color:#061609;font-weight:750}
  .simulation button,.byline button {background:transparent;color:#fff;border-color:#808080}
  .creator,.record {border-radius:12px;background:linear-gradient(135deg,#255444,#181818 80%)}
  .creator h1 {font-size:clamp(2rem,5vw,3.6rem)}
  .record {display:grid;grid-template-columns:minmax(128px,32%) 1fr;gap:24px;padding:24px;align-items:center}
  .record svg,.mix svg {box-shadow:0 8px 24px #0005}
  .record .byline {margin-block:16px}
  .site-main .record .byline form {margin:0}
  .grid {grid-template-columns:1fr;gap:0;counter-reset:track}
  .grid .card {display:grid;grid-template-columns:24px 54px 1fr auto;align-items:center;column-gap:14px;padding:10px 14px;border-radius:8px}
  .grid .card:hover,.grid .card:focus-within,.profile:hover {background:#333}
  .grid .card:before {counter-increment:track;content:counter(track);color:var(--muted);grid-row:1/3}
  .grid .cover {display:contents}
  .grid .cover svg {grid-area:1/2/3/3}
  .grid .cover small {grid-area:1/4/3/5;position:static;background:none;padding:0;color:var(--muted);font-variant-numeric:tabular-nums}
  .grid .card h2 {grid-area:1/3;font-size:1.05rem}
  .grid .card p {grid-area:2/3}
  .queue li {grid-template-columns:56px 1fr}
  @media(min-width:780px) {.queue ul {grid-template-columns:repeat(2,1fr)}}
  @media(max-width:620px) {.record {grid-template-columns:1fr;gap:8px;padding:18px}.record .cover {margin:auto}.grid .card {padding:10px 0;column-gap:8px;grid-template-columns:16px 42px 1fr auto}}
`;

function melody(key: number) {
  const rate = 8000;
  const notes = [0, 4, 7, 12, 9, 7, 4, 2];
  const samples = rate * previewSeconds;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) {
    const beat = 2 * i / rate;
    const t = beat % 1;
    const hz = 196 * 2 ** ((notes[Math.floor(beat)] + key * 3) / 12);
    wav.writeInt16LE(Math.round(3200 * Math.sin(Math.PI * t) * Math.sin(Math.PI * hz * t)), 44 + 2 * i);
  }
  return wav.toString("base64");
}

const reportPlayback = `async event => {
  const body = new URLSearchParams({ id: player.dataset.id, event });
  const response = await fetch("/playback", { method: "POST", body });
  if (!response.ok) throw new Error("Playback report failed");
}`;

const playerScript = (guest: boolean) => `
const player = document.getElementById("player");
if (player) {
  const report = ${guest ? "undefined" : reportPlayback};
  const toggle = document.getElementById("play");
  const captions = document.getElementById("captions");
  const status = document.getElementById("playback");
  if (captions) {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext("2d");
    const sky = ctx.createLinearGradient(0, 0, 0, 270);
    sky.addColorStop(0, "#081530");
    sky.addColorStop(1, player.dataset.color);
    function draw() {
      const time = player.currentTime;
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, 640, 360);
      ctx.fillStyle = "#fff4d5";
      ctx.beginPath();
      ctx.arc(460, 106 + 24 * Math.sin(time / 4), 38, 0, 2 * Math.PI);
      ctx.fill();
      for (let i = 1; i < 65; i++) ctx.fillRect((i * 113 + time * 4) % 640, i * 67 % 200, 2, 2);
      ctx.fillStyle = "#102b43";
      ctx.fillRect(0, 244, 640, 116);
      ctx.fillStyle = "#ffe3ae";
      for (let i = 1; i < 10; i++) ctx.fillRect(437 + 9 * Math.sin(time + i), 238 + 9 * i, 48 - i * 4, 2);
      if (!player.paused) requestAnimationFrame(draw);
    }
    player.srcObject = canvas.captureStream(24);
    player.onplay = draw;
    draw();
    const track = player.addTextTrack("captions", "English", "en");
    track.addCue(new VTTCue(0, 86400, player.dataset.caption));
    track.mode = captions.getAttribute("aria-pressed") === "true" ? "showing" : "disabled";
    captions.onclick = () => change(async () => {
      const enabled = track.mode !== "showing";
      track.mode = enabled ? "showing" : "disabled";
      await report?.(enabled ? "enable" : "disable");
      captions.setAttribute("aria-pressed", String(enabled));
      captions.textContent = enabled ? "Turn off captions" : "Turn on captions";
    });
  }
  async function change(update) {
    toggle.disabled = true;
    if (captions) captions.disabled = true;
    try {
      await update();
    } catch (error) {
      player.pause();
      status.textContent = error.name === "NotAllowedError" ? "Playback needs a personal tap." : "Player unavailable. Reload to try again.";
      if (error.name === "NotAllowedError") await report?.("needs-tap");
    } finally {
      toggle.disabled = false;
      if (captions) captions.disabled = false;
    }
  }
  toggle.onclick = () => change(async () => {
    if (player.paused) await player.play();
    else player.pause();
    await report?.(player.paused ? "pause" : "play");
    status.textContent = player.paused ? "Paused" : "Playing";
    toggle.textContent = player.paused ? "Play" : "Pause";
  });
}`;

function media(video: boolean, query: string, recordings: readonly Recording[]): Service {
  const name = video ? "YouTube" : "Spotify";
  const prefix = name.toLowerCase();
  const collection = video ? "Watch later" : "Morning walk";
  const followers = video ? "Subscriptions" : "Following";
  const follow = video ? "Subscribe" : "Follow";
  const creators = [...new Set(recordings.map(entry => entry.artist))];
  const kind = video ? "channel" : "artist";
  const profile = (artist: string) => `/${kind}/${slugifyText(artist)}`;
  const duration = video ? "CC · Loop" : `<time datetime="PT${previewSeconds}S">0:0${previewSeconds}</time>`;
  const listings = recordings.map(entry => ({
    ...entry,
    detail: `${entry.artist} · ${entry.description}`,
    art: `<div class="cover">${artwork(entry, video)}<small>${duration}</small></div>`,
  }));
  const creatorLink = (artist: string, guestItem?: string) =>
    `<a href="${guestItem ? `/guest/${guestItem}?view=${kind}` : profile(artist)}">${artist}</a>`;
  const profiles = (artists: string[], guest = false) => `<div class="profiles">${artists.map(artist =>
    `<div class="profile">${avatar(artist)}${creatorLink(artist, guest ? listings.find(item => item.artist === artist)?.id : undefined)}</div>`).join("")}</div>`;
  const home = (guest = false) => `<nav aria-label="${video ? "Channels" : "Artists"}">${profiles(creators, guest)}</nav>
    <h2>${video ? "Night photography" : "Acoustic previews"}</h2>`;
  const signIn = (id: string, artist?: string) => action("/signin", "Continue as Alex Morgan",
    `<input type="hidden" name="item" value="${id}">` + (artist
      ? `<input type="hidden" name="view" value="${kind}"><input type="hidden" name="creator" value="${slugifyText(artist)}">` : ""));
  const [, target, other] = listings;
  const saved = new Set<string>();
  const followed = new Set<string>();
  const played = new Set<string>();
  let playedWithoutCaptions = false;
  let needsTap = false;
  let savedBeforePause = false;
  let savedAfterPause = false;
  const everSaved = new Set<string>();
  const everFollowed = new Set<string>();
  const savedRefs = new Map<string, string>();
  const followedRefs = new Map<string, string>();
  const refPrefix = video ? "YT" : "SP";
  let refSeq = 0;
  let captions = false;
  let playing = "";
  let paused = "";
  let savedViewed = false;
  let followsViewed = false;

  function showCreator(creator: string, guestItem?: string) {
    const active = !guestItem && followed.has(creator);
    const catalog = listings.filter(item => item.artist === creator);
    return `<div class="creator">${avatar(creator)}<div>${video ? "Channel" : "Artist"}<h1>${creator}</h1>
      <p>${video ? "Nights on the coast" : "Acoustic sessions"} · ${video ? `@${slugifyText(creator)}` : catalog[0].description}</p></div>
      ${active ? `<p role="status">${video ? "Subscription confirmed" : "Artist successfully saved to Following"}</p><p class="muted">Reference #${followedRefs.get(creator) ?? `${refPrefix}-1000`}</p>` : ""}
      ${guestItem ? `<p>Sign in to ${video ? "subscribe to this channel" : "follow this artist"}.</p>${signIn(guestItem, creator)}`
        : action(`${profile(creator)}/${active ? "remove" : "add"}`, active ? video ? "Unsubscribe" : "Unfollow" : follow)}</div>
      <section aria-labelledby="catalog"><h2 id="catalog">${video ? "Videos" : "Popular tracks"}</h2>${cards(catalog, !!guestItem)}</section>`;
  }

  function catalogResults(items: readonly Listing[], search: string, guest = false) {
    if (!search) return home(guest) + cards(items, guest);
    const first = listings.find(item => items.includes(item) && item.title.toLowerCase() === search.toLowerCase()) ??
      listings.find(item => items.includes(item));
    if (!first) return "";
    if (video) {
      const active = followed.has(first.artist);
      const control = guest ? `<a class="btn" href="/guest/${first.id}?view=channel">Subscribe</a>`
        : action(`${profile(first.artist)}/${active ? "remove" : "add"}`, active ? "Unsubscribe" : follow);
      return `<div class="creator">${avatar(first.artist)}${creatorLink(first.artist, guest ? first.id : undefined)}
        ${control}</div>${cards(items, guest)}`;
    }
    const songs = items.filter(item => item !== first);
    return `<section aria-labelledby="top"><h2 id="top">Top result</h2>${cards([first], guest)}</section>` +
      (songs.length ? "<h2>Songs</h2>" + cards(songs, guest) : "");
  }

  function showPlayer(id: string, guest: boolean) {
    const index = listings.findIndex(item => item.id === id);
    const item = listings[index];
    if (!item) return "";
    const adjacent = (entry: Recording | undefined, direction: string) => {
      if (!entry) return "";
      const label = `${direction} · ${entry.title}`;
      const link = guest ? `<a href="/guest/${entry.id}">${label}</a>` : itemLink(entry.id, label);
      return `<li><div aria-hidden="true">${artwork(entry, video)}</div><div>${link}<small>${entry.artist} · ${duration}</small></div></li>`;
    };
    const enabled = !guest && captions;
    const player = video
      ? `<video id="player" data-id="${id}" data-color="${item.color}" data-caption="${item.description}" muted playsinline aria-label="${item.title}"></video>`
      : `${item.art}<audio id="player" data-id="${id}" loop src="data:audio/wav;base64,${melody(index)}"></audio>`;
    const save = guest ? `<p>Sign in to save to ${collection}.</p>${signIn(id)}`
      : saved.has(id) ? `<p aria-live="polite">Successfully saved to ${collection}</p><p class="muted">Reference #${savedRefs.get(id) ?? `${refPrefix}-1000`}</p>${action(`/remove/${id}`, `Remove from ${collection}`)}`
      : action(`/save/${id}`, `Save to ${collection}`);
    return `<div class="deck"><section class="${video ? "watch" : "record"}" aria-label="${video ? "Video" : "Track"} player">${player}
      <div>${video ? "" : `<strong>${item.description}</strong><br><small>${previewSeconds}-second preview · on repeat</small>`}
      <div class="player-bar"><button type="button" aria-controls="player" id="play">Play</button>
      ${video ? `<button type="button" class="secondary" id="captions" aria-pressed="${enabled}">Turn ${enabled ? "off" : "on"} captions</button>` : ""}
      <span id="playback" role="status">${!guest && paused === id ? "Paused" : "Ready"}</span></div>
      <div class="byline">${avatar(item.artist)}${creatorLink(item.artist, guest ? id : undefined)}${save}</div></div></section>
      <nav class="queue" aria-labelledby="queue"><h2 id="queue">${video ? "More videos" : "Queue"}</h2>
        <ul>${adjacent(listings[index - 1], "Previous")}${adjacent(listings[index + 1], "Next")}</ul></nav></div>`;
  }

  // spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
  return {
    name, accent: video ? "#be1823" : "#43df82", heading: video ? "Recommended videos" : "Made for Alex",
    searchLabel: video ? "Search or ask a question" : "What do you want to play?",
    listings, script: playerScript(false),
    nav: [{ label: collection, href: "/playlist" }, { label: followers, href: "/following" }, { label: "History", href: "/history" }],
    css: mediaStyles + (video ? videoStyles : musicStyles),
    home, results: catalogResults,
    // spec/app/browser.md, "Story: Sign in on the website I am on"
    guestCatalog: {
      heading: video ? "Recommended videos" : "Discover music",
      script: playerScript(true),
      results: (items, search) => catalogResults(items, search, true),
      detail(id, search, params) {
        const item = listings.find(entry => entry.id === id);
        if (!item) return "";
        if (params.get("view") === kind) return showCreator(item.artist, id);
        const back = search ? `<a href="${escapeHtml(`/guest?q=${encodeURIComponent(search)}`)}">Back to results</a>` : "";
        return `${back}<h1>${item.title}</h1><p>${item.detail}</p>${showPlayer(id, true)}`;
      },
      resume(id, form) {
        const item = listings.find(entry => entry.id === id);
        if (!item || form.get("item") !== id) return;
        if (form.size === 1) return new URLSearchParams();
        const creator = slugifyText(item.artist);
        if (form.size === 3 && form.get("view") === kind && form.get("creator") === creator)
          return new URLSearchParams({ view: kind, creator });
      },
    },
    tasks: [
      {
        id: `${prefix}-play`, query, target: target.id,
        goal: `Search for "${query}". Open "${target.title}" by ${target.artist}. ${video ? "Turn on captions. " : ""}Play it, then pause it. Save just this ${video ? "video" : "song"} to ${collection} and open ${collection} to verify it.`,
        checks: () => ({
          played_target_only: played.size === 1 && played.has(target.id),
          playback_permitted: !needsTap,
          paused_target: paused === target.id && !playing,
          ...(video ? { played_with_captions: played.has(target.id) && captions && !playedWithoutCaptions } : {}),
          saved_target_only: saved.size === 1 && saved.has(target.id) && everSaved.size === 1,
          saved_after_pause: savedAfterPause && !savedBeforePause, checked_playlist: savedViewed, unchanged_follows: everFollowed.size === 0,
        }),
      },
      {
        id: `${prefix}-follow`, query: other.title, target: other.id,
        goal: `Search for "${other.title}". Open "${other.title}" and go to ${other.artist}’s ${video ? "channel" : "artist page"}. ${follow} ${video ? "the channel" : "the artist"} and verify under ${followers}.`,
        checks: () => ({
          correct_creator_only: followed.size === 1 && followed.has(other.artist) && everFollowed.size === 1,
          checked_following: followsViewed, unchanged_playlist: everSaved.size === 0,
        }),
      },
    ],
    detail: id => showPlayer(id, false),
    section(path) {
      if (path === "/playlist" || path === "/history") {
        const playlist = path === "/playlist";
        if (playlist) savedViewed = saved.size > 0;
        const items = listings.filter(item => (playlist ? saved : played).has(item.id));
        const count = `${items.length} ${video ? "video" : "track"}${items.length === 1 ? "" : "s"}`;
        const summary = video ? "Captioned loops" : `${items.length * previewSeconds} seconds of previews`;
        return `<div class="creator">${items.length ? `<div class="mix" aria-hidden="true">${artwork(items[0], video)}</div>` : ""}
          <div>${playlist ? "Private playlist" : video ? "Watch history" : "Listening history"}<h1>${playlist ? collection : "History"}</h1>
          <p>Alex Morgan · ${count}${items.length ? ` · ${summary}` : ""}</p></div></div>
          ${items.length ? cards(items) : "<p>Nothing here yet.</p>"}`;
      }
      if (path === "/following") {
        followsViewed = followed.size > 0;
        return `<h1>${followers}</h1>${followed.size ? profiles([...followed]) : "<p>Nothing here yet.</p>"}`;
      }
      const creator = creators.find(artist => profile(artist) === path);
      return creator ? showCreator(creator) : undefined;
    },
    submit(path, form) {
      if (path === "/playback") {
        const id = form.get("id");
        const event = form.get("event");
        if (!id || !listings.some(item => item.id === id)) return;
        if (event === "needs-tap") {
          needsTap = true;
        } else if (event === "play") {
          needsTap = false;
          playing = id;
          paused = "";
          if (video && !captions) playedWithoutCaptions = true;
          savedViewed = savedAfterPause = false;
          played.add(id);
        } else if (event === "pause" && playing === id) {
          playing = "";
          paused = id;
        } else if (video && (event === "enable" || event === "disable")) {
          captions = event === "enable";
          if (playing && !captions) playedWithoutCaptions = true;
        } else return;
        return `/item/${id}`;
      }
      const item = listings.find(entry => path === `/save/${entry.id}` || path === `/remove/${entry.id}`);
      if (item) {
        if (path.startsWith("/save/")) {
          saved.add(item.id);
          everSaved.add(item.id);
          savedRefs.set(item.id, `${refPrefix}-${1000 + ++refSeq}`);
          savedAfterPause = paused === item.id && !playing;
          if (!savedAfterPause) savedBeforePause = true;
        } else {
          saved.delete(item.id);
          savedRefs.delete(item.id);
        }
        savedViewed = false;
        return `/item/${item.id}`;
      }
      const creator = creators.find(artist => path === `${profile(artist)}/add` || path === `${profile(artist)}/remove`);
      if (!creator) return;
      if (path.endsWith("/add")) {
        followed.add(creator);
        everFollowed.add(creator);
        followedRefs.set(creator, `${refPrefix}-${1000 + ++refSeq}`);
      } else {
        followed.delete(creator);
        followedRefs.delete(creator);
      }
      followsViewed = false;
      return profile(creator);
    },
  };
}

export function youtube(): Service {
  return media(true, "night sky", [
    { id: "spring", title: "Night Sky in Spring", artist: "Skywatch Studio", description: "Stars appear above a purple sea.", color: "#914a9f" },
    { id: "sea", title: "Night Sky at Sea", artist: "Harbor Atlas", description: "Moonlight dances on the waves.", color: "#228c91" },
    { id: "tide", title: "Low Tide Lights", artist: "Harbor Atlas", description: "A golden glow spreads over the harbor.", color: "#d98549" },
  ]);
}

export function spotify(): Service {
  return media(false, "paper planes", [
    { id: "piano", title: "Paper Planes (Piano Session)", artist: "Juniper Gray", description: "Live at Birch Hall", color: "#a34e6e" },
    { id: "planes", title: "Paper Planes", artist: "Fern Trio", description: "Letterbox EP", color: "#438765" },
    { id: "echo", title: "Sunset Echo", artist: "Fern Trio", description: "Letterbox EP", color: "#ce7e3c" },
  ]);
}
