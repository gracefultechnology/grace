import { CANONICAL_HOST, GOOGLE_TAG, SOURCES } from "./lib.js";

const PAGES = Object.freeze({
  pilot: {
    title: "Join the Grace pilot",
    heading: "Be one of the first households.",
    lede: "Tablet, setup and support included. Free during the pilot.",
    submit: "Join the pilot",
  },
  waitlist: {
    title: "Join the Grace waitlist",
    heading: "Join the Grace waitlist.",
    lede: "Be first to hear about our pilot program and the discounted presale.",
    submit: "Join the waitlist",
  },
});

const ROLE_CHOICES = [
  ["senior", "Senior"],
  ["caregiver", "Caregiver"],
  ["other", "Other"],
];

const HEADERS = Object.freeze({
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "public, max-age=300",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
});

function render(source) {
  const page = PAGES[source];
  const url = `https://${CANONICAL_HOST}/${source}`;
  const roles = ROLE_CHOICES.map(
    ([value, label]) => `<label class="choice"><input type="radio" name="role" value="${value}">${label}</label>`,
  ).join("\n");
  return `<!doctype html>
<html lang="en">
<head>
${GOOGLE_TAG}
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${page.title}</title>
<meta name="description" content="${page.lede}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Grace">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${page.title}">
<meta property="og:description" content="${page.lede}">
<meta property="og:image" content="https://${CANONICAL_HOST}/og-image.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/figtree-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/signup.css">
<script src="/signup.js" defer></script>
</head>
<body>
<header class="top"><div class="bar"><a href="/" aria-label="Grace home"><img src="/logo.svg" alt="Grace" width="77" height="40"></a></div></header>
<main>
<div class="column">
<div class="intro">
<h1>${page.heading}</h1>
<p>${page.lede}</p>
</div>
<form id="signup" data-source="${source}" novalidate>
<div class="field">
<label for="signup-email">Your email</label>
<input id="signup-email" name="email" type="email" autocomplete="email" maxlength="254" placeholder="name@example.com" required>
</div>
<div class="field">
<label for="signup-phone">Phone number <span class="optional">(optional)</span></label>
<input id="signup-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="(555) 123-4567">
</div>
<fieldset>
<legend>Are you a senior, a caregiver, or something else?</legend>
<div class="choices">
${roles}
</div>
</fieldset>
<div class="field">
<label for="signup-situation">Anything we should know about you? <span class="optional">(optional)</span></label>
<textarea id="signup-situation" name="situation" rows="4" maxlength="2000" placeholder="Who Grace would be for, and what feels hardest right now."></textarea>
</div>
<div class="trap" aria-hidden="true">
<label for="signup-website">Leave this field empty</label>
<input id="signup-website" name="website" type="text" tabindex="-1" autocomplete="off">
</div>
<p id="signup-error" class="error" role="alert" hidden></p>
<noscript><p class="error">This form needs JavaScript turned on.</p></noscript>
<button type="submit">${page.submit}</button>
</form>
<div id="signup-done" class="done" role="status" tabindex="-1" hidden>
<h2>You're on the list.</h2>
<p>We'll write to <strong id="signup-done-email"></strong> with next steps.</p>
<a href="/">Back to Grace</a>
</div>
</div>
</main>
<footer>
<div class="foot">
<span class="company">Graceful Technology</span>
<p>Made with <span role="img" aria-label="love">♥</span> in NYC</p>
<nav aria-label="Legal">
<a href="https://legal.graceforseniors.com/terms">Terms of Service</a>
<a href="https://legal.graceforseniors.com/privacy">Privacy Policy</a>
</nav>
</div>
</footer>
</body>
</html>`;
}

export function signupPage(url) {
  const source = url.pathname.replace(/^\/|\/$/g, "");
  if (!SOURCES.includes(source) || !url.pathname.startsWith("/")) return null;
  if (url.pathname.endsWith("/")) return Response.redirect(`${url.origin}/${source}${url.search}`, 301);
  return new Response(render(source), { headers: HEADERS });
}
