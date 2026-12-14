// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the seven default web apps"
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { startTwinServer } from '../../src/server.mjs';
import * as facebookSite from './index.mjs';

function cookieHeader(res) {
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return setCookie.map((c) => c.split(';')[0]).join('; ');
}

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the seven default web apps"
test('Facebook twin: full auth, search/filter, like/unlike, comment, share, logout, and wrong-turn flows', async () => {
  const srv = await startTwinServer({ site: facebookSite, seed: 7 });
  try {
    // 1. HTML/CSS/JS shell & security headers
    const htmlRes = await fetch(`${srv.origin}/login/`);
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers.get('content-security-policy') || '', /frame-ancestors 'none'/);
    const html = await htmlRes.text();
    assert.match(html, /__fb-light-mode/);
    assert.match(html, /facebook\.js/);

    const cssRes = await fetch(`${srv.origin}/facebook.css`);
    assert.equal(cssRes.status, 200);
    const css = await cssRes.text();
    assert.match(css, /--web-wash:\s*#F2F4F7/);
    assert.match(css, /--primary-button-background:\s*#0866FF/);

    // 2. Unauthenticated API guard
    const unauthLike = await fetch(`${srv.origin}/api/facebook/posts/post-sarah-garden/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin },
      body: '{}',
    });
    assert.equal(unauthLike.status, 401);

    // 3. Bad credentials rejected
    const badLogin = await fetch(`${srv.origin}/api/facebook/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin },
      body: JSON.stringify({ email: facebookSite.DEFAULT_CREDENTIALS.email, password: 'wrong' }),
    });
    assert.equal(badLogin.status, 401);

    // 4. Valid login sets HttpOnly cookie
    const goodLogin = await fetch(`${srv.origin}/api/facebook/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin },
      body: JSON.stringify({
        email: facebookSite.DEFAULT_CREDENTIALS.email,
        password: facebookSite.DEFAULT_CREDENTIALS.password,
      }),
    });
    assert.equal(goodLogin.status, 200);
    const rawCookie = goodLogin.headers.getSetCookie().join('; ');
    assert.match(rawCookie, /HttpOnly/);
    assert.match(rawCookie, /SameSite=Lax/);
    const cookie = cookieHeader(goodLogin);

    // 5. Like & Unlike toggle
    const likeRes = await fetch(`${srv.origin}/api/facebook/posts/post-sarah-garden/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin, Cookie: cookie },
      body: '{}',
    });
    assert.equal(likeRes.status, 200);
    const likeData = await likeRes.json();
    assert.equal(likeData.post.liked, true);
    assert.equal(likeData.post.likes, 25);

    const unlikeRes = await fetch(`${srv.origin}/api/facebook/posts/post-sarah-garden/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin, Cookie: cookie },
      body: '{}',
    });
    assert.equal((await unlikeRes.json()).post.liked, false);

    // Re-like for task verification
    await fetch(`${srv.origin}/api/facebook/posts/post-sarah-garden/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin, Cookie: cookie },
      body: '{}',
    });

    // 6. Write & post comment
    const commentRes = await fetch(`${srv.origin}/api/facebook/posts/post-sarah-garden/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin, Cookie: cookie },
      body: JSON.stringify({ text: 'Those tomatoes look wonderful, thank you Leo!' }),
    });
    assert.equal(commentRes.status, 201);
    const commentData = await commentRes.json();
    assert.equal(commentData.comment.authorName, facebookSite.DEFAULT_CREDENTIALS.displayName);
    assert.equal(commentData.post.comments.length, 2);

    // Verify task 1 via /__control/verify
    const v1 = await fetch(`${srv.origin}/__control/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin },
      body: JSON.stringify({ taskId: 'facebook-like-and-comment' }),
    });
    assert.equal((await v1.json()).passed, true);

    // 7. Search & filter (People / Posts / Pages)
    const searchAll = await (
      await fetch(`${srv.origin}/api/facebook/search?q=nasa&filter=all`, { headers: { Cookie: cookie } })
    ).json();
    assert.equal(searchAll.pages.length, 1);
    assert.equal(searchAll.posts.length, 1);

    const searchPeople = await (
      await fetch(`${srv.origin}/api/facebook/search?q=sarah&filter=people`, { headers: { Cookie: cookie } })
    ).json();
    assert.equal(searchPeople.people.length, 1);
    assert.equal(searchPeople.posts.length, 0);
    assert.equal(searchPeople.pages.length, 0);

    const searchPosts = await (
      await fetch(`${srv.origin}/api/facebook/search?q=meteor&filter=posts`, { headers: { Cookie: cookie } })
    ).json();
    assert.equal(searchPosts.posts.length, 1);
    assert.equal(searchPosts.people.length, 0);

    const searchPages = await (
      await fetch(`${srv.origin}/api/facebook/search?q=riverside&filter=pages`, { headers: { Cookie: cookie } })
    ).json();
    assert.equal(searchPages.pages.length, 1);
    assert.equal(searchPages.posts.length, 0);

    // 8. Share post ("Share now")
    const shareRes = await fetch(`${srv.origin}/api/facebook/posts/post-nasa-meteor/share`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin, Cookie: cookie },
      body: JSON.stringify({ caption: 'Look outside tonight at 9 PM!' }),
    });
    assert.equal(shareRes.status, 201);
    const shareData = await shareRes.json();
    assert.equal(shareData.originalPost.shares, 1905);
    assert.equal(shareData.sharedPost.body, 'Look outside tonight at 9 PM!');

    const v2 = await fetch(`${srv.origin}/__control/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin },
      body: JSON.stringify({ taskId: 'facebook-search-and-share' }),
    });
    assert.equal((await v2.json()).passed, true);

    // 9. Wrong-turn trap logging
    const stubRes = await fetch(`${srv.origin}/stub/marketplace`, { headers: { Cookie: cookie } });
    assert.equal(stubRes.status, 200);
    assert.match(await stubRes.text(), /data-twin-stub="true"/);

    // 10. Logout
    const logoutRes = await fetch(`${srv.origin}/api/facebook/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin, Cookie: cookie },
      body: '{}',
    });
    assert.equal(logoutRes.status, 200);

    const { state: stateSnap } = await (await fetch(`${srv.origin}/__control/state`)).json();
    assert.equal(stateSnap.signedIn, false);
    assert.equal(stateSnap.wrongTurns.length, 1);
    assert.equal(stateSnap.wrongTurns[0].slug, 'marketplace');

    // 11. Control reset
    await fetch(`${srv.origin}/__control/reset`, { method: 'POST', headers: { Origin: srv.origin } });
    const { state: afterReset } = await (await fetch(`${srv.origin}/__control/state`)).json();
    assert.equal(afterReset.wrongTurns.length, 0);
    assert.equal(afterReset.posts.length, 4);
  } finally {
    await srv.close();
  }
});
