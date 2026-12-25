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
  BROWSE_CATEGORIES,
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
const SESSION_COOKIE = 'sp_twin_session';

function isSpaRoute(pathname) {
  return (
    pathname === '/' ||
    pathname === '/search' ||
    pathname.startsWith('/search/') ||
    pathname.startsWith('/playlist/') ||
    pathname === '/collection/tracks'
  );
}

export async function handleRequest(req, res, state, ctx) {
  const { pathname } = ctx.url;

  if (req.method === 'GET' && pathname.startsWith('/spotify-assets/')) {
    return serveStaticFile(res, PUBLIC_DIR, pathname.slice('/spotify-assets/'.length));
  }

  if (req.method === 'GET' && (pathname === '/login' || pathname === '/en/login')) {
    return serveStaticFile(res, PUBLIC_DIR, 'login.html');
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

  if (req.method === 'GET' && isSpaRoute(pathname)) {
    return serveStaticFile(res, PUBLIC_DIR, 'spotify.html');
  }

  if (pathname.startsWith('/api/spotify/')) {
    if (req.method === 'POST') {
      assertSameOriginPost(req);
    }

    if (req.method === 'GET' && pathname === '/api/spotify/bootstrap') {
      return sendJson(res, {
        state: state.getState(),
        tracks: state.raw.tracks,
        categories: BROWSE_CATEGORIES,
      });
    }

    if (req.method === 'POST' && pathname === '/api/spotify/auth/username') {
      const body = await readJsonBody(req);
      const norm = String(body.username || '').trim().toLowerCase();
      if (norm !== DEFAULT_CREDENTIALS.email.toLowerCase() && norm !== DEFAULT_CREDENTIALS.username.toLowerCase()) {
        return sendJson(res, { error: 'Incorrect username or password.' }, 401);
      }
      return sendJson(res, { ok: true, email: DEFAULT_CREDENTIALS.email });
    }

    if (req.method === 'POST' && pathname === '/api/spotify/auth/login') {
      const body = await readJsonBody(req);
      const out = state.signIn(body.username, body.password);
      if (!out.ok) return sendJson(res, { error: out.error }, 401);
      ctx.beginSession(SESSION_COOKIE, undefined, { maxAge: 3600 });
      return sendJson(res, { ok: true, user: out.user, state: state.getState() });
    }

    if (req.method === 'POST' && pathname === '/api/spotify/auth/logout') {
      state.signOut();
      ctx.endSession(SESSION_COOKIE);
      return sendJson(res, { ok: true, state: state.getState() });
    }

    if (req.method === 'POST' && pathname === '/api/spotify/search') {
      const body = await readJsonBody(req);
      state.raw.lastSearchQuery = String(body.query || '');
      return sendJson(res, { ok: true });
    }

    if (req.method === 'POST' && pathname === '/api/spotify/player') {
      const body = await readJsonBody(req);
      const out = state.updatePlayer(body);
      if (!out.ok) return sendJson(res, out, out.requiresAuth ? 401 : 400);
      return sendJson(res, out);
    }

    if (req.method === 'POST' && pathname === '/api/spotify/like') {
      const body = await readJsonBody(req);
      const out = state.toggleLike(body.trackId);
      if (!out.ok) return sendJson(res, out, out.requiresAuth ? 401 : 400);
      return sendJson(res, out);
    }

    if (req.method === 'POST' && pathname === '/api/spotify/playlists/create') {
      const body = await readJsonBody(req);
      const out = state.createPlaylist(body.name, body.trackId || null);
      if (!out.ok) return sendJson(res, out, out.requiresAuth ? 401 : 400);
      return sendJson(res, out);
    }

    if (req.method === 'POST' && pathname === '/api/spotify/playlists/edit') {
      const body = await readJsonBody(req);
      const out = state.editPlaylist(body.id, body.name, body.description);
      if (!out.ok) return sendJson(res, out, out.requiresAuth ? 401 : 400);
      return sendJson(res, out);
    }

    if (req.method === 'POST' && pathname === '/api/spotify/playlists/add-track') {
      const body = await readJsonBody(req);
      const out = state.addTrackToPlaylist(body.playlistId, body.trackId);
      if (!out.ok) return sendJson(res, out, out.requiresAuth ? 401 : 400);
      return sendJson(res, out);
    }

    if (req.method === 'POST' && pathname === '/api/spotify/playlists/remove-track') {
      const body = await readJsonBody(req);
      const out = state.removeTrackFromPlaylist(body.playlistId, body.trackId);
      if (!out.ok) return sendJson(res, out, out.requiresAuth ? 401 : 400);
      return sendJson(res, out);
    }

    if (req.method === 'POST' && pathname === '/api/spotify/playlists/toggle-save') {
      const body = await readJsonBody(req);
      const out = state.toggleSavePlaylist(body.playlistId || body.id);
      if (!out.ok) return sendJson(res, out, out.requiresAuth ? 401 : 400);
      return sendJson(res, out);
    }
  }

  return false;
}
