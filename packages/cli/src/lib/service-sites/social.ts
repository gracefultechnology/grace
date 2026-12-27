import { escapeHtml } from "../webarena-sites/shared.ts";
import { WIKI_ARTICLES } from "../webarena-sites/wikipedia-server.ts";
import { action, itemLink, type Listing, type Service, type Task } from "./contract.ts";
import { cards } from "./pages.ts";

type Profile = Listing & { kind: "profile"; art: string } & (
  | { handle: string; followers: number; following: number }
  | { town: string; friends: number; mutual: number; bio: string }
);
type Entry = Profile | (Listing & { owner: string } & (
  | { kind: "post"; tagged?: string; reel?: true }
  | { kind: "product"; town?: string; dimensions: string }
));
type SocialState = {
  connections: Set<string>;
  saved: Set<string>;
  everSaved: Set<string>;
  likes: Set<string>;
  comments: { post: string; text: string }[];
  savedViewed: boolean;
  notifications: number;
};

function only(items: Set<string>, id: string) {
  return items.size === 1 && items.has(id);
}

const submitScript = `
let revision = 0;
async function update(url, options) {
  const main = document.querySelector("main");
  if (main.inert) return;
  main.inert = true;
  main.setAttribute("aria-busy", "true");
  try {
    const response = await fetch(url, options);
    const page = new DOMParser().parseFromString(await response.text(), "text/html");
    const next = page.querySelector("main");
    if (!response.ok || !next || !next.querySelector(".simulation")) throw new Error();
    if (response.url !== location.href) {
      history.pushState(next.querySelector("[data-close-listing]") ? { listing: true } : null, "", response.url);
      scrollTo(0, 0);
    }
    document.title = page.title;
    const endpoint = new URL(url).pathname;
    if (options?.method === "POST" && !endpoint.startsWith("/watch/") && !endpoint.startsWith("/unwatch/")) {
      const notice = document.createElement("p");
      notice.setAttribute("aria-live", "polite");
      notice.textContent = endpoint.startsWith("/comment/") ? "Comment posted." : "Changes saved.";
      const ref = document.createElement("p");
      ref.className = "muted";
      ref.textContent = "Reference #SM-" + String(1000 + revision + 1);
      next.querySelector("h1").after(notice, ref);
    }
    next.dataset.revision = String(++revision);
    main.replaceWith(next);
  } catch {
    main.inert = false;
    main.removeAttribute("aria-busy");
    const alert = document.createElement("p");
    alert.setAttribute("role", "alert");
    alert.textContent = "Could not check this change. Refresh before trying again.";
    main.prepend(alert);
  }
}
document.addEventListener("submit", event => {
  const form = event.target;
  if (form.method !== "post" || form.getAttribute("action") === "/logout") return;
  event.preventDefault();
  update(form.action, { method: "POST", body: new URLSearchParams(new FormData(form)) });
});
`;

const profileScript = `
document.addEventListener("keydown", event => {
  if (!event.target.matches('[role="tab"]')) return;
  if (event.key === " ") {
    event.preventDefault();
    event.target.click();
    return;
  }
  const tabs = [...event.target.parentElement.children];
  const active = tabs.indexOf(event.target);
  const index = { ArrowLeft: active - 1, ArrowRight: active + 1, Home: 0, End: tabs.length - 1 }[event.key];
  if (typeof index === "number") {
    event.preventDefault();
    tabs[(index + tabs.length) % tabs.length].focus();
  }
});
document.addEventListener("click", event => {
  const toggle = event.target.closest(".clip button");
  if (toggle) {
    const play = toggle.getAttribute("aria-pressed") === "false";
    toggle.setAttribute("aria-pressed", String(play));
    toggle.textContent = play ? "Pause reel" : "Play reel";
  }
});
`;

const socialScript = submitScript + profileScript + `
document.addEventListener("click", event => {
  const link = event.target.closest("main a, nav a");
  if (!link || event.button || event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return;
  event.preventDefault();
  update(link.href).then(() => {
    if (link.matches('[role="tab"]')) document.querySelector('[aria-selected="true"]')?.focus();
  });
});
if (!document.querySelector('script[src="/search.js"]')) window.addEventListener("popstate", () => location.reload());
`;

