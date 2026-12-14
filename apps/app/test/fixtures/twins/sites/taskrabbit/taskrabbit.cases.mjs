// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
import { browserClient, sitePost } from "../../test/client.mjs";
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
