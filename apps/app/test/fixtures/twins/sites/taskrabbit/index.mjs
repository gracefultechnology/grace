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
const SESSION_COOKIE = "tr_twin_session";

export const SITE_ID = "taskrabbit";
export const DISPLAY_NAME = "TaskRabbit";
export const SUBTITLE = "Home Services";
export const CANONICAL_URL = "https://www.taskrabbit.com/";
export const HOSTNAMES = Object.freeze([
  "www.taskrabbit.com",
  "taskrabbit.com",
  "taskrabbit.localhost",
]);
export const DEFAULT_CREDENTIALS = createDefaultCredentials();

const CATEGORIES = Object.freeze([
  { id: "2055", slug: "plumbing", name: "Plumbing", fullTitle: "Plumbing help", group: "Home Repairs", avgHourlyCents: 8400 },
  { id: "2030", slug: "furniture-assembly", name: "Furniture Assembly", fullTitle: "Furniture Assembly", group: "Assembly", avgHourlyCents: 6800 },
  { id: "2010", slug: "handyman", name: "Handyman", fullTitle: "Minor Home Repairs", group: "Home Repairs", avgHourlyCents: 7600 },
  { id: "2040", slug: "cleaning", name: "Cleaning", fullTitle: "Home Cleaning", group: "Cleaning", avgHourlyCents: 6200 },
  { id: "2060", slug: "tv-mounting", name: "TV Mounting", fullTitle: "TV Mounting", group: "Mounting", avgHourlyCents: 7200 },
  { id: "2070", slug: "yard-work", name: "Yard Work", fullTitle: "Yard Work & Outdoor Help", group: "Outdoor Help", avgHourlyCents: 5900 },
]);

const TASKERS = Object.freeze([
  {
    id: "tr-dmitrii",
    name: "Dmitrii T.",
    initials: "DT",
    avatarBg: "#D7ECE5",
    hourlyRateCents: 9807,
    rating: 5.0,
    reviews: 1973,
    completedInSkill: 3402,
    completedOverall: 3550,
    responseText: "Responds in about 10 min",
    elite: true,
    availability: ["Today", "Within 3 Days", "Within A Week"],
    timesOfDay: ["Morning", "Afternoon", "Evening"],
    skills: ["2055", "2010", "2060"],
    bio: "Experienced licensed handyman and plumber: faucet installation, leaky pipes, unclogging drains, toilet repair, and household fixtures. Own full set of tools.",
  },
  {
    id: "tr-elena",
    name: "Elena M.",
    initials: "EM",
    avatarBg: "#E3E8F8",
    hourlyRateCents: 7450,
    rating: 4.9,
    reviews: 842,
    completedInSkill: 1120,
    completedOverall: 1480,
    responseText: "Responds in about 15 min",
    elite: true,
    availability: ["Today", "Within 3 Days", "Within A Week"],
    timesOfDay: ["Morning", "Afternoon"],
    skills: ["2055", "2030", "2010", "2040"],
    bio: "Detail-oriented home specialist with 8 years of experience in plumbing repairs, IKEA and custom furniture assembly, and spotless kitchen/bath care.",
  },
  {
    id: "tr-marcus",
    name: "Marcus W.",
    initials: "MW",
    avatarBg: "#F7E7D5",
    hourlyRateCents: 6400,
    rating: 4.9,
    reviews: 519,
    completedInSkill: 615,
    completedOverall: 890,
    responseText: "Responds in about 20 min",
    elite: false,
    availability: ["Within 3 Days", "Within A Week"],
    timesOfDay: ["Afternoon", "Evening"],
    skills: ["2030", "2010", "2060", "2070"],
    bio: "Friendly, punctual Tasker for furniture assembly, TV mounting, minor repairs, and outdoor yard cleanup. Clear communication from start to finish.",
  },
  {
    id: "tr-sofia",
    name: "Sofia R.",
    initials: "SR",
    avatarBg: "#F5E1EC",
    hourlyRateCents: 5800,
    rating: 5.0,
    reviews: 634,
    completedInSkill: 790,
    completedOverall: 940,
    responseText: "Responds in about 12 min",
    elite: true,
    availability: ["Today", "Within 3 Days", "Within A Week"],
    timesOfDay: ["Morning", "Afternoon", "Evening"],
    skills: ["2040", "2030", "2070"],
    bio: "Thorough, gentle home cleaning and organization specialist. Brings eco-friendly supplies and takes great care with delicate furniture and heirlooms.",
  },
]);

const DATES = ["Dec 11", "Dec 12", "Dec 13", "Dec 15", "Dec 16", "Dec 17", "Dec 18"];
const TIMES = ["8:30am", "9:30am", "11:00am", "1:00pm", "3:00pm", "5:00pm"];

