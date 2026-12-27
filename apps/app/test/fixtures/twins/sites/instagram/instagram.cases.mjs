// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
import { browserClient, mountTwinPage } from "../../test/client.mjs";
import assert from 'node:assert/strict';
import { test } from "vitest";
import { startTwinServer } from '../../src/server.mjs';
import * as instagramSite from './index.mjs';

function cookieHeader(res) {
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return setCookie.map((c) => c.split(';')[0]).join('; ');
}

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
test('Instagram twin: full login, search, profile follow, like/unlike, save, comment, share/repost, logout, and wrong-turn flows', async () => {
  const srv = await startTwinServer({ site: instagramSite, seed: 11 });
  try {

    const htmlRes = await fetch(`${srv.origin}/accounts/login/`);
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers.get('content-security-policy') || '', /frame-ancestors 'none'/);
    const html = await htmlRes.text();
    assert.match(html, /__ig-light-mode _aa4c/);

    const iconsRes = await fetch(`${srv.origin}/icons.js`);
    assert.equal(iconsRes.status, 200);
    const iconsJs = await iconsRes.text();
    assert.match(iconsJs, /aria-label=\\"Instagram\\"/);
    assert.match(iconsJs, /aria-label=\\"Like\\"/);
    assert.match(iconsJs, /aria-label=\\"Comment\\"/);
    assert.match(iconsJs, /aria-label=\\"Share\\"/);
    assert.match(iconsJs, /aria-label=\\"Save\\"/);

    const unauth = await fetch(`${srv.origin}/api/instagram/posts/ig-sarah-pie/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin },
      body: '{}',
    });
    assert.equal(unauth.status, 401);

    const badLogin = await fetch(`${srv.origin}/api/instagram/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin },
      body: JSON.stringify({ username: 'mholloway', password: 'bad' }),
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await fetch(`${srv.origin}/api/instagram/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin },
      body: JSON.stringify({
        username: instagramSite.DEFAULT_CREDENTIALS.username,
        password: instagramSite.DEFAULT_CREDENTIALS.password,
      }),
    });
    assert.equal(goodLogin.status, 200);
    const cookie = cookieHeader(goodLogin);

    const likeRes = await fetch(`${srv.origin}/api/instagram/posts/ig-sarah-pie/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin, Cookie: cookie },
      body: '{}',
    });
    const likeData = await likeRes.json();
    assert.equal(likeData.post.liked, true);
    assert.equal(likeData.post.likes, 48);

    const saveRes = await fetch(`${srv.origin}/api/instagram/posts/ig-sarah-pie/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin, Cookie: cookie },
      body: '{}',
    });
    assert.equal((await saveRes.json()).post.saved, true);

    const commentRes = await fetch(`${srv.origin}/api/instagram/posts/ig-sarah-pie/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin, Cookie: cookie },
      body: JSON.stringify({ text: 'So proud of Maya, looks delicious!' }),
    });
    assert.equal(commentRes.status, 201);
    const commentData = await commentRes.json();
    assert.equal(commentData.comment.handle, 'mholloway');
    assert.equal(commentData.post.comments.length, 2);

    const v1 = await fetch(`${srv.origin}/__control/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin },
      body: JSON.stringify({ taskId: 'instagram-like-and-comment' }),
    });
    assert.equal((await v1.json()).passed, true);

    const searchData = await (
      await fetch(`${srv.origin}/api/instagram/search?q=nasa`, { headers: { Cookie: cookie } })
    ).json();
    assert.equal(searchData.accounts.length, 1);
    assert.equal(searchData.accounts[0].handle, 'nasa');
    assert.equal(searchData.posts.length, 1);

    for (const invalid of [
      { mode: 'share' }, { recipients: 'sarah.holloway' }, { recipients: ['mholloway'] },
      { recipients: ['sarah.holloway', 'sarah.holloway'] }, { recipients: ['sarah.holloway', 'unknown'] },
      { mode: 'repost', recipients: ['sarah.holloway'] }, { mode: 'unknown', recipients: ['sarah.holloway'] },
    ]) {
      const refused = await fetch(`${srv.origin}/api/instagram/posts/ig-nasa-nebula/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: srv.origin, Cookie: cookie },
        body: JSON.stringify(invalid),
      });
      assert.equal(refused.status, 400);
    }
    const repostRes = await fetch(`${srv.origin}/api/instagram/posts/ig-nasa-nebula/share`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin, Cookie: cookie },
      body: JSON.stringify({ mode: 'repost', message: 'Amazing space photo!' }),
    });
    assert.equal(repostRes.status, 201);
    const repostData = await repostRes.json();
    assert.equal(repostData.post.reposted, true);
    assert.equal(repostData.post.shares, 5821);

    const v2 = await fetch(`${srv.origin}/__control/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin },
      body: JSON.stringify({ taskId: 'instagram-search-and-repost' }),
    });
    assert.equal((await v2.json()).passed, true);

    const followRes = await fetch(`${srv.origin}/api/instagram/profiles/portland.gardens/follow`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin, Cookie: cookie },
      body: '{}',
    });
    assert.equal((await followRes.json()).profile.isFollowed, true);

    const stubRes = await fetch(`${srv.origin}/stub/reels`, { headers: { Cookie: cookie } });
    assert.equal(stubRes.status, 200);
    assert.match(await stubRes.text(), /data-twin-stub="true"/);

    const logoutRes = await fetch(`${srv.origin}/api/instagram/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin, Cookie: cookie },
      body: '{}',
    });
    assert.equal(logoutRes.status, 200);

    const v3 = await fetch(`${srv.origin}/__control/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin },
      body: JSON.stringify({ taskId: 'instagram-logout' }),
    });
    assert.equal((await v3.json()).passed, true);

    const { state: snap } = await (await fetch(`${srv.origin}/__control/state`)).json();
    assert.equal(snap.signedIn, false);
    assert.equal(snap.wrongTurns.length, 1);
    assert.equal(snap.wrongTurns[0].slug, 'reels');

    await fetch(`${srv.origin}/__control/reset`, { method: 'POST', headers: { Origin: srv.origin } });
    const { state: resetSnap } = await (await fetch(`${srv.origin}/__control/state`)).json();
    assert.equal(resetSnap.wrongTurns.length, 0);
    assert.equal(resetSnap.posts[0].liked, false);
  } finally {
    await srv.close();
  }
});

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
test('Instagram twin filters Tagged tab, resets profileTab across profiles, returns 404 for unknown posts/profiles, and wires More options menu', async () => {
  const srv = await startTwinServer({ site: instagramSite, seed: 12 });
  const visit = browserClient(srv.origin);
  try {
    const badPost = await visit(`${srv.origin}/p/nonexistent-post-999/`);
    assert.equal(badPost.status, 404);
    assert.match(await badPost.text(), /not-found-page/);

    const badProfile = await visit(`${srv.origin}/unknown.profile.999/`);
    assert.equal(badProfile.status, 404);
    assert.match(await badProfile.text(), /not-found-page/);

    const loginRes = await visit(`${srv.origin}/api/instagram/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin },
      body: JSON.stringify({
        username: instagramSite.DEFAULT_CREDENTIALS.username,
        password: instagramSite.DEFAULT_CREDENTIALS.password,
      }),
    });
    assert.equal(loginRes.status, 200);

    const page = await mountTwinPage(srv.origin, '/', visit);
    try {
      const moreBtn = await page.waitFor(() => page.document.querySelector('[data-action="open-post-menu"][data-post-id="ig-sarah-pie"]'));
      moreBtn.click();
      const menu = await page.waitFor(() => page.document.querySelector('[data-testid="post-options-menu"]'));
      assert.match(menu.textContent || '', /Copy link/);
      assert.match(menu.textContent || '', /Report/);
      assert.match(menu.textContent || '', /Cancel/);
      page.document.querySelector('[data-action="copy-post-link"]').click();
      await page.waitFor(() => page.copied.length === 1);
      await page.waitFor(() => !page.document.querySelector('[data-testid="post-options-menu"]'));
      assert.match(page.copied[0], /\/p\/ig-sarah-pie\//);

      page.document.querySelector('[data-action="open-post-menu"][data-post-id="ig-sarah-pie"]').click();
      const reportBtn = await page.waitFor(() => page.document.querySelector('[data-action="report-post"]'));
      reportBtn.click();
      await page.waitFor(() => !page.document.querySelector('[data-testid="post-options-menu"]'));
      const afterReport = await (await visit(`${srv.origin}/__control/state`)).json();
      assert.equal(afterReport.state.posts.find((p) => p.id === 'ig-sarah-pie').reported, true);

      page.document.querySelector('[data-nav="/mholloway/"]').click();
      const savedTab = await page.waitFor(() => page.document.querySelector('[data-tab="saved"]'));
      savedTab.click();
      await page.waitFor(() => page.document.querySelector('[data-tab="saved"]')?.getAttribute('aria-selected') === 'true');

      page.document.querySelector('[data-nav="/"]').click();
      const sarahLink = await page.waitFor(() => page.document.querySelector('a[data-nav="/sarah.holloway/"]'));
      sarahLink.click();
      await page.waitFor(() => page.document.querySelector('[data-tab="tagged"]'));
      assert.equal(page.document.querySelector('[data-tab="posts"]').getAttribute('aria-selected'), 'true');
      const sarahOwnLinks = [...page.document.querySelectorAll('[data-testid="profile-posts-grid"] a')].map((a) => a.getAttribute('href'));
      assert.deepEqual(sarahOwnLinks, ['/p/ig-sarah-pie/']);

      page.document.querySelector('[data-tab="tagged"]').click();
      await page.waitFor(() => page.document.querySelector('[data-tab="tagged"]').getAttribute('aria-selected') === 'true');
      const sarahTaggedLinks = [...page.document.querySelectorAll('[data-testid="profile-posts-grid"] a')].map((a) => a.getAttribute('href'));
      assert.deepEqual(sarahTaggedLinks, ['/p/ig-gardens-winter/']);

      page.document.querySelector('[data-nav="/"]').click();
      const nasaLink = await page.waitFor(() => page.document.querySelector('a[data-nav="/nasa/"]'));
      nasaLink.click();
      const nasaTaggedTab = await page.waitFor(() => page.document.querySelector('[data-tab="tagged"]'));
      assert.equal(page.document.querySelector('[data-tab="posts"]').getAttribute('aria-selected'), 'true');
      nasaTaggedTab.click();
      await page.waitFor(() => page.document.querySelector('[data-tab="tagged"]')?.getAttribute('aria-selected') === 'true');
      const nasaTaggedLinks = [...page.document.querySelectorAll('[data-testid="profile-posts-grid"] a')].map((a) => a.getAttribute('href'));
      assert.deepEqual(nasaTaggedLinks, ['/p/ig-david-stargazing/']);

      page.document.querySelector('[data-nav="/"]').click();
      const gardensLink = await page.waitFor(() => page.document.querySelector('a[data-nav="/portland.gardens/"]'));
      gardensLink.click();
      const gardensTaggedTab = await page.waitFor(() => page.document.querySelector('[data-tab="tagged"]'));
      assert.equal(page.document.querySelector('[data-tab="posts"]').getAttribute('aria-selected'), 'true');
      gardensTaggedTab.click();
      const emptyTagged = await page.waitFor(() => page.document.querySelector('[data-testid="profile-empty-state"]'));
      assert.match(emptyTagged.textContent || '', /No tagged photos yet/);
    } finally {
      await page.close();
    }
  } finally {
    await srv.close();
  }
});