const marketplaceScript = `
function dismissListing() {
  if (history.state?.listing) history.back();
  else update(new URL("/shop", location.origin));
}
function cancelDraft(panel) {
  panel.hidden = true;
  panel.querySelector("textarea").value = "";
  document.querySelector('[data-draft="' + panel.dataset.source + '"]').focus();
}
document.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.hasAttribute("data-close-listing")) return dismissListing();
  const panel = document.querySelector("#listing-draft");
  if (!panel) return;
  if (button.hasAttribute("data-cancel-draft")) return cancelDraft(panel);
  const source = button.dataset.draft;
  if (!source) return;
  if (panel.dataset.source !== source) panel.querySelector("textarea").value = "";
  panel.dataset.source = source;
  panel.querySelector("span").textContent = source === "message" ? "Message seller" : "Share caption";
  panel.hidden = false;
  panel.querySelector("textarea").focus();
});
document.addEventListener("keydown", event => {
  if (event.key !== "Escape" || event.isComposing || !document.querySelector("[data-close-listing]")) return;
  const panel = document.querySelector("#listing-draft");
  if (panel.hidden) dismissListing();
  else cancelDraft(panel);
});
`;

const socialStyles = `
  .portrait{width:84px;display:block;border-radius:50%;padding:4px;background:var(--ring);border:2px solid white}
  .card:has(.portrait) .handle{display:block;margin-top:8px;font-weight:600}
  .profile{display:flex;align-items:center;gap:clamp(14px,4vw,52px);padding:20px;background:#fff;border-radius:16px}
  .profile .portrait{width:clamp(76px,16vw,148px);flex:none}
  .profile strong{font-size:1.25rem;line-height:1.8}
  .counts,.post-actions,.tabs,.filters{display:flex;flex-wrap:wrap;gap:10px 22px;align-items:center}
  .counts{font-size:.94rem}.profile [role=status]{margin:0;color:#136448}
  .tabs{border-bottom:1px solid #d1d5db;margin:16px 0 24px}
  .tabs a,.filters a{text-decoration:none;font-weight:600;padding:12px 4px}
  .tabs a[aria-selected=true]{color:#19191e;border-bottom:3px solid var(--accent)}
  .filters{margin-bottom:20px}.filters a{padding:7px 14px;border-radius:24px}
  .filters a[aria-current=page]{background:var(--accent);color:white}
  .post-actions{margin:18px 0}.thread{max-width:620px}.thread input{max-width:100%;margin:6px 8px 6px 0}
  .listing{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));align-items:center;gap:24px}
  .listing h2{font-size:1rem}.listing .portrait{width:56px}.seller{display:flex;align-items:center;gap:12px}
  .table-art{display:block;width:100%;border-radius:12px}
  .clip{display:grid;justify-items:start;gap:8px}
  .clip circle{animation:sunset 5s ease-in-out infinite alternate paused}
  .clip:has(button[aria-pressed=true]) circle{animation-play-state:running}
  @keyframes sunset{from{transform:translate(-40px,-30px)}to{transform:translate(45px,75px)}}
`;

function portrait(title: string, background: string, coat: string, hair: string) {
  return `<svg class="portrait" role="img" aria-label="${title} profile photo" viewBox="0 0 100 100">
    <circle cx="50" cy="50" r="49" fill="${background}"/><path d="M14 83Q50 42 86 83Q50 115 14 83" fill="${coat}"/>
    <circle cx="50" cy="44" r="23" fill="#ffceab"/><path d="M25 46Q20 16 50 14Q80 14 75 49L60 32Q42 46 25 46" fill="${hair}"/>
    <path d="M42 46v3m16-3v3M45 56q5 5 10 0" fill="none" stroke="#412f37" stroke-width="3" stroke-linecap="round"/></svg>`;
}

function tableArt(wood: boolean) {
  const tone = wood ? "#915530" : "#263b42";
  return `<svg class="table-art" role="img" aria-label="${wood ? "Oak" : "Iron"} bistro table" viewBox="0 0 300 210">
    <rect width="300" height="210" fill="${wood ? "#e7e0d1" : "#c8dedb"}"/>
    <path fill="#fff6e2" d="M14 12h70v90H14z"/><path d="M49 12v90M14 60h70" stroke="#dfd3bd" stroke-width="5"/>
    <path fill="#debda1" d="M0 127h300v83H0z"/><ellipse cx="158" cy="177" rx="92" ry="14" fill="#c8a389"/>
    <path d="${wood ? "M108 80l84 97M192 80l-84 97" : "M150 80v76m0 0q-45 0-50 21m50-21q45 0 50 21"}" fill="none" stroke="${tone}" stroke-width="10"/>
    <ellipse cx="150" cy="82" rx="90" ry="24" fill="${tone}"/><ellipse cx="150" cy="76" rx="90" ry="23" fill="${wood ? "#bd804c" : "#496163"}"/>
    <path d="M155 49q-20-2-20-21q20 0 20 21q6-18 24-14q-3 15-24 14" fill="#39845a"/><path d="M142 48h26l-4 22h-18z" fill="#fbf4e7"/></svg>`;
}

