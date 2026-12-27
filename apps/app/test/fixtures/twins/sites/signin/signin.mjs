// spec/app/websiteRequests.md, "Story: Sign in with Google or Facebook on a website"
import { createDefaultCredentials } from "../../src/contract.mjs";
import { escapeHtml, HttpFault, readFormBody, readJsonBody, redirect, sendHtml, sendJson, setCookie } from "../../src/http.mjs";
import { startTwinServer } from "../../src/server.mjs";

const credentials = createDefaultCredentials();
const scriptText = (value) => JSON.stringify(value).replaceAll("<", "\\u003c");

function document(title, status, body = "") {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body><main><h1>${escapeHtml(title)}</h1><p role="status">${escapeHtml(status)}</p>${body}</main></body>
</html>`;
}

function siteState(initial) {
  let data = structuredClone(initial);
  return {
    update(change) {
      data = { ...data, ...change(data) };
    },
    reset() {
      data = structuredClone(initial);
    },
    getState: () => structuredClone(data),
  };
}

const described = (id, name, subtitle) => ({
  SITE_ID: id,
  DISPLAY_NAME: name,
  SUBTITLE: subtitle,
  CANONICAL_URL: `https://${id}.example/`,
  HOSTNAMES: [`${id}.example`],
  DEFAULT_CREDENTIALS: credentials,
  TASKS: [],
});

function shopPage(signInAddress) {
  return document("Meadow Lane Garden Shop", "You are not signed in.", `
<p><a href="/sign-in/start">Continue with Practice ID</a></p>
<p><button type="button" id="window">Continue in a small window</button></p>
<p><button type="button" id="start">Start in a small window</button></p>
<p><button type="button" id="late">Check and continue in a small window</button></p>
<p><a href="/members">Members' offers</a></p>
<form method="post" action="/sign-in/email">
<label>Email <input name="email" type="email" autocomplete="username" required></label>
<label>Password <input name="password" type="password" autocomplete="current-password" required></label>
<button>Sign in with email</button>
</form>
<script>
const provider = ${scriptText(new URL(signInAddress).origin)};
document.getElementById("window").addEventListener("click", () => { window.open(${scriptText(signInAddress)}, "practice-id", "popup"); });
document.getElementById("start").addEventListener("click", () => { window.open("/sign-in/start", "practice-id", "popup"); });
document.getElementById("late").addEventListener("click", async () => {
  const opened = window.open("about:blank", "practice-id", "popup");
  const { address } = await (await fetch("/sign-in/address")).json();
  if (opened) opened.location.href = address;
});
addEventListener("message", async (event) => {
  if (event.origin !== provider) return;
  const answer = await fetch("/sign-in/message", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: event.data.code }) });
  if (answer.ok) location.reload();
});
</script>`);
}