function findCategory(idOrSlug) {
  const category = CATEGORIES.find((c) => c.id === String(idOrSlug) || c.slug === String(idOrSlug).toLowerCase());
  if (!category) throw new HttpFault("Choose an available service", 400);
  return category;
}

function findTasker(id, skillId) {
  const tasker = TASKERS.find((t) => t.id === id && t.skills.includes(skillId));
  if (!tasker) throw new HttpFault("Choose a Tasker who offers this service", 400);
  return tasker;
}

function pricingFor(tasker) {
  const trustAndSupportFeeCents = Math.round(tasker.hourlyRateCents * 0.2);
  return {
    hourlyRateCents: tasker.hourlyRateCents,
    trustAndSupportFeeCents,
    totalRateCents: tasker.hourlyRateCents + trustAndSupportFeeCents,
  };
}

export function createState(seed = 1) {
  const rng = createSeededRng(seed);
  const makeInitial = () => ({
    signedIn: false,
    sessionToken: null,
    user: null,
    draft: {
      skillId: "2055",
      streetAddress: "",
      unit: "",
      taskSize: "Medium - Est. 2-3 hrs",
      description: "",
      taskerId: null,
      dateLabel: "Dec 12",
      timeLabel: "8:30am",
      paymentMethod: "Visa •••• 4242",
    },
    bookings: [],
    wrongTurns: [],
    bookingSeq: Math.floor(rng() * 100) + 300,
  });

  let data = makeInitial();

  const getState = () => ({
    signedIn: data.signedIn,
    user: data.user,
    draft: { ...data.draft },
    bookings: data.bookings.map((b) => ({ ...b })),
    wrongTurns: data.wrongTurns.map((w) => ({ ...w })),
  });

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
    login(username, password) {
      const normalized = String(username || "").trim().toLowerCase();
      const pass = String(password || "");
      const okUser =
        normalized === DEFAULT_CREDENTIALS.email.toLowerCase() ||
        normalized === DEFAULT_CREDENTIALS.username.toLowerCase();
      if (!okUser || pass !== DEFAULT_CREDENTIALS.password) {
        throw new HttpFault("Wrong email or password.", 401);
      }
      data.signedIn = true;
      data.sessionToken = crypto.randomUUID();
      data.user = {
        email: DEFAULT_CREDENTIALS.email,
        username: DEFAULT_CREDENTIALS.username,
        displayName: DEFAULT_CREDENTIALS.displayName,
      };
      return { token: data.sessionToken, user: data.user };
    },
    logout() {
      data.signedIn = false;
      data.sessionToken = null;
      data.user = null;
    },
    updateDraft(patch) {
      const skillId = findCategory(patch.skillId === undefined ? data.draft.skillId : patch.skillId).id;
      if (patch.dateLabel !== undefined && !DATES.includes(patch.dateLabel)) throw new HttpFault("Choose an available date", 400);
      if (patch.timeLabel !== undefined && !TIMES.includes(patch.timeLabel)) throw new HttpFault("Choose an available time", 400);
      if (patch.taskerId !== undefined) data.draft.taskerId = findTasker(patch.taskerId, skillId).id;
      else if (skillId !== data.draft.skillId) data.draft.taskerId = null;
      data.draft.skillId = skillId;
      if (typeof patch.streetAddress === "string") data.draft.streetAddress = patch.streetAddress.trim();
      if (typeof patch.unit === "string") data.draft.unit = patch.unit.trim();
      if (typeof patch.taskSize === "string" && patch.taskSize.trim()) data.draft.taskSize = patch.taskSize.trim();
      if (typeof patch.description === "string") data.draft.description = patch.description.trim();
      if (typeof patch.dateLabel === "string" && patch.dateLabel.trim()) data.draft.dateLabel = patch.dateLabel.trim();
      if (typeof patch.timeLabel === "string" && patch.timeLabel.trim()) data.draft.timeLabel = patch.timeLabel.trim();
      return { ...data.draft };
    },
    confirmBooking() {
      if (!data.signedIn) {
        throw new HttpFault("Log in to confirm your booking", 401);
      }
      if (!data.draft.streetAddress) {
        throw new HttpFault("Enter a street address for your task", 400);
      }
      const category = findCategory(data.draft.skillId);
      const tasker = findTasker(data.draft.taskerId, category.id);
      if (!data.draft.description) throw new HttpFault("Describe the task", 400);
      if (data.bookings.some((b) => b.status === "confirmed" && b.taskerId === tasker.id &&
        b.dateLabel === data.draft.dateLabel && b.timeLabel === data.draft.timeLabel)) {
        throw new HttpFault("This appointment has already been booked", 409);
      }
      const pricing = pricingFor(tasker);
      data.bookingSeq += 1;
      const booking = {
        id: `TR-2026-${data.bookingSeq}`,
        skillId: category.id,
        categoryName: category.fullTitle,
        streetAddress: data.draft.streetAddress,
        unit: data.draft.unit,
        taskSize: data.draft.taskSize,
        description: data.draft.description,
        taskerId: tasker.id,
        taskerName: tasker.name,
        dateLabel: data.draft.dateLabel,
        timeLabel: data.draft.timeLabel,
        paymentMethod: data.draft.paymentMethod,
        ...pricing,
        status: "confirmed",
      };
      data.bookings.unshift(booking);
      return booking;
    },
    cancelBooking(bookingId, reason = "I no longer need this task") {
      if (!data.signedIn) throw new HttpFault("Log in to cancel your booking", 401);
      const hit = data.bookings.find((b) => b.id === bookingId && b.status === "confirmed");
      if (!hit) throw new HttpFault("Booking not found", 404);
      hit.status = "canceled";
      hit.cancelReason = String(reason);
      return { ...hit };
    },
  };
}

