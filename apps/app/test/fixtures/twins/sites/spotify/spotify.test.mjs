// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the seven default web apps"
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { validateSiteModule } from '../../src/contract.mjs';
import { startTwinServer } from '../../src/server.mjs';
import * as spotify from './index.mjs';

async function postJson(origin, path, body) {
  const res = await fetch(`${origin}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify(body),
  });
  return { status: res.status, headers: res.headers, data: await res.json() };
}

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the seven default web apps"
test('Spotify twin passes contract validation and serves real shell + Encore tokens + 2-step login', async () => {
  validateSiteModule(spotify);
  const srv = await startTwinServer({ site: spotify });
  try {
    const home = await fetch(`${srv.origin}/`);
    assert.equal(home.status, 200);
    const html = await home.text();
    assert.match(html, /data-testid="global-nav-bar"/);
    assert.match(html, /data-testid="search-input"/);
    assert.match(html, /data-testid="home-button"/);
    assert.match(html, /data-testid="your-library"/);
    assert.match(html, /aria-label="Create"/);

    const login = await fetch(`${srv.origin}/login`);
    assert.equal(login.status, 200);
    const loginHtml = await login.text();
    assert.match(loginHtml, /data-testid="login-username"/);
    assert.match(loginHtml, /data-testid="login-password"/);
    assert.match(loginHtml, /data-testid="login-button"/);

    const css = await fetch(`${srv.origin}/spotify-assets/spotify.css`);
    assert.equal(css.status, 200);
    const cssText = await css.text();
    assert.match(cssText, /--background-base:\s*#121212/);
    assert.match(cssText, /--essential-bright-accent:\s*#1ed760/);
  } finally {
    await srv.close();
  }
});

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the seven default web apps"
test('Spotify twin covers full auth, search, playback, volume/mute, liked songs, playlists create/rename/add/remove, logout, and wrong-turn traps', async () => {
  const srv = await startTwinServer({ site: spotify });
  try {
    // Signed-out play & like blocked with 401
    const unauthPlay = await postJson(srv.origin, '/api/spotify/player', { trackId: 'tr-1', playing: true });
    assert.equal(unauthPlay.status, 401);
    const unauthLike = await postJson(srv.origin, '/api/spotify/like', { trackId: 'tr-3' });
    assert.equal(unauthLike.status, 401);

    // 2-step Login
    const badUser = await postJson(srv.origin, '/api/spotify/auth/username', { username: 'wrong@example.com' });
    assert.equal(badUser.status, 401);
    const okUser = await postJson(srv.origin, '/api/spotify/auth/username', { username: spotify.DEFAULT_CREDENTIALS.email });
    assert.equal(okUser.status, 200);
    const badPass = await postJson(srv.origin, '/api/spotify/auth/login', {
      username: spotify.DEFAULT_CREDENTIALS.email,
      password: 'nope',
    });
    assert.equal(badPass.status, 401);
    const okLogin = await postJson(srv.origin, '/api/spotify/auth/login', {
      username: spotify.DEFAULT_CREDENTIALS.email,
      password: spotify.DEFAULT_CREDENTIALS.password,
    });
    assert.equal(okLogin.status, 200);
    assert.equal(okLogin.data.state.signedIn, true);
    assert.match(okLogin.headers.get('set-cookie') || '', /HttpOnly/i);

    // Search + play + pause + resume + progress + volume + mute + unmute
    await postJson(srv.origin, '/api/spotify/search', { query: 'relaxing piano' });
    const playRes = await postJson(srv.origin, '/api/spotify/player', { trackId: 'tr-4', playing: true, volume: 75, muted: false });
    assert.equal(playRes.status, 200);
    assert.equal(playRes.data.player.playing, true);
    await postJson(srv.origin, '/api/spotify/player', { positionSec: 45, muted: true });
    await postJson(srv.origin, '/api/spotify/player', { muted: false, volume: 90, shuffle: true, repeat: 'context' });

    // Save to Liked Songs
    const likeRes = await postJson(srv.origin, '/api/spotify/like', { trackId: 'tr-4' });
    assert.equal(likeRes.status, 200);
    assert.equal(likeRes.data.liked, true);

    // Create new playlist, rename via Edit details, add track, remove track
    const created = await postJson(srv.origin, '/api/spotify/playlists/create', { trackId: 'tr-4' });
    assert.equal(created.status, 200);
    const plId = created.data.playlist.id;

    const edited = await postJson(srv.origin, '/api/spotify/playlists/edit', {
      id: plId,
      name: 'Afternoon Calm',
      description: 'Piano & rain tracks',
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.data.playlist.name, 'Afternoon Calm');

    const added = await postJson(srv.origin, '/api/spotify/playlists/add-track', { playlistId: plId, trackId: 'tr-5' });
    assert.equal(added.status, 200);
    assert.equal(added.data.playlist.trackIds.includes('tr-5'), true);

    const removed = await postJson(srv.origin, '/api/spotify/playlists/remove-track', { playlistId: plId, trackId: 'tr-5' });
    assert.equal(removed.status, 200);
    assert.equal(removed.data.playlist.trackIds.includes('tr-5'), false);

    // Verify structured tasks via /__control/verify
    const v1 = await postJson(srv.origin, '/__control/verify', { taskId: 'spotify-search-play-like-playlist' });
    assert.equal(v1.data.passed, true);
    const v2 = await postJson(srv.origin, '/__control/verify', { taskId: 'spotify-create-rename-playlist' });
    assert.equal(v2.data.passed, true);

    // Wrong-turn trap logging
    const stub = await fetch(`${srv.origin}/stub/premium`);
    assert.equal(stub.status, 200);
    const snap = await (await fetch(`${srv.origin}/__control/state`)).json();
    assert.equal(snap.state.wrongTurns.length, 1);
    assert.equal(snap.state.wrongTurns[0].slug, 'premium');

    // Log out via /logout
    const logoutRes = await fetch(`${srv.origin}/logout`, { redirect: 'manual' });
    assert.equal(logoutRes.status, 302);
    const afterOut = await (await fetch(`${srv.origin}/__control/state`)).json();
    assert.equal(afterOut.state.signedIn, false);
  } finally {
    await srv.close();
  }
});
