import { EmailMessage } from "cloudflare:email";
import {
  ALIAS_HOSTS,
  LIMITS,
  RATE_LIMIT,
  canonicalRedirect,
  buildNotificationEmail,
  checkAdminAuth,
  hashIp,
  renderAdminPage,
  toCsv,
  validateSignup,
} from "./lib.js";
import { GOOGLE_RETURN_PATH, assetLinks, returnPage, returnScript } from "./google-return.js";
import { signupPage } from "./signup-page.js";

const NO_STORE = "no-store";
const GOOGLE_VERIFICATION = "/google39f109479446be9f.html";
const TOO_LARGE = "That's more than we can take in one go. Please shorten your note.";
const UPDATE_HEADER_LENGTH = 22;
const UPDATE_HEADER_GLOB = "char(10, 10) || '[[]Update ????-??-??] '";

function json(status, payload, extra = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": NO_STORE,
      "X-Content-Type-Options": "nosniff",
      ...extra,
    },
  });
}

const fail = (status, error, extra) => json(status, { ok: false, error }, extra);

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/api/signup") return handleSignup(request, env, ctx);
    if (path.startsWith("/api/")) return fail(404, "Not found.");
    if (path === "/admin" || path.startsWith("/admin/")) return handleAdmin(request, env, url, ctx);
    if (path === "/.well-known/assetlinks.json") return assetLinks();
    if (path === GOOGLE_RETURN_PATH) return returnPage(request);
    if (path === `${GOOGLE_RETURN_PATH}.js`) return returnScript();

    if (path === GOOGLE_VERIFICATION) return new Response(`google-site-verification: ${GOOGLE_VERIFICATION.slice(1)}`, { headers: { "Content-Type": "text/html; charset=utf-8" } });
    // The paths above answer on every domain: a redirect would turn a form post into a GET,
    // and Android refuses an assetlinks.json that redirects.
    const canonical = canonicalRedirect(url, ALIAS_HOSTS);
    if (canonical) return Response.redirect(canonical, 301);
    const signup = signupPage(url);
    if (signup) return signup;

    return env.ASSETS.fetch(request);
  },
};

async function readJsonBody(request) {
  const type = (request.headers.get("Content-Type") || "").toLowerCase();
  if (!type.startsWith("application/json")) return { error: [415, "Please send the form as JSON."] };
  const declared = Number(request.headers.get("Content-Length") || 0);
  if (declared > LIMITS.bodyMaxBytes) return { error: [413, TOO_LARGE] };
  const text = await request.text();
  if (new TextEncoder().encode(text).length > LIMITS.bodyMaxBytes) {
    return { error: [413, TOO_LARGE] };
  }
  try {
    return { body: JSON.parse(text) };
  } catch {
    return { error: [400, "We couldn't read that form. Please try again."] };
  }
}

