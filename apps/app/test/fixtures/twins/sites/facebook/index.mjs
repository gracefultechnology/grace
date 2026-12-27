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
const SESSION_COOKIE = 'fb_twin_session';

const SPA_ROUTES = new Set([
  '/',
  '/login',
  '/login/',
  '/friends',
  '/friends/',
  '/watch',
  '/watch/',
  '/groups',
  '/groups/',
  '/groups/feed',
  '/groups/feed/',
]);

function isSpaRoute(pathname) {
  return SPA_ROUTES.has(pathname) || pathname.startsWith('/search/') || pathname.startsWith('/pages/') ||
    /^\/marketplace(?:\/(?:local\/search|saved|item\/[\w-]+))?\/?$/.test(pathname);
}

function requireSignedIn(state, cookies) {
  if (!state.isSessionValid(cookies[SESSION_COOKIE])) {
    throw new HttpFault('Log in to Facebook to continue', 401);
  }
}

export async function handleRequest(req, res, state, ctx) {
  const { url, cookies } = ctx;
  const pathname = url.pathname;

  if (req.method === 'GET' && pathname.startsWith('/stub/')) {
    const slug = decodeURIComponent(pathname.slice('/stub/'.length) || 'page');
    recordWrongTurn(state, slug, pathname);
    sendHtml(res, renderWrongTurnStub(DISPLAY_NAME, slug, { homeHref: '/', homeLabel: 'Return to Facebook' }));
    return true;
  }

  if (req.method === 'GET' && !pathname.startsWith('/api/')) {
    if (pathname === '/facebook.css' || pathname === '/facebook.js') {
      return serveStaticFile(res, PUBLIC_DIR, pathname.slice(1));
    }
    if (isSpaRoute(pathname)) {
      return serveStaticFile(res, PUBLIC_DIR, 'index.html');
    }
    return false;
  }

  if (!pathname.startsWith('/api/facebook/')) {
    return false;
  }

  if (req.method === 'POST') {
    assertSameOriginPost(req);
  }

  if (req.method === 'GET' && pathname === '/api/facebook/state') {
    const snap = state.getState();
    const valid = state.isSessionValid(cookies[SESSION_COOKIE]);
    sendJson(res, { ...snap, signedIn: valid, user: valid ? snap.user : null });
    return true;
  }

  if (req.method === 'GET' && pathname === '/api/facebook/search') {
    requireSignedIn(state, cookies);
    const q = url.searchParams.get('q') || '';
    const filter = url.searchParams.get('filter') || 'all';
    sendJson(res, state.search(q, filter));
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/facebook/login') {
    const body = await readJsonBody(req);
    const result = state.login(body.email ?? body.username, body.password);
    if (!result.ok) {
      sendJson(res, { error: result.error }, 401);
      return true;
    }
    ctx.beginSession(SESSION_COOKIE, result.sessionToken);
    sendJson(res, { ok: true, user: result.user });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/facebook/logout') {
    state.logout();
    ctx.endSession(SESSION_COOKIE);
    sendJson(res, { ok: true });
    return true;
  }

  const likeMatch = pathname.match(/^\/api\/facebook\/posts\/([^/]+)\/like$/);
  if (req.method === 'POST' && likeMatch) {
    requireSignedIn(state, cookies);
    const result = state.toggleLike(decodeURIComponent(likeMatch[1]));
    if (!result.ok) throw new HttpFault(result.error, 404);
    sendJson(res, result);
    return true;
  }

  const commentMatch = pathname.match(/^\/api\/facebook\/posts\/([^/]+)\/comments$/);
  if (req.method === 'POST' && commentMatch) {
    requireSignedIn(state, cookies);
    const body = await readJsonBody(req);
    const result = state.addComment(decodeURIComponent(commentMatch[1]), body.text);
    if (!result.ok) throw new HttpFault(result.error, 400);
    sendJson(res, result, 201);
    return true;
  }

  const shareMatch = pathname.match(/^\/api\/facebook\/posts\/([^/]+)\/share$/);
  if (req.method === 'POST' && shareMatch) {
    requireSignedIn(state, cookies);
    const body = await readJsonBody(req);
    const result = state.sharePost(decodeURIComponent(shareMatch[1]), body.caption || '');
    if (!result.ok) throw new HttpFault(result.error, 404);
    sendJson(res, result, 201);
    return true;
  }

  const listingMatch = pathname.match(/^\/api\/facebook\/marketplace\/([\w-]+)\/(save|unsave)$/);
  if (req.method === 'POST' && listingMatch) {
    requireSignedIn(state, cookies);
    const result = state.setListingSaved(listingMatch[1], listingMatch[2] === 'save');
    if (!result.ok) throw new HttpFault(result.error, 404);
    sendJson(res, result);
    return true;
  }

  const friendMatch = pathname.match(/^\/api\/facebook\/friends\/([^/]+)\/toggle$/);
  if (req.method === 'POST' && friendMatch) {
    requireSignedIn(state, cookies);
    const result = state.toggleFriend(decodeURIComponent(friendMatch[1]));
    if (!result.ok) throw new HttpFault(result.error, 404);
    sendJson(res, result);
    return true;
  }

  const pageMatch = pathname.match(/^\/api\/facebook\/pages\/([^/]+)\/toggle$/);
  if (req.method === 'POST' && pageMatch) {
    requireSignedIn(state, cookies);
    const result = state.toggleFollowPage(decodeURIComponent(pageMatch[1]));
    if (!result.ok) throw new HttpFault(result.error, 404);
    sendJson(res, result);
    return true;
  }

  const savePostMatch = pathname.match(/^\/api\/facebook\/posts\/([^/]+)\/save$/);
  if (req.method === 'POST' && savePostMatch) {
    requireSignedIn(state, cookies);
    const result = state.toggleSavePost(decodeURIComponent(savePostMatch[1]));
    if (!result.ok) throw new HttpFault(result.error, 404);
    sendJson(res, result);
    return true;
  }

  const reportPostMatch = pathname.match(/^\/api\/facebook\/posts\/([^/]+)\/report$/);
  if (req.method === 'POST' && reportPostMatch) {
    requireSignedIn(state, cookies);
    const body = await readJsonBody(req);
    const result = state.reportPost(decodeURIComponent(reportPostMatch[1]), body.reason);
    if (!result.ok) throw new HttpFault(result.error, 404);
    sendJson(res, result);
    return true;
  }

  const commentLikeMatch = pathname.match(/^\/api\/facebook\/posts\/([^/]+)\/comments\/([^/]+)\/like$/);
  if (req.method === 'POST' && commentLikeMatch) {
    requireSignedIn(state, cookies);
    const result = state.toggleCommentLike(decodeURIComponent(commentLikeMatch[1]), decodeURIComponent(commentLikeMatch[2]));
    if (!result.ok) throw new HttpFault(result.error, 404);
    sendJson(res, result);
    return true;
  }

  const groupMatch = pathname.match(/^\/api\/facebook\/groups\/([^/]+)\/toggle$/);
  if (req.method === 'POST' && groupMatch) {
    requireSignedIn(state, cookies);
    const result = state.toggleGroup(decodeURIComponent(groupMatch[1]));
    if (!result.ok) throw new HttpFault(result.error, 404);
    sendJson(res, result);
    return true;
  }

  throw new HttpFault('Operation not found', 404);
}
