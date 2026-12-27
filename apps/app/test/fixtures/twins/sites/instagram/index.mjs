import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertSameOriginPost,
  HttpFault,
  readJsonBody,
  recordWrongTurn,
  renderWrongTurnStub,
  sendHtml,
  sendJson,
  serveStaticFile,
} from '../../src/http.mjs';
import {
  CANONICAL_URL,
  createState,
  DEFAULT_CREDENTIALS,
  DISPLAY_NAME,
  HOSTNAMES,
  SITE_ID,
  SUBTITLE,
  TASKS,
} from './state.mjs';

export {
  CANONICAL_URL,
  createState,
  DEFAULT_CREDENTIALS,
  DISPLAY_NAME,
  HOSTNAMES,
  SITE_ID,
  SUBTITLE,
  TASKS,
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const SESSION_COOKIE = 'ig_twin_session';

const STATIC_ASSETS = new Set(['/instagram.css', '/instagram.js', '/icons.js']);

function renderNotFoundPage(title = "Sorry, this page isn't available.") {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Page not found • Instagram</title>
    <link rel="stylesheet" href="/instagram.css">
  </head>
  <body class="__ig-light-mode _aa4c">
    <main style="max-width:520px;margin:80px auto;padding:24px;text-align:center;" data-testid="not-found-page">
      <h1 style="font-size:22px;margin:0 0 12px;">${title}</h1>
      <p style="color:#737373;margin:0 0 20px;">The link you followed may be broken, or the page may have been removed.</p>
      <a href="/" style="color:#0095F6;font-weight:600;text-decoration:none;">Go back to Instagram</a>
    </main>
  </body>
</html>`;
}

function isKnownSpaRoute(pathname, state) {
  if (pathname === '/' || pathname === '/accounts/login' || pathname === '/accounts/login/') return 'ok';
  if (pathname === '/explore' || pathname === '/explore/') return 'ok';
  const postMatch = pathname.match(/^\/p\/([^/]+)\/?$/);
  if (postMatch) {
    let postId = postMatch[1];
    try {
      postId = decodeURIComponent(postId);
    } catch {
      return 'not-found';
    }
    return state.hasPost(postId) ? 'ok' : 'not-found';
  }
  const tabMatch = pathname.match(/^\/([a-zA-Z0-9._]+)\/(reels|tagged|saved)\/?$/);
  if (tabMatch) {
    return state.hasProfile(tabMatch[1]) ? 'ok' : 'not-found';
  }
  const handleMatch = pathname.match(/^\/([a-zA-Z0-9._]+)\/?$/);
  if (handleMatch && pathname !== '/stub' && pathname !== '/stub/') {
    return state.hasProfile(handleMatch[1]) ? 'ok' : 'not-found';
  }
  return 'none';
}

function requireSignedIn(state, cookies) {
  if (!state.isSessionValid(cookies[SESSION_COOKIE])) {
    throw new HttpFault('Log in to Instagram to continue', 401);
  }
}

export async function handleRequest(req, res, state, ctx) {
  const { url, cookies } = ctx;
  const pathname = url.pathname;

  if (req.method === 'GET' && pathname.startsWith('/stub/')) {
    const slug = decodeURIComponent(pathname.slice('/stub/'.length) || 'page');
    recordWrongTurn(state, slug, pathname);
    sendHtml(res, renderWrongTurnStub(DISPLAY_NAME, slug, { homeHref: '/', homeLabel: 'Return to Instagram' }));
    return true;
  }

  if (req.method === 'GET' && !pathname.startsWith('/api/')) {
    if (STATIC_ASSETS.has(pathname)) {
      return serveStaticFile(res, PUBLIC_DIR, pathname.slice(1));
    }
    const routeStatus = isKnownSpaRoute(pathname, state);
    if (routeStatus === 'ok') {
      return serveStaticFile(res, PUBLIC_DIR, 'index.html');
    }
    if (routeStatus === 'not-found') {
      sendHtml(res, renderNotFoundPage(), 404);
      return true;
    }
    return false;
  }

  if (!pathname.startsWith('/api/instagram/')) {
    return false;
  }

  if (req.method === 'POST') {
    assertSameOriginPost(req);
  }

  if (req.method === 'GET' && pathname === '/api/instagram/state') {
    const snap = state.getState();
    const valid = state.isSessionValid(cookies[SESSION_COOKIE]);
    sendJson(res, { ...snap, signedIn: valid, currentUser: valid ? snap.currentUser : null });
    return true;
  }

  if (req.method === 'GET' && pathname === '/api/instagram/search') {
    requireSignedIn(state, cookies);
    sendJson(res, state.search(url.searchParams.get('q') || ''));
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/instagram/search/recent') {
    requireSignedIn(state, cookies);
    const result = state.openFromSearch((await readJsonBody(req)).handle);
    if (!result.ok) throw new HttpFault(result.error, 404);
    sendJson(res, result);
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/instagram/login') {
    const body = await readJsonBody(req);
    const result = state.login(body.username ?? body.email, body.password);
    if (!result.ok) {
      sendJson(res, { error: result.error }, 401);
      return true;
    }
    ctx.beginSession(SESSION_COOKIE, result.sessionToken);
    sendJson(res, { ok: true, user: result.user });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/instagram/logout') {
    state.logout();
    ctx.endSession(SESSION_COOKIE);
    sendJson(res, { ok: true });
    return true;
  }

  const likeMatch = pathname.match(/^\/api\/instagram\/posts\/([^/]+)\/like$/);
  if (req.method === 'POST' && likeMatch) {
    requireSignedIn(state, cookies);
    const result = state.toggleLike(decodeURIComponent(likeMatch[1]));
    if (!result.ok) throw new HttpFault(result.error, 404);
    sendJson(res, result);
    return true;
  }

  const saveMatch = pathname.match(/^\/api\/instagram\/posts\/([^/]+)\/save$/);
  if (req.method === 'POST' && saveMatch) {
    requireSignedIn(state, cookies);
    const result = state.toggleSave(decodeURIComponent(saveMatch[1]));
    if (!result.ok) throw new HttpFault(result.error, 404);
    sendJson(res, result);
    return true;
  }

  const reportMatch = pathname.match(/^\/api\/instagram\/posts\/([^/]+)\/report$/);
  if (req.method === 'POST' && reportMatch) {
    requireSignedIn(state, cookies);
    const body = await readJsonBody(req);
    const result = state.reportPost(decodeURIComponent(reportMatch[1]), body.reason);
    if (!result.ok) throw new HttpFault(result.error, 404);
    sendJson(res, result);
    return true;
  }

  const commentMatch = pathname.match(/^\/api\/instagram\/posts\/([^/]+)\/comments$/);
  if (req.method === 'POST' && commentMatch) {
    requireSignedIn(state, cookies);
    const body = await readJsonBody(req);
    const result = state.addComment(decodeURIComponent(commentMatch[1]), body.text);
    if (!result.ok) throw new HttpFault(result.error, 400);
    sendJson(res, result, 201);
    return true;
  }

  const shareMatch = pathname.match(/^\/api\/instagram\/posts\/([^/]+)\/share$/);
  if (req.method === 'POST' && shareMatch) {
    requireSignedIn(state, cookies);
    const body = await readJsonBody(req);
    const result = state.shareOrRepost(decodeURIComponent(shareMatch[1]), {
      mode: body.mode,
      recipients: body.recipients,
      message: body.message || '',
    });
    if (!result.ok) throw new HttpFault(result.error, result.error === 'Post not found' ? 404 : 400);
    sendJson(res, result, 201);
    return true;
  }

  const followMatch = pathname.match(/^\/api\/instagram\/profiles\/([^/]+)\/follow$/);
  if (req.method === 'POST' && followMatch) {
    requireSignedIn(state, cookies);
    const result = state.toggleFollow(decodeURIComponent(followMatch[1]));
    if (!result.ok) throw new HttpFault(result.error, 404);
    sendJson(res, result);
    return true;
  }

  throw new HttpFault('Operation not found', 404);
}