async function handleSignup(request, env, ctx) {
  if (request.method !== "POST") {
    return fail(405, "Please use the form on the page to sign up.", { Allow: "POST" });
  }

  const parsed = await readJsonBody(request);
  if (parsed.error) return fail(parsed.error[0], parsed.error[1]);

  const result = validateSignup(parsed.body);
  if (!result.ok) return fail(400, result.error);
  const signup = result.value;

  if (signup.honeypot) return json(200, { ok: true });

  const now = new Date();
  const nowIso = now.toISOString();
  const ipHash = await hashIp(request.headers.get("CF-Connecting-IP"));
  const country = typeof request.cf?.country === "string" ? request.cf.country.slice(0, 8) : null;
  const userAgent = (request.headers.get("User-Agent") || "").slice(0, LIMITS.userAgentMax) || null;

  let stored;
  try {
    const since = new Date(now.getTime() - RATE_LIMIT.windowMs).toISOString();
    const attempt = await env.DB.prepare(
      `INSERT INTO signup_attempts (ip_hash, created_at)
       SELECT ?1, ?2
       WHERE (SELECT COUNT(*) FROM signup_attempts WHERE ip_hash = ?1 AND created_at > ?3) < ?4
       RETURNING id`,
    )
      .bind(ipHash, nowIso, since, RATE_LIMIT.max)
      .first();
    if (!attempt) {
      return fail(429, "We've had a few signups from this connection already. Please try again in an hour.", {
        "Retry-After": "3600",
      });
    }

    const cleanupBefore = new Date(now.getTime() - 24 * RATE_LIMIT.windowMs).toISOString();
    const [, upsert] = await env.DB.batch([
      env.DB.prepare("DELETE FROM signup_attempts WHERE created_at < ?1").bind(cleanupBefore),
      env.DB.prepare(
        `INSERT INTO signups (email, phone, role, situation, ip_hash, country, user_agent, created_at, updated_at, source)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8, ?10)
         ON CONFLICT(email) DO UPDATE SET
           phone = COALESCE(excluded.phone, signups.phone),
           role = excluded.role,
           source = CASE
             WHEN instr(',' || signups.source || ',', ',' || excluded.source || ',') > 0 THEN signups.source
             ELSE signups.source || ',' || excluded.source
           END,
           situation = CASE
             WHEN excluded.situation IS NULL THEN signups.situation
             WHEN signups.situation IS NULL OR signups.situation = '' THEN excluded.situation
             WHEN signups.situation = excluded.situation THEN signups.situation
             WHEN substr(signups.situation, -length(excluded.situation)) = excluded.situation
               AND substr(signups.situation, -(length(excluded.situation) + ${UPDATE_HEADER_LENGTH}), ${UPDATE_HEADER_LENGTH}) GLOB ${UPDATE_HEADER_GLOB}
               THEN signups.situation
             ELSE (
               SELECT CASE
                 WHEN hit > 0 AND substr(merged, start + hit - 1, ${UPDATE_HEADER_LENGTH}) GLOB ${UPDATE_HEADER_GLOB}
                   THEN substr(merged, start + hit - 1 + ${UPDATE_HEADER_LENGTH})
                 ELSE substr(merged, dropped + 1)
               END
               FROM (SELECT merged, dropped, start, instr(substr(merged, start, dropped - start + 10), char(10, 10) || '[Update ') AS hit
                 FROM (SELECT merged, dropped, max(dropped - ${UPDATE_HEADER_LENGTH - 2}, 1) AS start
                   FROM (SELECT merged, max(length(merged) - ?9, 0) AS dropped
                     FROM (SELECT signups.situation || char(10, 10) || '[Update ' || substr(excluded.updated_at, 1, 10) || '] ' || excluded.situation AS merged))))
             )
           END,
           ip_hash = excluded.ip_hash,
           country = excluded.country,
           user_agent = excluded.user_agent,
           updated_at = excluded.updated_at
         RETURNING id, email, phone, role, source, situation, country, created_at, updated_at`,
      ).bind(
        signup.email,
        signup.phone,
        signup.role,
        signup.situation,
        ipHash,
        country,
        userAgent,
        nowIso,
        LIMITS.situationHistoryMax,
        signup.source,
      ),
    ]);
    stored = upsert.results[0];
  } catch (err) {
    report(ctx, "signup: database error", err);
    return fail(500, "Something went wrong on our side. Please try again in a moment.");
  }

  ctx.waitUntil(notify(env, stored, stored.created_at !== stored.updated_at, now));
  return json(200, { ok: true });
}

async function notify(env, signup, isUpdate, now) {
  if (!env.NOTIFY || !env.NOTIFY_FROM || !env.NOTIFY_TO) throw new Error("signup: email notification not configured");
  const raw = buildNotificationEmail({ from: env.NOTIFY_FROM, to: env.NOTIFY_TO, signup, isUpdate, now });
  await env.NOTIFY.send(new EmailMessage(env.NOTIFY_FROM, env.NOTIFY_TO, raw));
}

function report(ctx, what, cause) {
  ctx.waitUntil(Promise.reject(new Error(what, { cause })));
}

function adminHeaders(extra = {}) {
  return {
    "Cache-Control": NO_STORE,
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy":
      "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    ...extra,
  };
}

function adminText(status, text, extra) {
  return new Response(text, { status, headers: adminHeaders({ "Content-Type": "text/plain; charset=utf-8", ...extra }) });
}

async function handleAdmin(request, env, url, ctx) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return adminText(405, "Method not allowed.", { Allow: "GET, HEAD" });
  }

  const auth = await checkAdminAuth(request.headers.get("Authorization"), env.ADMIN_PASSWORD);
  if (auth === "unconfigured") return adminText(503, "Admin is not configured.");
  if (auth !== "ok") {
    return adminText(401, "Authentication required.", {
      "WWW-Authenticate": 'Basic realm="Grace pilot admin", charset="UTF-8"',
    });
  }

  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (path !== "/admin" && path !== "/admin/signups.csv") return adminText(404, "Not found.");

  let rows;
  try {
    rows = (
      await env.DB.prepare(
        "SELECT id, email, phone, role, source, situation, country, created_at, updated_at FROM signups ORDER BY created_at DESC, id DESC",
      ).all()
    ).results;
  } catch (err) {
    report(ctx, "admin: database error", err);
    return adminText(500, "Could not load signups.");
  }

  if (path === "/admin/signups.csv") {
    const day = new Date().toISOString().slice(0, 10);
    return new Response(toCsv(rows), {
      headers: adminHeaders({
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="grace-pilot-signups-${day}.csv"`,
      }),
    });
  }

  const nonce = crypto.randomUUID().replace(/-/g, "");
  return new Response(renderAdminPage(rows, { nonce }), {
    headers: adminHeaders({
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": `default-src 'none'; style-src 'nonce-${nonce}'; img-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    }),
  });
}
