// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
import { browserClient, mountTwinPage } from "../../test/client.mjs";
import assert from 'node:assert/strict';
import { test } from "vitest";
import { startTwinServer } from '../../src/server.mjs';
import * as facebookSite from './index.mjs';

function cookieHeader(res) {
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return setCookie.map((c) => c.split(';')[0]).join('; ');
}

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
test('Facebook twin: full auth, search/filter, like/unlike, comment, share, logout, and wrong-turn flows', async () => {
  const srv = await startTwinServer({ site: facebookSite, seed: 7 });
  try {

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

    const unauthLike = await fetch(`${srv.origin}/api/facebook/posts/post-sarah-garden/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin },
      body: '{}',
    });
    assert.equal(unauthLike.status, 401);

    const badLogin = await fetch(`${srv.origin}/api/facebook/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin },
      body: JSON.stringify({ email: facebookSite.DEFAULT_CREDENTIALS.email, password: 'wrong' }),
    });
    assert.equal(badLogin.status, 401);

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

    await fetch(`${srv.origin}/api/facebook/posts/post-sarah-garden/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin, Cookie: cookie },
      body: '{}',
    });

    const commentRes = await fetch(`${srv.origin}/api/facebook/posts/post-sarah-garden/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin, Cookie: cookie },
      body: JSON.stringify({ text: 'Those tomatoes look wonderful, thank you Leo!' }),
    });
    assert.equal(commentRes.status, 201);
    const commentData = await commentRes.json();
    assert.equal(commentData.comment.authorName, facebookSite.DEFAULT_CREDENTIALS.displayName);
    assert.equal(commentData.post.comments.length, 2);

    const v1 = await fetch(`${srv.origin}/__control/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin },
      body: JSON.stringify({ taskId: 'facebook-like-and-comment' }),
    });
    assert.equal((await v1.json()).passed, true);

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

    const marketplace = (id, action) => fetch(`${srv.origin}/api/facebook/marketplace/${id}/${action}`, {
      method: 'POST', headers: { Origin: srv.origin, Cookie: cookie },
    });
    const listings = async (filter, query = '') => {
      const result = await fetch(`${srv.origin}/api/facebook/search?${new URLSearchParams({ filter, q: query })}`, {
        headers: { Cookie: cookie },
      });
      assert.equal(result.status, 200);
      return (await result.json()).listings.map((item) => item.id);
    };
    const savedOnlyIron = async () => {
      const result = await fetch(`${srv.origin}/__control/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: srv.origin },
        body: JSON.stringify({ taskId: 'facebook-marketplace' }),
      });
      assert.equal(result.status, 200);
      return (await result.json()).passed;
    };
    assert.deepEqual((await listings('marketplace', 'bistro table')).sort(), ['iron', 'oak']);
    assert.equal((await marketplace('unknown', 'save')).status, 404);
    assert.deepEqual(await listings('saved'), []);
    assert.deepEqual((await (await marketplace('oak', 'save')).json()).savedListingIds, ['oak']);
    assert.deepEqual((await (await marketplace('oak', 'unsave')).json()).savedListingIds, []);
    assert.deepEqual((await (await marketplace('iron', 'save')).json()).savedListingIds, ['iron']);
    assert.deepEqual(await listings('saved'), ['iron']);
    assert.equal(await savedOnlyIron(), false);

    const stubRes = await fetch(`${srv.origin}/stub/marketplace`, { headers: { Cookie: cookie } });
    assert.equal(stubRes.status, 200);
    assert.match(await stubRes.text(), /data-twin-stub="true"/);

    const logoutRes = await fetch(`${srv.origin}/api/facebook/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin, Cookie: cookie },
      body: '{}',
    });
    assert.equal(logoutRes.status, 200);
    assert.equal((await marketplace('iron', 'unsave')).status, 401);

    const { state: stateSnap } = await (await fetch(`${srv.origin}/__control/state`)).json();
    assert.equal(stateSnap.signedIn, false);
    assert.equal(stateSnap.wrongTurns.length, 1);
    assert.equal(stateSnap.wrongTurns[0].slug, 'marketplace');

    await fetch(`${srv.origin}/__control/reset`, { method: 'POST', headers: { Origin: srv.origin } });
    const { state: afterReset } = await (await fetch(`${srv.origin}/__control/state`)).json();
    assert.equal(afterReset.wrongTurns.length, 0);
    assert.equal(afterReset.posts.length, 4);
    assert.deepEqual(afterReset.savedListingIds, []);
    assert.equal(await savedOnlyIron(), false);
  } finally {
    await srv.close();
  }
});

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
test('Facebook twin wires post overflow menu, comment Like and Reply, and interactive Groups toggle', async () => {
  const srv = await startTwinServer({ site: facebookSite, seed: 8 });
  const visit = browserClient(srv.origin);
  try {
    const loginRes = await visit(`${srv.origin}/api/facebook/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: srv.origin },
      body: JSON.stringify({
        email: facebookSite.DEFAULT_CREDENTIALS.email,
        password: facebookSite.DEFAULT_CREDENTIALS.password,
      }),
    });
    assert.equal(loginRes.status, 200);

    const page = await mountTwinPage(srv.origin, '/', visit);
    try {
      const overflowBtn = await page.waitFor(() => page.document.querySelector('[data-action="toggle-post-menu"][data-post-id="post-sarah-garden"]'));
      overflowBtn.click();
      const postMenu = await page.waitFor(() => page.document.querySelector('[data-testid="post-actions-menu"]'));
      assert.match(postMenu.textContent || '', /Save post/);
      assert.match(postMenu.textContent || '', /Copy link/);
      assert.match(postMenu.textContent || '', /Report post/);
      page.document.querySelector('[data-action="save-post"][data-post-id="post-sarah-garden"]').click();
      await page.waitFor(() => !page.document.querySelector('[data-testid="post-actions-menu"]'));
      const afterSave = await (await visit(`${srv.origin}/__control/state`)).json();
      assert.equal(afterSave.state.posts.find((p) => p.id === 'post-sarah-garden').saved, true);

      const likeCommentBtn = await page.waitFor(() => page.document.querySelector('[data-action="like-comment"][data-comment-id="c-101"]'));
      assert.equal(likeCommentBtn.getAttribute('aria-pressed'), 'false');
      likeCommentBtn.click();
      await page.waitFor(() => page.document.querySelector('[data-action="like-comment"][data-comment-id="c-101"]')?.getAttribute('aria-pressed') === 'true');
      assert.match(page.document.querySelector('[data-action="like-comment"][data-comment-id="c-101"]').textContent || '', /Liked \(4\)/);

      const replyBtn = page.document.querySelector('[data-action="reply-comment"][data-post-id="post-sarah-garden"]');
      replyBtn.click();
      const commentBox = await page.waitFor(() => {
        const el = page.document.querySelector('[data-comment-input="post-sarah-garden"]');
        return el && (el.textContent || '').includes('@David Holloway') ? el : null;
      });
      assert.match(commentBox.textContent || '', /@David Holloway /);
      assert.equal(page.document.querySelector('[data-action="submit-comment"][data-post-id="post-sarah-garden"]').disabled, false);

      page.document.querySelector('a[data-nav="/groups/feed/"]').click();
      const joinBtn = await page.waitFor(() => page.document.querySelector('[data-action="toggle-group"][data-group-id="grp-recipes"]'));
      assert.equal(joinBtn.getAttribute('aria-pressed'), 'false');
      joinBtn.click();
      await page.waitFor(() => page.document.querySelector('[data-action="toggle-group"][data-group-id="grp-recipes"]')?.getAttribute('aria-pressed') === 'true');
      const afterGroup = await (await visit(`${srv.origin}/__control/state`)).json();
      assert.equal(afterGroup.state.groups.find((g) => g.id === 'grp-recipes').joined, true);
    } finally {
      await page.close();
    }
  } finally {
    await srv.close();
  }
});
