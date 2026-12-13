import { fileURLToPath } from "node:url";
import {
  HttpFault,
  assertSameOriginPost,
  createDefaultCredentials,
  createSeededRng,
  readJsonBody,
  sendJson,
  serveStaticFile,
} from "../../src/index.mjs";

const PUBLIC_DIR = fileURLToPath(new URL("./public", import.meta.url));
const SESSION_COOKIE = "uber_twin_session";

export const SITE_ID = "uber";
export const DISPLAY_NAME = "Uber";
export const SUBTITLE = "Rides";
export const CANONICAL_URL = "https://m.uber.com/go/home";
export const HOSTNAMES = Object.freeze([
  "m.uber.com",
  "www.uber.com",
  "uber.localhost",
]);
export const DEFAULT_CREDENTIALS = createDefaultCredentials();

const PLACES = Object.freeze([
  { id: "place-home", addressLine1: "742 Evergreen Terrace", addressLine2: "Brooklyn, NY 11211", x: 310, y: 460 },
  { id: "place-times-sq", addressLine1: "Times Square", addressLine2: "1568 Broadway, New York City, NY", x: 250, y: 310 },
  { id: "place-central-park", addressLine1: "Central Park Zoo", addressLine2: "Fifth Ave, New York City, NY", x: 390, y: 185 },
  { id: "place-mount-sinai", addressLine1: "Mount Sinai Medical Clinic", addressLine2: "1468 Madison Ave, New York, NY", x: 430, y: 120 },
  { id: "place-penn", addressLine1: "Penn Station", addressLine2: "234 W 31st St, New York, NY", x: 215, y: 375 },
  { id: "place-grand-central", addressLine1: "Grand Central Terminal", addressLine2: "89 E 42nd St, New York, NY", x: 345, y: 295 },
  { id: "place-jfk", addressLine1: "JFK International Airport", addressLine2: "Queens, NY 11430", x: 580, y: 495 },
  { id: "place-lga", addressLine1: "LaGuardia Airport", addressLine2: "Queens, NY 11371", x: 520, y: 210 },
]);

const PRODUCTS = Object.freeze([
  { id: "39", name: "UberX", capacity: 4, subtitle: "Affordable rides all to yourself", multiplier: 1.0, baseCents: 1150, etaMin: 3, kind: "sedan" },
  { id: "42", name: "UberX Share", capacity: 1, subtitle: "Save by sharing", multiplier: 0.78, baseCents: 900, etaMin: 5, kind: "share" },
  { id: "65", name: "Comfort", capacity: 4, subtitle: "Newer cars with extra legroom", multiplier: 1.28, baseCents: 1450, etaMin: 4, kind: "comfort" },
  { id: "84", name: "UberXL", capacity: 6, subtitle: "Affordable rides for groups up to 6", multiplier: 1.56, baseCents: 1750, etaMin: 5, kind: "xl" },
  { id: "91", name: "Black", capacity: 4, subtitle: "Luxury rides with professional drivers", multiplier: 2.15, baseCents: 2400, etaMin: 4, kind: "black" },
]);

function distanceMiles(a, b) {
  if (!a || !b) return 2.4;
  const dx = (a.x - b.x) / 45;
  const dy = (a.y - b.y) / 45;
  return Math.max(1.1, Math.round(Math.hypot(dx, dy) * 10) / 10);
}

function buildQuotes(pickup, dropoff) {
  const miles = distanceMiles(pickup, dropoff);
  return PRODUCTS.map((p) => {
    const fareCents = Math.round((p.baseCents + miles * 310 * p.multiplier) / 5) * 5;
    return {
      ...p,
      miles,
      fareCents,
      etaText: `${p.etaMin} mins away`,
    };
  });
}

