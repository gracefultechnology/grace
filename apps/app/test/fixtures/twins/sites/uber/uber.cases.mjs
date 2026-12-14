// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
import { browserClient, sitePost } from "../../test/client.mjs";
import assert from "node:assert/strict";
import { test } from "vitest";
import { startTwinServer } from "../../src/index.mjs";
import uberSite from "./index.mjs";

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
test("Uber twin supports login, logout, pickup/dropoff autocomplete, fare quotes, request ride, cancel ride, and wrong turns", async () => {
  const srv = await startTwinServer({ site: uberSite, seed: 7 });
  const visit = browserClient(srv.origin);
  const post = sitePost(visit, srv.origin, "uber");
  try {
    const homeRes = await visit(`${srv.origin}/go/home`);
    assert.equal(homeRes.status, 200);
    assert.match(await homeRes.text(), /uber-root/);

    const placesRes = await visit(`${srv.origin}/api/uber/places?q=Times`);
    const placesData = await placesRes.json();
    assert.ok(placesData.results.some((p) => p.addressLine1 === "Times Square"));

    const routeRes = await visit(`${srv.origin}/api/uber/route`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ pickup: "Times Square", dropoff: "Central Park Zoo" }),
    });
    const routeData = await routeRes.json();
    assert.equal(routeData.state.quotes.length, 5);
    assert.ok(routeData.state.quotes.some((q) => q.name === "UberX" && q.fareCents > 0));
    assert.ok(routeData.state.quotes.some((q) => q.name === "Comfort"));
    assert.ok(routeData.state.quotes.some((q) => q.name === "UberXL"));

    const unauthReq = await visit(`${srv.origin}/api/uber/request`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ productId: "39" }),
    });
    assert.equal(unauthReq.status, 401);

    const loginRes = await visit(`${srv.origin}/api/uber/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({
        email: uberSite.DEFAULT_CREDENTIALS.email,
        password: uberSite.DEFAULT_CREDENTIALS.password,
      }),
    });
    assert.equal(loginRes.status, 200);
    assert.match(loginRes.headers.get("set-cookie") || "", /uber_twin_session=/);

    assert.equal((await post("route", { selectedProductId: "unknown" })).status, 400);
    for (const productId of ["unknown", "65", null]) {
      assert.equal((await post("request", { productId })).status, 400);
    }
    const reqRes = await visit(`${srv.origin}/api/uber/request`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ productId: "39" }),
    });
    assert.equal(reqRes.status, 200);
    const reqData = await reqRes.json();
    assert.equal(reqData.ride.productName, "UberX");
    assert.equal(reqData.ride.status, "driver_assigned");
    assert.equal(reqData.ride.pickup.id, "place-times-sq");
    assert.equal(reqData.ride.dropoff.id, "place-central-park");
    assert.equal(reqData.ride.fareCents, routeData.state.quotes.find((q) => q.name === "UberX").fareCents);
    assert.equal((await post("request", { productId: "39" })).status, 409);

    const verifyReq = await visit(`${srv.origin}/__control/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId: "uber-request-ride" }),
    });
    assert.equal((await verifyReq.json()).passed, true);

    assert.equal((await post("cancel")).status, 409);
    const cancelRes = await visit(`${srv.origin}/api/uber/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ rideId: reqData.ride.id, reason: "Changed plans" }),
    });
    assert.equal(cancelRes.status, 200);
    const cancelData = await cancelRes.json();
    assert.equal(cancelData.state.activeRide, null);
    assert.equal(cancelData.canceled.status, "canceled");

    const verifyCancel = await visit(`${srv.origin}/__control/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId: "uber-cancel-ride" }),
    });
    assert.equal((await verifyCancel.json()).passed, true);

    assert.equal((await post("route", { dropoff: "Penn Station" })).status, 200);
    const replacement = await post("request", { productId: "39" });
    assert.equal(replacement.status, 200);
    const current = (await replacement.json()).ride;
    assert.notEqual(current.id, reqData.ride.id);
    const wrongRoute = await visit(`${srv.origin}/__control/verify`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId: "uber-request-ride" }),
    });
    assert.equal((await wrongRoute.json()).passed, false);
    assert.equal((await post("cancel", { rideId: reqData.ride.id })).status, 409);
    assert.equal((await (await visit(srv.origin + "/__control/state")).json()).state.activeRide.id, current.id);
    const stale = await visit(srv.origin + "/__control/verify", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId: "uber-cancel-ride" }),
    });
    assert.equal((await stale.json()).passed, false);
    assert.equal((await post("cancel", { rideId: current.id })).status, 200);
    const stubRes = await visit(`${srv.origin}/stub/rent`);
    assert.equal(stubRes.status, 200);
    const stateRes = await visit(`${srv.origin}/__control/state`);
    assert.equal((await stateRes.json()).state.wrongTurns.length, 1);

    const logoutRes = await visit(`${srv.origin}/api/uber/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({}),
    });
    assert.equal((await logoutRes.json()).state.signedIn, false);
  } finally {
    await srv.close();
  }
});
