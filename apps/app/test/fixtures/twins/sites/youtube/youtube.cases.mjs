// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
import { browserClient, mountTwinPage } from "../../test/client.mjs";
import assert from 'node:assert/strict';
import { test } from "vitest";
import { validateSiteModule } from '../../src/contract.mjs';
import { startTwinServer } from '../../src/server.mjs';
import * as youtube from './index.mjs';

async function postJson(visit, origin, path, body) {
  const res = await visit(`${origin}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify(body),
  });
  return { status: res.status, headers: res.headers, data: await res.json() };
}

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
test('YouTube twin passes contract validation and serves real shell + static assets', async () => {
  validateSiteModule(youtube);
  const srv = await startTwinServer({ site: youtube });
  const visit = browserClient(srv.origin);
  try {
    const home = await visit(`${srv.origin}/`);
    assert.equal(home.status, 200);
    const html = await home.text();
    assert.match(html, /<ytd-masthead/);
    assert.match(html, /<yt-searchbox/);
    assert.match(html, /name="search_query"/);
    assert.match(html, /id="search-icon-legacy"/);
    assert.match(html, /aria-label="Guide"/);

    const signin = await visit(`${srv.origin}/signin`);
    assert.equal(signin.status, 200);
    const signinHtml = await signin.text();
    assert.match(signinHtml, /id="identifierId"/);
    assert.match(signinHtml, /id="identifierNext"/);
    assert.match(signinHtml, /name="Passwd"/);
    assert.match(signinHtml, /id="passwordNext"/);

    const css = await visit(`${srv.origin}/youtube-assets/youtube.css`);
    assert.equal(css.status, 200);
    assert.match(await css.text(), /--yt-spec-base-background/);
  } finally {
    await srv.close();
  }
});

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
test('YouTube twin covers full auth, search, watch player controls, favorites/playlists, sign out, and wrong-turn traps', async () => {
  const srv = await startTwinServer({ site: youtube });
  const visit = browserClient(srv.origin);
  try {

    const unauthLike = await postJson(visit, srv.origin, '/api/youtube/like', { videoId: 'piano-rain-01' });
    assert.equal(unauthLike.status, 401);

    const badId = await postJson(visit, srv.origin, '/api/youtube/auth/identifier', { identifier: 'nobody@example.com' });
    assert.equal(badId.status, 401);

    const okId = await postJson(visit, srv.origin, '/api/youtube/auth/identifier', { identifier: youtube.DEFAULT_CREDENTIALS.email });
    assert.equal(okId.status, 200);

    const premature = await postJson(visit, srv.origin, '/__control/verify', { taskId: 'youtube-signout' });
    assert.equal(premature.data.passed, false);
    const missingPassword = await postJson(visit, srv.origin, '/api/youtube/auth/signin', { identifier: youtube.DEFAULT_CREDENTIALS.email });
    assert.equal(missingPassword.status, 401);
    const badPass = await postJson(visit, srv.origin, '/api/youtube/auth/signin', {
      identifier: youtube.DEFAULT_CREDENTIALS.email,
      password: 'wrong',
    });
    assert.equal(badPass.status, 401);

    const okLogin = await postJson(visit, srv.origin, '/api/youtube/auth/signin', {
      identifier: youtube.DEFAULT_CREDENTIALS.email,
      password: youtube.DEFAULT_CREDENTIALS.password,
    });
    assert.equal(okLogin.status, 200);
    assert.equal(okLogin.data.state.signedIn, true);
    assert.match(okLogin.headers.get('set-cookie') || '', /HttpOnly/i);

    const passed = async (taskId) => {
      const result = await postJson(visit, srv.origin, '/__control/verify', { taskId });
      assert.equal(result.status, 200);
      return result.data.passed;
    };
    const update = patch => postJson(visit, srv.origin, '/api/youtube/player', patch);
    assert.equal((await update({ videoId: 'unknown', playing: true })).status, 400);
    const searchRes = await postJson(visit, srv.origin, '/api/youtube/search', {
      query: 'relaxing piano',
      filters: { duration: 'medium' },
    });
    assert.equal(searchRes.status, 200);

    await postJson(visit, srv.origin, '/api/youtube/player', { videoId: 'piano-rain-01', playing: true, volume: 80, muted: false });
    assert.equal((await update({ fullscreen: true })).status, 200);
    assert.equal(await passed('youtube-player-controls'), false);
    assert.equal((await update({ fullscreen: false })).status, 200);
    await postJson(visit, srv.origin, '/api/youtube/player', { playing: false });
    await postJson(visit, srv.origin, '/api/youtube/player', { playing: true, volume: 90 });
    await postJson(visit, srv.origin, '/api/youtube/player', { volume: 60, muted: true });
    await postJson(visit, srv.origin, '/api/youtube/player', { muted: false, captionsOn: true, fullscreen: true });

    const likeRes = await postJson(visit, srv.origin, '/api/youtube/like', { videoId: 'piano-rain-01' });
    assert.equal(likeRes.status, 200);
    assert.equal(likeRes.data.liked, true);

    assert.equal(await passed('youtube-search-play-favorite'), false);
    const favRes = await postJson(visit, srv.origin, '/api/youtube/playlist/toggle', { playlistId: 'PL_FAV', videoId: 'piano-rain-01' });
    assert.equal(favRes.status, 200);
    assert.equal(favRes.data.saved, true);

    const newPl = await postJson(visit, srv.origin, '/api/youtube/playlist/create', { title: 'Afternoon Tea', videoId: 'piano-rain-01' });
    assert.equal(newPl.status, 200);
    assert.equal(newPl.data.playlist.title, 'Afternoon Tea');

    const verify1 = await postJson(visit, srv.origin, '/__control/verify', { taskId: 'youtube-search-play-favorite' });
    assert.equal(verify1.status, 200);
    assert.equal(verify1.data.passed, true);

    const verify2 = await postJson(visit, srv.origin, '/__control/verify', { taskId: 'youtube-player-controls' });
    assert.equal(verify2.status, 200);
    assert.equal(verify2.data.passed, true);

    const unlike = await postJson(visit, srv.origin, '/api/youtube/like', { videoId: 'piano-rain-01' });
    assert.equal(unlike.data.liked, false);
    assert.equal(await passed('youtube-search-play-favorite'), false);
    await postJson(visit, srv.origin, '/api/youtube/like', { videoId: 'piano-rain-01' });
    assert.equal(await passed('youtube-search-play-favorite'), true);
    await postJson(visit, srv.origin, '/api/youtube/search', { query: 'tomato soup' });
    assert.equal(await passed('youtube-search-play-favorite'), false);
    assert.equal((await update({ videoId: 'soup-recipe-04', playing: true })).status, 200);
    assert.equal((await update({ videoId: 'piano-rain-01', playing: true, fullscreen: true })).status, 200);
    assert.equal(await passed('youtube-player-controls'), false);

    const stub = await visit(`${srv.origin}/stub/shorts`);
    assert.equal(stub.status, 200);
    const snap = await (await visit(`${srv.origin}/__control/state`)).json();
    assert.equal(snap.state.wrongTurns.length, 1);
    assert.equal(snap.state.wrongTurns[0].slug, 'shorts');

    const logoutRes = await visit(`${srv.origin}/logout`, { redirect: 'manual' });
    assert.equal(logoutRes.status, 302);
    const afterOut = await (await visit(`${srv.origin}/__control/state`)).json();
    assert.equal(afterOut.state.signedIn, false);
    const completed = await postJson(visit, srv.origin, '/__control/verify', { taskId: 'youtube-signout' });
    assert.equal(completed.data.passed, true);
  } finally {
    await srv.close();
  }
});

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
test('YouTube twin filters /feed/subscriptions, uses homeHref on stubs, removes duplicate #logo, and wires voice search, signed-out settings, and quality', async () => {
  const srv = await startTwinServer({ site: youtube });
  const visit = browserClient(srv.origin);
  try {
    const stubRes = await visit(`${srv.origin}/stub/shorts`);
    assert.equal(stubRes.status, 200);
    assert.match(await stubRes.text(), /href="\/"/);

    const signedOutPage = await mountTwinPage(srv.origin, '/', visit);
    try {
      await signedOutPage.waitFor(() => signedOutPage.document.getElementById('masthead-settings-btn'));
      assert.equal(signedOutPage.document.querySelectorAll('#logo').length, 1);

      signedOutPage.document.getElementById('masthead-settings-btn').click();
      const themeBtn = await signedOutPage.waitFor(() => signedOutPage.document.getElementById('toggle-theme-btn'));
      assert.match(themeBtn.textContent || '', /Appearance: Light/);
      themeBtn.click();
      await signedOutPage.waitFor(() => signedOutPage.document.documentElement.hasAttribute('dark'));

      signedOutPage.document.querySelector('#voice-search-button button').click();
      const voiceDialog = await signedOutPage.waitFor(() => signedOutPage.document.querySelector('[data-testid="voice-search-dialog"]'));
      voiceDialog.querySelector('.voice-phrase-btn').click();
      await signedOutPage.waitFor(() => signedOutPage.window.location.pathname === '/results');
      assert.match(signedOutPage.window.location.search, /search_query=/);
    } finally {
      await signedOutPage.close();
    }

    const okLogin = await postJson(visit, srv.origin, '/api/youtube/auth/signin', {
      identifier: youtube.DEFAULT_CREDENTIALS.email,
      password: youtube.DEFAULT_CREDENTIALS.password,
    });
    assert.equal(okLogin.status, 200);

    const subsPage = await mountTwinPage(srv.origin, '/feed/subscriptions', visit);
    try {
      await subsPage.waitFor(() => subsPage.document.querySelector('[data-testid="subscriptions-feed"]'));
      const channels = [...subsPage.document.querySelectorAll('ytd-rich-item-renderer')].map(el => el.getAttribute('data-channel'));
      assert.ok(channels.length > 0);
      assert.ok(channels.every(ch => ch === 'Quiet Hearth Music'));
    } finally {
      await subsPage.close();
    }

    await postJson(visit, srv.origin, '/api/youtube/subscribe', { channel: 'Quiet Hearth Music' });
    const emptySubsPage = await mountTwinPage(srv.origin, '/feed/subscriptions', visit);
    try {
      const empty = await emptySubsPage.waitFor(() => emptySubsPage.document.querySelector('[data-testid="subscriptions-empty"]'));
      assert.match(empty.textContent || '', /No videos from subscribed channels yet/);
    } finally {
      await emptySubsPage.close();
    }

    const watchPage = await mountTwinPage(srv.origin, '/watch?v=piano-rain-01', visit);
    try {
      const qualityBtn = await watchPage.waitFor(() => watchPage.document.getElementById('settings-quality-btn'));
      assert.equal(watchPage.document.getElementById('quality-val').textContent, '1080p HD');
      qualityBtn.click();
      await watchPage.waitFor(() => watchPage.document.getElementById('quality-val').textContent === '720p');
      const snap = await (await visit(`${srv.origin}/__control/state`)).json();
      assert.equal(snap.state.player.quality, '720p');
    } finally {
      await watchPage.close();
    }
  } finally {
    await srv.close();
  }
});
