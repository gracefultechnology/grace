// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the seven default web apps"
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { startTwinServer } from '../../src/server.mjs';
import * as instagramSite from './index.mjs';

function cookieHeader(res) {
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return setCookie.map((c) => c.split(';')[0]).join('; ');
}

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the seven default web apps"
test('Instagram twin: full login, search, profile follow, like/unlike, save, comment, share/repost, logout, and wrong-turn flows', async () => {
  const srv = await startTwinServer({ site: instagramSite, seed: 11 });
  try {
    // 1. HTML/CSS/JS/Icons assets & CSP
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

    // 2. Unauthenticated guard
    const unauth = await fetch(`${srv.origin}/api/instagram/posts/ig-sarah-pie/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin },
      body: '{}',
    });
    assert.equal(unauth.status, 401);

    // 3. Invalid login rejected
    const badLogin = await fetch(`${srv.origin}/api/instagram/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin },
      body: JSON.stringify({ username: 'mholloway', password: 'bad' }),
    });
    assert.equal(badLogin.status, 401);

    // 4. Valid login (accepts username OR email)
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

    // 5. Like & Save toggles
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

    // 6. Post comment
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

    // 7. Search accounts & posts
    const searchData = await (
      await fetch(`${srv.origin}/api/instagram/search?q=nasa`, { headers: { Cookie: cookie } })
    ).json();
    assert.equal(searchData.accounts.length, 1);
    assert.equal(searchData.accounts[0].handle, 'nasa');
    assert.equal(searchData.posts.length, 1);

    // 8. Share / Repost post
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

    // 9. Follow toggle on profile
    const followRes = await fetch(`${srv.origin}/api/instagram/profiles/portland.gardens/follow`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin, Cookie: cookie },
      body: '{}',
    });
    assert.equal((await followRes.json()).profile.isFollowed, true);

    // 10. Wrong-turn stub logging
    const stubRes = await fetch(`${srv.origin}/stub/reels`, { headers: { Cookie: cookie } });
    assert.equal(stubRes.status, 200);
    assert.match(await stubRes.text(), /data-twin-stub="true"/);

    // 11. Logout + verify task 3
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

    // 12. Reset
    await fetch(`${srv.origin}/__control/reset`, { method: 'POST', headers: { Origin: srv.origin } });
    const { state: resetSnap } = await (await fetch(`${srv.origin}/__control/state`)).json();
    assert.equal(resetSnap.wrongTurns.length, 0);
    assert.equal(resetSnap.posts[0].liked, false);
  } finally {
    await srv.close();
  }
});
