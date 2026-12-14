// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the seven default web apps"
import assert from "node:assert/strict";
import { test } from "vitest";
import { startTwinServer } from "../../src/index.mjs";
import uberSite from "./index.mjs";

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the seven default web apps"
test("Uber twin supports login, logout, pickup/dropoff autocomplete, fare quotes, request ride, cancel ride, and wrong turns", async () => {
  const srv = await startTwinServer({ site: uberSite, seed: 7 });
  try {
    const homeRes = await fetch(`${srv.origin}/go/home`);
    assert.equal(homeRes.status, 200);
    assert.match(await homeRes.text(), /uber-root/);

    const placesRes = await fetch(`${srv.origin}/api/uber/places?q=Times`);
    const placesData = await placesRes.json();
    assert.ok(placesData.results.some((p) => p.addressLine1 === "Times Square"));

    const routeRes = await fetch(`${srv.origin}/api/uber/route`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ pickup: "Times Square", dropoff: "Central Park Zoo" }),
    });
    const routeData = await routeRes.json();
    assert.equal(routeData.state.quotes.length, 5);
    assert.ok(routeData.state.quotes.some((q) => q.name === "UberX" && q.fareCents > 0));
    assert.ok(routeData.state.quotes.some((q) => q.name === "Comfort"));
    assert.ok(routeData.state.quotes.some((q) => q.name === "UberXL"));

    const unauthReq = await fetch(`${srv.origin}/api/uber/request`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ productId: "39" }),
    });
    assert.equal(unauthReq.status, 401);

    const loginRes = await fetch(`${srv.origin}/api/uber/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({
        email: uberSite.DEFAULT_CREDENTIALS.email,
        password: uberSite.DEFAULT_CREDENTIALS.password,
      }),
    });
    assert.equal(loginRes.status, 200);
    assert.match(loginRes.headers.get("set-cookie") || "", /uber_twin_session=/);

    const reqRes = await fetch(`${srv.origin}/api/uber/request`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ productId: "39" }),
    });
    assert.equal(reqRes.status, 200);
    const reqData = await reqRes.json();
    assert.equal(reqData.ride.productName, "UberX");
    assert.equal(reqData.ride.status, "driver_assigned");

    const verifyReq = await fetch(`${srv.origin}/__control/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId: "uber-request-ride" }),
    });
    assert.equal((await verifyReq.json()).passed, true);

    const cancelRes = await fetch(`${srv.origin}/api/uber/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ reason: "Changed plans" }),
    });
    assert.equal(cancelRes.status, 200);
    const cancelData = await cancelRes.json();
    assert.equal(cancelData.state.activeRide, null);
    assert.equal(cancelData.canceled.status, "canceled");

    const verifyCancel = await fetch(`${srv.origin}/__control/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId: "uber-cancel-ride" }),
    });
    assert.equal((await verifyCancel.json()).passed, true);

    const stubRes = await fetch(`${srv.origin}/stub/rent`);
    assert.equal(stubRes.status, 200);
    const stateRes = await fetch(`${srv.origin}/__control/state`);
    assert.equal((await stateRes.json()).state.wrongTurns.length, 1);

    const logoutRes = await fetch(`${srv.origin}/api/uber/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({}),
    });
    assert.equal((await logoutRes.json()).state.signedIn, false);
  } finally {
    await srv.close();
  }
});