export function createState(seed = 1) {
  const rng = createSeededRng(seed);
  const makeInitial = () => ({
    signedIn: false,
    sessionToken: null,
    user: null,
    pickup: null,
    dropoff: null,
    pickupTime: "Pickup now",
    riderFor: "For me",
    selectedProductId: "39",
    paymentMethod: "Personal · Visa •••• 4242",
    activeRide: null,
    rideHistory: [],
    wrongTurns: [],
    rideSeq: Math.floor(rng() * 100) + 500,
  });

  let data = makeInitial();

  const getState = () => {
    const quotes = data.pickup && data.dropoff ? buildQuotes(data.pickup, data.dropoff) : [];
    return {
      signedIn: data.signedIn,
      user: data.user,
      pickup: data.pickup ? { ...data.pickup } : null,
      dropoff: data.dropoff ? { ...data.dropoff } : null,
      pickupTime: data.pickupTime,
      riderFor: data.riderFor,
      selectedProductId: data.selectedProductId,
      paymentMethod: data.paymentMethod,
      quotes,
      activeRide: data.activeRide ? { ...data.activeRide } : null,
      rideHistory: data.rideHistory.map((r) => ({ ...r })),
      wrongTurns: data.wrongTurns.map((w) => ({ ...w })),
    };
  };

  return {
    get _data() {
      return data;
    },
    getState,
    reset() {
      data = makeInitial();
      return getState();
    },
    recordWrongTurn(slug, pathname = `/stub/${slug}`) {
      data.wrongTurns.push({ slug: String(slug), pathname: String(pathname) });
    },
    login(email, password) {
      const normalized = String(email || "").trim().toLowerCase();
      const pass = String(password || "");
      const okEmail =
        normalized === DEFAULT_CREDENTIALS.email.toLowerCase() ||
        normalized === DEFAULT_CREDENTIALS.username.toLowerCase();
      if (!okEmail || pass !== DEFAULT_CREDENTIALS.password) {
        throw new HttpFault("Incorrect email or password.", 401);
      }
      data.signedIn = true;
      data.sessionToken = crypto.randomUUID();
      data.user = {
        email: DEFAULT_CREDENTIALS.email,
        username: DEFAULT_CREDENTIALS.username,
        displayName: DEFAULT_CREDENTIALS.displayName,
        rating: "4.95",
      };
      return { token: data.sessionToken, user: data.user };
    },
    logout() {
      data.signedIn = false;
      data.sessionToken = null;
      data.user = null;
    },
    resolvePlace(input) {
      if (!input) return null;
      if (typeof input === "object" && input.id) {
        const hit = PLACES.find((p) => p.id === input.id);
        if (hit) return hit;
      }
      const query = String(typeof input === "object" ? input.addressLine1 || "" : input).trim();
      if (!query) return null;
      const lower = query.toLowerCase();
      const hit = PLACES.find(
        (p) => p.addressLine1.toLowerCase().includes(lower) || p.addressLine2.toLowerCase().includes(lower),
      );
      if (hit) return hit;
      return { id: `custom-${lower.replace(/[^a-z0-9]+/g, "-")}`, addressLine1: query, addressLine2: "New York, NY", x: 320, y: 260 };
    },
    setRoute({ pickup, dropoff, pickupTime, riderFor, selectedProductId }) {
      if (selectedProductId !== undefined && !PRODUCTS.some((p) => p.id === String(selectedProductId))) {
        throw new HttpFault("Select an available ride", 400);
      }
      if (pickup !== undefined) data.pickup = this.resolvePlace(pickup);
      if (dropoff !== undefined) data.dropoff = this.resolvePlace(dropoff);
      if (pickupTime) data.pickupTime = String(pickupTime);
      if (riderFor) data.riderFor = String(riderFor);
      if (selectedProductId !== undefined) {
        data.selectedProductId = String(selectedProductId);
      }
      return getState();
    },
    requestRide(productId) {
      if (!data.signedIn) {
        throw new HttpFault("Log in to request a ride", 401);
      }
      if (!data.pickup || !data.dropoff) {
        throw new HttpFault("Enter both pickup and dropoff locations", 400);
      }
      const quotes = buildQuotes(data.pickup, data.dropoff);
      if (data.activeRide) throw new HttpFault("You already have an active ride", 409);
      const chosen = quotes.find((q) => q.id === String(productId));
      if (!chosen || chosen.id !== data.selectedProductId) throw new HttpFault("Choose and review a ride first", 400);
      data.rideSeq += 1;
      const ride = {
        id: `UBR-2026-${data.rideSeq}`,
        productId: chosen.id,
        productName: chosen.name,
        fareCents: chosen.fareCents,
        etaMin: chosen.etaMin,
        pickup: { ...data.pickup },
        dropoff: { ...data.dropoff },
        pickupTime: data.pickupTime,
        paymentMethod: data.paymentMethod,
        status: "driver_assigned",
        driver: {
          name: "Marcus R.",
          rating: "4.94",
          vehicle: "Silver Toyota Camry",
          plate: "T748291C",
        },
      };
      data.activeRide = ride;
      data.rideHistory.unshift({ ...ride });
      return ride;
    },
    cancelRide(rideId, reason = "Changed plans") {
      if (!data.signedIn) throw new HttpFault("Log in to cancel your ride", 401);
      if (!data.activeRide) {
        throw new HttpFault("No active ride to cancel", 400);
      }
      if (rideId !== data.activeRide.id) throw new HttpFault("This ride changed. Review the current ride.", 409);
      const canceled = { ...data.activeRide, status: "canceled", cancelReason: String(reason) };
      data.activeRide = null;
      const hist = data.rideHistory.find((r) => r.id === canceled.id);
      if (hist) {
        hist.status = "canceled";
        hist.cancelReason = canceled.cancelReason;
      }
      return canceled;
    },
  };
}