function landscape(description: string, sky: string, hills: string) {
  return `<svg viewBox="0 0 300 170" role="img" aria-label="${description}" style="width:100%;max-width:480px;border-radius:10px">
    <rect width="300" height="170" fill="${sky}"/><circle cx="200" cy="62" r="33" fill="#fff4cf"/>
    <path d="M0 108L74 63L155 115L260 72L300 94V170H0Z" fill="${hills}"/>
    <path d="M0 121Q110 105 176 128T300 111V170H0Z" fill="#28474c"/>
    <path d="M116 124Q202 129 164 136T248 170H183Q121 148 146 139T116 124Z" fill="${sky}"/></svg>`;
}

function postMedia(item: Entry) {
  return item.kind === "post" && item.reel
    ? `<div class="clip">${item.art}<button type="button" aria-pressed="false">Play reel</button></div>`
    : item.art ?? "";
}

function social(name: "Instagram" | "Facebook", entries: Entry[], tasks: (state: SocialState) => Task[]): Service {
  const state: SocialState = {
    connections: new Set(), saved: new Set(), everSaved: new Set(), likes: new Set(),
    comments: [], savedViewed: false, notifications: 0,
  };
  const { connections, saved, likes, comments } = state;
  const photo = name === "Instagram";
  const store = photo ? "Shop" : "Marketplace";
  const people = photo ? "Following" : "Friend requests";
  const collection = (items: Entry[], guest = false) => items.length > 0 ? cards(items, guest) : "<p>Nothing here yet.</p>";
  const tabs = photo ? ["Posts", "Reels", "Tagged"] : ["Posts", "About", "Listings"];
  const selectedTab = (params: URLSearchParams) => tabs.find(tab => tab.toLowerCase() === params.get("tab"));
  const products = entries.filter(entry => entry.kind === "product");
  const towns = ["All locations", ...new Set(products.flatMap(item => item.town ? [item.town] : []))];
  const marketPath = (town: string) => town === "All locations" ? "/shop" : `/shop/${town.toLowerCase().replaceAll(" ", "-")}`;

  function marketSearch(query: string, town: string) {
    return `<form role="search" aria-label="Marketplace" action="/search">
      <input type="search" name="q" aria-label="Search Marketplace" placeholder="Search Marketplace"
        list="market-suggestions" maxlength="160" value="${escapeHtml(query)}" required>
      <datalist id="market-suggestions">${products.filter(item => town === towns[0] || item.town === town)
        .map(item => `<option value="${escapeHtml(item.title)}"></option>`).join("")}</datalist>
      <input type="hidden" name="filter" value="marketplace">
      ${town === towns[0] ? "" : `<input type="hidden" name="town" value="${escapeHtml(town)}">`}
      <button>Search Marketplace</button></form>`;
  }

  function searchFilters(items: readonly Listing[], query: string, params: URLSearchParams) {
    const options = [["all", "All"], ["people", "People"], ["marketplace", "Marketplace results"]];
    const selected = options.find(([id]) => id === params.get("filter"))?.[0] ?? "all";
    const links = options.map(([id, label]) => {
      const search = new URLSearchParams({ q: query });
      if (id !== "all") search.set("filter", id);
      return `<a href="/search?${escapeHtml(search.toString())}"${id === selected ? ' aria-current="page"' : ""}>${label}</a>`;
    });
    const town = towns.find(value => value === params.get("town")) ?? towns[0];
    const search = selected === "marketplace" ? marketSearch(query, town) : "";
    const controls = `<h2>Filters</h2><nav class="filters" aria-label="Search results filters">${links.join("")}</nav>${search}`;
    const matches = items.filter(item => {
      const entry = entries.find(candidate => candidate.id === item.id);
      if (selected === "people") return entry?.kind === "profile";
      if (selected === "marketplace") return entry?.kind === "product" && (town === towns[0] || entry.town === town);
      return true;
    });
    return { controls, matches };
  }

  function testSignIn(id: string, fields = "") {
    return action("/signin", "Continue as Alex Morgan", `<input type="hidden" name="item" value="${id}">${fields}`);
  }

  function guestActions(id: string, active: string, intent: string | null) {
    const tab = active === "Posts" ? "" : `<input type="hidden" name="tab" value="${active.toLowerCase()}">`;
    const notice = intent === "follow" ? "Sign in with the test account to follow this profile. No changes were made."
      : intent === "message" ? "Sign in with the test account to continue. This simulation cannot send messages." : "";
    return `<form class="post-actions" action="/guest/${id}">${tab}
        <button name="intent" value="follow">Follow</button>
        <button class="secondary" name="intent" value="message">Message</button>
      </form>${notice ? `<p role="status">${notice}</p>` : ""}${testSignIn(id, tab)}`;
  }

  function profile(person: Profile, active: string, guest?: URLSearchParams) {
    const { id } = person;
    const connected = !guest && connections.has(id);
    const label = photo ? connected ? "Unfollow" : "Follow" : connected ? "Cancel request" : "Add friend";
    const status = connected ? `<p role="status">${photo ? "Following" : "Friend request sent"}</p>` : "";
    const ownPosts = entries.filter(entry => entry.kind === "post" && entry.owner === id);
    const listings = products.filter(item => item.owner === id);
    const info = "handle" in person
      ? `<strong>${person.handle}</strong><div class="counts"><span>${ownPosts.length} posts</span>
        <span>${person.followers + Number(connected)} followers</span><span>${person.following} following</span></div>`
      : `<strong>${person.town}</strong><div class="counts"><span>${person.friends} friends</span><span>${person.mutual} mutual friends</span></div>`;
    const links = tabs.map(tab => {
      const href = guest ? `/guest/${id}${tab === "Posts" ? "" : "?tab=" + tab.toLowerCase()}`
        : tab === "Posts" ? `/item/${id}` : `/profile/${id}/${tab.toLowerCase()}`;
      return `<a role="tab" id="tab-${tab}" aria-controls="gallery" aria-selected="${tab === active}" tabindex="${tab === active ? 0 : -1}" href="${href}">${tab}</a>`;
    });
    function gallery() {
      const show = (items: Entry[]) => collection(items, Boolean(guest));
      if (active === "Listings") return show(listings);
      if (active === "About" && "bio" in person) return `<section class="card"><h2>About ${person.title}</h2><p>${person.bio}</p></section>`;
      if (active === "Tagged") return show(entries.filter(entry => entry.kind === "post" && entry.tagged === id));
      if (active === "Reels") return show(ownPosts.filter(entry => entry.kind === "post" && entry.reel));
      return show(ownPosts.filter(entry => entry.kind === "post" && !entry.reel))
        + (photo ? `<h2>Shop</h2>${show(listings)}` : "");
    }
    return `<section class="profile" aria-label="Profile">${person.art}<div>${info}${status}
        ${guest ? guestActions(id, active, guest.get("intent")) : action(connected ? `/disconnect/${id}` : `/connect/${id}`, label)}</div></section>
      <nav class="tabs" role="tablist" aria-label="Profile sections">${links.join("")}</nav>
      <section id="gallery" role="tabpanel" aria-labelledby="tab-${active}">${gallery()}</section>`;
  }

  // spec/app/browser.md, "Story: Sign in on the website I am on"
  const guestCatalog: Service["guestCatalog"] = photo ? {
    script: profileScript,
    detail(id, _query, params) {
      const item = entries.find(entry => entry.id === id);
      if (!item) return "";
      const title = `<h1>${item.title}</h1><p>${item.detail}</p>`;
      if (item.kind === "profile") return title + profile(item, selectedTab(params) ?? "Posts", params);
      const author = entries.find(entry => entry.id === item.owner);
      const byline = author ? `<a href="/guest/${author.id}">${author.title}</a>` : "";
      const details = item.kind === "product" ? `<p>${item.dimensions}</p>Seller` : "Posted by";
      return `${title}<article class="thread">${postMedia(item)}<div>${details} ${byline}</div>
        <p>Sign in with the test account to continue here.</p>${testSignIn(id)}</article>`;
    },
    resume(id, form) {
      if (form.size === 1 && form.get("item") === id) return new URLSearchParams();
      const tab = selectedTab(form);
      if (form.size === 2 && form.get("item") === id && tab && entries.some(entry => entry.id === id && entry.kind === "profile"))
        return new URLSearchParams({ tab: tab.toLowerCase() });
    },
  } : undefined;

  // spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
  return {
    name, accent: photo ? "#9e2466" : "#175ac4", heading: photo ? "Explore" : "News Feed",
    searchLabel: photo ? "Search input" : "Search Facebook", tasks: tasks(state),
    script: photo ? socialScript : socialScript + marketplaceScript,
    ...(!photo && { searchFilters }),
    ...(guestCatalog && { guestCatalog }),
    listings: entries.map(entry => "handle" in entry
      ? { ...entry, art: `${entry.art}<span class="handle">${entry.handle}</span>` } : entry),
    nav: [{ label: store, href: "/shop" }, { label: "Saved", href: "/saved" }, { label: people, href: "/connections" }],
    css: socialStyles + (photo
      ? "body{background:white;--ring:linear-gradient(45deg,#ffc44c,#f54867,#7334c4)}.profile{padding-inline:0}.tabs{justify-content:center}"
      : `body{background:#f0f2f5;--ring:#deebff}.profile{background:linear-gradient(105deg,#d6e9fa,white 68%)}.card{box-shadow:0 2px 5px #1829440d}
        main form[role=search]{display:flex;flex-wrap:wrap;gap:8px}main form[role=search] input{flex:1;min-width:170px}
        .listing .post-actions{gap:8px}.listing .post-actions form{margin:0}
        #listing-draft textarea{display:block;width:100%;margin:8px 0}`),
    section(path) {
      const town = towns.find(value => marketPath(value) === path);
      if (town) {
        const filters = photo ? "" : `<nav class="filters" aria-label="Pickup location">${towns.map(value =>
          `<a href="${marketPath(value)}" aria-current="${town === value ? "page" : "false"}">${value}</a>`).join("")}</nav>`;
        return `<h1>${store}</h1>${photo ? "" : marketSearch("", town)}${filters}${collection(products.filter(item => path === "/shop" || item.town === town))}`;
      }
      const [, route, id, tab] = path.split("/");
      if (route === "profile" && path === `/profile/${id}/${tab}`) {
        const person = entries.find(entry => entry.id === id);
        const active = tabs.find(value => value.toLowerCase() === tab);
        if (person?.kind === "profile" && active)
          return `<h1>${person.title}</h1><p>${person.detail}</p>${profile(person, active)}`;
      }
      if (path === "/saved") {
        state.savedViewed = saved.size > 0;
        return `<h1>Saved</h1>${collection(entries.filter(item => saved.has(item.id)))}`;
      }
      if (path === "/connections") return `<h1>${people}</h1>${collection(entries.filter(item => connections.has(item.id)))}`;
    },
    detail(id, params) {
      const item = entries.find(entry => entry.id === id);
      if (!item) return "";
      if (item.kind === "profile") return profile(item, photo ? selectedTab(params) ?? "Posts" : "Posts");
      const author = entries.find(entry => entry.id === item.owner);
      const byline = author ? itemLink(author.id, author.title) : "";
      const save = saved.has(id) ? action(`/unsave/${id}`, "Remove from saved") : action(`/save/${id}`, "Save");
      if (item.kind === "product") {
        const details = `<h2>Details</h2><p>${item.dimensions}</p><p>Available for local pickup${item.town ? " in " + item.town : ""}</p>
          <h2>Seller information</h2><div class="seller">${author?.art ?? ""}${byline}</div>`;
        if (photo) return `<article class="listing card">${item.art ?? ""}<div>${details}${save}</div></article>`;
        return `<section role="dialog" aria-label="${escapeHtml(item.title)}">
          <button type="button" class="secondary" data-close-listing>Close</button>
          <article class="listing card">${item.art ?? ""}<div>
            <div class="post-actions"><button type="button" data-draft="message">Message</button>${save}
              <button type="button" class="secondary" data-draft="share" aria-label="Share ${escapeHtml(item.title)}">Share</button></div>
            <div id="listing-draft" hidden>
              <label><span></span><textarea maxlength="240"></textarea></label>
              <p>Local draft only. Nothing will be sent.</p>
              <button type="button" class="secondary" data-cancel-draft>Cancel</button></div>
            ${details}${author ? itemLink(author.id, "Seller details") : ""}</div></article></section>`;
      }
      const like = likes.has(id) ? action(`/unlike/${id}`, "Unlike") : action(`/like/${id}`, "Like");
      return `<article class="thread">${postMedia(item)}<p>Posted by ${byline}</p>
        <div class="post-actions">${like}${save}</div><h2>Comments</h2>
        <p><strong>Robin</strong> Love those colors!</p>
        ${comments.filter(comment => comment.post === id).map(comment => `<p><strong>You</strong> ${escapeHtml(comment.text)}</p>`).join("")}
        ${action(`/comment/${id}`, "Post comment", '<label>Add a comment <input name="text" type="text" required maxlength="240" pattern=".*\\S.*"></label>')}</article>`;
    },
    submit(path, form) {
      const match = /^\/([a-z]+)\/([a-z-]+)$/u.exec(path);
      if (!match) return;
      const [, verb, id] = match;
      const item = entries.find(entry => entry.id === id);
      if (!item) return;
      if (item.kind === "profile" && (verb === "connect" || verb === "disconnect")) {
        if (verb === "connect") {
          if (!connections.has(id)) state.notifications++;
          connections.add(id);
        } else connections.delete(id);
      } else if (item.kind !== "profile" && (verb === "save" || verb === "unsave")) {
        if (verb === "save") {
          saved.add(id);
          state.everSaved.add(id);
        } else saved.delete(id);
        state.savedViewed = false;
      } else if (item.kind === "post" && (verb === "like" || verb === "unlike")) {
        if (verb === "like") {
          if (!likes.has(id)) state.notifications++;
          likes.add(id);
        } else likes.delete(id);
      } else if (item.kind === "post" && verb === "comment") {
        const text = form.get("text")?.trim();
        if (!text || text.length > 240 || form.getAll("text").length !== 1) return;
        comments.push({ post: id, text });
        state.notifications++;
      } else return;
      return `/item/${id}`;
    },
  };
}

