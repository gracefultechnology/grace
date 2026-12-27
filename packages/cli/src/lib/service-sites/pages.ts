import { escapeHtml as html, renderWebArenaPage } from "../webarena-sites/shared.ts";
import { action, itemLink, type Listing, type Service } from "./contract.ts";

const styles = `
  body { background: #f6f6f3; color: #181b22; }
  header.site-header { padding: 14px max(4%, (100% - 1080px)/2); }
  .site-header form { flex: 1; display: flex; gap: 6px; min-width: min(280px,100%); }
  .site-header input { flex: 1; min-width: 0; color: #151a28; }
  .site-header button { border-color: currentColor; }
  h1,h2,h3 { line-height: 1.16; letter-spacing: -.025em; }
  .site-main a:not(.btn) { color: var(--accent); text-underline-offset: .17em; }
  .site-main form { margin-block: .6rem; }
  .site-main input, select, textarea { max-width: 100%; }
  .card { border-color: #dedfdc; padding: 22px; border-radius: 14px; }
  .card h2 a { display: block; }
  .grid .card { margin: 0; }
  .simulation { font-size: .88rem; color: #454a54; display: flex; gap: 1rem; align-items: center; flex-wrap: wrap; padding-bottom: 12px; border-bottom: 1px solid #dedfdc; }
  .simulation form { margin: 0 0 0 auto; }
  .simulation button { padding: .28rem .6rem; }
  .identity { margin: 10vh auto; max-width: 440px; }
  .identity button { width: 100%; }
  .badge { margin-right: 6px; }
  :focus-visible { outline: 3px solid #df8200; outline-offset: 3px; }
  @media(max-width: 600px) { .site-header form { order: 3; flex-basis: 100%; } .card { padding: 16px; } }
`;

export function allowsGuest(service: Service) {
  return ["Instagram", "Instacart", "Taskrabbit", "YouTube", "Spotify", "Uber", "Wikipedia"].includes(service.name);
}

export function liveSearch(service: Service) {
  return !!service.tripSearch || ["Instagram", "Instacart", "Taskrabbit", "Spotify", "Wikipedia"].includes(service.name);
}

export function signIn(service: Service, challenge: boolean): string {
  const steps = challenge
    ? `<h1>Approve this test sign-in?</h1><p>Alex Morgan · Test device</p>
       ${action("/approve", "Approve test sign-in")}${action("/decline", "Decline")}`
    : `<h1>Choose a test account</h1><p>Use the sample profile. No password or personal data is needed.</p>
       ${action("/signin", "Continue as Alex Morgan")}
       ${allowsGuest(service) ? '<a href="/guest">Browse as guest</a>' : ""}`;
  return renderWebArenaPage({
    title: "Test account", siteBrand: "Grace · Local simulation", navLinks: [], accentColor: "#283044",
    bodyHtml: `<section class="card identity"><strong>${html(service.name)} scenario</strong>${steps}</section>`,
    extraCss: styles,
  });
}

export function cards(items: readonly Listing[], guest = false): string {
  return `<div class="grid">${items.map(item => `<article class="card">${item.art ?? ""}
    <h2>${guest ? `<a href="/guest/${encodeURIComponent(item.id)}">${html(item.title)}</a>` : itemLink(item.id, item.linkLabel ?? item.title)}</h2>
    <p>${html(item.detail)}</p></article>`).join("")}</div>`;
}

// spec/concierge/ridePlanning.md, "Story: Book a ride"
export function rideLanding(service: Service) {
  return renderWebArenaPage({
    title: "Request a ride", siteBrand: service.name, brandHref: "/us/en/ride/", accentColor: service.accent,
    navLinks: [{ label: "Request a ride", href: "/guest" }, { label: "Log in", href: "/" }],
    bodyHtml: `<div class="simulation">Grace simulation · Guest</div>
      <section class="card"><h1>Request a ride</h1>
        <p>Choose a pickup and destination to compare ride options and estimated prices.</p>
        <a href="/guest" class="btn">See prices</a></section>
      <h2>Where to?</h2>${cards(service.listings, true)}`,
    extraCss: styles + (service.css ?? ""),
  });
}

