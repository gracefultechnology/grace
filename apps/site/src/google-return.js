const GRACE_APP_PACKAGE = "technology.graceful.grace";
const GRACE_APP_CERTIFICATES = Object.freeze([
  "B8:9E:0E:36:E3:6E:75:3E:9E:95:1C:EA:A6:3B:AE:85:3F:AB:76:93:5D:F7:A4:15:3B:CF:C2:CC:EB:C7:D3:D7",
  "B1:DE:6A:3E:D3:00:39:95:74:80:7F:0C:6F:63:C0:21:2B:62:63:E7:EC:28:AE:A2:25:3C:EB:20:B1:70:F4:7E",
]);
export const GOOGLE_RETURN_PATH = "/auth/google/return";

export function assetLinks() {
  return new Response(
    JSON.stringify([
      {
        relation: ["delegate_permission/common.handle_all_urls", "delegate_permission/common.use_as_origin"],
        target: { namespace: "android_app", package_name: GRACE_APP_PACKAGE, sha256_cert_fingerprints: GRACE_APP_CERTIFICATES },
      },
    ]),
    { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" } },
  );
}

const PAGE_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "X-Robots-Tag": "noindex, nofollow",
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Back to Grace</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; box-sizing: border-box; background: #fbf7f1; color: #1f2a2e; font: 22px/1.5 system-ui, sans-serif; }
  main { max-width: 32rem; text-align: center; }
  h1 { font-size: 1.6em; margin: 0 0 .5em; }
  a.back { display: inline-block; margin-top: 1em; padding: .8em 1.6em; border-radius: 14px; background: #1f5f5b; color: #fff; text-decoration: none; font-weight: 700; font-size: 1.1em; }
  a.back[hidden] { display: none; }
</style>
</head>
<body>
<main>
  <h1 id="title">Going back to Grace…</h1>
  <p id="words">One moment.</p>
  <a class="back" id="back" href="#" hidden>Return to Grace</a>
</main>
<script src="${GOOGLE_RETURN_PATH}.js"></script>
</body>
</html>`;

const SCRIPT = `(function () {
  var fragment = new URLSearchParams(location.hash.slice(1)), query = new URLSearchParams(location.search), params = null;
  history.replaceState(null, "", location.pathname);
  if (fragment.get("code") && fragment.get("state")) params = { code: fragment.get("code"), state: fragment.get("state") };
  else if (query.get("error") && query.get("state")) params = { error: query.get("error"), state: query.get("state") };
  var back = document.getElementById("back"), title = document.getElementById("title"), words = document.getElementById("words");
  if (!params) { title.textContent = "Sign in from the Grace tablet"; words.textContent = "This page finishes a sign-in that started in Grace. Go back to Grace and start again."; return; }
  var target = "intent://google-return?" + new URLSearchParams(params).toString() + "#Intent;scheme=${GRACE_APP_PACKAGE};package=${GRACE_APP_PACKAGE};end";
  back.href = target; back.hidden = false;
  words.textContent = params.code ? "You're signed in with Google. Tap Return to Grace to finish." : "Google sign-in didn't finish. Tap Return to Grace to try again.";
  location.replace(target);
})();`;

export function returnPage(request) {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  return new Response(request.method === "HEAD" ? null : PAGE, { headers: PAGE_HEADERS });
}
export function returnScript() {
  return new Response(SCRIPT, {
    headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" },
  });
}