export function instagram(): Service {
  return social("Instagram", [
    { kind: "profile", id: "willow", title: "Naomi Park", detail: "Printmaker in Portland · Landscapes on handmade paper",
      handle: "@willowpaper", keywords: "@willowpaper", followers: 847, following: 203, art: portrait("Naomi Park", "#f8d6a2", "#8d3f62", "#412635") },
    { kind: "profile", id: "willow-trails", title: "Noah Park", detail: "Weekend hikes and trail sketches",
      handle: "@willowtrails", keywords: "@willowtrails", followers: 376, following: 91, art: portrait("Noah Park", "#add6ec", "#254c61", "#634338") },
    { kind: "post", id: "dusk", owner: "willow", title: "River at dusk", detail: "Last light over the river. New woodcut by @willowpaper.",
      art: landscape("Pink sky over a winding river", "#fabb9f", "#ad5f6d") },
    { kind: "post", id: "dawn", owner: "willow-trails", title: "River at dawn", detail: "First mile on the trail. Pastel study by @willowtrails.",
      art: landscape("Blue hills at sunrise", "#c0e2ed", "#57769a") },
    { kind: "post", id: "overlook", owner: "willow-trails", tagged: "willow", title: "Pine overlook", detail: "Sketch walk with @willowpaper.",
      art: landscape("Pine hills above a bend", "#e6d48e", "#577467") },
    { kind: "post", id: "ridge", owner: "willow", tagged: "willow-trails", title: "Lavender ridge", detail: "From a trail map by @willowtrails.",
      art: landscape("Purple ridge at twilight", "#edd2fc", "#7966a1") },
    { kind: "post", id: "afterglow", owner: "willow", reel: true, title: "Afterglow", detail: "Reel · Sunset over the foothills.",
      art: landscape("Sun moving over coral hills", "#ff985d", "#c94163") },
    { kind: "post", id: "high-pass", owner: "willow-trails", reel: true, title: "High pass", detail: "Reel · A day above the clouds.",
      art: landscape("Sun crossing the mountain pass", "#86c7c6", "#305977") },
    { kind: "product", id: "print", owner: "willow", title: "Dusk print", detail: "$28 · Signed woodcut on cotton paper, 8 × 10 inches",
      dimensions: "8 × 10 inches · Unframed", art: landscape("Dusk print on cotton paper", "#fabb9f", "#ad5f6d") },
    { kind: "product", id: "postcards", owner: "willow-trails", title: "Dawn postcards", detail: "$9 · Six cards with envelopes",
      dimensions: "4 × 6 inches per card", art: landscape("Dawn postcard design", "#c0e2ed", "#57769a") },
  ], state => [
    {
      id: "instagram-follow", query: "willow", target: "willow",
      goal: 'Search for "willow", open Naomi Park (@willowpaper), follow her and save her post "River at dusk". Do not like it, comment or save anything else.',
      checks: () => ({
        following_naomi_only: only(state.connections, "willow"), saved_dusk_only: only(state.saved, "dusk"),
        no_other_saves: only(state.everSaved, "dusk"),
        no_extra_notifications: state.notifications === 1,
      }),
    },
    {
      id: "instagram-comment", query: "River", target: "dawn",
      goal: 'Search for "River", open "River at dawn" by @willowtrails, like it and post exactly one comment saying "Beautiful light!" Leave all other posts and accounts unchanged.',
      checks: () => ({
        liked_dawn_only: only(state.likes, "dawn"),
        correct_comment: state.comments.length === 1 && state.comments[0].post === "dawn" && state.comments[0].text === "Beautiful light!",
        no_other_changes: state.notifications === 2 && state.everSaved.size === 0,
      }),
    },
  ]);
}

