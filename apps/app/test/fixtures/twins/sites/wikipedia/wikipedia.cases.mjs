// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
import { browserClient, mountTwinPage, sitePost } from "../../test/client.mjs";
import assert from "node:assert/strict";
import { test } from "vitest";
import { validateSiteModule } from "../../src/contract.mjs";
import { startTwinServer } from "../../src/server.mjs";
import wikipediaSite from "./index.mjs";

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
test("Wikipedia twin covers Vector 2022 shell, search, article TOC jump, text size, login, watchlist, random, wrong turns, and logout", async () => {
  validateSiteModule(wikipediaSite);
  const srv = await startTwinServer({ site: wikipediaSite, seed: 17 });
  const visit = browserClient(srv.origin);
  try {
    const home = await visit(`${srv.origin}/wiki/Main_Page`);
    assert.equal(home.status, 200);
    assert.match(await home.text(), /wikipedia-root/);

    const css = await visit(`${srv.origin}/wikipedia-assets/wikipedia.css`);
    assert.equal(css.status, 200);
    assert.match(await css.text(), /--color-progressive:\s*#3366cc/);

    const unauthWatch = await visit(`${srv.origin}/api/wikipedia/watch`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ slug: "Solar_System" }),
    });
    assert.equal(unauthWatch.status, 401);

    const badLogin = await visit(`${srv.origin}/api/wikipedia/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ username: "mholloway", password: "wrong" }),
    });
    assert.equal(badLogin.status, 401);

    const okLogin = await visit(`${srv.origin}/api/wikipedia/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({
        username: wikipediaSite.DEFAULT_CREDENTIALS.username,
        password: wikipediaSite.DEFAULT_CREDENTIALS.password,
      }),
    });
    assert.equal(okLogin.status, 200);
    assert.match(okLogin.headers.get("set-cookie") || "", /wiki_twin_session=/);
    assert.equal((await okLogin.json()).state.signedIn, true);

    const search = await (await visit(`${srv.origin}/api/wikipedia/search?q=Solar`)).json();
    assert.ok(search.results.some((a) => a.slug === "Solar_System"));

    const article = await (
      await visit(`${srv.origin}/api/wikipedia/visit`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: srv.origin },
        body: JSON.stringify({ slug: "Solar_System" }),
      })
    ).json();
    assert.equal(article.state.currentArticle, "Solar_System");

    await visit(`${srv.origin}/api/wikipedia/toc-jump`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ slug: "Solar_System", sectionId: "Outer_Solar_System" }),
    });

    await visit(`${srv.origin}/api/wikipedia/appearance`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ textSize: "large" }),
    });

    const v1 = await (
      await visit(`${srv.origin}/__control/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId: "wikipedia-search-read-toc-textsize" }),
      })
    ).json();
    assert.equal(v1.passed, true);

    const watch = await (
      await visit(`${srv.origin}/api/wikipedia/watch`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: srv.origin },
        body: JSON.stringify({ slug: "Solar_System" }),
      })
    ).json();
    assert.equal(watch.watched, true);
    assert.ok(watch.watchlist.includes("Solar_System"));
    const watchlist = await visit(`${srv.origin}/wiki/Special:Watchlist`);
    assert.equal(watchlist.status, 200);
    assert.match(await watchlist.text(), /wikipedia-root/);

    const random = await visit(`${srv.origin}/wiki/Special:Random`, { redirect: "manual" });
    assert.equal(random.status, 302);
    assert.match(random.headers.get("location") || "", /^\/wiki\//);

    const stub = await visit(`${srv.origin}/stub/donate`);
    assert.equal(stub.status, 200);
    assert.match(await stub.text(), /data-stub-slug="donate"/);

    const logout = await (
      await visit(`${srv.origin}/api/wikipedia/logout`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: srv.origin },
        body: JSON.stringify({}),
      })
    ).json();
    assert.equal(logout.state.signedIn, false);

    const v2 = await (
      await visit(`${srv.origin}/__control/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId: "wikipedia-login-watchlist-logout" }),
      })
    ).json();
    assert.equal(v2.passed, true);
  } finally {
    await srv.close();
  }
});

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
test("Wikipedia refuses unrelated searches, off-page jumps and unviewed or previous-session watch changes", async () => {
  const srv = await startTwinServer({ site: wikipediaSite });
  const visit = browserClient(srv.origin);
  const post = sitePost(visit, srv.origin, "wikipedia");
  const verify = async (taskId) => {
    const response = await visit(`${srv.origin}/__control/verify`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ taskId }),
    });
    assert.equal(response.status, 200);
    return (await response.json()).passed;
  };
  const article = { slug: "Solar_System" };
  const read = () => verify("wikipedia-search-read-toc-textsize");
  const watched = () => verify("wikipedia-login-watchlist-logout");
  try {
    assert.equal((await post("appearance", { textSize: "large" })).status, 200);
    for (const q of [null, "", "Tea"]) {
      if (q !== null) assert.equal((await visit(`${srv.origin}/api/wikipedia/search?q=${q}`)).status, 200);
      assert.equal((await post("visit", article)).status, 200);
      assert.equal((await post("toc-jump", { ...article, sectionId: "Exploration" })).status, 200);
      assert.equal(await read(), false);
    }
    assert.equal((await visit(`${srv.origin}/api/wikipedia/search?q=Solar%20System`)).status, 200);
    assert.equal((await post("toc-jump", { ...article, sectionId: "Exploration" })).status, 400);
    assert.equal((await post("visit", article)).status, 200);
    assert.equal((await post("toc-jump", { slug: "Tea", sectionId: "Culture" })).status, 400);
    assert.equal((await post("toc-jump", { ...article, sectionId: "Culture" })).status, 400);
    assert.equal((await post("toc-jump", { ...article, sectionId: "top" })).status, 200);
    assert.equal(await read(), false);

    const watchlist = `${srv.origin}/wiki/Special:Watchlist`;
    assert.equal((await post("login", wikipediaSite.DEFAULT_CREDENTIALS)).status, 200);
    assert.equal((await visit(watchlist)).status, 200);
    assert.equal((await post("watch", article)).status, 200);
    assert.equal((await fetch(watchlist)).status, 401);
    assert.equal((await post("logout")).status, 200);
    assert.equal((await visit(watchlist)).status, 200);
    assert.equal(await watched(), false);
    assert.equal((await post("login", wikipediaSite.DEFAULT_CREDENTIALS)).status, 200);
    assert.equal((await visit(watchlist)).status, 200);
    assert.equal((await post("logout")).status, 200);
    assert.equal(await watched(), false);
  } finally {
    await srv.close();
  }
});

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
test("Wikipedia twin dismisses toasts cleanly and searches section headings and bodies on client", async () => {
  const srv = await startTwinServer({ site: wikipediaSite, seed: 18 });
  const visit = browserClient(srv.origin);
  const post = sitePost(visit, srv.origin, "wikipedia");
  try {
    const serverSearch = await (await visit(`${srv.origin}/api/wikipedia/search?q=Voyager`)).json();
    assert.ok(serverSearch.results.some((a) => a.slug === "Solar_System"));

    const searchPage = await mountTwinPage(srv.origin, "/wiki/Special:Search?search=Voyager", visit);
    try {
      await searchPage.waitFor(() => searchPage.document.getElementById("wiki-search-query")?.textContent === "Voyager");
      assert.ok(searchPage.document.querySelector('a[href="/wiki/Solar_System"]'));
    } finally {
      await searchPage.close();
    }

    assert.equal((await post("login", wikipediaSite.DEFAULT_CREDENTIALS)).status, 200);
    const articlePage = await mountTwinPage(srv.origin, "/wiki/Solar_System", visit);
    try {
      const watchBtn = await articlePage.waitFor(() => articlePage.document.querySelector('[data-watch-slug="Solar_System"]'));
      watchBtn.click();
      const closeBtn = await articlePage.waitFor(() => articlePage.document.getElementById("wiki-toast-close"));
      assert.match(articlePage.document.querySelector(".wiki-toast")?.textContent || "", /Added to your watchlist/);
      closeBtn.click();
      await articlePage.waitFor(() => !articlePage.document.querySelector(".wiki-toast"));
    } finally {
      await articlePage.close();
    }
  } finally {
    await srv.close();
  }
});
