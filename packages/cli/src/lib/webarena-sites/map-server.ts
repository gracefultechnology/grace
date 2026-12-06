import type { DatabaseSync } from "node:sqlite";
import { MAP_PLACES, MAP_ROUTES } from "./map-data.ts";
import {
  escapeHtml,
  renderWebArenaPage,
  sendHtml,
  startSqliteWebArenaSite,
  type RunningWebArenaSite,
} from "./shared.ts";

type PlaceRow = {
  readonly slug: string;
  readonly name: string;
  readonly canonical_label: string;
  readonly category: string;
  readonly address: string;
  readonly phone: string;
  readonly hours: string;
  readonly lat: number;
  readonly lon: number;
  readonly aliases: string;
  readonly notes: string;
};

type RouteRow = {
  readonly from_slug: string;
  readonly to_slug: string;
  readonly mode: string;
  readonly distance_km: string;
  readonly duration_text: string;
  readonly steps_json: string;
};

const ROUTING_ENGINES = [
  { value: "fossgis_osrm_bike", mode: "bike", label: "Bicycle (OSRM)" },
  { value: "fossgis_osrm_car", mode: "car", label: "Car (OSRM)" },
  { value: "fossgis_osrm_foot", mode: "foot", label: "Foot (OSRM)" },
] as const;

function initMapSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE places (
      slug TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      canonical_label TEXT NOT NULL,
      category TEXT NOT NULL,
      address TEXT NOT NULL,
      phone TEXT NOT NULL,
      hours TEXT NOT NULL,
      lat REAL NOT NULL,
      lon REAL NOT NULL,
      aliases TEXT NOT NULL,
      notes TEXT NOT NULL
    );
    CREATE TABLE routes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_slug TEXT NOT NULL,
      to_slug TEXT NOT NULL,
      mode TEXT NOT NULL,
      distance_km TEXT NOT NULL,
      duration_text TEXT NOT NULL,
      steps_json TEXT NOT NULL
    );
  `);
  const insertPlace = db.prepare(
    "INSERT INTO places (slug, name, canonical_label, category, address, phone, hours, lat, lon, aliases, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  );
  for (const place of MAP_PLACES) {
    insertPlace.run(
      place.slug,
      place.name,
      place.canonicalLabel,
      place.category,
      place.address,
      place.phone,
      place.hours,
      place.lat,
      place.lon,
      place.aliases,
      place.notes,
    );
  }
  const insertRoute = db.prepare(
    "INSERT INTO routes (from_slug, to_slug, mode, distance_km, duration_text, steps_json) VALUES (?, ?, ?, ?, ?, ?)",
  );
  for (const route of MAP_ROUTES) {
    insertRoute.run(
      route.fromSlug,
      route.toSlug,
      route.mode,
      route.distanceKm,
      route.durationText,
      JSON.stringify(route.steps),
    );
  }
}

function tokenizeQuery(raw: string): string[] {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9']+/gu, " ")
    .split(/\s+/u)
    .filter((token) => token.length > 1);
}

function searchPlaces(db: DatabaseSync, rawQuery: string): PlaceRow[] {
  const all = db
    .prepare("SELECT slug, name, canonical_label, category, address, phone, hours, lat, lon, aliases, notes FROM places")
    .all() as PlaceRow[];
  const trimmed = rawQuery.trim().toLowerCase();
  if (!trimmed) return [];
  const tokens = tokenizeQuery(trimmed);
  const scored: { readonly place: PlaceRow; readonly score: number }[] = [];
  for (const place of all) {
    const nameLower = place.name.toLowerCase();
    const labelLower = place.canonical_label.toLowerCase();
    const combined = `${nameLower} ${labelLower} ${place.category.toLowerCase()} ${place.address.toLowerCase()} ${place.aliases.toLowerCase()}`;
    let score = 0;
    if (nameLower === trimmed || labelLower === trimmed) score += 100;
    if (nameLower.includes(trimmed)) score += 45;
    if (labelLower.includes(trimmed)) score += 30;
    for (const token of tokens) {
      if (nameLower.includes(token)) score += 12;
      else if (combined.includes(token)) score += 6;
    }
    if (tokens.includes("pharmacy") && place.slug === "schillers-pharmacy") {
      score += 15;
    }
    if (score > 0) {
      scored.push({ place, score });
    }
  }
  scored.sort((a, b) => b.score - a.score || a.place.name.localeCompare(b.place.name));
  return scored.map((entry) => entry.place);
}

function haversineKm(a: PlaceRow, b: PlaceRow): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

function resolveEngine(rawEngine: string | null): (typeof ROUTING_ENGINES)[number] {
  const normalized = (rawEngine ?? "").trim().toLowerCase();
  if (normalized === "fossgis_osrm_foot" || normalized === "foot" || normalized === "walking" || normalized === "2") {
    return ROUTING_ENGINES[2];
  }
  if (normalized === "fossgis_osrm_bike" || normalized === "bike" || normalized === "bicycle" || normalized === "0") {
    return ROUTING_ENGINES[0];
  }
  return ROUTING_ENGINES[1];
}

function computeRoute(
  db: DatabaseSync,
  fromPlace: PlaceRow,
  toPlace: PlaceRow,
  mode: "bike" | "car" | "foot",
): { readonly distanceKm: string; readonly durationText: string; readonly steps: readonly string[] } {
  const direct = db
    .prepare(
      "SELECT from_slug, to_slug, mode, distance_km, duration_text, steps_json FROM routes WHERE ((from_slug = ? AND to_slug = ?) OR (from_slug = ? AND to_slug = ?)) AND mode = ?",
    )
    .get(fromPlace.slug, toPlace.slug, toPlace.slug, fromPlace.slug, mode) as RouteRow | undefined;
  if (direct) {
    const parsed: unknown = JSON.parse(direct.steps_json);
    const steps = Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === "string") : [];
    return { distanceKm: direct.distance_km, durationText: direct.duration_text, steps };
  }
  const km = Math.max(0.2, haversineKm(fromPlace, toPlace) * 1.25);
  const speedKmh = mode === "car" ? 60 : mode === "bike" ? 16 : 4.8;
  const mins = Math.max(2, Math.round((km / speedKmh) * 60));
  const formattedKm = km >= 20 ? `${String(Math.round(km))}km` : `${km.toFixed(1)}km`;
  const durationText = mins >= 60 ? `${String(Math.floor(mins / 60))} hr ${String(mins % 60)} min` : `${String(mins)} min`;
  return {
    distanceKm: formattedKm,
    durationText,
    steps: [
      `Depart ${fromPlace.name} heading toward ${toPlace.name}.`,
      `Continue by ${mode} for ${formattedKm}.`,
      `Arrive at ${toPlace.canonical_label}.`,
    ],
  };
}

function renderMapShell(args: {
  readonly title: string;
  readonly searchQuery: string;
  readonly routeFrom: string;
  readonly routeTo: string;
  readonly engineValue: string;
  readonly sidebarHtml: string;
  readonly mapCanvasCaption: string;
}): string {
  const engineOptions = ROUTING_ENGINES.map(
    (eng) => `<option value="${eng.value}"${args.engineValue === eng.value ? " selected" : ""}>${escapeHtml(eng.label)}</option>`,
  ).join("");
  const bodyHtml = `<div id="content" class="layout-sidebar" style="grid-template-columns:360px 1fr;">
    <section id="sidebar">
      <div class="card">
        <form action="/search" method="get" style="display:flex;gap:8px;margin-bottom:12px;">
          <input id="query" name="query" type="search" value="${escapeHtml(args.searchQuery)}" placeholder="Search places, addresses, hospitals..." aria-label="Search map" style="flex:1;" />
          <button type="submit">Go</button>
        </form>
        <form action="/directions" method="get" class="directions_form" style="display:grid;gap:8px;">
          <strong style="font-size:0.92rem;">Directions</strong>
          <input name="route_from" type="text" value="${escapeHtml(args.routeFrom)}" placeholder="From" aria-label="From" />
          <input name="route_to" type="text" value="${escapeHtml(args.routeTo)}" placeholder="To" aria-label="To" />
          <div style="display:flex;gap:8px;">
            <select name="engine" class="routing_engines" aria-label="Travel mode" style="flex:1;">${engineOptions}</select>
            <button type="submit">Go</button>
          </div>
        </form>
      </div>
      <div id="sidebar_content" class="card">
        ${args.sidebarHtml}
      </div>
    </section>
    <section id="map" class="card" style="min-height:460px;background:linear-gradient(135deg,#ecfdf5,#eff6ff);display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;">
      <h2 style="margin:0 0 8px;">OpenStreetMap</h2>
      <p class="muted" style="max-width:440px;">${escapeHtml(args.mapCanvasCaption)}</p>
    </section>
  </div>`;
  return renderWebArenaPage({
    title: `${args.title} - OpenStreetMap`,
    siteBrand: "OpenStreetMap",
    accentColor: "#15803d",
    navLinks: [
      { label: "Search", href: "/" },
      { label: "Directions", href: "/directions" },
    ],
    bodyHtml,
  });
}

function renderPlaceDetailHtml(place: PlaceRow): string {
  const fromHref = `/directions?engine=fossgis_osrm_foot&route_from=${encodeURIComponent(place.canonical_label)}`;
  const toHref = `/directions?engine=fossgis_osrm_foot&route_to=${encodeURIComponent(place.canonical_label)}`;
  return `<h2>${escapeHtml(place.name)}</h2>
    <p><span class="badge">${escapeHtml(place.category)}</span></p>
    <p><strong>Address:</strong> ${escapeHtml(place.canonical_label)}</p>
    ${place.phone ? `<p><strong>Phone:</strong> ${escapeHtml(place.phone)}</p>` : ""}
    ${place.hours ? `<p><strong>Hours:</strong> ${escapeHtml(place.hours)}</p>` : ""}
    <p><strong>Coordinates:</strong> ${place.lat.toFixed(4)}, ${place.lon.toFixed(4)}</p>
    <p>${escapeHtml(place.notes)}</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
      <a class="btn secondary" href="${escapeHtml(fromHref)}">Directions from here</a>
      <a class="btn secondary" href="${escapeHtml(toHref)}">Directions to here</a>
    </div>`;
}

export function startMapServer(options?: {
  readonly frameAncestorOrigin?: string;
}): Promise<RunningWebArenaSite> {
  return startSqliteWebArenaSite({
    site: "map",
    initSchema: initMapSchema,
    ...(options?.frameAncestorOrigin ? { frameAncestorOrigin: options.frameAncestorOrigin } : {}),
    onRequest: ({ db, res, url }) => {
    if (url.pathname === "/" || url.pathname === "/index.html") {
      const html = renderMapShell({
        title: "Home",
        searchQuery: "",
        routeFrom: "",
        routeTo: "",
        engineValue: ROUTING_ENGINES[1].value,
        sidebarHtml: `<h2>Welcome to OpenStreetMap</h2>
          <p>Search for a city, hospital, pharmacy, park, or street address above, or use Directions to calculate walking, cycling, or driving routes.</p>`,
        mapCanvasCaption: "Interactive map view ready. Enter a search query or route endpoints in the sidebar.",
      });
      sendHtml(res, html);
      return;
    }

    if (url.pathname === "/search") {
      const query = (url.searchParams.get("query") ?? url.searchParams.get("q") ?? "").trim();
      const matches = searchPlaces(db, query);
      const sidebarHtml =
        matches.length === 0
          ? `<h2>Search Results</h2><p>No results found for "${escapeHtml(query)}".</p>`
          : `<h2>Search Results for "${escapeHtml(query)}"</h2>
            <ul style="padding-left:18px;display:grid;gap:12px;">${matches
              .map(
                (place) => `<li>
                  <a href="/place/${escapeHtml(place.slug)}"><strong>${escapeHtml(place.name)}</strong></a>
                  <span class="badge">${escapeHtml(place.category)}</span>
                  <div>${escapeHtml(place.canonical_label)}</div>
                  ${place.phone ? `<div>Phone: <strong>${escapeHtml(place.phone)}</strong></div>` : ""}
                  <div class="muted" style="font-size:0.9rem;">${escapeHtml(place.notes)}</div>
                </li>`,
              )
              .join("")}</ul>`;
      const html = renderMapShell({
        title: `Search: ${query}`,
        searchQuery: query,
        routeFrom: "",
        routeTo: "",
        engineValue: ROUTING_ENGINES[1].value,
        sidebarHtml,
        mapCanvasCaption:
          matches.length > 0
            ? `Showing ${String(matches.length)} map result(s). Top match: ${matches[0]?.canonical_label ?? ""}`
            : `No locations matched "${query}".`,
      });
      sendHtml(res, html);
      return;
    }

    const placeMatch = /^\/(?:place|node|relation|way)\/([^/]+)\/?$/u.exec(url.pathname);
    if (placeMatch) {
      const slug = decodeURIComponent(placeMatch[1] ?? "");
      const place = db
        .prepare("SELECT slug, name, canonical_label, category, address, phone, hours, lat, lon, aliases, notes FROM places WHERE slug = ?")
        .get(slug) as PlaceRow | undefined;
      if (!place) {
        sendHtml(
          res,
          renderMapShell({
            title: "Not Found",
            searchQuery: "",
            routeFrom: "",
            routeTo: "",
            engineValue: ROUTING_ENGINES[1].value,
            sidebarHtml: "<p>Place not found.</p>",
            mapCanvasCaption: "Place not found.",
          }),
          404,
        );
        return;
      }
      sendHtml(
        res,
        renderMapShell({
          title: place.name,
          searchQuery: place.name,
          routeFrom: "",
          routeTo: "",
          engineValue: ROUTING_ENGINES[1].value,
          sidebarHtml: renderPlaceDetailHtml(place),
          mapCanvasCaption: `${place.name} (${place.lat.toFixed(4)}, ${place.lon.toFixed(4)})`,
        }),
      );
      return;
    }

    if (url.pathname === "/directions") {
      const rawFrom = (url.searchParams.get("route_from") ?? url.searchParams.get("from") ?? "").trim();
      const rawTo = (url.searchParams.get("route_to") ?? url.searchParams.get("to") ?? "").trim();
      const engine = resolveEngine(url.searchParams.get("engine"));
      const fromPlace = rawFrom ? searchPlaces(db, rawFrom)[0] : undefined;
      const toPlace = rawTo ? searchPlaces(db, rawTo)[0] : undefined;
      const resolvedFrom = fromPlace ? fromPlace.canonical_label : rawFrom;
      const resolvedTo = toPlace ? toPlace.canonical_label : rawTo;
      let sidebarHtml = `<h2>Directions</h2><p>Enter a starting point and destination, choose a travel mode, and click Go.</p>`;
      let caption = "Choose route endpoints to display turn-by-turn directions.";
      if (fromPlace && toPlace) {
        const route = computeRoute(db, fromPlace, toPlace, engine.mode);
        sidebarHtml = `<h2>Directions (${escapeHtml(engine.label)})</h2>
          <p><strong>From:</strong> ${escapeHtml(fromPlace.canonical_label)}</p>
          <p><strong>To:</strong> ${escapeHtml(toPlace.canonical_label)}</p>
          <p style="font-size:1.15rem;"><strong>Distance:</strong> ${escapeHtml(route.distanceKm)} · <strong>Time:</strong> ${escapeHtml(route.durationText)}</p>
          <ol>${route.steps.map((step) => `<li>${escapeHtml(step)}</li>`).join("")}</ol>`;
        caption = `Route via ${engine.label}: ${route.distanceKm} (${route.durationText})`;
      } else if (rawFrom || rawTo) {
        sidebarHtml = `<h2>Directions</h2><p>Could not geocode both endpoints. Try a city, hospital, pharmacy, or street address.</p>`;
      }
      sendHtml(
        res,
        renderMapShell({
          title: "Directions",
          searchQuery: "",
          routeFrom: resolvedFrom,
          routeTo: resolvedTo,
          engineValue: engine.value,
          sidebarHtml,
          mapCanvasCaption: caption,
        }),
      );
      return;
    }

    sendHtml(
      res,
      renderMapShell({
        title: "Not Found",
        searchQuery: "",
        routeFrom: "",
        routeTo: "",
        engineValue: ROUTING_ENGINES[1].value,
        sidebarHtml: "<p>Page not found.</p>",
        mapCanvasCaption: "Page not found.",
      }),
      404,
    );
    },
  });
}
