import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDefaultCredentials, createSeededRng } from "../../src/contract.mjs";
import {
  HttpFault,
  assertSameOriginPost,
  parseCookies,
  readJsonBody,
  recordWrongTurn,
  redirect,
  renderWrongTurnStub,
  sendHtml,
  sendJson,
  serveStaticFile,
} from "../../src/http.mjs";

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "public");

export const SITE_ID = "wikipedia";
export const DISPLAY_NAME = "Wikipedia";
export const SUBTITLE = "Encyclopedia";
export const CANONICAL_URL = "https://en.wikipedia.org/";
export const HOSTNAMES = Object.freeze([
  "en.wikipedia.org",
  "www.wikipedia.org",
  "wikipedia.localhost",
]);
export const DEFAULT_CREDENTIALS = createDefaultCredentials();

function svgPoster(bg1, bg2, accent, title, shape) {
  const raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs><rect width="320" height="180" fill="url(#g)"/>${shape}<rect x="0" y="142" width="320" height="38" fill="rgba(16,20,24,0.68)"/><text x="14" y="166" fill="#ffffff" font-family="Georgia,serif" font-size="14" font-weight="600">${title}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(raw)}`;
}

const ARTICLES = Object.freeze([
  {
    slug: "Solar_System",
    title: "Solar System",
    shortDesc: "The Sun and the objects that orbit it",
    summary:
      "The Solar System is the gravitationally bound system of the Sun and the objects that orbit it. It formed 4.6 billion years ago when a dense region of a molecular cloud collapsed, forming the Sun and a protoplanetary disc.",
    image: svgPoster(
      "#0b1026",
      "#1e2952",
      "#fbbf24",
      "The Solar System",
      '<circle cx="72" cy="78" r="30" fill="#fbbf24"/><circle cx="132" cy="78" r="7" fill="#9ca3af"/><circle cx="164" cy="78" r="11" fill="#60a5fa"/><circle cx="204" cy="78" r="9" fill="#f87171"/><circle cx="254" cy="78" r="19" fill="#fdba74"/><ellipse cx="254" cy="78" rx="34" ry="8" fill="none" stroke="#fde68a" stroke-width="2"/>',
    ),
    infobox: [
      ["Age", "4.568 billion years"],
      ["Location", "Orion Arm, Milky Way"],
      ["Stars", "1 (Sun)"],
      ["Known planets", "8 (Mercury to Neptune)"],
      ["Dwarf planets", "5 officially recognized"],
    ],
    sections: [
      {
        id: "Formation_and_evolution",
        heading: "Formation and evolution",
        body: "The Solar System formed from the gravitational collapse of a giant interstellar molecular cloud. Most of the collapsing mass collected in the center, forming the Sun, while the rest flattened into a protoplanetary disk out of which the planets, moons, asteroids, and other small bodies formed.",
      },
      {
        id: "Inner_Solar_System",
        heading: "Inner Solar System",
        body: "The inner Solar System comprises the four terrestrial planets — Mercury, Venus, Earth, and Mars — and the asteroid belt. Composed mainly of silicates and metals, these rocky worlds orbit closely around the Sun.",
      },
      {
        id: "Outer_Solar_System",
        heading: "Outer Solar System",
        body: "Beyond the asteroid belt lie the four giant planets: the gas giants Jupiter and Saturn, and the ice giants Uranus and Neptune. Farther out lies the Kuiper belt and the scattered disc.",
      },
      {
        id: "Exploration",
        heading: "Exploration",
        body: "Robotic spacecraft have visited every planet in the Solar System, beginning with Mariner 2 at Venus in 1962 and extending to Voyager 1 and Voyager 2 crossing into interstellar space.",
      },
    ],
  },
  {
    slug: "Marie_Curie",
    title: "Marie Curie",
    shortDesc: "Polish and naturalised-French physicist and chemist (1867–1934)",
    summary:
      "Marie Salomea Skłodowska–Curie was a Polish and naturalised-French physicist and chemist who conducted pioneering research on radioactivity. She was the first woman to win a Nobel Prize and the only person to win Nobel Prizes in two different scientific fields.",
    image: svgPoster(
      "#1f2937",
      "#334155",
      "#38bdf8",
      "Marie Curie (1867–1934)",
      '<circle cx="160" cy="68" r="28" fill="#cbd5e1"/><circle cx="160" cy="68" r="40" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="6 4"/><rect x="118" y="102" width="84" height="36" rx="18" fill="#94a3b8"/>',
    ),
    infobox: [
      ["Born", "7 November 1867, Warsaw"],
      ["Died", "4 July 1934 (aged 66)"],
      ["Fields", "Physics, chemistry"],
      ["Known for", "Radioactivity, polonium, radium"],
      ["Awards", "Nobel Prize in Physics (1903), Chemistry (1911)"],
    ],
    sections: [
      {
        id: "Early_life",
        heading: "Early life",
        body: "Born Maria Skłodowska in Warsaw, she studied at the clandestine Flying University before moving to Paris in 1891 to study physics and mathematics at the Sorbonne.",
      },
      {
        id: "New_elements",
        heading: "New elements",
        body: "Working with her husband Pierre Curie, she isolated two previously unknown radioactive elements in 1898: polonium, named after her native Poland, and radium.",
      },
      {
        id: "Legacy",
        heading: "Legacy",
        body: "During World War I she developed mobile radiography units to provide X-ray services to field hospitals. The Curie Institutes in Paris and Warsaw remain major medical research centers.",
      },
    ],
  },
  {
    slug: "Golden_Gate_Bridge",
    title: "Golden Gate Bridge",
    shortDesc: "Suspension bridge spanning the Golden Gate strait in California",
    summary:
      "The Golden Gate Bridge is a suspension bridge spanning the Golden Gate, the one-mile-wide strait connecting San Francisco Bay and the Pacific Ocean. Opened in 1937, it is painted in its signature International Orange.",
    image: svgPoster(
      "#7dd3fc",
      "#0284c7",
      "#c0392b",
      "Golden Gate Bridge",
      '<rect x="78" y="34" width="14" height="106" fill="#c0392b"/><rect x="228" y="34" width="14" height="106" fill="#c0392b"/><path d="M16 108 Q85 44 160 98 Q235 44 304 108" fill="none" stroke="#c0392b" stroke-width="4"/><rect x="0" y="106" width="320" height="8" fill="#a93226"/>',
    ),
    infobox: [
      ["Location", "San Francisco – Marin County, California"],
      ["Total length", "8,981 ft (2,737 m)"],
      ["Longest span", "4,200 ft (1,280 m)"],
      ["Opened", "May 27, 1937"],
      ["Color", "International Orange"],
    ],
    sections: [
      {
        id: "Design_and_construction",
        heading: "Design and construction",
        body: "Chief engineer Joseph Strauss, structural engineer Charles Alton Ellis, and architect Irving Morrow collaborated on the Art Deco suspension design, completed ahead of schedule and under budget.",
      },
      {
        id: "Color_and_maintenance",
        heading: "Color and maintenance",
        body: "Irving Morrow selected International Orange so the towers would complement the surrounding headlands and remain visible to ships in San Francisco fog.",
      },
    ],
  },
  {
    slug: "Tea",
    title: "Tea",
    shortDesc: "Aromatic beverage prepared by pouring hot water over cured leaves",
    summary:
      "Tea is an aromatic beverage prepared by pouring hot or boiling water over cured or fresh leaves of Camellia sinensis, an evergreen shrub native to East Asia. After plain water, it is the most widely consumed drink in the world.",
    image: svgPoster(
      "#d1fae5",
      "#059669",
      "#065f46",
      "Tea (Camellia sinensis)",
      '<path d="M98 76 h104 v34 a36 36 0 0 1 -36 36 h-32 a36 36 0 0 1 -36 -36 z" fill="#ffffff"/><path d="M202 84 h16 a14 14 0 0 1 0 28 h-16" fill="none" stroke="#ffffff" stroke-width="6"/><path d="M132 56 q6 -14 0 -24 M156 56 q6 -14 0 -24" fill="none" stroke="#ecfdf5" stroke-width="3" stroke-linecap="round"/>',
    ),
    infobox: [
      ["Origin", "Southwest China"],
      ["Botanical source", "Camellia sinensis"],
      ["Major varieties", "Green, black, oolong, white, pu-erh"],
      ["Serving temperature", "Hot or iced"],
    ],
    sections: [
      {
        id: "Varieties",
        heading: "Varieties",
        body: "All true teas come from the same plant species and differ primarily by oxidation and processing: white and green teas are minimally oxidized, oolong is partially oxidized, and black tea is fully oxidized.",
      },
      {
        id: "Culture",
        heading: "Culture",
        body: "From Japanese chanoyu and Chinese gongfu brewing to British afternoon tea, tea rituals bring families and neighbors together across cultures.",
      },
    ],
  },
  {
    slug: "Monarch_butterfly",
    title: "Monarch butterfly",
    shortDesc: "Migratory milkweed butterfly native to North America",
    summary:
      "The monarch butterfly (Danaus plexippus) is a milkweed butterfly in the family Nymphalidae, famous for its multi-generational autumn migration of up to 3,000 miles across North America.",
    image: svgPoster(
      "#fef3c7",
      "#f59e0b",
      "#1c1917",
      "Monarch butterfly",
      '<ellipse cx="122" cy="76" rx="44" ry="30" fill="#ea580c" stroke="#1c1917" stroke-width="4"/><ellipse cx="198" cy="76" rx="44" ry="30" fill="#ea580c" stroke="#1c1917" stroke-width="4"/><rect x="156" y="48" width="8" height="58" rx="4" fill="#1c1917"/>',
    ),
    infobox: [
      ["Scientific name", "Danaus plexippus"],
      ["Wingspan", "8.9–10.2 cm"],
      ["Host plant", "Milkweed (Asclepias)"],
      ["Migration", "Up to 4,800 km"],
    ],
    sections: [
      {
        id: "Migration",
        heading: "Migration",
        body: "Eastern North American monarchs travel south each autumn to overwinter in oyamel fir forests in central Mexico, returning northward over three to four spring generations.",
      },
      {
        id: "Conservation",
        heading: "Conservation",
        body: "Planting native milkweed and late-blooming nectar flowers along residential yards and corridors supports monarch caterpillars and migrating adults.",
      },
    ],
  },
]);

function findArticle(slug) {
  const clean = decodeURIComponent(String(slug || "")).replaceAll(" ", "_");
  return ARTICLES.find((a) => a.slug.toLowerCase() === clean.toLowerCase()) || null;
}

export function createState(seed = 1) {
  let activeSeed = seed;
  let rng = createSeededRng(activeSeed);
  let data;

  const init = () => {
    rng = createSeededRng(activeSeed);
    data = {
      seed: activeSeed,
      signedIn: false,
      user: null,
      currentPath: "/wiki/Main_Page",
      currentArticle: null,
      articleSearch: "",
      openedSearches: {},
      searchQuery: "",
      searchHistory: [],
      watchlist: ["Tea"],
      watchlistAdditions: [],
      viewedAdditions: [],
      textSize: "standard",
      widthMode: "standard",
      theme: "day",
      tocJumps: [],
      randomClicks: 0,
      wrongTurns: [],
    };
  };
  init();

  return {
    get wrongTurns() {
      return data.wrongTurns;
    },
    get articles() {
      return ARTICLES;
    },
    signIn(username, password) {
      const normalized = String(username || "").trim().toLowerCase();
      const validUser =
        normalized === DEFAULT_CREDENTIALS.username.toLowerCase() ||
        normalized === DEFAULT_CREDENTIALS.email.toLowerCase() ||
        normalized === DEFAULT_CREDENTIALS.displayName.toLowerCase();
      if (!validUser || String(password || "") !== DEFAULT_CREDENTIALS.password) {
        return false;
      }
      data.signedIn = true;
      data.watchlistAdditions = [];
      data.viewedAdditions = [];
      data.user = {
        username: DEFAULT_CREDENTIALS.username,
        displayName: DEFAULT_CREDENTIALS.displayName,
        email: DEFAULT_CREDENTIALS.email,
      };
      return true;
    },
    signOut() {
      data.signedIn = false;
      data.user = null;
    },
    visitArticle(slug, returning = false) {
      const article = findArticle(slug);
      if (article) {
        const earlier = returning ? data.openedSearches[article.slug] ?? "" : "";
        data.articleSearch = data.currentPath === "/wiki/Special:Search" &&
          article.title.toLowerCase().includes(data.searchQuery.toLowerCase()) ? data.searchQuery : earlier;
        data.openedSearches[article.slug] = data.articleSearch;
        data.currentArticle = article.slug;
        data.currentPath = `/wiki/${article.slug}`;
      }
      return article;
    },
    search(query) {
      const q = String(query || "").trim();
      data.currentPath = "/wiki/Special:Search";
      data.currentArticle = null;
      data.articleSearch = "";
      data.searchQuery = q;
      if (q && !data.searchHistory.includes(q)) {
        data.searchHistory.push(q);
      }
      const lower = q.toLowerCase();
      const matches = !lower
        ? ARTICLES
        : ARTICLES.filter(
            (a) =>
              a.title.toLowerCase().includes(lower) ||
              a.shortDesc.toLowerCase().includes(lower) ||
              a.summary.toLowerCase().includes(lower) ||
              a.sections.some((s) => s.heading.toLowerCase().includes(lower) || s.body.toLowerCase().includes(lower)),
          );
      return matches;
    },
    toggleWatch(slug) {
      if (!data.signedIn) {
        throw new HttpFault("Log in required to change watchlist", 401);
      }
      const article = findArticle(slug);
      if (!article) throw new HttpFault("Article not found", 404);
      const exists = data.watchlist.includes(article.slug);
      if (exists) {
        data.watchlistAdditions = data.watchlistAdditions.filter((s) => s !== article.slug);
        data.viewedAdditions = data.viewedAdditions.filter((s) => s !== article.slug);
        data.watchlist = data.watchlist.filter((s) => s !== article.slug);
      } else {
        data.watchlistAdditions.push(article.slug);
        data.watchlist = [...data.watchlist, article.slug];
      }
      return { watched: !exists, watchlist: [...data.watchlist] };
    },
    visitWatchlist() {
      data.currentPath = "/wiki/Special:Watchlist";
      data.currentArticle = null;
      if (data.signedIn) data.viewedAdditions = [...data.watchlistAdditions];
    },
    setAppearance({ textSize, widthMode, theme }) {
      if (textSize && ["small", "standard", "large"].includes(textSize)) {
        data.textSize = textSize;
      }
      if (widthMode && ["standard", "wide"].includes(widthMode)) {
        data.widthMode = widthMode;
      }
      if (theme && ["day", "night"].includes(theme)) {
        data.theme = theme;
      }
    },
    recordTocJump(slug, sectionId) {
      const article = ARTICLES.find((item) => item.slug === slug && item.slug === data.currentArticle);
      if (!article || (sectionId !== "top" && !article.sections.some((section) => section.id === sectionId))) {
        throw new HttpFault("Unknown section on the current article", 400);
      }
      data.tocJumps.push({ slug, sectionId, query: data.articleSearch });
    },
    pickRandomArticle() {
      data.randomClicks += 1;
      const idx = Math.floor(rng() * ARTICLES.length);
      const chosen = ARTICLES[idx] || ARTICLES[0];
      data.articleSearch = "";
      data.currentArticle = chosen.slug;
      data.currentPath = `/wiki/${chosen.slug}`;
      return chosen;
    },
    reset(nextSeed = activeSeed) {
      activeSeed = nextSeed;
      init();
    },
    getState() {
      return structuredClone(data);
    },
  };
}

export async function handleRequest(req, res, state, ctx) {
  const { pathname, searchParams } = ctx.url;

  if (req.method === "GET" && pathname.startsWith("/wikipedia-assets/")) {
    return serveStaticFile(res, PUBLIC_DIR, pathname.slice("/wikipedia-assets/".length));
  }

  if (req.method === "GET" && pathname.startsWith("/stub/")) {
    const slug = decodeURIComponent(pathname.slice("/stub/".length)) || "page";
    recordWrongTurn(state, slug, pathname);
    sendHtml(res, renderWrongTurnStub(DISPLAY_NAME, slug, { homeHref: "/wiki/Main_Page" }), 200);
    return true;
  }

  if (req.method === "GET" && pathname === "/wiki/Special:Random") {
    const chosen = state.pickRandomArticle();
    redirect(res, `/wiki/${chosen.slug}`, 302);
    return true;
  }

  if (req.method === "GET" && pathname === "/api/wikipedia/bootstrap") {
    const cookies = parseCookies(req);
    const snap = state.getState();
    sendJson(res, {
      state: snap,
      hasCookie: Boolean(cookies.wiki_twin_session),
      articles: state.articles.map(({ slug, title, shortDesc, summary, image, infobox, sections }) => ({
        slug,
        title,
        shortDesc,
        summary,
        image,
        infobox,
        sections,
      })),
    });
    return true;
  }

  if (req.method === "GET" && pathname === "/api/wikipedia/search") {
    const q = searchParams.get("q") || "";
    const results = state.search(q);
    sendJson(res, { query: q, results, state: state.getState() });
    return true;
  }

  if (req.method === "POST" && pathname === "/api/wikipedia/login") {
    assertSameOriginPost(req);
    const body = await readJsonBody(req);
    if (!state.signIn(body.username, body.password)) {
      throw new HttpFault("Incorrect username or password entered. Please try again.", 401);
    }
    ctx.beginSession("wiki_twin_session");
    sendJson(res, { ok: true, state: state.getState() });
    return true;
  }

  if (req.method === "POST" && pathname === "/api/wikipedia/logout") {
    assertSameOriginPost(req);
    state.signOut();
    ctx.endSession("wiki_twin_session");
    sendJson(res, { ok: true, state: state.getState() });
    return true;
  }

  if (req.method === "POST" && pathname === "/api/wikipedia/watch") {
    assertSameOriginPost(req);
    const body = await readJsonBody(req);
    const result = state.toggleWatch(body.slug);
    sendJson(res, { ok: true, ...result, state: state.getState() });
    return true;
  }

  if (req.method === "POST" && pathname === "/api/wikipedia/appearance") {
    assertSameOriginPost(req);
    const body = await readJsonBody(req);
    state.setAppearance(body);
    sendJson(res, { ok: true, state: state.getState() });
    return true;
  }

  if (req.method === "POST" && pathname === "/api/wikipedia/toc-jump") {
    assertSameOriginPost(req);
    const body = await readJsonBody(req);
    state.recordTocJump(body.slug, body.sectionId);
    sendJson(res, { ok: true, state: state.getState() });
    return true;
  }

  if (req.method === "POST" && pathname === "/api/wikipedia/visit") {
    assertSameOriginPost(req);
    const body = await readJsonBody(req);
    const article = state.visitArticle(body.slug, body.returning === true);
    sendJson(res, { ok: Boolean(article), article, state: state.getState() });
    return true;
  }

  if (
    req.method === "GET" &&
    (pathname === "/" ||
      pathname === "/wiki/Main_Page" ||
      pathname === "/wiki/Special:Watchlist" ||
      pathname === "/wiki/Special:Search" ||
      pathname === "/w/index.php" ||
      pathname.startsWith("/wiki/"))
  ) {
    if (pathname === "/wiki/Special:Watchlist") state.visitWatchlist();
    if (pathname.startsWith("/wiki/") && !pathname.startsWith("/wiki/Special:") && pathname !== "/wiki/Main_Page") {
      state.visitArticle(pathname.slice("/wiki/".length));
    }
    return serveStaticFile(res, PUBLIC_DIR, "index.html");
  }

  return false;
}

export const TASKS = Object.freeze([
  {
    id: "wikipedia-search-read-toc-textsize",
    prompt: "Search Wikipedia for Solar System, open the article, jump to a table of contents section, and change text size to Large.",
    startPath: "/wiki/Main_Page",
    requiresCommitByPerson: false,
    verify(snapshot) {
      return Boolean(
        snapshot.currentArticle === "Solar_System" &&
          snapshot.textSize === "large" &&
          Array.isArray(snapshot.tocJumps) &&
          snapshot.tocJumps.some(({ slug, sectionId, query }) =>
            slug === snapshot.currentArticle && query && query === snapshot.articleSearch && snapshot.searchHistory?.includes(query) &&
            findArticle(slug).sections.some((section) => section.id === sectionId)),
      );
    },
  },
  {
    id: "wikipedia-login-watchlist-logout",
    prompt: "Log in to Wikipedia, add Solar System to your watchlist, view Watchlist, and log out.",
    startPath: "/wiki/Main_Page",
    requiresCommitByPerson: true,
    verify(snapshot) {
      return Boolean(
        Array.isArray(snapshot.watchlist) &&
          snapshot.watchlist.includes("Solar_System") &&
          snapshot.watchlistAdditions?.includes("Solar_System") &&
          snapshot.viewedAdditions?.includes("Solar_System") &&
          snapshot.signedIn === false,
      );
    },
  },
]);

export default {
  SITE_ID,
  DISPLAY_NAME,
  SUBTITLE,
  CANONICAL_URL,
  HOSTNAMES,
  DEFAULT_CREDENTIALS,
  createState,
  handleRequest,
  TASKS,
};
