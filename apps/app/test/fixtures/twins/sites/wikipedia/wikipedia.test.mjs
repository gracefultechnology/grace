// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the seven default web apps"
import assert from "node:assert/strict";
import { test } from "vitest";
import { validateSiteModule } from "../../src/contract.mjs";
import { startTwinServer } from "../../src/server.mjs";
import wikipediaSite from "./index.mjs";

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the seven default web apps"
test("Wikipedia twin covers Vector 2022 shell, search, article TOC jump, text size, login, watchlist, random, wrong turns, and logout", async () => {
  validateSiteModule(wikipediaSite);
  const srv = await startTwinServer({ site: wikipediaSite, seed: 17 });
  try {
    const home = await fetch(`${srv.origin}/wiki/Main_Page`);
    assert.equal(home.status, 200);
    assert.match(await home.text(), /wikipedia-root/);

    const css = await fetch(`${srv.origin}/wikipedia-assets/wikipedia.css`);
    assert.equal(css.status, 200);
    assert.match(await css.text(), /--color-progressive:\s*#3366cc/);

    const unauthWatch = await fetch(`${srv.origin}/api/wikipedia/watch`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ slug: "Solar_System" }),
    });
    assert.equal(unauthWatch.status, 401);

    const badLogin = await fetch(`${srv.origin}/api/wikipedia/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ username: "mholloway", password: "wrong" }),
    });
    assert.equal(badLogin.status, 401);

    const okLogin = await fetch(`${srv.origin}/api/wikipedia/login`, {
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

    const search = await (await fetch(`${srv.origin}/api/wikipedia/search?q=Solar`)).json();
    assert.ok(search.results.some((a) => a.slug === "Solar_System"));

    const visit = await (
      await fetch(`${srv.origin}/api/wikipedia/visit`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: srv.origin },
        body: JSON.stringify({ slug: "Solar_System" }),
      })
    ).json();
    assert.equal(visit.state.currentArticle, "Solar_System");

    await fetch(`${srv.origin}/api/wikipedia/toc-jump`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ slug: "Solar_System", sectionId: "Outer_Solar_System" }),
    });

    await fetch(`${srv.origin}/api/wikipedia/appearance`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ textSize: "large" }),
    });

    const v1 = await (
      await fetch(`${srv.origin}/__control/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId: "wikipedia-search-read-toc-textsize" }),
      })
    ).json();
    assert.equal(v1.passed, true);

    const watch = await (
      await fetch(`${srv.origin}/api/wikipedia/watch`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: srv.origin },
        body: JSON.stringify({ slug: "Solar_System" }),
      })
    ).json();
    assert.equal(watch.watched, true);
    assert.ok(watch.watchlist.includes("Solar_System"));

    const random = await fetch(`${srv.origin}/wiki/Special:Random`, { redirect: "manual" });
    assert.equal(random.status, 302);
    assert.match(random.headers.get("location") || "", /^\/wiki\//);

    const stub = await fetch(`${srv.origin}/stub/donate`);
    assert.equal(stub.status, 200);
    assert.match(await stub.text(), /data-stub-slug="donate"/);

    const logout = await (
      await fetch(`${srv.origin}/api/wikipedia/logout`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: srv.origin },
        body: JSON.stringify({}),
      })
    ).json();
    assert.equal(logout.state.signedIn, false);

    const v2 = await (
      await fetch(`${srv.origin}/__control/verify`, {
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