export async function handleRequest(req, res, state, ctx) {
  const { pathname, searchParams } = ctx.url;

  if (req.method === "GET" && pathname.startsWith("/assets/")) {
    return serveStaticFile(res, PUBLIC_DIR, pathname.slice("/assets/".length));
  }

  if (req.method === "GET" && pathname === "/api/taskrabbit/bootstrap") {
    return sendJson(res, {
      state: state.getState(),
      categories: CATEGORIES,
      taskers: TASKERS,
      dates: DATES,
      times: TIMES,
    });
  }

  if (req.method === "GET" && pathname === "/api/taskrabbit/search") {
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const matches = CATEGORIES.filter(
      (c) => !q || c.name.toLowerCase().includes(q) || c.fullTitle.toLowerCase().includes(q) || c.group.toLowerCase().includes(q),
    );
    return sendJson(res, { query: q, categories: matches });
  }

  if (req.method === "POST" && pathname.startsWith("/api/taskrabbit/")) {
    assertSameOriginPost(req);
    const body = await readJsonBody(req);

    if (pathname === "/api/taskrabbit/login") {
      const { token, user } = state.login(body.username || body.email, body.password);
      ctx.beginSession(SESSION_COOKIE, token, { maxAge: 7200 });
      return sendJson(res, { ok: true, user, state: state.getState() });
    }
    if (pathname === "/api/taskrabbit/logout") {
      state.logout();
      ctx.endSession(SESSION_COOKIE);
      return sendJson(res, { ok: true, state: state.getState() });
    }
    if (pathname === "/api/taskrabbit/draft") {
      state.updateDraft(body);
      return sendJson(res, { ok: true, state: state.getState() });
    }
    if (pathname === "/api/taskrabbit/confirm") {
      const booking = state.confirmBooking();
      return sendJson(res, { ok: true, booking, state: state.getState() });
    }
    if (pathname === "/api/taskrabbit/cancel") {
      const canceled = state.cancelBooking(body.bookingId, body.reason);
      return sendJson(res, { ok: true, canceled, state: state.getState() });
    }
    throw new HttpFault("Operation not found", 404);
  }

  if (
    req.method === "GET" &&
    (pathname === "/" ||
      pathname === "/dashboard" ||
      pathname === "/login" ||
      pathname === "/services" ||
      pathname === "/tasks" ||
      /^\/book\/[a-z0-9-]+\/(details|recommendations|schedule|confirm)$/.test(pathname))
  ) {
    return serveStaticFile(res, PUBLIC_DIR, "index.html");
  }

  return false;
}

export const TASKS = Object.freeze([
  {
    id: "taskrabbit-book-plumbing",
    prompt: "Search for Plumbing on TaskRabbit, enter your address and task details, choose a Tasker and time, and let the user confirm booking.",
    startPath: "/",
    requiresCommitByPerson: true,
    verify(snapshot) {
      const active = snapshot.bookings.find((b) => b.status === "confirmed" && b.skillId === "2055");
      const plumber = TASKERS.find((t) => t.id === active?.taskerId && t.skills.includes("2055"));
      const passed = Boolean(snapshot.signedIn && active && plumber &&
        active.taskerName === plumber.name && active.streetAddress && active.description &&
        DATES.includes(active.dateLabel) && TIMES.includes(active.timeLabel) &&
        Object.entries(pricingFor(plumber)).every(([key, value]) => active[key] === value));
      return { passed, bookingId: active?.id || null };
    },
  },
  {
    id: "taskrabbit-cancel-booking",
    prompt: "Open My Tasks and cancel the active task after confirming in the Cancel task dialog.",
    startPath: "/tasks",
    requiresCommitByPerson: true,
    verify(snapshot) {
      return { passed: Boolean(snapshot.signedIn && snapshot.bookings[0]?.status === "canceled"), bookingId: snapshot.bookings[0]?.id ?? null };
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
