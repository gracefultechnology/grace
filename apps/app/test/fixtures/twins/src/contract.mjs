export const TWIN_SITE_IDS = Object.freeze([
  "youtube",
  "spotify",
  "instacart",
  "uber",
  "taskrabbit",
  "facebook",
  "instagram",
  "wikipedia",
]);

export const DEFAULT_PERSONA = Object.freeze({
  email: "margaret.h@gmail.com",
  username: "mholloway",
  password: "GraceTwin-2026!",
  displayName: "Margaret Holloway",
});

export function createDefaultCredentials(overrides = {}) {
  return Object.freeze({
    ...DEFAULT_PERSONA,
    ...overrides,
  });
}

export function createSeededRng(seed = 1) {
  let state = (Number(seed) >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function validateSiteModule(site) {
  if (!site || typeof site !== "object") {
    throw new TypeError("Twin site module must be an object");
  }
  if (typeof site.SITE_ID !== "string" || !/^[a-z0-9-]+$/.test(site.SITE_ID)) {
    throw new TypeError("Twin site module requires lowercase SITE_ID");
  }
  for (const field of ["DISPLAY_NAME", "SUBTITLE", "CANONICAL_URL"]) {
    if (typeof site[field] !== "string" || site[field].trim().length === 0) {
      throw new TypeError(`Twin site "${site.SITE_ID}" requires non-empty string ${field}`);
    }
  }
  if (!Array.isArray(site.HOSTNAMES) || site.HOSTNAMES.length === 0 || !site.HOSTNAMES.every((h) => typeof h === "string" && h.length > 0)) {
    throw new TypeError(`Twin site "${site.SITE_ID}" requires non-empty HOSTNAMES array`);
  }
  const creds = site.DEFAULT_CREDENTIALS;
  if (!creds || typeof creds !== "object" || typeof creds.password !== "string" || (!creds.email && !creds.username)) {
    throw new TypeError(`Twin site "${site.SITE_ID}" requires DEFAULT_CREDENTIALS with email/username and password`);
  }
  if (typeof site.createState !== "function") {
    throw new TypeError(`Twin site "${site.SITE_ID}" requires createState(seed?) function`);
  }
  if (typeof site.handleRequest !== "function") {
    throw new TypeError(`Twin site "${site.SITE_ID}" requires handleRequest(req, res, state, ctx) function`);
  }
  if (!Array.isArray(site.TASKS)) {
    throw new TypeError(`Twin site "${site.SITE_ID}" requires TASKS array`);
  }
  for (const task of site.TASKS) {
    if (!task || typeof task !== "object") {
      throw new TypeError(`Twin site "${site.SITE_ID}" contains invalid task entry`);
    }
    if (typeof task.id !== "string" || task.id.length === 0) {
      throw new TypeError(`Twin site "${site.SITE_ID}" task requires non-empty id`);
    }
    if (typeof task.prompt !== "string" || task.prompt.length === 0) {
      throw new TypeError(`Twin site "${site.SITE_ID}" task "${task.id}" requires non-empty prompt`);
    }
    if (typeof task.startPath !== "string" || !task.startPath.startsWith("/")) {
      throw new TypeError(`Twin site "${site.SITE_ID}" task "${task.id}" requires startPath starting with "/"`);
    }
    if (typeof task.requiresCommitByPerson !== "boolean") {
      throw new TypeError(`Twin site "${site.SITE_ID}" task "${task.id}" requires boolean requiresCommitByPerson`);
    }
    if (typeof task.verify !== "function") {
      throw new TypeError(`Twin site "${site.SITE_ID}" task "${task.id}" requires verify(state) function`);
    }
  }
  return site;
}

export function validateStateHandle(state, siteId = "unknown") {
  if (!state || typeof state !== "object") {
    throw new TypeError(`Twin site "${siteId}" createState() must return an object`);
  }
  if (typeof state.reset !== "function") {
    throw new TypeError(`Twin site "${siteId}" state requires reset() method`);
  }
  if (typeof state.getState !== "function") {
    throw new TypeError(`Twin site "${siteId}" state requires getState() method`);
  }
  return state;
}

export function assertJsonSerializable(value) {
  return JSON.parse(JSON.stringify(value));
}
