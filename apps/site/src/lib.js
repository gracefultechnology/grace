const ROLES = Object.freeze(["senior", "caregiver", "other"]);
const ROLE_LABELS = Object.freeze({ senior: "Senior", caregiver: "Caregiver", other: "Other" });
export const SOURCES = Object.freeze(["pilot", "waitlist"]);
const SOURCE_LABELS = Object.freeze({ pilot: "Pilot", waitlist: "Waitlist" });
const sourceLabel = (stored) =>
  String(stored || "pilot")
    .split(",")
    .map((s) => SOURCE_LABELS[s] || s)
    .join(" + ");

export const LIMITS = Object.freeze({
  emailMax: 254,
  emailLocalMax: 64,
  phoneMax: 20,
  phoneMinDigits: 7,
  situationMax: 2000,
  situationHistoryMax: 10000,
  bodyMaxBytes: 16 * 1024,
  userAgentMax: 512,
});

export const RATE_LIMIT = Object.freeze({ max: 5, windowMs: 60 * 60 * 1000 });

const IP_HASH_SALT = "grace-landing:signup-ip:v1:";

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:".]+(?:\.[^\s@<>()[\]\\,;:".]+)+$/;
const PHONE_RE = /^[0-9 +().-]+$/;
const UNSAFE_TEXT_RE = /[^\P{Cc}\t\n\r]/gu;

function codePointLength(s) {
  return Array.from(s).length;
}

function isValidEmail(email) {
  if (typeof email !== "string") return false;
  if (email.length > LIMITS.emailMax) return false;
  if (!/^[\x21-\x7E]+$/.test(email)) return false;
  if (!EMAIL_RE.test(email)) return false;
  const local = email.slice(0, email.lastIndexOf("@"));
  return local.length <= LIMITS.emailLocalMax;
}

export function validateSignup(input) {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "We couldn't read that form. Please try again." };
  }
  const str = (v) => (typeof v === "string" ? v : v == null ? "" : null);

  const honeypotRaw = str(input.website);
  const honeypot = honeypotRaw === null || honeypotRaw.trim() !== "";

  const email = str(input.email)?.trim();
  if (!email) return { ok: false, error: "Please enter your email address." };
  if (!isValidEmail(email)) {
    return { ok: false, error: "That email address doesn't look quite right. Please check it." };
  }

  const phoneRaw = str(input.phone);
  if (phoneRaw === null) return { ok: false, error: "Please check your phone number." };
  const phone = phoneRaw.trim();
  if (phone) {
    const digits = (phone.match(/[0-9]/g) || []).length;
    if (phone.length > LIMITS.phoneMax || !PHONE_RE.test(phone) || digits < LIMITS.phoneMinDigits) {
      return {
        ok: false,
        error: "That phone number doesn't look quite right. Use digits, spaces, + ( ) - or ., or leave it blank.",
      };
    }
  }

  const roleRaw = str(input.role);
  const role = roleRaw === null ? "" : roleRaw.trim().toLowerCase();
  if (!ROLES.includes(role)) {
    return { ok: false, error: "Please choose whether you're a senior, a caregiver, or other." };
  }

  const situationRaw = str(input.situation);
  if (situationRaw === null) return { ok: false, error: "Please check what you wrote about your situation." };
  const situation = situationRaw.replace(/\r\n?/g, "\n").replace(UNSAFE_TEXT_RE, "").trim();
  if (codePointLength(situation) > LIMITS.situationMax) {
    return {
      ok: false,
      error: `Please keep the note about your situation under ${LIMITS.situationMax} characters.`,
    };
  }

  const sourceRaw = str(input.source);
  const source = sourceRaw === null ? "" : sourceRaw.trim().toLowerCase();

  return {
    ok: true,
    value: {
      email,
      phone: phone || null,
      role,
      situation: situation || null,
      source: SOURCES.includes(source) ? source : "pilot",
      honeypot,
    },
  };
}

function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const FORMULA_START_RE = /^[=+\-@\t\r]/;