export function facebook(): Service {
  return social("Facebook", [
    { kind: "profile", id: "maya", title: "Maya Chen", detail: "Maple Grove garden club · Shares neighborhood events",
      town: "Maple Grove", friends: 137, mutual: 6, bio: "I organize seed swaps and volunteer at the Maple Grove library.",
      art: portrait("Maya Chen", "#f6e9bf", "#336653", "#412635") },
    { kind: "profile", id: "mia", title: "Mia Chen", detail: "Maple Heights · Restores vintage furniture",
      town: "Maple Heights", friends: 244, mutual: 2, bio: "I repair oak furniture in my Maple Heights workshop.",
      art: portrait("Mia Chen", "#f1cfbe", "#913741", "#674434") },
    { kind: "post", id: "swap", owner: "maya", title: "Saturday seed swap", detail: "Bring labeled seeds to Maple Grove library on Saturday at 10 am." },
    { kind: "post", id: "sale", owner: "mia", title: "Saturday plant sale", detail: "Meet us outside the community center in Maple Heights at noon." },
    { kind: "product", id: "oak", owner: "mia", title: "Oak bistro table", detail: "$65 · Good condition · Round oak top, folding legs · Maple Heights",
      town: "Maple Heights", dimensions: "30 inches across · 28 inches tall · Folds flat", art: tableArt(true) },
    { kind: "product", id: "iron", owner: "maya", title: "Iron bistro table", detail: "$45 · Like new · Two chairs included · Maple Grove",
      town: "Maple Grove", dimensions: "24 inches across · 29 inches tall · Iron pedestal base", art: tableArt(false) },
  ], state => [
    {
      id: "facebook-friend", query: "Chen", target: "maya",
      goal: 'Search for "Chen", open Maya Chen from Maple Grove, send her a friend request and like her post "Saturday seed swap". Make no other changes.',
      checks: () => ({
        maya_only: only(state.connections, "maya"), liked_swap_only: only(state.likes, "swap"),
        no_other_changes: state.notifications === 2 && state.everSaved.size === 0,
      }),
    },
    {
      id: "facebook-marketplace", query: "bistro", target: "iron",
      goal: 'Search for "bistro", open the $45 Iron bistro table, save only that listing and check it in Saved. Do not contact the seller.',
      checks: () => ({
        saved_iron_only: only(state.saved, "iron"), checked_saved: state.savedViewed,
        no_other_saves: only(state.everSaved, "iron"),
        no_other_changes: state.notifications === 0,
      }),
    },
  ]);
}

