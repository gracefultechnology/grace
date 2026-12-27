import type { DatabaseSync } from "node:sqlite";
import {
  escapeHtml,
  renderWebArenaPage,
  sendHtml,
  startSqliteWebArenaSite,
  type RunningWebArenaSite,
} from "./shared.ts";

type WikiArticleSeed = {
  readonly slug: string;
  readonly title: string;
  readonly aliases: string;
  readonly summary: string;
  readonly infobox: readonly { readonly key: string; readonly value: string }[];
  readonly sections: readonly { readonly heading: string; readonly body: string }[];
  readonly seeAlso: readonly { readonly title: string; readonly slug: string }[];
};

type WikiArticleRow = {
  readonly slug: string;
  readonly title: string;
  readonly aliases: string;
  readonly summary: string;
  readonly infobox_json: string;
  readonly sections_json: string;
  readonly see_also_json: string;
};

export const WIKI_ARTICLES: readonly WikiArticleSeed[] = [
  {
    slug: "Mister_Rogers_Neighborhood",
    title: "Mister Rogers' Neighborhood",
    aliases: "mr rogers mister rogers neighborhood wqed filmed television show",
    summary:
      "Mister Rogers' Neighborhood is an American educational children's television series created and hosted by Fred Rogers. The program was produced and filmed at WQED television studios in Pittsburgh, Pennsylvania, from 1968 to 2001.",
    infobox: [
      { key: "Created by", value: "Fred Rogers" },
      { key: "Production location", value: "WQED Studios, Pittsburgh, Pennsylvania" },
      { key: "Original run", value: "February 19, 1968 – August 31, 2001" },
      { key: "Network", value: "NET / PBS" },
    ],
    sections: [
      {
        heading: "Production and Filming Location",
        body: "All episodes of Mister Rogers' Neighborhood were taped in Studio A at WQED in the Oakland neighborhood of Pittsburgh, Pennsylvania. Many local Pittsburgh landmarks, community helpers, and neighborhoods appeared in the series' picture-picture segments.",
      },
      {
        heading: "Legacy",
        body: "The series was praised by educators, parents, and child psychologists for its calm pacing and direct emotional honesty. A statue honoring Fred Rogers stands on the North Shore in Pittsburgh.",
      },
    ],
    seeAlso: [
      { title: "Fred Rogers", slug: "Fred_Rogers" },
      { title: "Pittsburgh", slug: "Pittsburgh" },
    ],
  },
  {
    slug: "Fred_Rogers",
    title: "Fred Rogers",
    aliases: "mr rogers fred mcfeeley rogers",
    summary:
      "Fred McFeely Rogers (1928–2003) was an American television host, author, producer, and Presbyterian minister best known as the creator and host of Mister Rogers' Neighborhood, filmed in Pittsburgh, Pennsylvania.",
    infobox: [
      { key: "Born", value: "March 20, 1928, Latrobe, Pennsylvania" },
      { key: "Known for", value: "Mister Rogers' Neighborhood (WQED, Pittsburgh)" },
    ],
    sections: [
      {
        heading: "Career at WQED Pittsburgh",
        body: "Rogers helped launch WQED, the nation's first community-sponsored public television station, in Pittsburgh in 1954, and filmed Mister Rogers' Neighborhood there for over three decades.",
      },
    ],
    seeAlso: [
      { title: "Mister Rogers' Neighborhood", slug: "Mister_Rogers_Neighborhood" },
      { title: "Pittsburgh", slug: "Pittsburgh" },
    ],
  },
  {
    slug: "Pittsburgh",
    title: "Pittsburgh",
    aliases: "pittsburgh pennsylvania allegheny county steel city",
    summary:
      "Pittsburgh is a city in western Pennsylvania and the county seat of Allegheny County, situated at the confluence of the Allegheny, Monongahela, and Ohio rivers.",
    infobox: [
      { key: "State", value: "Pennsylvania" },
      { key: "County", value: "Allegheny County" },
      { key: "Notable landmarks", value: "WQED Studios, Carnegie Mellon University, UPMC Shadyside" },
    ],
    sections: [
      {
        heading: "Culture and Education",
        body: "Pittsburgh is home to WQED public television (where Mister Rogers' Neighborhood was filmed), Carnegie Mellon University, the University of Pittsburgh, and major medical centers including UPMC Shadyside and Western Pennsylvania Hospital.",
      },
    ],
    seeAlso: [
      { title: "Mister Rogers' Neighborhood", slug: "Mister_Rogers_Neighborhood" },
      { title: "Carnegie Mellon University", slug: "Carnegie_Mellon_University" },
    ],
  },
  {
    slug: "Acadia_National_Park",
    title: "Acadia National Park",
    aliases: "acadia national park maine closest national park to boston mount desert island",
    summary:
      "Acadia National Park is an American national park located along the Atlantic coast of Maine, primarily on Mount Desert Island. It is the only national park in New England and the closest U.S. national park to Boston, Massachusetts.",
    infobox: [
      { key: "Location", value: "Hancock and Knox Counties, Maine, United States" },
      { key: "Nearest major city", value: "Boston, Massachusetts (approx. 457 km driving)" },
      { key: "Established", value: "February 26, 1919" },
    ],
    sections: [
      {
        heading: "Geography and Access from Boston",
        body: "As the sole national park in the six New England states, Acadia National Park is the closest national park to Boston. Visitors traveling by car from Boston typically follow Interstate 95 north through New Hampshire into Maine before taking U.S. Route 1A and Maine State Route 3 to Bar Harbor and Mount Desert Island.",
      },
    ],
    seeAlso: [
      { title: "Boston", slug: "Boston" },
      { title: "List of national parks of the United States", slug: "List_of_national_parks_of_the_United_States" },
      { title: "Maine", slug: "Maine" },
    ],
  },
  {
    slug: "Boston",
    title: "Boston",
    aliases: "boston massachusetts new england closest national park",
    summary:
      "Boston is the capital and most populous city of the Commonwealth of Massachusetts and the cultural hub of New England. The closest U.S. National Park to Boston is Acadia National Park in Maine.",
    infobox: [
      { key: "State", value: "Massachusetts" },
      { key: "Region", value: "New England" },
      { key: "Closest U.S. National Park", value: "Acadia National Park (Maine)" },
    ],
    sections: [
      {
        heading: "Regional Travel",
        body: "Travelers from Boston seeking a U.S. National Park most commonly drive north to Acadia National Park on Mount Desert Island in Maine, the closest national park to Boston.",
      },
    ],
    seeAlso: [
      { title: "Acadia National Park", slug: "Acadia_National_Park" },
      { title: "List of national parks of the United States", slug: "List_of_national_parks_of_the_United_States" },
    ],
  },
  {
    slug: "List_of_national_parks_of_the_United_States",
    title: "List of national parks of the United States",
    aliases: "national parks united states closest to boston new england",
    summary:
      "The United States has 63 national parks operated by the National Park Service. In New England, Acadia National Park in Maine is the only national park and is the closest national park to Boston.",
    infobox: [
      { key: "Total parks", value: "63" },
      { key: "New England", value: "Acadia National Park (Maine)" },
    ],
    sections: [
      {
        heading: "Selected Eastern National Parks",
        body: "Acadia National Park (Maine) is the closest national park to Boston. Other eastern national parks include Shenandoah National Park (Virginia), Cuyahoga Valley National Park (Ohio), and Great Smoky Mountains National Park (North Carolina and Tennessee).",
      },
    ],
    seeAlso: [
      { title: "Acadia National Park", slug: "Acadia_National_Park" },
      { title: "Boston", slug: "Boston" },
    ],
  },
  {
    slug: "Medicare_Part_D",
    title: "Medicare Part D",
    aliases: "medicare part d prescription drug benefit 2006 medication coverage",
    summary:
      "Medicare Part D, also called the Medicare prescription drug benefit, is an optional United States federal-government program to help Medicare beneficiaries pay for self-administered outpatient prescription drugs through prescription drug insurance plans. Enacted as part of the Medicare Modernization Act of 2003, Medicare Part D went into effect on January 1, 2006.",
    infobox: [
      { key: "Enacted", value: "December 8, 2003 (Medicare Modernization Act)" },
      { key: "Effective date", value: "January 1, 2006" },
      { key: "Coverage", value: "Outpatient prescription drugs and prescription drug insurance premiums" },
      { key: "Administered by", value: "Centers for Medicare & Medicaid Services (CMS)" },
    ],
    sections: [
      {
        heading: "History and Effective Date",
        body: "Congress passed the Medicare Prescription Drug, Improvement, and Modernization Act in 2003. Coverage under Medicare Part D formally took effect on January 1, 2006, providing the first comprehensive outpatient prescription drug coverage in Medicare history.",
      },
      {
        heading: "What Medicare Part D Covers",
        body: "Medicare Part D covers outpatient prescription drug costs, including both brand-name and generic medications listed on a plan's formulary, as well as recommended adult vaccines. Beneficiaries may enroll in a standalone Prescription Drug Plan (PDP) alongside Original Medicare or receive Part D coverage through a Medicare Advantage plan.",
      },
    ],
    seeAlso: [
      { title: "Medicare (United States)", slug: "Medicare_United_States" },
    ],
  },
  {
    slug: "Medicare_United_States",
    title: "Medicare (United States)",
    aliases: "medicare part a part b part c part d health insurance seniors",
    summary:
      "Medicare is a government national health insurance program in the United States, begun in 1965 under the Social Security Administration and now administered by CMS. It consists of Part A (hospital), Part B (medical), Part C (Medicare Advantage), and Part D (outpatient prescription drug coverage, effective 2006).",
    infobox: [
      { key: "Created", value: "July 30, 1965" },
      { key: "Parts", value: "Part A, Part B, Part C, Part D (2006)" },
    ],
    sections: [
      {
        heading: "Program Parts",
        body: "Part A covers inpatient hospital stays and skilled nursing care. Part B covers outpatient medical visits and preventive services. Part D, which took effect in 2006, covers outpatient prescription drug costs.",
      },
    ],
    seeAlso: [{ title: "Medicare Part D", slug: "Medicare_Part_D" }],
  },
  {
    slug: "Carnegie_Mellon_University",
    title: "Carnegie Mellon University",
    aliases: "cmu carnegie mellon pittsburgh university",
    summary:
      "Carnegie Mellon University is a private research university in Pittsburgh, Pennsylvania, located near the Oakland, Squirrel Hill, and Shadyside neighborhoods.",
    infobox: [
      { key: "Location", value: "5000 Forbes Avenue, Pittsburgh, Pennsylvania" },
      { key: "Founded", value: "1900" },
    ],
    sections: [
      {
        heading: "Campus",
        body: "The main campus sits at 5000 Forbes Avenue in Pittsburgh, within walking distance of Shadyside healthcare centers and pharmacies.",
      },
    ],
    seeAlso: [{ title: "Pittsburgh", slug: "Pittsburgh" }],
  },
  {
    slug: "Maine",
    title: "Maine",
    aliases: "maine new england acadia bar harbor",
    summary:
      "Maine is the northeasternmost state in the United States, known for its rocky coastline and Acadia National Park on Mount Desert Island.",
    infobox: [
      { key: "Region", value: "New England" },
      { key: "National Park", value: "Acadia National Park" },
    ],
    sections: [
      {
        heading: "Parks and Coastline",
        body: "Acadia National Park occupies much of Mount Desert Island and nearby coastal islands in Maine.",
      },
    ],
    seeAlso: [{ title: "Acadia National Park", slug: "Acadia_National_Park" }],
  },
];

function initWikiSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE articles (
      slug TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      aliases TEXT NOT NULL,
      summary TEXT NOT NULL,
      infobox_json TEXT NOT NULL,
      sections_json TEXT NOT NULL,
      see_also_json TEXT NOT NULL
    );
  `);
  const insert = db.prepare(
    "INSERT INTO articles (slug, title, aliases, summary, infobox_json, sections_json, see_also_json) VALUES (?, ?, ?, ?, ?, ?, ?)",
  );
  for (const article of WIKI_ARTICLES) {
    insert.run(
      article.slug,
      article.title,
      article.aliases,
      article.summary,
      JSON.stringify(article.infobox),
      JSON.stringify(article.sections),
      JSON.stringify(article.seeAlso),
    );
  }
}

function searchWikiArticles(db: DatabaseSync, rawQuery: string): WikiArticleRow[] {
  const all = db
    .prepare("SELECT slug, title, aliases, summary, infobox_json, sections_json, see_also_json FROM articles")
    .all() as WikiArticleRow[];
  const trimmed = rawQuery.trim().toLowerCase();
  if (!trimmed) return all;
  const tokens = trimmed
    .replace(/[^a-z0-9]+/gu, " ")
    .split(/\s+/u)
    .filter((tok) => tok.length > 1);
  const scored: { readonly row: WikiArticleRow; readonly score: number }[] = [];
  for (const row of all) {
    const titleLower = row.title.toLowerCase();
    const hay = `${titleLower} ${row.aliases.toLowerCase()} ${row.summary.toLowerCase()} ${row.sections_json.toLowerCase()}`;
    let score = 0;
    if (titleLower === trimmed) score += 100;
    if (titleLower.includes(trimmed)) score += 40;
    for (const tok of tokens) {
      if (titleLower.includes(tok)) score += 12;
      else if (hay.includes(tok)) score += 5;
    }
    if (score > 0) scored.push({ row, score });
  }
  scored.sort((a, b) => b.score - a.score || a.row.title.localeCompare(b.row.title));
  return scored.map((entry) => entry.row);
}

function renderWikiShell(args: {
  readonly title: string;
  readonly searchQuery: string;
  readonly bodyHtml: string;
}): string {
  const headerExtraHtml = `<form action="/search" method="get" style="display:flex;gap:6px;flex:1;max-width:440px;">
    <input id="searchInput" name="search" type="search" value="${escapeHtml(args.searchQuery)}" placeholder="Search Wikipedia" aria-label="Search Wikipedia" style="flex:1;color:#111827;" />
    <button type="submit" style="background:#374151;border-color:#374151;">Search</button>
  </form>`;
  return renderWebArenaPage({
    title: `${args.title} - Wikipedia`,
    siteBrand: "Wikipedia",
    accentColor: "#1f2937",
    navLinks: [
      { label: "Main page", href: "/" },
      { label: "Medicare Part D", href: "/wiki/Medicare_Part_D" },
      { label: "National Parks", href: "/wiki/List_of_national_parks_of_the_United_States" },
    ],
    headerExtraHtml,
    bodyHtml: args.bodyHtml,
  });
}

function renderArticleHtml(row: WikiArticleRow): string {
  const infobox = JSON.parse(row.infobox_json) as readonly { readonly key: string; readonly value: string }[];
  const sections = JSON.parse(row.sections_json) as readonly { readonly heading: string; readonly body: string }[];
  const seeAlso = JSON.parse(row.see_also_json) as readonly { readonly title: string; readonly slug: string }[];
  const infoboxHtml =
    infobox.length > 0
      ? `<aside class="card" style="float:right;width:300px;margin:0 0 16px 20px;">
          <h3 style="margin-top:0;">${escapeHtml(row.title)}</h3>
          <table><tbody>${infobox
            .map((item) => `<tr><th>${escapeHtml(item.key)}</th><td>${escapeHtml(item.value)}</td></tr>`)
            .join("")}</tbody></table>
        </aside>`
      : "";
  const sectionsHtml = sections
    .map((sec) => `<h2>${escapeHtml(sec.heading)}</h2><p>${escapeHtml(sec.body)}</p>`)
    .join("");
  const seeAlsoHtml =
    seeAlso.length > 0
      ? `<h2>See also</h2><ul>${seeAlso
          .map((link) => `<li><a href="/wiki/${escapeHtml(link.slug)}">${escapeHtml(link.title)}</a></li>`)
          .join("")}</ul>`
      : "";
  return `<article class="card" style="overflow:hidden;">
    ${infoboxHtml}
    <h1>${escapeHtml(row.title)}</h1>
    <p>${escapeHtml(row.summary)}</p>
    ${sectionsHtml}
    ${seeAlsoHtml}
  </article>`;
}

function normalizeArticleSlug(raw: string): string {
  return raw
    .replaceAll("'", "")
    .replaceAll("’", "")
    .replaceAll("(", "")
    .replaceAll(")", "")
    .replace(/[^a-zA-Z0-9]+/gu, "_")
    .replace(/^_+|_+$/gu, "");
}

export function startWikipediaServer(options?: {
  readonly frameAncestorOrigin?: string;
}): Promise<RunningWebArenaSite> {
  return startSqliteWebArenaSite({
    site: "wikipedia",
    initSchema: initWikiSchema,
    ...(options?.frameAncestorOrigin ? { frameAncestorOrigin: options.frameAncestorOrigin } : {}),
    onRequest: ({ db, res, url }) => {
    if (url.pathname === "/" || url.pathname === "/index.html") {
      const featured = db
        .prepare("SELECT slug, title, summary FROM articles ORDER BY title ASC")
        .all() as { readonly slug: string; readonly title: string; readonly summary: string }[];
      const bodyHtml = `<div class="card">
        <h1>Welcome to Wikipedia</h1>
        <p>The free encyclopedia. Search for health topics, U.S. parks, cities, or public television history.</p>
      </div>
      <div class="grid">${featured
        .map(
          (item) => `<article class="card">
            <h3 style="margin-top:0;"><a href="/wiki/${escapeHtml(item.slug)}">${escapeHtml(item.title)}</a></h3>
            <p class="muted">${escapeHtml(item.summary.slice(0, 150))}...</p>
          </article>`,
        )
        .join("")}</div>`;
      sendHtml(res, renderWikiShell({ title: "Main Page", searchQuery: "", bodyHtml }));
      return;
    }

    if (url.pathname === "/search") {
      const query = (url.searchParams.get("search") ?? url.searchParams.get("q") ?? "").trim();
      const matches = searchWikiArticles(db, query);
      if (matches.length > 0 && matches[0]?.title.toLowerCase() === query.toLowerCase()) {
        const exact = matches[0];
        sendHtml(
          res,
          renderWikiShell({
            title: exact.title,
            searchQuery: query,
            bodyHtml: renderArticleHtml(exact),
          }),
        );
        return;
      }
      const bodyHtml =
        matches.length === 0
          ? `<div class="card"><h1>Search results</h1><p>There were no results matching "${escapeHtml(query)}".</p></div>`
          : `<div class="card"><h1>Search results for "${escapeHtml(query)}"</h1>
              <ul style="display:grid;gap:12px;">${matches
                .map(
                  (row) => `<li>
                    <a href="/wiki/${escapeHtml(row.slug)}"><strong>${escapeHtml(row.title)}</strong></a>
                    <p class="muted" style="margin:4px 0 0;">${escapeHtml(row.summary)}</p>
                  </li>`,
                )
                .join("")}</ul>
            </div>`;
      sendHtml(res, renderWikiShell({ title: `Search: ${query}`, searchQuery: query, bodyHtml }));
      return;
    }

    const wikiMatch = /^\/wiki\/(.+)$/u.exec(url.pathname);
    if (wikiMatch) {
      const rawSlug = decodeURIComponent(wikiMatch[1] ?? "");
      const direct = db
        .prepare("SELECT slug, title, aliases, summary, infobox_json, sections_json, see_also_json FROM articles WHERE slug = ?")
        .get(rawSlug) as WikiArticleRow | undefined;
      const normalized = direct ?? (db
        .prepare("SELECT slug, title, aliases, summary, infobox_json, sections_json, see_also_json FROM articles")
        .all() as WikiArticleRow[]).find(
        (row) => normalizeArticleSlug(row.slug).toLowerCase() === normalizeArticleSlug(rawSlug).toLowerCase(),
      );
      if (!normalized) {
        sendHtml(
          res,
          renderWikiShell({
            title: "Article Not Found",
            searchQuery: rawSlug,
            bodyHtml: `<div class="card"><h1>Article Not Found</h1><p>No Wikipedia article named "${escapeHtml(rawSlug)}" exists.</p></div>`,
          }),
          404,
        );
        return;
      }
      sendHtml(
        res,
        renderWikiShell({
          title: normalized.title,
          searchQuery: normalized.title,
          bodyHtml: renderArticleHtml(normalized),
        }),
      );
      return;
    }

    sendHtml(res, renderWikiShell({ title: "Not Found", searchQuery: "", bodyHtml: "<div class=\"card\"><h1>Page Not Found</h1></div>" }), 404);
    },
  });
}
