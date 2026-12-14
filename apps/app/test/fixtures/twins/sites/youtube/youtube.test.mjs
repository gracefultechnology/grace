// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the seven default web apps"
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { validateSiteModule } from '../../src/contract.mjs';
import { startTwinServer } from '../../src/server.mjs';
import * as youtube from './index.mjs';

async function postJson(origin, path, body) {
  const res = await fetch(`${origin}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify(body),
  });
  return { status: res.status, headers: res.headers, data: await res.json() };
}

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the seven default web apps"
test('YouTube twin passes contract validation and serves real shell + static assets', async () => {
  validateSiteModule(youtube);
  const srv = await startTwinServer({ site: youtube });
  try {
    const home = await fetch(`${srv.origin}/`);
    assert.equal(home.status, 200);
    const html = await home.text();
    assert.match(html, /<ytd-masthead/);
    assert.match(html, /<yt-searchbox/);
    assert.match(html, /name="search_query"/);
    assert.match(html, /id="search-icon-legacy"/);
    assert.match(html, /aria-label="Guide"/);

    const signin = await fetch(`${srv.origin}/signin`);
    assert.equal(signin.status, 200);
    const signinHtml = await signin.text();
    assert.match(signinHtml, /id="identifierId"/);
    assert.match(signinHtml, /id="identifierNext"/);
    assert.match(signinHtml, /name="Passwd"/);
    assert.match(signinHtml, /id="passwordNext"/);

    const css = await fetch(`${srv.origin}/youtube-assets/youtube.css`);
    assert.equal(css.status, 200);
    assert.match(await css.text(), /--yt-spec-base-background/);
  } finally {
    await srv.close();
  }
});

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the seven default web apps"
test('YouTube twin covers full auth, search, watch player controls, favorites/playlists, sign out, and wrong-turn traps', async () => {
  const srv = await startTwinServer({ site: youtube });
  try {
    // Signed-out like is rejected with 401
    const unauthLike = await postJson(srv.origin, '/api/youtube/like', { videoId: 'piano-rain-01' });
    assert.equal(unauthLike.status, 401);

    // 2-step Google Sign-In
    const badId = await postJson(srv.origin, '/api/youtube/auth/identifier', { identifier: 'nobody@example.com' });
    assert.equal(badId.status, 401);

    const okId = await postJson(srv.origin, '/api/youtube/auth/identifier', { identifier: youtube.DEFAULT_CREDENTIALS.email });
    assert.equal(okId.status, 200);

    const badPass = await postJson(srv.origin, '/api/youtube/auth/signin', {
      identifier: youtube.DEFAULT_CREDENTIALS.email,
      password: 'wrong',
    });
    assert.equal(badPass.status, 401);

    const okLogin = await postJson(srv.origin, '/api/youtube/auth/signin', {
      identifier: youtube.DEFAULT_CREDENTIALS.email,
      password: youtube.DEFAULT_CREDENTIALS.password,
    });
    assert.equal(okLogin.status, 200);
    assert.equal(okLogin.data.state.signedIn, true);
    assert.match(okLogin.headers.get('set-cookie') || '', /HttpOnly/i);

    // Search + filter
    const searchRes = await postJson(srv.origin, '/api/youtube/search', {
      query: 'relaxing piano',
      filters: { duration: 'medium' },
    });
    assert.equal(searchRes.status, 200);

    // Watch + play/pause + vol up/down + mute/unmute + captions + fullscreen
    await postJson(srv.origin, '/api/youtube/player', { videoId: 'piano-rain-01', playing: true, volume: 80, muted: false });
    await postJson(srv.origin, '/api/youtube/player', { playing: false });
    await postJson(srv.origin, '/api/youtube/player', { playing: true, volume: 90 });
    await postJson(srv.origin, '/api/youtube/player', { volume: 60, muted: true });
    await postJson(srv.origin, '/api/youtube/player', { muted: false, captionsOn: true, fullscreen: true });

    // Like & Add to Favorites + Create new playlist
    const likeRes = await postJson(srv.origin, '/api/youtube/like', { videoId: 'piano-rain-01' });
    assert.equal(likeRes.status, 200);
    assert.equal(likeRes.data.liked, true);

    const favRes = await postJson(srv.origin, '/api/youtube/playlist/toggle', { playlistId: 'PL_FAV', videoId: 'piano-rain-01' });
    assert.equal(favRes.status, 200);
    assert.equal(favRes.data.saved, true);

    const newPl = await postJson(srv.origin, '/api/youtube/playlist/create', { title: 'Afternoon Tea', videoId: 'piano-rain-01' });
    assert.equal(newPl.status, 200);
    assert.equal(newPl.data.playlist.title, 'Afternoon Tea');

    // Verify structured task via /__control/verify
    const verify1 = await postJson(srv.origin, '/__control/verify', { taskId: 'youtube-search-play-favorite' });
    assert.equal(verify1.status, 200);
    assert.equal(verify1.data.passed, true);

    const verify2 = await postJson(srv.origin, '/__control/verify', { taskId: 'youtube-player-controls' });
    assert.equal(verify2.status, 200);
    assert.equal(verify2.data.passed, true);

    // Wrong-turn trap logging
    const stub = await fetch(`${srv.origin}/stub/shorts`);
    assert.equal(stub.status, 200);
    const snap = await (await fetch(`${srv.origin}/__control/state`)).json();
    assert.equal(snap.state.wrongTurns.length, 1);
    assert.equal(snap.state.wrongTurns[0].slug, 'shorts');

    // Sign out via /logout
    const logoutRes = await fetch(`${srv.origin}/logout`, { redirect: 'manual' });
    assert.equal(logoutRes.status, 302);
    const afterOut = await (await fetch(`${srv.origin}/__control/state`)).json();
    assert.equal(afterOut.state.signedIn, false);
  } finally {
    await srv.close();
  }
});