export function guestPage(service: Service, query: string, item: Listing | undefined, params: URLSearchParams): string {
  const title = item?.title ?? (query ? `Search results for ${query}` : service.guestCatalog?.heading ?? service.heading);
  const matches = query ? searchListings(service, query) : service.listings;
  const body = item
    ? service.guestCatalog?.detail(item.id, query, params) ?? `${item.art ?? ""}<p>${html(item.detail)}</p><p>Sign in with the test account to continue here.</p>
       ${action("/signin", "Continue as Alex Morgan", `<input type="hidden" name="item" value="${html(item.id)}">`)}`
    : matches.length ? service.guestCatalog?.results?.(matches, query, params) ?? cards(matches, true) : '<p role="status">No results found. Try another search.</p>';
  const heading = item && service.guestCatalog ? "" : `<h1>${html(title)}</h1>`;
  return renderWebArenaPage({
    title, siteBrand: service.name, brandHref: "/guest", accentColor: service.accent,
    navLinks: [{ label: "Home", href: service.name === "Uber" ? "/us/en/ride/" : "/guest" }, { label: "Log in", href: "/" }],
    headerExtraHtml: searchForm(service, query, "/guest", true),
    bodyHtml: `<div class="simulation">Grace simulation · Guest</div><section id="matches" aria-label="Browse">${heading}${body}</section>
      ${(item || service.tripSearch) && service.guestCatalog?.script ? '<script src="/guest-player.js"></script>' : ""}`,
    extraCss: styles + (service.css ?? ""),
  });
}

export function searchListings(service: Service, query: string): Listing[] {
  const words = query.toLowerCase().split(/\s+/u).filter(Boolean);
  return words.length === 0 ? [] : service.listings.filter(item => {
    const text = [item.title, item.detail, item.keywords].join(" ").toLowerCase();
    return words.every(word => text.includes(word));
  });
}

function searchForm(service: Service, query: string, path: string, live: boolean): string {
  const placeholder = path === "/guest" ? service.guestCatalog?.placeholder : undefined;
  const controls = placeholder ? 'type="text" aria-autocomplete="both" aria-haspopup="listbox" aria-expanded="false"'
    : live ? 'type="search" role="combobox" aria-autocomplete="list" aria-controls="matches" aria-expanded="false"' : 'type="search"';
  const help = service.name === "YouTube" ? ` aria-description="${html(service.searchLabel)}"` : "";
  return `<form role="search" action="${html(path)}" method="get">
      <input ${controls} aria-label="${html(service.searchLabel)}" placeholder="${html(placeholder ?? service.searchLabel)}" name="q" maxlength="160" value="${html(query)}" required>
      <button type="submit"${help}>Search</button></form>${live ? '<script defer src="/search.js"></script>' : ""}`;
}

export function servicePage(service: Service, title: string, content: string, query = "", search?: URLSearchParams): string {
  const trip = search && service.tripSearch ? service.tripSearch(query, search) : "";
  return renderWebArenaPage({
    title: `${title} · ${service.name} simulation`,
    siteBrand: service.name,
    accentColor: service.accent,
    headerExtraHtml: service.tripSearch ? "" : searchForm(service, query, "/search", liveSearch(service)),
    navLinks: [{ label: service.tripSearch ? "Plan a ride" : "Home", href: "/" }, ...(service.nav ?? [])],
    bodyHtml: `<div class="simulation"><b>Grace simulation</b> Test account · Alex Morgan
      ${action("/logout", "Sign out")}</div>${trip}<section id="matches" aria-label="Browse">${content}</section>${service.script ? '<script src="/app.js"></script>' : ""}`,
    extraCss: styles + (service.css ?? ""),
  });
}

export function home(service: Service, params: URLSearchParams): string {
  const catalog = service.tripSearch ? "" : cards(service.listings);
  return servicePage(service, service.heading, `<h1>${html(service.heading)}</h1>${service.home?.() ?? ""}${catalog}`, "", params);
}

export function results(service: Service, query: string, matches: readonly Listing[], params: URLSearchParams, controls = ""): string {
  const title = `Search results for ${query}`;
  const body = matches.length ? service.results?.(matches, query) ?? cards(matches) : '<p role="status">No results found. Try another search.</p>';
  return servicePage(service, title, `<h1>${html(title)}</h1>${controls}${body}`, query, params);
}

export function detail(service: Service, item: Listing, params: URLSearchParams, search?: URLSearchParams): string {
  return servicePage(service, item.title, `<h1>${html(item.title)}</h1><p>${html(item.detail)}</p>${service.detail(item.id, params, search)}`);
}