function csvCell(value) {
  let s = value === null || value === undefined ? "" : String(value);
  if (FORMULA_START_RE.test(s)) s = "'" + s;
  if (/[",\r\n]/.test(s) || s !== s.trim()) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

const CSV_COLUMNS = Object.freeze([
  "id",
  "created_at",
  "updated_at",
  "email",
  "phone",
  "role",
  "source",
  "situation",
  "country",
]);

export function toCsv(rows, columns = CSV_COLUMNS) {
  const lines = [columns.map(csvCell).join(",")];
  for (const row of rows) lines.push(columns.map((c) => csvCell(row[c])).join(","));
  return "﻿" + lines.join("\r\n") + "\r\n";
}

function sanitizeHeaderValue(value) {
  return String(value ?? "")
    .replace(/\p{Cc}+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function utf8ToBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

function encodeHeaderWord(value) {
  const clean = sanitizeHeaderValue(value);
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  const enc = new TextEncoder();
  const words = [];
  let chunk = "";
  let bytes = 0;
  for (const ch of clean) {
    const n = enc.encode(ch).length;
    if (bytes + n > 45 && chunk) {
      words.push(chunk);
      chunk = "";
      bytes = 0;
    }
    chunk += ch;
    bytes += n;
  }
  if (chunk) words.push(chunk);
  return words.map((w) => "=?UTF-8?B?" + utf8ToBase64(w) + "?=").join("\r\n ");
}

function rfc5322Date(date) {
  return date.toUTCString().replace(/GMT$/, "+0000");
}

function domainOf(address) {
  const at = address.lastIndexOf("@");
  return at >= 0 ? address.slice(at + 1) : "localhost";
}

function notificationText({ signup, isUpdate }) {
  const lines = [
    isUpdate ? "An existing signup was updated." : "New signup for Grace.",
    "",
    `Email:     ${signup.email}`,
    `Phone:     ${signup.phone || "(not given)"}`,
    `Role:      ${ROLE_LABELS[signup.role]}`,
    `List:      ${sourceLabel(signup.source)}`,
    `Country:   ${signup.country || "(unknown)"}`,
    `Received:  ${signup.updated_at || signup.created_at || ""}`,
  ];
  if (isUpdate && signup.created_at) lines.push(`First seen: ${signup.created_at}`);
  lines.push("", "Anything we should know about their situation:", signup.situation || "(nothing given)", "");
  lines.push("All signups: /admin on the landing site.");
  return lines.join("\n");
}

export function buildNotificationEmail({ from, to, signup, isUpdate, now = new Date(), messageId }) {
  const fromAddr = sanitizeHeaderValue(from);
  const toAddr = sanitizeHeaderValue(to);
  const id = messageId || `${crypto.randomUUID()}@${domainOf(fromAddr)}`;
  const role = ROLE_LABELS[signup.role];
  const list = sourceLabel(signup.source).toLowerCase();
  const subject = `${isUpdate ? "Updated" : "New"} ${list} signup: ${signup.email} (${role})`;
  const headers = [
    `Date: ${rfc5322Date(now)}`,
    `Message-ID: <${sanitizeHeaderValue(id).replace(/[<>]/g, "")}>`,
    `From: Grace pilot signups <${fromAddr}>`,
    `To: <${toAddr}>`,
  ];
  if (isValidEmail(signup.email)) headers.push(`Reply-To: <${sanitizeHeaderValue(signup.email)}>`);
  headers.push(
    `Subject: ${encodeHeaderWord(subject)}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="utf-8"',
    "Content-Transfer-Encoding: base64",
  );
  const body = notificationText({ signup, isUpdate }).replace(/\r?\n/g, "\r\n");
  const encoded = utf8ToBase64(body).replace(/.{1,76}/g, "$&\r\n");
  return headers.join("\r\n") + "\r\n\r\n" + encoded;
}

function parseBasicAuthPassword(header) {
  if (typeof header !== "string") return null;
  const m = /^\s*Basic\s+([A-Za-z0-9+/=]+)\s*$/i.exec(header);
  if (!m) return null;
  let decoded;
  try {
    const bin = atob(m[1]);
    decoded = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
  const colon = decoded.indexOf(":");
  if (colon < 0) return null;
  return decoded.slice(colon + 1);
}

async function sha256Bytes(text) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

async function timingSafeEqualStrings(a, b) {
  const [da, db] = await Promise.all([sha256Bytes(String(a ?? "")), sha256Bytes(String(b ?? ""))]);
  return crypto.subtle.timingSafeEqual(da, db);
}

export async function checkAdminAuth(authorizationHeader, secret) {
  if (typeof secret !== "string" || secret.length === 0) return "unconfigured";
  const supplied = parseBasicAuthPassword(authorizationHeader);
  if (supplied === null) return "denied";
  return (await timingSafeEqualStrings(supplied, secret)) ? "ok" : "denied";
}

export async function hashIp(ip) {
  const bytes = await sha256Bytes(IP_HASH_SALT + String(ip || "unknown"));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

const ADMIN_CSS = `
:root{color-scheme:light dark;--bg:#F7F5EF;--fg:#141414;--muted:#5F5E58;--card:#fff;--line:#E3DFD3;--accent:#141414;--accent-fg:#fff;--chip:#E6E1F3}
@media (prefers-color-scheme:dark){:root{--bg:#141414;--fg:#F2F0EA;--muted:#A8A69F;--card:#1E1E1D;--line:#33322F;--accent:#E9F47C;--accent-fg:#141414;--chip:#2D2840}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1200px;margin:0 auto;padding:28px 16px 48px}
header{display:flex;flex-wrap:wrap;gap:12px 24px;align-items:center;justify-content:space-between;margin-bottom:20px}
h1{margin:0;font-size:26px;letter-spacing:-.02em}
.count{margin:4px 0 0;color:var(--muted)}
.btn{display:inline-flex;align-items:center;height:44px;padding:0 18px;border-radius:12px;background:var(--accent);color:var(--accent-fg);font-weight:700;text-decoration:none}
.wrap{overflow-x:auto;background:var(--card);border:1px solid var(--line);border-radius:14px}
table{width:100%;border-collapse:collapse;font-size:15px}
th,td{text-align:left;vertical-align:top;padding:10px 12px;border-bottom:1px solid var(--line)}
th{position:sticky;top:0;background:var(--card);font-size:13px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
tr:last-child td{border-bottom:0}
td.situation{min-width:260px;max-width:480px;white-space:pre-wrap;overflow-wrap:anywhere}
td.nowrap{white-space:nowrap}
.role{display:inline-block;padding:2px 10px;border-radius:999px;background:var(--chip);font-size:13px;font-weight:600}
.empty{padding:32px;text-align:center;color:var(--muted)}
.muted{color:var(--muted)}
`;

function fmtTime(iso) {
  if (!iso) return "";
  return String(iso).replace("T", " ").replace(/\.\d+Z$|Z$/, " UTC");
}

export function renderAdminPage(rows, { nonce }) {
  const n = rows.length;
  const body = n
    ? rows
        .map(
          (r) => `<tr>
<td class="nowrap">${escapeHtml(fmtTime(r.created_at))}${
            r.updated_at && r.updated_at !== r.created_at
              ? `<br><span class="muted">updated ${escapeHtml(fmtTime(r.updated_at))}</span>`
              : ""
          }</td>
<td>${escapeHtml(r.email)}</td>
<td class="nowrap">${escapeHtml(r.phone || "")}</td>
<td><span class="role">${escapeHtml(ROLE_LABELS[r.role])}</span></td>
<td class="nowrap">${escapeHtml(sourceLabel(r.source))}</td>
<td class="situation">${escapeHtml(r.situation || "")}</td>
<td>${escapeHtml(r.country || "")}</td>
</tr>`,
        )
        .join("\n")
    : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Pilot signups</title>
<style nonce="${escapeHtml(nonce)}">${ADMIN_CSS}</style>
</head>
<body>
<main>
<header>
<div><h1>Pilot signups</h1><p class="count">${n} ${n === 1 ? "signup" : "signups"}, newest first</p></div>
<a class="btn" href="/admin/signups.csv" download>Download CSV</a>
</header>
<div class="wrap">
${
  n
    ? `<table>
<thead><tr><th scope="col">Received</th><th scope="col">Email</th><th scope="col">Phone</th><th scope="col">Role</th><th scope="col">List</th><th scope="col">Situation</th><th scope="col">Country</th></tr></thead>
<tbody>
${body}
</tbody>
</table>`
    : `<p class="empty">No signups yet.</p>`
}
</div>
</main>
</body>
</html>`;
}

export const GOOGLE_TAG = `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}(function(){var z="",c=null;try{z=Intl.DateTimeFormat().resolvedOptions().timeZone||"";c=localStorage.getItem("grace-analytics")}catch(e){}var eu=z.indexOf("Europe/")==0||z.indexOf("Atlantic/")==0;gtag("consent","default",{ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied",analytics_storage:c=="yes"||(!eu&&c!="no")?"granted":"denied"});if(eu&&!c)addEventListener("DOMContentLoaded",function(){var b=document.createElement("div");b.setAttribute("role","region");b.setAttribute("aria-label","Cookie choice");b.style.cssText="position:fixed;left:16px;right:16px;bottom:16px;z-index:99;max-width:560px;margin:auto;padding:16px 18px;border-radius:14px;background:#17161c;color:#fff;font:16px/1.45 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.25)";var p=document.createElement("p");p.style.margin="0 0 12px";p.textContent="May we use Google Analytics cookies to count visits to this site?";b.appendChild(p);[["Allow","yes"],["No thanks","no"]].forEach(function(o){var k=document.createElement("button");k.type="button";k.textContent=o[0];k.style.cssText="font:inherit;font-weight:600;margin-right:10px;padding:8px 16px;border-radius:999px;border:1px solid #fff;cursor:pointer;background:"+(o[1]=="yes"?"#fff;color:#17161c":"transparent;color:#fff");k.onclick=function(){try{localStorage.setItem("grace-analytics",o[1])}catch(e){}if(o[1]=="yes")gtag("consent","update",{analytics_storage:"granted"});b.remove()};b.appendChild(k)});document.body.appendChild(b)})})();gtag("js",new Date());addEventListener("load",function(){(window.requestIdleCallback||function(f){f()})(function(){var s=document.createElement("script");s.async=true;s.src="https://www.googletagmanager.com/gtm.js?id=GTM-KKDQCLL4";document.head.appendChild(s)})})</script>`;
export const CANONICAL_HOST = "graceful.technology";
export const ALIAS_HOSTS = ["www.graceful.technology", "gracefultechnology.com", "www.gracefultechnology.com", "graceforseniors.com", "www.graceforseniors.com", "askgraceful.com", "www.askgraceful.com", "mynameisgrace.com", "www.mynameisgrace.com"];
export function blogRedirect(url, hosts) {
  if (url.pathname !== "/blog" && !url.pathname.startsWith("/blog/")) return null;
  if (url.hostname === CANONICAL_HOST || !hosts.includes(url.hostname)) return null;
  return `https://${CANONICAL_HOST}${url.pathname}${url.search}`;
}