function shop(codes, signInAddress) {
  const address = (origin, answer) => {
    const url = new URL(signInAddress);
    for (const [name, value] of Object.entries({ shop: origin, ...answer })) url.searchParams.set(name, value);
    return url.href;
  };
  const admit = (res, state) => {
    const session = crypto.randomUUID();
    state.update((data) => ({ sessions: [...data.sessions, session] }));
    setCookie(res, "shop_session", session);
  };
  const begin = (res, origin) => {
    const nonce = crypto.randomUUID();
    setCookie(res, "shop_state", nonce);
    return address(origin, { return: `${origin}/sign-in/return`, state: nonce });
  };
  return {
    ...described("signin-shop", "Meadow Lane Garden Shop", "Practice shop"),
    createState: () => siteState({ sessions: [], refused: 0 }),
    async handleRequest(req, res, state, { url, origin, cookies }) {
      const signedIn = state.getState().sessions.includes(cookies.shop_session);
      const route = `${req.method} ${url.pathname}`;
      switch (route) {
        case "GET /":
          sendHtml(res, signedIn ? document("Meadow Lane Garden Shop", `Signed in as ${credentials.displayName}`) : shopPage(address(origin, { answer: "message" })));
          return true;
        case "GET /sign-in/start":
          redirect(res, begin(res, origin));
          return true;
        case "GET /sign-in/address":
          sendJson(res, { address: address(origin, { answer: "message" }) });
          return true;
        case "GET /members":
          sendHtml(res, signedIn ? document("Members' offers", `Signed in as ${credentials.displayName}`)
            : document("Members' offers", "You are not signed in.", `<script>addEventListener("load", () => { location.href = ${scriptText(begin(res, origin))}; });</script>`));
          return true;
        case "GET /sign-in/return":
          if (cookies.shop_state && cookies.shop_state === url.searchParams.get("state") && codes.delete(url.searchParams.get("code"))) {
            admit(res, state);
            redirect(res, "/");
          } else {
            state.update((data) => ({ refused: data.refused + 1 }));
            sendHtml(res, document("We could not finish signing you in", "This sign-in did not start in this browser.", '<p><a href="/">Back to the shop</a></p>'), 400);
          }
          return true;
        case "POST /sign-in/message":
          if (!codes.delete((await readJsonBody(req)).code)) throw new HttpFault("Unknown sign-in code", 403);
          admit(res, state);
          sendJson(res, { ok: true });
          return true;
        case "POST /sign-in/email": {
          const { email, password } = await readFormBody(req);
          if (email !== credentials.email || password !== credentials.password) {
            sendHtml(res, document("Meadow Lane Garden Shop", "That email and password do not match.", '<p><a href="/">Try again</a></p>'), 401);
            return true;
          }
          admit(res, state);
          redirect(res, "/", 303);
          return true;
        }
        default:
          return false;
      }
    },
  };
}

function provider(codes) {
  return {
    ...described("signin-provider", "Practice ID", "Practice identity provider"),
    createState: () => siteState({ asked: 0 }),
    async handleRequest(req, res, state, { url }) {
      if (req.method !== "GET" || url.pathname !== "/authorize") return false;
      const asking = URL.parse(url.searchParams.get("shop") ?? "");
      const target = URL.parse(url.searchParams.get("return") ?? "");
      const byMessage = url.searchParams.get("answer") === "message";
      if (asking?.hostname !== "127.0.0.1" || (!byMessage && target?.origin !== asking.origin)) throw new HttpFault("Unknown practice shop", 400);
      state.update((data) => ({ asked: data.asked + 1 }));
      const code = crypto.randomUUID();
      codes.add(code);
      const choice = `Continue as ${credentials.displayName}`;
      if (!byMessage) {
        target.searchParams.set("state", url.searchParams.get("state") ?? "");
        target.searchParams.set("code", code);
        sendHtml(res, document("Practice ID", "A practice shop asks who you are.", `<p><a href="${escapeHtml(target.href)}">${escapeHtml(choice)}</a></p>`));
        return true;
      }
      sendHtml(res, document("Practice ID", "A practice shop asks who you are.", `<p><button type="button">${escapeHtml(choice)}</button></p>
<script>
document.querySelector("button").addEventListener("click", () => {
  if (!window.opener) {
    document.querySelector("[role=status]").textContent = "The page that asked is not open in this browser.";
    return;
  }
  window.opener.postMessage({ code: ${scriptText(code)} }, ${scriptText(asking.origin)});
  window.close();
});
</script>`));
      return true;
    },
  };
}

export async function startSignInTwin({ signInAddress } = {}) {
  const codes = new Set();
  const identity = await startTwinServer({ site: provider(codes) });
  const address = signInAddress ?? `${identity.origin}/authorize`;
  try {
    const store = await startTwinServer({ site: shop(codes, address) });
    return {
      shop: store.origin,
      provider: identity.origin,
      credentials: { email: credentials.email, password: credentials.password },
      close: async () => { await Promise.all([store.close(), identity.close()]); },
    };
  } catch (error) {
    await identity.close();
    throw error;
  }
}
