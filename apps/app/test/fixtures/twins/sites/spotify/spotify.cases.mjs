// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
import { browserClient, mountTwinPage } from "../../test/client.mjs";
import assert from 'node:assert/strict';
import { test } from "vitest";
import { validateSiteModule } from '../../src/contract.mjs';
import { startTwinServer } from '../../src/server.mjs';
import * as spotify from './index.mjs';

async function postJson(visit, origin, path, body) {
  const res = await visit(`${origin}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify(body),
  });
  return { status: res.status, headers: res.headers, data: await res.json() };
}

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
test('Spotify twin passes contract validation and serves real shell + Encore tokens + 2-step login', async () => {
  validateSiteModule(spotify);
  const srv = await startTwinServer({ site: spotify });
  const visit = browserClient(srv.origin);
  try {
    const home = await visit(`${srv.origin}/`);
    assert.equal(home.status, 200);
    const html = await home.text();
    assert.match(html, /data-testid="global-nav-bar"/);
    assert.match(html, /data-testid="search-input"/);
    assert.match(html, /data-testid="home-button"/);
    assert.match(html, /data-testid="your-library"/);
    assert.match(html, /aria-label="Create"/);

    const login = await visit(`${srv.origin}/login`);
    assert.equal(login.status, 200);
    const loginHtml = await login.text();
    assert.match(loginHtml, /data-testid="login-username"/);
    assert.match(loginHtml, /data-testid="login-password"/);
    assert.match(loginHtml, /data-testid="login-button"/);

    const css = await visit(`${srv.origin}/spotify-assets/spotify.css`);
    assert.equal(css.status, 200);
    const cssText = await css.text();
    assert.match(cssText, /--background-base:\s*#121212/);
    assert.match(cssText, /--essential-bright-accent:\s*#1ed760/);
  } finally {
    await srv.close();
  }
});

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
test('Spotify twin covers full auth, search, playback, volume/mute, liked songs, playlists create/rename/add/remove, logout, and wrong-turn traps', async () => {
  const srv = await startTwinServer({ site: spotify });
  const visit = browserClient(srv.origin);
  try {

    const unauthPlay = await postJson(visit, srv.origin, '/api/spotify/player', { trackId: 'tr-1', playing: true });
    assert.equal(unauthPlay.status, 401);
    const unauthLike = await postJson(visit, srv.origin, '/api/spotify/like', { trackId: 'tr-3' });
    assert.equal(unauthLike.status, 401);

    const badUser = await postJson(visit, srv.origin, '/api/spotify/auth/username', { username: 'wrong@example.com' });
    assert.equal(badUser.status, 401);
    const okUser = await postJson(visit, srv.origin, '/api/spotify/auth/username', { username: spotify.DEFAULT_CREDENTIALS.email });
    assert.equal(okUser.status, 200);
    const premature = await postJson(visit, srv.origin, '/__control/verify', { taskId: 'spotify-logout' });
    assert.equal(premature.data.passed, false);
    const missingPassword = await postJson(visit, srv.origin, '/api/spotify/auth/login', { username: spotify.DEFAULT_CREDENTIALS.email });
    assert.equal(missingPassword.status, 401);
    const badPass = await postJson(visit, srv.origin, '/api/spotify/auth/login', {
      username: spotify.DEFAULT_CREDENTIALS.email,
      password: 'nope',
    });
    assert.equal(badPass.status, 401);
    const okLogin = await postJson(visit, srv.origin, '/api/spotify/auth/login', {
      username: spotify.DEFAULT_CREDENTIALS.email,
      password: spotify.DEFAULT_CREDENTIALS.password,
    });
    assert.equal(okLogin.status, 200);
    assert.equal(okLogin.data.state.signedIn, true);
    assert.match(okLogin.headers.get('set-cookie') || '', /HttpOnly/i);

    const completedPlaylist = async () => {
      const result = await postJson(visit, srv.origin, '/__control/verify', { taskId: 'spotify-search-play-like-playlist' });
      assert.equal(result.status, 200);
      return result.data.passed;
    };
    const update = patch => postJson(visit, srv.origin, '/api/spotify/player', patch);
    assert.equal((await update({ trackId: 'unknown', playing: true })).status, 400);
    await postJson(visit, srv.origin, '/api/spotify/search', { query: 'gentle rain' });
    const playRes = await postJson(visit, srv.origin, '/api/spotify/player', { trackId: 'tr-4', playing: true, volume: 75, muted: false });
    assert.equal(playRes.status, 200);
    assert.equal(playRes.data.player.playing, true);
    assert.equal((await update({ playing: false })).data.player.playing, false);
    assert.equal((await update({ playing: true })).data.player.playing, true);
    await postJson(visit, srv.origin, '/api/spotify/player', { positionSec: 45, muted: true });
    await postJson(visit, srv.origin, '/api/spotify/player', { muted: false, volume: 90, shuffle: true, repeat: 'context' });

    const likeRes = await postJson(visit, srv.origin, '/api/spotify/like', { trackId: 'tr-4' });
    assert.equal(likeRes.status, 200);
    assert.equal(likeRes.data.liked, true);

    const beforeAdding = await postJson(visit, srv.origin, '/__control/verify', { taskId: 'spotify-search-play-like-playlist' });
    assert.equal(beforeAdding.data.passed, false);
    const created = await postJson(visit, srv.origin, '/api/spotify/playlists/create', { trackId: 'tr-4' });
    assert.equal(created.status, 200);
    const plId = created.data.playlist.id;

    const beforeRenaming = await postJson(visit, srv.origin, '/__control/verify', { taskId: 'spotify-create-rename-playlist' });
    assert.equal(beforeRenaming.data.passed, false);
    const edited = await postJson(visit, srv.origin, '/api/spotify/playlists/edit', {
      id: plId,
      name: 'Afternoon Calm',
      description: 'Piano & rain tracks',
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.data.playlist.name, 'Afternoon Calm');

    const added = await postJson(visit, srv.origin, '/api/spotify/playlists/add-track', { playlistId: plId, trackId: 'tr-5' });
    assert.equal(added.status, 200);
    assert.equal(added.data.playlist.trackIds.includes('tr-5'), true);

    const removed = await postJson(visit, srv.origin, '/api/spotify/playlists/remove-track', { playlistId: plId, trackId: 'tr-5' });
    assert.equal(removed.status, 200);
    assert.equal(removed.data.playlist.trackIds.includes('tr-5'), false);

    assert.equal(await completedPlaylist(), false);
    assert.equal((await update({ volume: 65 })).data.player.volume, 65);
    const v1 = await postJson(visit, srv.origin, '/__control/verify', { taskId: 'spotify-search-play-like-playlist' });
    assert.equal(v1.data.passed, true);
    const v2 = await postJson(visit, srv.origin, '/__control/verify', { taskId: 'spotify-create-rename-playlist' });
    assert.equal(v2.data.passed, true);

    const locked = await postJson(visit, srv.origin, '/api/spotify/playlists/add-track', { playlistId: 'pl-peaceful-piano', trackId: 'tr-5' });
    assert.equal(locked.status, 400);
    const removedTarget = await postJson(visit, srv.origin, '/api/spotify/playlists/remove-track', { playlistId: plId, trackId: 'tr-4' });
    assert.deepEqual(removedTarget.data.playlist.trackIds, []);
    assert.equal(await completedPlaylist(), false);
    const restored = await postJson(visit, srv.origin, '/api/spotify/playlists/add-track', { playlistId: plId, trackId: 'tr-4' });
    assert.deepEqual(restored.data.playlist.trackIds, ['tr-4']);
    assert.equal(await completedPlaylist(), true);
    await postJson(visit, srv.origin, '/api/spotify/like', { trackId: 'tr-4' });
    await postJson(visit, srv.origin, '/api/spotify/like', { trackId: 'tr-5' });
    assert.equal(await completedPlaylist(), false);
    await postJson(visit, srv.origin, '/api/spotify/like', { trackId: 'tr-4' });
    assert.equal(await completedPlaylist(), true);
    await postJson(visit, srv.origin, '/api/spotify/search', { query: 'relaxing piano' });
    assert.equal(await completedPlaylist(), false);
    await postJson(visit, srv.origin, '/api/spotify/search', { query: 'gentle rain' });
    await postJson(visit, srv.origin, '/api/spotify/playlists/add-track', { playlistId: plId, trackId: 'tr-1' });
    assert.equal((await update({ trackId: 'tr-1', playing: true })).status, 200);
    assert.equal(await completedPlaylist(), false);

    const stub = await visit(`${srv.origin}/stub/premium`);
    assert.equal(stub.status, 200);
    const snap = await (await visit(`${srv.origin}/__control/state`)).json();
    assert.equal(snap.state.wrongTurns.length, 1);
    assert.equal(snap.state.wrongTurns[0].slug, 'premium');

    const logoutRes = await visit(`${srv.origin}/logout`, { redirect: 'manual' });
    assert.equal(logoutRes.status, 302);
    const afterOut = await (await visit(`${srv.origin}/__control/state`)).json();
    assert.equal(afterOut.state.signedIn, false);
    const completed = await postJson(visit, srv.origin, '/__control/verify', { taskId: 'spotify-logout' });
    assert.equal(completed.data.passed, true);
  } finally {
    await srv.close();
  }
});

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
test('Spotify twin fixes homeHref stub, removes inline onclick, shows empty state for 0-match search, and wires playlist save and more buttons', async () => {
  const srv = await startTwinServer({ site: spotify });
  const visit = browserClient(srv.origin);
  try {
    const stub = await visit(`${srv.origin}/stub/premium`);
    assert.equal(stub.status, 200);
    assert.match(await stub.text(), /href="\/"/);

    const jsRes = await visit(`${srv.origin}/spotify-assets/spotify.js`);
    assert.equal(jsRes.status, 200);
    assert.doesNotMatch(await jsRes.text(), /\bonclick=/i);

    const signedOutPage = await mountTwinPage(srv.origin, '/', visit);
    try {
      const signupBtn = await signedOutPage.waitFor(() => signedOutPage.document.querySelector('[data-testid="signup-button"]'));
      assert.equal(signupBtn.getAttribute('onclick'), null);
      signupBtn.click();
      assert.deepEqual(signedOutPage.navLog, ['/stub/signup']);
    } finally {
      await signedOutPage.close();
    }

    const emptySearchPage = await mountTwinPage(srv.origin, '/search/zzzz-no-such-track-999', visit);
    try {
      const emptyState = await emptySearchPage.waitFor(() => emptySearchPage.document.querySelector('[data-testid="search-empty-state"]'));
      assert.match(emptyState.textContent || '', /No results found/);
      assert.equal(emptySearchPage.document.querySelectorAll('[data-testid="tracklist-row"]').length, 0);
      assert.equal(emptySearchPage.document.querySelector('[data-testid="top-result-card"]'), null);
    } finally {
      await emptySearchPage.close();
    }

    const okLogin = await postJson(visit, srv.origin, '/api/spotify/auth/login', {
      username: spotify.DEFAULT_CREDENTIALS.email,
      password: spotify.DEFAULT_CREDENTIALS.password,
    });
    assert.equal(okLogin.status, 200);

    const plPage = await mountTwinPage(srv.origin, '/playlist/pl-peaceful-piano', visit);
    try {
      const saveBtn = await plPage.waitFor(() => plPage.document.getElementById('pl-save-lib-btn'));
      assert.equal(saveBtn.getAttribute('aria-checked'), 'true');
      saveBtn.click();
      await plPage.waitFor(() => plPage.document.getElementById('pl-save-lib-btn')?.getAttribute('aria-checked') === 'false');
      const afterUnsave = await (await visit(`${srv.origin}/__control/state`)).json();
      assert.equal(afterUnsave.state.playlists.find((p) => p.id === 'pl-peaceful-piano').savedToLibrary, false);

      plPage.document.getElementById('pl-save-lib-btn').click();
      await plPage.waitFor(() => plPage.document.getElementById('pl-save-lib-btn')?.getAttribute('aria-checked') === 'true');

      plPage.document.getElementById('pl-more-btn').click();
      const copyItem = await plPage.waitFor(() => plPage.document.getElementById('pl-ctx-copy'));
      assert.equal(plPage.document.getElementById('context-menu').hidden, false);
      copyItem.click();
      await plPage.waitFor(() => plPage.copied.length === 1);
      assert.match(plPage.copied[0], /\/playlist\/pl-peaceful-piano/);
    } finally {
      await plPage.close();
    }
  } finally {
    await srv.close();
  }
});
