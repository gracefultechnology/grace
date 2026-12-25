import { fileURLToPath } from 'node:url';
import {
  assertSameOriginPost,
  readJsonBody,
  redirect,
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
} from './data.mjs';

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

const PUBLIC_DIR = fileURLToPath(new URL('./public', import.meta.url));
const SESSION_COOKIE = 'yt_twin_session';

const SPA_ROUTES = new Set([
  '/',
  '/results',
  '/watch',
  '/playlist',
  '/feed/playlists',
  '/feed/you',
  '/feed/history',
  '/feed/subscriptions',
]);

export async function handleRequest(req, res, state, ctx) {
  const { pathname, searchParams } = ctx.url;

  if (req.method === 'GET' && pathname.startsWith('/youtube-assets/')) {
    const rel = pathname.slice('/youtube-assets/'.length);
    return serveStaticFile(res, PUBLIC_DIR, rel);
  }

  if (req.method === 'GET' && (pathname === '/signin' || pathname === '/ServiceLogin')) {
    return serveStaticFile(res, PUBLIC_DIR, 'signin.html');
  }

  if (req.method === 'GET' && pathname === '/logout') {
    state.signOut();
    ctx.endSession(SESSION_COOKIE);
    return redirect(res, '/');
  }

  if (req.method === 'GET' && pathname.startsWith('/stub/')) {
    const slug = decodeURIComponent(pathname.slice('/stub/'.length)) || 'unknown';
    state.recordWrongTurn(slug, req.headers.referer || '');
    return sendHtml(res, renderWrongTurnStub(DISPLAY_NAME, slug, { homeHref: '/' }));
  }

  if (req.method === 'GET') {
    const shortLink = /^\/([a-zA-Z0-9_-]+)\/?$/.exec(pathname);
    if (shortLink && state.findVideo(shortLink[1])) return redirect(res, `/watch?v=${shortLink[1]}`);
    if (pathname === '/watch' && !state.findVideo(searchParams.get('v'))) {
      return sendJson(res, { error: 'Video unavailable' }, 404);
    }
  }

  if (req.method === 'GET' && SPA_ROUTES.has(pathname)) {
    return serveStaticFile(res, PUBLIC_DIR, 'youtube.html');
  }

  if (pathname.startsWith('/api/youtube/')) {
    if (req.method === 'POST') {
      assertSameOriginPost(req);
    }

    if (req.method === 'GET' && pathname === '/api/youtube/bootstrap') {
      return sendJson(res, {
        state: state.getState(),
        videos: state.raw.videos,
      });
    }

    if (req.method === 'POST' && pathname === '/api/youtube/auth/identifier') {
      const body = await readJsonBody(req);
      const idNorm = String(body.identifier || '').trim().toLowerCase();
      if (idNorm !== DEFAULT_CREDENTIALS.email.toLowerCase() && idNorm !== DEFAULT_CREDENTIALS.username.toLowerCase()) {
        return sendJson(res, { error: "Couldn't find your Google Account" }, 401);
      }
      return sendJson(res, { ok: true, email: DEFAULT_CREDENTIALS.email });
    }

    if (req.method === 'POST' && pathname === '/api/youtube/auth/signin') {
      const body = await readJsonBody(req);
      const result = state.signIn(body.identifier, body.password);
      if (!result.ok) {
        return sendJson(res, { error: result.error }, 401);
      }
      ctx.beginSession(SESSION_COOKIE, undefined, { maxAge: 3600 });
      return sendJson(res, { ok: true, user: result.user, state: state.getState() });
    }

    if (req.method === 'POST' && pathname === '/api/youtube/auth/signout') {
      state.signOut();
      ctx.endSession(SESSION_COOKIE);
      return sendJson(res, { ok: true, state: state.getState() });
    }

    if (req.method === 'POST' && pathname === '/api/youtube/theme') {
      const body = await readJsonBody(req);
      state.raw.darkMode = Boolean(body.darkMode);
      return sendJson(res, { ok: true, darkMode: state.raw.darkMode });
    }

    if (req.method === 'POST' && pathname === '/api/youtube/search') {
      const body = await readJsonBody(req);
      state.raw.lastSearchQuery = String(body.query || '');
      state.raw.lastSearchFilters = body.filters && typeof body.filters === 'object' ? { ...body.filters } : {};
      return sendJson(res, { ok: true });
    }

    if (req.method === 'POST' && pathname === '/api/youtube/player') {
      const body = await readJsonBody(req);
      const resPlayer = state.updatePlayer(body);
      return sendJson(res, resPlayer, resPlayer.ok ? 200 : 400);
    }

    if (req.method === 'POST' && pathname === '/api/youtube/like') {
      const body = await readJsonBody(req);
      const out = state.toggleLike(body.videoId);
      if (!out.ok) return sendJson(res, out, out.requiresAuth ? 401 : 400);
      return sendJson(res, out);
    }

    if (req.method === 'POST' && pathname === '/api/youtube/dislike') {
      const body = await readJsonBody(req);
      const out = state.toggleDislike(body.videoId);
      if (!out.ok) return sendJson(res, out, out.requiresAuth ? 401 : 400);
      return sendJson(res, out);
    }

    if (req.method === 'POST' && pathname === '/api/youtube/subscribe') {
      if (!state.raw.signedIn) return sendJson(res, { ok: false, requiresAuth: true }, 401);
      const body = await readJsonBody(req);
      const ch = String(body.channel || '').trim();
      const idx = state.raw.subscribedChannels.indexOf(ch);
      if (idx >= 0) state.raw.subscribedChannels.splice(idx, 1);
      else if (ch) state.raw.subscribedChannels.push(ch);
      return sendJson(res, { ok: true, subscribedChannels: [...state.raw.subscribedChannels] });
    }

    if (req.method === 'POST' && pathname === '/api/youtube/playlist/toggle') {
      const body = await readJsonBody(req);
      const out = state.togglePlaylistVideo(body.playlistId, body.videoId);
      if (!out.ok) return sendJson(res, out, out.requiresAuth ? 401 : 400);
      return sendJson(res, out);
    }

    if (req.method === 'POST' && pathname === '/api/youtube/playlist/create') {
      const body = await readJsonBody(req);
      const out = state.createPlaylist(body.title, body.privacy || 'Private', body.videoId || null);
      if (!out.ok) return sendJson(res, out, out.requiresAuth ? 401 : 400);
      return sendJson(res, out);
    }

    if (req.method === 'POST' && pathname === '/api/youtube/comment') {
      if (!state.raw.signedIn) return sendJson(res, { ok: false, requiresAuth: true }, 401);
      const body = await readJsonBody(req);
      const v = state.findVideo(body.videoId);
      const text = String(body.text || '').trim();
      if (!v || !text) return sendJson(res, { ok: false, error: 'Invalid comment' }, 400);
      v.comments.unshift({
        id: `c-${Date.now()}`,
        author: state.raw.user.displayName,
        time: 'Just now',
        text,
      });
      return sendJson(res, { ok: true, comments: v.comments });
    }
  }

  return false;
}
