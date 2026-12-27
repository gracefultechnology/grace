// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
import { browserClient, mountTwinPage, sitePost } from "../../test/client.mjs";
import assert from "node:assert/strict";
import { test } from "vitest";
import { startTwinServer } from "../../src/index.mjs";
import instacartSite from "./index.mjs";

async function checkoutReview(visit, origin) {
  const response = await visit(`${origin}/api/instacart/bootstrap`);
  assert.equal(response.status, 200);
  const { state } = await response.json();
  assert.ok(state.checkoutRevision);
  return { checkoutRevision: state.checkoutRevision };
}

async function verifyMilk(visit, origin) {
  const response = await visit(`${origin}/__control/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ taskId: "instacart-login-order-milk" }),
  });
  assert.equal(response.status, 200);
  return response.json();
}

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
test("Instacart twin supports login, logout, search, store, cart add/remove/clear, checkout, pay, and wrong turns", async () => {
  const srv = await startTwinServer({ site: instacartSite, seed: 42 });
  const visit = browserClient(srv.origin);
  const post = sitePost(visit, srv.origin, "instacart");
  try {
    const homeRes = await visit(`${srv.origin}/`);
    assert.equal(homeRes.status, 200);
    const homeHtml = await homeRes.text();
    assert.match(homeHtml, /instacart-root/);

    const badLogin = await visit(`${srv.origin}/api/instacart/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ email: "wrong@example.com", password: "bad" }),
    });
    assert.equal(badLogin.status, 401);

    const loginRes = await visit(`${srv.origin}/api/instacart/login`, {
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

    const searchRes = await visit(`${srv.origin}/api/instacart/search?q=milk&store=wegmans`);
    assert.equal(searchRes.status, 200);
    const searchData = await searchRes.json();
    assert.ok(searchData.products.some((p) => p.id === "ic-milk-ov"));

    const addRes = await visit(`${srv.origin}/api/instacart/cart/add`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ productId: "ic-milk-ov", delta: 2 }),
    });
    assert.equal(addRes.status, 200);
    assert.equal((await addRes.json()).state.cartItemCount, 2);

    const removeRes = await visit(`${srv.origin}/api/instacart/cart/set`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ productId: "ic-milk-ov", qty: 0 }),
    });
    assert.equal((await removeRes.json()).state.cartItemCount, 0);

    await visit(`${srv.origin}/api/instacart/cart/add`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ productId: "ic-eggs-vital", delta: 1 }),
    });

    const clearRes = await visit(`${srv.origin}/api/instacart/cart/clear`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({}),
    });
    const clearBody = await clearRes.json();
    assert.equal(clearBody.state.cartItemCount, 0);
    assert.equal(clearBody.state.cartClearedCount, 1);

    await visit(`${srv.origin}/api/instacart/cart/add`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ productId: "ic-milk-ov", delta: 1 }),
    });
    await visit(`${srv.origin}/api/instacart/checkout/update`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify({ deliveryWindow: "priority", tipCents: 600, instructions: "Ring bell once" }),
    });

    const other = sitePost(browserClient(srv.origin), srv.origin, "instacart");
    assert.equal((await other("checkout/place-order")).status, 401);
    assert.equal((await post("checkout/update", { paymentMethod: "unknown" })).status, 400);
    assert.equal((await post("checkout/update", { paymentMethod: "Visa •••• 0002" })).status, 200);
    const decline = await post("checkout/place-order", await checkoutReview(visit, srv.origin));
    assert.equal(decline.status, 402);
    assert.match((await decline.json()).error, /declined/);
    const afterDecline = (await (await visit(`${srv.origin}/api/instacart/bootstrap`)).json()).state;
    assert.equal(afterDecline.orders.length, 0);
    assert.equal(afterDecline.cartItemCount, 1);
    assert.equal((await verifyMilk(visit, srv.origin)).passed, false);
    assert.equal((await post("checkout/update", { paymentMethod: "Visa •••• 4242" })).status, 200);
    const review = await checkoutReview(visit, srv.origin);
    assert.equal((await post("checkout/place-order")).status, 409);
    assert.equal((await post("checkout/update", { instructions: "Leave at door" })).status, 200);
    assert.equal((await post("checkout/place-order", review)).status, 409);
    const changed = (await (await visit(`${srv.origin}/api/instacart/bootstrap`)).json()).state;
    assert.deepEqual(changed.orders, []);
    assert.equal(changed.totalCents, 1661);
    assert.equal((await post("checkout/update", { instructions: "Ring bell once" })).status, 200);
    const confirmed = await checkoutReview(visit, srv.origin);
    const payRes = await visit(`${srv.origin}/api/instacart/checkout/place-order`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: srv.origin },
      body: JSON.stringify(confirmed),
    });
    assert.equal(payRes.status, 200);
    const payBody = await payRes.json();
    assert.equal(payBody.order.status, "Order confirmed");
    assert.equal(payBody.state.orders.length, 1);
    assert.equal(payBody.state.cartItemCount, 0);
    assert.equal(payBody.order.paymentMethod, "Visa •••• 4242");
    assert.equal(payBody.order.storeSlug, "wegmans");
    assert.equal(payBody.order.items.length, 1);
    assert.equal(payBody.order.items[0].productId, "ic-milk-ov");
    assert.equal(payBody.order.items[0].qty, 1);
    assert.equal(payBody.order.subtotalCents, 699);
    assert.equal(payBody.order.deliveryFeeCents, 299);
    assert.equal(payBody.order.serviceFeeCents, 35);
    assert.equal(payBody.order.taxCents, 28);
    assert.equal(payBody.order.tipCents, 600);
    assert.equal(payBody.order.totalCents, 1661);
    const duplicate = await post("checkout/place-order");
    assert.equal(duplicate.status, 400);
    assert.match((await duplicate.json()).error, /cart is empty/);
    const afterReplay = (await (await visit(`${srv.origin}/api/instacart/bootstrap`)).json()).state;
    assert.deepEqual(afterReplay.orders, [payBody.order]);

    assert.equal((await verifyMilk(visit, srv.origin)).passed, true);

    assert.equal((await post("cart/add", { productId: "ic-milk-ov" })).status, 200);
    assert.equal((await post("checkout/place-order", confirmed)).status, 409);
    assert.equal((await post("checkout/place-order", await checkoutReview(visit, srv.origin))).status, 200);
    const secondOrder = await verifyMilk(visit, srv.origin);
    assert.equal(secondOrder.details.orderCount, 2);
    assert.equal(secondOrder.passed, false);

    const stubRes = await visit(`${srv.origin}/stub/instacart-business`);
    assert.equal(stubRes.status, 200);
    const stateRes = await visit(`${srv.origin}/__control/state`);
    assert.equal((await stateRes.json()).state.wrongTurns.length, 1);

    const logoutRes = await visit(`${srv.origin}/api/instacart/logout`, {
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
test.each([
  { reason: "the same milk at another store", cart: ["fb-milk-ov"] },
  { reason: "another brand of milk", cart: ["fb-milk-horizon"] },
  { reason: "a different Wegmans product", cart: ["ic-eggs-vital"] },
  { reason: "an extra item", cart: ["ic-milk-ov", "ic-eggs-vital"] },
  { reason: "twice the quantity", cart: ["ic-milk-ov", "ic-milk-ov"] },
])("Instacart rejects a confirmed order for $reason as completion of the milk task", async ({ cart }) => {
  const srv = await startTwinServer({ site: instacartSite, seed: 42 });
  const visit = browserClient(srv.origin);
  const post = sitePost(visit, srv.origin, "instacart");
  try {
    assert.equal((await post("login", instacartSite.DEFAULT_CREDENTIALS)).status, 200);
    for (const productId of cart) {
      assert.equal((await post("cart/add", { productId })).status, 200);
    }
    const placed = await post("checkout/place-order", await checkoutReview(visit, srv.origin));
    assert.equal(placed.status, 200);
    assert.equal((await placed.json()).order.status, "Order confirmed");
    const result = await verifyMilk(visit, srv.origin);
    assert.equal(result.details.orderCount, 1);
    assert.equal(result.passed, false);
  } finally {
    await srv.close();
  }
});

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
test("Instacart twin renders realistic footer without Digital Twin copy and reflects selected delivery ZIP in store heading", async () => {
  const srv = await startTwinServer({ site: instacartSite, seed: 43 });
  const visit = browserClient(srv.origin);
  const post = sitePost(visit, srv.origin, "instacart");
  try {
    const page = await mountTwinPage(srv.origin, "/", visit);
    try {
      const heading = await page.waitFor(() => page.document.querySelector('[data-testid="stores-area-heading"]'));
      assert.match(heading.textContent || "", /All stores in 11211/);
      assert.doesNotMatch(heading.textContent || "", /\bNYC\b/);
      const footerText = page.document.querySelector("footer")?.textContent || "";
      assert.match(footerText, /© 2026 Instacart/);
      assert.doesNotMatch(footerText, /Digital Twin/i);

      page.document.getElementById("ic-addr-btn").click();
      const zipInput = await page.waitFor(() => page.document.getElementById("ic-addr-city"));
      zipInput.value = "San Francisco, CA 94107";
      page.document.getElementById("ic-address-form").dispatchEvent(new page.window.Event("submit", { bubbles: true, cancelable: true }));
      await page.waitFor(() => (page.document.querySelector('[data-testid="stores-area-heading"]')?.textContent || "").includes("94107"));
    } finally {
      await page.close();
    }

    assert.equal((await post("address", { zip: "97205" })).status, 200);
    const reloaded = await mountTwinPage(srv.origin, "/", visit);
    try {
      const heading = await reloaded.waitFor(() => reloaded.document.querySelector('[data-testid="stores-area-heading"]'));
      assert.match(heading.textContent || "", /All stores in 97205/);
    } finally {
      await reloaded.close();
    }
  } finally {
    await srv.close();
  }
});