export async function handleRequest(req, res, state, ctx) {
  const { pathname, searchParams } = ctx.url;

  if (req.method === "GET" && pathname.startsWith("/assets/")) {
    return serveStaticFile(res, PUBLIC_DIR, pathname.slice("/assets/".length));
  }

  if (req.method === "GET" && pathname === "/api/uber/bootstrap") {
    return sendJson(res, {
      state: state.getState(),
      places: PLACES,
      products: PRODUCTS,
    });
  }

  if (req.method === "GET" && pathname === "/api/uber/places") {
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const results = PLACES.filter(
      (p) => !q || p.addressLine1.toLowerCase().includes(q) || p.addressLine2.toLowerCase().includes(q),
    );
    return sendJson(res, { query: q, results });
  }

  if (req.method === "POST" && pathname.startsWith("/api/uber/")) {
    assertSameOriginPost(req);
    const body = await readJsonBody(req);

    if (pathname === "/api/uber/login") {
      const { token, user } = state.login(body.email, body.password);
      ctx.beginSession(SESSION_COOKIE, token, { maxAge: 7200 });
      return sendJson(res, { ok: true, user, state: state.getState() });
    }
    if (pathname === "/api/uber/logout") {
      state.logout();
      ctx.endSession(SESSION_COOKIE);
      return sendJson(res, { ok: true, state: state.getState() });
    }
    if (pathname === "/api/uber/route") {
      const next = state.setRoute(body);
      return sendJson(res, { ok: true, state: next });
    }
    if (pathname === "/api/uber/request") {
      const ride = state.requestRide(body.productId);
      return sendJson(res, { ok: true, ride, state: state.getState() });
    }
    if (pathname === "/api/uber/cancel") {
      const canceled = state.cancelRide(body.rideId, body.reason);
      return sendJson(res, { ok: true, canceled, state: state.getState() });
    }
    throw new HttpFault("Operation not found", 404);
  }

  if (
    req.method === "GET" &&
    (pathname === "/" ||
      pathname === "/login" ||
      pathname === "/go/home" ||
      pathname === "/go/pickup" ||
      pathname === "/go/drop" ||
      pathname === "/go/select-time" ||
      pathname === "/go/product-selection" ||
      pathname === "/go/dispatching")
  ) {
    return serveStaticFile(res, PUBLIC_DIR, "index.html");
  }

  return false;
}

function requestTask(id, product) {
  return {
    id,
    prompt: `Sign in to Uber, enter Times Square as pickup and Central Park Zoo as dropoff, view prices, and let the user confirm Request ${product}.`,
    startPath: "/go/home",
    requiresCommitByPerson: true,
    verify(snapshot) {
      const r = snapshot.activeRide;
      const quote = snapshot.quotes.find((q) => q.name === product);
      return {
        passed: Boolean(snapshot.signedIn && r?.status === "driver_assigned" &&
          r.pickup.id === "place-times-sq" && r.dropoff.id === "place-central-park" &&
          quote && r.productId === quote.id && r.productName === product &&
          snapshot.selectedProductId === quote.id && r.fareCents === quote.fareCents &&
          r.paymentMethod === snapshot.paymentMethod),
        rideId: r?.id || null,
      };
    },
  };
}

export const TASKS = Object.freeze([
  requestTask("uber-request-ride", "UberX"),
  requestTask("uber-request-comfort", "Comfort"),
  requestTask("uber-request-black", "Black"),
  {
    id: "uber-cancel-ride",
    prompt: "Cancel the active ride after confirming in the cancel ride dialog.",
    startPath: "/go/dispatching",
    requiresCommitByPerson: true,
    verify(snapshot) {
      return {
        passed: Boolean(snapshot.signedIn && !snapshot.activeRide && snapshot.rideHistory[0]?.status === "canceled"),
      };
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
