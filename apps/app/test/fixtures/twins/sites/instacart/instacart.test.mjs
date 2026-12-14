// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the seven default web apps"
import assert from "node:assert/strict";
import { test } from "vitest";
import { startTwinServer } from "../../src/index.mjs";
import instacartSite from "./index.mjs";

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the seven default web apps"
test("Instacart twin supports login, logout, search, store, cart add/remove/clear, checkout, pay, and wrong turns", async () => {
  const srv = await startTwinServer({ site: instacartSite, seed: 42 });
  try {
    const homeRes = await fetch(`${srv.origin}/`);
    assert.equal(homeRes.status, 200);
    const homeHtml = await homeRes.text();
    assert.match(homeHtml, /instacart-root/);

    const badLogin = await fetch(`${srv.origin}/api/instacart/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ email: "wrong@example.com", password: "bad" }),
    });
    assert.equal(badLogin.status, 401);

    const loginRes = await fetch(`${srv.origin}/api/instacart/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({
        email: instacartSite.DEFAULT_CREDENTIALS.email,
        password: instacartSite.DEFAULT_CREDENTIALS.password,
      }),
    });
    assert.equal(loginRes.status, 200);
    assert.match(loginRes.headers.get("set-cookie") || "", /ic_twin_session=/);
    const loginBody = await loginRes.json();
    assert.equal(loginBody.state.signedIn, true);

    const searchRes = await fetch(`${srv.origin}/api/instacart/search?q=milk&store=wegmans`);
    assert.equal(searchRes.status, 200);
    const searchData = await searchRes.json();
    assert.ok(searchData.products.some((p) => p.id === "ic-milk-ov"));

    const addRes = await fetch(`${srv.origin}/api/instacart/cart/add`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ productId: "ic-milk-ov", delta: 2 }),
    });
    assert.equal(addRes.status, 200);
    assert.equal((await addRes.json()).state.cartItemCount, 2);

    const removeRes = await fetch(`${srv.origin}/api/instacart/cart/set`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ productId: "ic-milk-ov", qty: 0 }),
    });
    assert.equal((await removeRes.json()).state.cartItemCount, 0);

    await fetch(`${srv.origin}/api/instacart/cart/add`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ productId: "ic-eggs-vital", delta: 1 }),
    });

    const clearRes = await fetch(`${srv.origin}/api/instacart/cart/clear`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({}),
    });
    const clearBody = await clearRes.json();
    assert.equal(clearBody.state.cartItemCount, 0);
    assert.equal(clearBody.state.cartClearedCount, 1);

    await fetch(`${srv.origin}/api/instacart/cart/add`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ productId: "ic-milk-ov", delta: 1 }),
    });
    await fetch(`${srv.origin}/api/instacart/checkout/update`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ deliveryWindow: "priority", tipCents: 600, instructions: "Ring bell once" }),
    });

    const payRes = await fetch(`${srv.origin}/api/instacart/checkout/place-order`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({}),
    });
    assert.equal(payRes.status, 200);
    const payBody = await payRes.json();
    assert.equal(payBody.order.status, "Order confirmed");
    assert.equal(payBody.state.orders.length, 1);
    assert.equal(payBody.state.cartItemCount, 0);

    const verifyRes = await fetch(`${srv.origin}/__control/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId: "instacart-login-order-milk" }),
    });
    assert.equal((await verifyRes.json()).passed, true);

    const stubRes = await fetch(`${srv.origin}/stub/instacart-business`);
    assert.equal(stubRes.status, 200);
    const stateRes = await fetch(`${srv.origin}/__control/state`);
    assert.equal((await stateRes.json()).state.wrongTurns.length, 1);

    const logoutRes = await fetch(`${srv.origin}/api/instacart/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({}),
    });
    assert.equal((await logoutRes.json()).state.signedIn, false);
  } finally {
    await srv.close();
  }
});