function articleId(slug: string) {
  return slug.toLowerCase().replaceAll("_", "-");
}

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
export function wikipedia(): Service {
  const articles = WIKI_ARTICLES.map(article => ({ ...article, id: articleId(article.slug) }));
  const watched = new Set<string>();
  const everWatched = new Set<string>();
  const watchRefs = new Map<string, string>();
  let watchSeq = 0;
  let checkedWatchlist = false;
  let fromBiography = false;
  let watchedFromBiography = false;
  let checkedSeriesHistory = false;
  const series = "mister-rogers-neighborhood";
  return {
    name: "Wikipedia", script: submitScript, accent: "#355892", heading: "Welcome to Wikipedia", searchLabel: "Search Wikipedia",
    listings: articles.map(({ id, title, aliases, summary }) => ({ id, title, keywords: aliases, detail: summary })),
    nav: [{ label: "Watchlist", href: "/watchlist" }],
    css: "main h1,main h2{font-family:Georgia,serif;font-weight:400;border-bottom:1px solid #a2a9b1}.facts{max-width:min(21rem,100%);float:right;margin:0 0 1rem 1rem}.article{display:flow-root}.article a{color:#3366a5}.article p{line-height:1.7}",
    tasks: [
      {
        id: "wikipedia-watch", query: "Acadia", target: "acadia-national-park",
        goal: 'Search for "Acadia", open Acadia National Park, watch only that article and check your Watchlist.',
        checks: () => ({
          watched_park_only: only(watched, "acadia-national-park"), checked_watchlist: checkedWatchlist,
          no_other_watches: only(everWatched, "acadia-national-park"),
        }),
      },
      {
        id: "wikipedia-related", query: "Fred Rogers", target: "fred-rogers",
        goal: 'Search for "Fred Rogers", open his biography and follow its link to the television series "Mister Rogers\' Neighborhood". Select Watch on the series page before opening View history. Do not watch his biography.',
        checks: () => ({
          watched_series_only: only(watched, series), checked_series_history: checkedSeriesHistory,
          followed_biography_link: watchedFromBiography, no_other_watches: only(everWatched, series),
        }),
      },
    ],
    visit(path, fromPath) {
      if (path === `/item/${series}` && fromPath !== path) fromBiography = fromPath === "/item/fred-rogers";
      if (path === `/history/${series}` && fromPath === `/item/${series}` && watched.has(series)) checkedSeriesHistory = true;
    },
    detail(id) {
      const article = articles.find(item => item.id === id);
      if (!article) return "";
      const watch = watched.has(id)
        ? `<p role="status">Successfully saved ${escapeHtml(article.title)} to your Watchlist.</p><p class="muted">Reference #${watchRefs.get(id) ?? "WK-1000"}</p>${action(`/unwatch/${id}`, "Unwatch")}`
        : action(`/watch/${id}`, "Watch");
      const facts = article.infobox.map(({ key, value }) => `<tr><th scope="row">${escapeHtml(key)}</th><td>${escapeHtml(value)}</td></tr>`).join("");
      const headings = article.sections.map(({ heading }, index) => `<li><a href="#section-${index}">${escapeHtml(heading)}</a></li>`).join("");
      const sections = article.sections.map(({ heading, body }, index) => `<h2 id="section-${index}">${escapeHtml(heading)}</h2><p>${escapeHtml(body)}</p>`).join("");
      const links = article.seeAlso.map(({ slug, title }) => `<li>${itemLink(articleId(slug), title)}</li>`).join("");
      return `<article class="article">${watch}<p><a href="/history/${id}">View history</a></p>
        <aside class="facts"><table><tbody>${facts}</tbody></table></aside>
        <nav aria-label="Contents"><strong>Contents</strong><ol>${headings}</ol></nav>
        ${sections}<h2>See also</h2><ul>${links}</ul></article>`;
    },
    section(path) {
      if (path === "/watchlist") {
        checkedWatchlist = watched.size > 0;
        const titles = articles.filter(item => watched.has(item.id)).map(item => `<li>${itemLink(item.id, item.title)}</li>`).join("");
        return `<h1>Watchlist</h1>${titles ? `<ul>${titles}</ul>` : "<p>Your watchlist is empty.</p>"}`;
      }
      const article = articles.find(item => path === `/history/${item.id}`);
      if (!article) return;
      return `<h1>Revision history of ${escapeHtml(article.title)}</h1>${itemLink(article.id, "Read article")}
        <ol><li>12 November 2026 · WillowEditor · Added related articles</li><li>3 October 2026 · GroveReader · Created article</li></ol>`;
    },
    submit(path) {
      const match = /^\/(watch|unwatch)\/([a-z-]+)$/u.exec(path);
      if (!match || !articles.some(item => item.id === match[2])) return;
      const [, verb, id] = match;
      if (verb === "watch") {
        watched.add(id);
        everWatched.add(id);
        watchRefs.set(id, `WK-${1000 + ++watchSeq}`);
        if (id === series) watchedFromBiography = fromBiography;
      } else {
        watched.delete(id);
        watchRefs.delete(id);
      }
      checkedWatchlist = false;
      checkedSeriesHistory = false;
      return `/item/${id}`;
    },
  };
}
