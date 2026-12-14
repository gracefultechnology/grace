// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
import { browserClient, mountTwinPage, sitePost } from "../../test/client.mjs";
import assert from "node:assert/strict";
import { test } from "vitest";
import { startTwinServer } from "../../src/index.mjs";
import taskrabbitSite from "./index.mjs";

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
test("TaskRabbit twin supports login, logout, service search, 4-step booking wizard, confirm booking, cancel task, and wrong turns", async () => {
  const srv = await startTwinServer({ site: taskrabbitSite, seed: 11 });
  const visit = browserClient(srv.origin);
  const post = sitePost(visit, srv.origin, "taskrabbit");
  try {
    const homeRes = await visit(`${srv.origin}/`);
    assert.equal(homeRes.status, 200);
    assert.match(await homeRes.text(), /taskrabbit-root/);

    const searchRes = await visit(`${srv.origin}/api/taskrabbit/search?q=Plumb`);
    const searchData = await searchRes.json();
    assert.ok(searchData.categories.some((c) => c.id === "2055"));

    const draftRes = await visit(`${srv.origin}/api/taskrabbit/draft`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({
        skillId: "2055",
        streetAddress: "350 5th Ave, New York, NY 10118",
        unit: "Apt 4B",
        taskSize: "Medium - Est. 2-3 hrs",
        description: "Fix slow bathroom sink drain.",
        taskerId: "tr-dmitrii",
        dateLabel: "Dec 12",
        timeLabel: "9:30am",
      }),
    });
    assert.equal(draftRes.status, 200);

    const unauthConfirm = await visit(`${srv.origin}/api/taskrabbit/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({}),
    });
    assert.equal(unauthConfirm.status, 401);

    const loginRes = await visit(`${srv.origin}/api/taskrabbit/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({
        username: taskrabbitSite.DEFAULT_CREDENTIALS.email,
        password: taskrabbitSite.DEFAULT_CREDENTIALS.password,
      }),
    });
    assert.equal(loginRes.status, 200);
    assert.match(loginRes.headers.get("set-cookie") || "", /tr_twin_session=/);

    for (const invalid of [
      { skillId: "unknown" }, { taskerId: "unknown" }, { taskerId: "tr-sofia" },
      { dateLabel: "Dec 99" }, { timeLabel: "99:00am" },
    ]) {
      assert.equal((await post("draft", invalid)).status, 400);
    }
    const confirmRes = await visit(`${srv.origin}/api/taskrabbit/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({}),
    });
    assert.equal(confirmRes.status, 200);
    const confirmBody = await confirmRes.json();
    assert.equal(confirmBody.booking.status, "confirmed");
    assert.equal(confirmBody.booking.taskerName, "Dmitrii T.");
    assert.equal(confirmBody.booking.skillId, "2055");
    assert.equal(confirmBody.booking.totalRateCents, 11768);
    assert.equal(confirmBody.booking.dateLabel, "Dec 12");
    assert.equal(confirmBody.booking.timeLabel, "9:30am");
    assert.equal((await post("confirm")).status, 409);
    assert.equal(confirmBody.booking.hourlyRateCents, 9807);

    const verifyBook = await visit(`${srv.origin}/__control/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId: "taskrabbit-book-plumbing" }),
    });
    assert.equal((await verifyBook.json()).passed, true);

    const cancelRes = await visit(`${srv.origin}/api/taskrabbit/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ bookingId: confirmBody.booking.id, reason: "My schedule changed" }),
    });
    assert.equal(cancelRes.status, 200);
    const cancelBody = await cancelRes.json();
    assert.equal(cancelBody.canceled.status, "canceled");

    const verifyCancel = await visit(`${srv.origin}/__control/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId: "taskrabbit-cancel-booking" }),
    });
    assert.equal((await verifyCancel.json()).passed, true);

    assert.equal((await post("draft", { skillId: "2040", taskerId: "tr-sofia", description: "Clean the kitchen." })).status, 200);
    const cleaning = await post("confirm");
    assert.equal(cleaning.status, 200);
    assert.equal((await post("cancel", { bookingId: confirmBody.booking.id })).status, 404);
    const stale = await visit(srv.origin + "/__control/verify", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId: "taskrabbit-cancel-booking" }),
    });
    assert.equal((await stale.json()).passed, false);
    const wrongService = await visit(`${srv.origin}/__control/verify`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId: "taskrabbit-book-plumbing" }),
    });
    assert.equal((await wrongService.json()).passed, false);
    assert.equal((await post("cancel", { bookingId: (await cleaning.json()).booking.id })).status, 200);
    const stubRes = await visit(`${srv.origin}/stub/become-a-tasker`);
    assert.equal(stubRes.status, 200);
    const stateRes = await visit(`${srv.origin}/__control/state`);
    assert.equal((await stateRes.json()).state.wrongTurns.length, 1);

    const logoutRes = await visit(`${srv.origin}/api/taskrabbit/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({}),
    });
    assert.equal((await logoutRes.json()).state.signedIn, false);
  } finally {
    await srv.close();
  }
});

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
test("TaskRabbit twin renders /services, preserves login inputs on password toggle, validates blank address on confirm, and shows empty state for 0-match search", async () => {
  const srv = await startTwinServer({ site: taskrabbitSite, seed: 12 });
  const visit = browserClient(srv.origin);
  try {
    const servicesPage = await mountTwinPage(srv.origin, "/services", visit);
    try {
      const servicesMain = await servicesPage.waitFor(() => servicesPage.document.querySelector('[data-testid="services-page"]'));
      assert.match(servicesMain.textContent || "", /All Services/);
      assert.ok(servicesPage.document.querySelector('[data-testid="service-card-plumbing"]'));
      assert.equal(servicesPage.document.querySelector('[data-testid="hero"]'), null);
    } finally {
      await servicesPage.close();
    }

    const loginPage = await mountTwinPage(srv.origin, "/login", visit);
    try {
      const userEl = await loginPage.waitFor(() => loginPage.document.getElementById("tr-username"));
      const passEl = loginPage.document.getElementById("tr-password");
      const toggleEl = loginPage.document.getElementById("tr-toggle-pw");
      userEl.value = taskrabbitSite.DEFAULT_CREDENTIALS.email;
      userEl.dispatchEvent(new loginPage.window.Event("input", { bubbles: true }));
      passEl.value = taskrabbitSite.DEFAULT_CREDENTIALS.password;
      assert.equal(passEl.type, "password");
      toggleEl.click();
      assert.equal(loginPage.document.getElementById("tr-username").value, taskrabbitSite.DEFAULT_CREDENTIALS.email);
      assert.equal(loginPage.document.getElementById("tr-password").value, taskrabbitSite.DEFAULT_CREDENTIALS.password);
      assert.equal(loginPage.document.getElementById("tr-password").type, "text");
      toggleEl.click();
      assert.equal(loginPage.document.getElementById("tr-password").type, "password");
      assert.equal(loginPage.document.getElementById("tr-password").value, taskrabbitSite.DEFAULT_CREDENTIALS.password);
    } finally {
      await loginPage.close();
    }

    const homePage = await mountTwinPage(srv.origin, "/", visit);
    try {
      const searchInput = await homePage.waitFor(() => homePage.document.getElementById("home-search-bar"));
      searchInput.value = "zzzz-nonexistent-service";
      searchInput.dispatchEvent(new homePage.window.Event("input", { bubbles: true }));
      const emptyDropdown = await homePage.waitFor(() => homePage.document.querySelector('[data-testid="search-empty-state"]'));
      assert.match(emptyDropdown.textContent || "", /No matching services found/);
      homePage.document.getElementById("tr-home-search-form").dispatchEvent(new homePage.window.Event("submit", { bubbles: true, cancelable: true }));
      assert.equal(homePage.window.location.pathname, "/");
      assert.ok(homePage.document.querySelector('[data-testid="search-empty-state"]'));
    } finally {
      await homePage.close();
    }

    const post = sitePost(visit, srv.origin, "taskrabbit");
    assert.equal((await post("login", {
      username: taskrabbitSite.DEFAULT_CREDENTIALS.email,
      password: taskrabbitSite.DEFAULT_CREDENTIALS.password,
    })).status, 200);
    assert.equal((await post("draft", {
      skillId: "2055",
      streetAddress: "",
      taskerId: "tr-dmitrii",
      description: "Fix leaky tap",
    })).status, 200);

    const confirmPage = await mountTwinPage(srv.origin, "/book/2055/confirm", visit);
    try {
      const notice = await confirmPage.waitFor(() => confirmPage.document.querySelector('[data-testid="missing-address-notice"]'));
      assert.match(notice.textContent || "", /Street address required/);
      assert.doesNotMatch(confirmPage.document.body.textContent || "", /350 5th Ave, New York, NY 10118/);
      confirmPage.document.getElementById("tr-confirm-book-btn").click();
      const alertBox = await confirmPage.waitFor(() => confirmPage.document.querySelector(".tr-alert"));
      assert.match(alertBox.textContent || "", /Enter a street address/);
    } finally {
      await confirmPage.close();
    }
  } finally {
    await srv.close();
  }
});
