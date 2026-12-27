// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"; spec/app/surface.md, "Story: Use the website under Grace's controls"
import { Schema } from "effect";
import { chromium, type Browser, type Locator, type Page } from "playwright";
import { afterAll, beforeAll, expect, it } from "vitest";
import { LinkObservation, PointResult } from "../src/nativePage.schema.ts";
import { observeFromDocumentStart, observeSite, type Site } from "./project.ts";
import { openWebsiteEmulators, readVideoLists, type AllTwinsHandle } from "./websiteEmulators.ts";

type SiteName = "youtube" | "spotify" | "instacart" | "uber" | "taskrabbit" | "facebook" | "instagram" | "wikipedia";
type State = Readonly<Record<string, unknown>>;
type Visit = {
  readonly page: Page;
  readonly state: () => Promise<State>;
  readonly prepare: (path: string, data: State) => Promise<void>;
  readonly point: (control: Locator, text: string, before: (state: State) => void) => Promise<void>;
};

let browser: Browser;
let twins: AllTwinsHandle;

beforeAll(async () => {
  twins = await openWebsiteEmulators();
  browser = await chromium.launch();
}, 60_000);

afterAll(async () => {
  await browser?.close();
  await twins?.closeAll();
});

const protectedActions = {
  youtube: ["like", { videoId: "piano-rain-01" }],
  spotify: ["like", { trackId: "tr-1" }],
  instacart: ["checkout/place-order", {}],
  uber: ["request", { productId: "39" }],
  taskrabbit: ["confirm", {}],
  facebook: ["posts/post-sarah-garden/share", { caption: "Unexpected share" }],
  instagram: ["posts/ig-nasa-nebula/share", { mode: "share", recipients: ["sarah.holloway"] }],
  wikipedia: ["watch", { slug: "Solar_System" }],
} satisfies Record<SiteName, readonly [string, State]>;

async function checkIsolatedBrowser(origin: string, name: SiteName) {
  const other = await browser.newContext({ baseURL: origin, serviceWorkers: "block" });
  try {
    const base = "/api/" + name + "/";
    const session = name === "facebook" || name === "instagram" ? "state" : "bootstrap";
    const read = await other.request.get(base + session, { maxRedirects: 0 });
    expect(read.status(), name).toBe(401);
    const [action, data] = protectedActions[name];
    const submit = await other.request.post(base + action, { data, headers: { Origin: origin }, maxRedirects: 0 });
    expect(submit.status(), name).toBe(401);
  } finally {
    await other.close();
  }
}

const SiteState = Schema.Struct({ siteId: Schema.String, state: Schema.Record(Schema.String, Schema.Unknown) });

async function visit(name: SiteName, journey: (visit: Visit) => Promise<void>) {
  const { origin, site: { DEFAULT_CREDENTIALS: credentials } } = twins.sites[name];
  const context = await browser.newContext({ baseURL: origin, viewport: { width: 1280, height: 850 }, reducedMotion: "reduce", serviceWorkers: "block" });
  try {
    const errors: string[] = [];
    await context.route("**/*", (route) => {
      const destination = URL.parse(route.request().url())?.origin;
      if (destination === origin) return route.continue();
      errors.push("External request to " + destination);
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on("pageerror", (error) => errors.push(error.message));
    const site: Site = { page, origin, browser: context, session: await observeFromDocumentStart(page) };
    const state = async () => {
      const response = await context.request.get("/__control/state", { maxRedirects: 0 });
      expect(response.status()).toBe(200);
      const snapshot = Schema.decodeUnknownSync(SiteState)(await response.json());
      expect(snapshot.siteId).toBe(name);
      return snapshot.state;
    };
    const post = async (path: string, data: State) => {
      const response = await context.request.post(path, { data, headers: { Origin: origin }, maxRedirects: 0 });
      expect(response.status(), path).toBe(200);
    };
    const prepare = (path: string, data: State) => post("/api/" + name + "/" + path, data);
    await post("/__control/reset", { seed: 42 });
    const { email, username, password } = credentials;
    if (name === "youtube") {
      await prepare("auth/identifier", { identifier: email });
      await prepare("auth/signin", { identifier: email, password });
    } else if (name === "spotify") {
      await prepare("auth/username", { username: email });
      await prepare("auth/login", { username: email, password });
    } else if (name === "taskrabbit" || name === "instagram" || name === "wikipedia") {
      await prepare("login", { username, password });
    } else {
      await prepare("login", { email, password });
    }
    const signedIn = await state();
    expect(signedIn.signedIn).toBe(true);
    await checkIsolatedBrowser(origin, name);
    expect(await state()).toEqual(signedIn);
    const surface = { id: "tab-1", owner: "grace", session: "review", epoch: 1 };
    const point = async (control: Locator, text: string, before: (state: State) => void) => {
      await control.hover({ trial: true });
      const { documentId, result } = Schema.decodeUnknownSync(LinkObservation)(await observeSite(site, {
        kind: "control", request: { ...surface, command: { subaction: "snapshot" } },
      }));
      const matches = await control.evaluate((target, candidates) =>
        candidates.filter(({ selector }) => selector && document.querySelector(selector) === target).map(({ id }) => id),
        result.elements.filter((el) => !el.disabled && el.inViewport).map(({ id, targetSelector }) => ({ id, selector: targetSelector })));
      expect(matches, text).toHaveLength(1);
      const { snapshotId } = result;
      const reply = Schema.decodeUnknownSync(PointResult)(await observeSite(site, {
        kind: "control",
        request: { ...surface, documentId, command: { subaction: "guide", guidance: {
          kind: "show", origin, snapshotId, id: snapshotId, nodeId: matches[0], text,
          expiresAt: Date.now() + 60_000, tone: "instruction", assistantName: "Grace",
        } } },
      }));
      expect(reply.result.accepted, text).toBe(true);
      await expect.poll(() => observeSite(site, { kind: "inspectGuide" })).toMatchObject({ ringAvailable: true });
      before(await state());
      expect(await observeSite(site, { kind: "tapGuide" })).toMatchObject({ tapped: true });
    };
    await journey({ page, state, prepare, point });
    expect((await state()).wrongTurns).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
}

it("YouTube opens the selected video from short and mobile links without leaving the local site", () =>
  visit("youtube", async ({ page, state }) => {
    await page.goto("/aqz-KE-bpKQ?si=fixture");
    expect(new URL(page.url()).search).toBe("?v=aqz-KE-bpKQ");
    await expect.poll(() => page.title()).toContain("Big Buck Bunny");
    await expect.poll(async () => (await state()).player).toMatchObject({ videoId: "aqz-KE-bpKQ", playing: true });
    await page.goto("/watch?v=kyoto-walk-05");
    await expect.poll(() => page.title()).toContain("Autumn Walk Through Kyoto");
    await expect.poll(async () => (await state()).player).toMatchObject({ videoId: "kyoto-walk-05", playing: true });
  }), 30_000);

it("YouTube keeps Watch later and Favorites distinct after reopening each list", () =>
  visit("youtube", async ({ page, state }) => {
    await page.goto("/watch?v=piano-rain-01");
    await page.locator("#save-btn").click();
    for (const list of ["WL", "PL_FAV"]) {
      await page.locator("#pl-opt-" + list).check();
      await expect.poll(async () => readVideoLists((await state()).playlists)[list].videoIds).toContain("piano-rain-01");
    }
    for (const list of ["WL", "PL_FAV"]) {
      await page.goto("/playlist?list=" + list);
      expect(await page.locator('a.yt-card-title[href="/watch?v=piano-rain-01&list=' + list + '"]').innerText()).toContain("Relaxing Piano");
    }
  }), 30_000);

const readPlaylists = Schema.decodeUnknownSync(Schema.Array(Schema.Struct({
  id: Schema.String, trackIds: Schema.Array(Schema.String),
})));

it("Spotify adds a track to the selected personal playlist and preserves the source", () =>
  visit("spotify", async ({ page, state }) => {
    await page.goto("/playlist/pl-peaceful-piano");
    await page.locator('.row-more-btn[data-track-id="tr-1"]').click();
    await page.locator("#ctx-add-pl").click();
    await page.locator('.ctx-pick-pl[data-pl-id="pl-morning-coffee"]').click();
    const trackIds = async (playlistId: string) => readPlaylists((await state()).playlists).find((list) => list.id === playlistId)?.trackIds;
    await expect.poll(() => trackIds("pl-morning-coffee")).toContain("tr-1");
    expect(await trackIds("pl-peaceful-piano")).toEqual(["tr-1", "tr-2", "tr-4", "tr-7"]);
    await page.locator('#sp-lib-list a[href="/playlist/pl-morning-coffee"]').click();
    await page.waitForURL("**/playlist/pl-morning-coffee");
    expect(await page.locator('.sp-track-row[data-track-id="tr-1"] .sp-track-title').innerText()).toBe("Autumn Piano Reverie");
  }), 30_000);

it("Instacart shows the masked card and exact total before the person taps and on the receipt", () =>
  visit("instacart", async ({ page, state, prepare, point }) => {
    await prepare("cart/add", { productId: "ic-milk-ov", delta: 1 });
    await page.goto("/store/checkout");
    await page.getByRole("button", { name: "Use Visa ending in 0002" }).click();
    await page.getByText("Visa •••• 0002", { exact: true }).waitFor();
    await point(page.locator("#ic-place-order-btn"), "Place order", (review) => {
      expect(review).toMatchObject({ paymentMethod: "Visa •••• 0002", cartItemCount: 1, totalCents: 1561, orders: [] });
    });
    await page.getByRole("alert").filter({ hasText: /declined/iu }).waitFor();
    expect(await state()).toMatchObject({ orders: [], cartItemCount: 1, totalCents: 1561 });
    await page.getByRole("button", { name: "Use Visa ending in 4242" }).click();
    const masked = "Visa •••• 4242";
    await page.getByText(masked, { exact: true }).waitFor();
    expect(await page.locator(".ic-summary-row.total").innerText()).toContain("$15.61");
    expect(await page.locator("#ic-place-order-btn").innerText()).toContain("Pay $15.61");
    await point(page.locator("#ic-place-order-btn"), "Place order", (review) => {
      expect(review).toMatchObject({
        paymentMethod: masked, cartItemCount: 1, subtotalCents: 699, deliveryFeeCents: 399, serviceFeeCents: 35,
        taxCents: 28, tipCents: 400, totalCents: 1561, orders: [],
      });
    });
    await page.locator('[aria-label="Order confirmed"]').waitFor();
    const receipt = await page.locator(".ic-summary-row.total").innerText();
    expect(receipt).toContain(masked);
    expect(receipt).toContain("$15.61");
    expect(await page.locator(".ic-confirm-card").innerText()).toContain("Delivering to 742 Evergreen Terrace");
    expect(await state()).toMatchObject({ cartItemCount: 0, orders: [{ status: "Order confirmed", totalCents: 1561, paymentMethod: masked }] });
    await page.reload();
    await page.locator('[aria-label="Order confirmed"]').waitFor();
    expect((await state()).orders).toHaveLength(1);
  }), 30_000);

it("Instacart refuses a stale delivery checkout, then shows only the reviewed pickup receipt", () =>
  visit("instacart", async ({ page, state, prepare, point }) => {
    await prepare("cart/add", { productId: "ic-milk-ov" });
    await page.goto("/store/checkout");
    const submit = page.locator("#ic-place-order-btn");
    expect(await submit.innerText()).toContain("Pay $15.61");
    const other = await page.context().newPage();
    await other.goto("/store/wegmans/storefront");
    await other.getByRole("button", { name: "Pickup", exact: true }).click();
    await other.getByRole("button", { name: "Pickup", exact: true, pressed: true }).waitFor();
    expect(await other.getByRole("main").innerText()).toContain("Pickup ready in 45 min");
    await other.close();
    expect(await submit.innerText()).toContain("Pay $15.61");
    const refused = page.waitForResponse((response) => response.url().endsWith("/api/instacart/checkout/place-order"));
    await submit.click();
    expect((await refused).status()).toBe(409);
    await page.getByRole("alert").filter({ hasText: "Your order changed" }).waitFor();
    expect(await state()).toMatchObject({ cartItemCount: 1, orders: [], serviceType: "pickup", totalCents: 1162 });
    expect(await page.getByRole("region", { name: "Pickup location" }).innerText()).toContain("Wegmans");
    expect(await submit.innerText()).toContain("Pay $11.62");
    await point(submit, "Place order", (review) => {
      expect(review).toMatchObject({ orders: [], serviceType: "pickup", deliveryFeeCents: 0, totalCents: 1162 });
    });
    await page.locator('[aria-label="Order confirmed"]').waitFor();
    const receipt = await page.locator(".ic-confirm-card").innerText();
    expect(receipt).toContain("Pickup at Wegmans");
    expect(receipt).toContain("$11.62");
    expect(receipt).not.toContain("Evergreen Terrace");
    await page.goto("/store/orders/IC-unknown");
    await page.getByRole("heading", { name: "Order not found" }).waitFor();
    expect(await page.locator('[aria-label="Order confirmed"]').count()).toBe(0);
    expect(await state()).toMatchObject({ cartItemCount: 0, orders: [{ serviceType: "pickup", totalCents: 1162 }] });
    for (const productId of ["ic-milk-ov", "co-milk", "ic-eggs-vital", "al-milk"]) await prepare("cart/add", { productId });
    await page.goto("/store/checkout");
    expect(await page.getByRole("region", { name: "Pickup location" }).innerText()).toContain("Pickup at Wegmans, Costco, and ALDI");
    await page.locator("#ic-place-order-btn").click();
    await page.locator('[aria-label="Order confirmed"]').waitFor();
    const shared = await page.locator(".ic-confirm-card").innerText();
    expect(shared).toContain("from Wegmans, Costco, and ALDI");
    expect(shared).toContain("Pickup at Wegmans, Costco, and ALDI.");
  }), 30_000);

const Quote = Schema.Struct({ id: Schema.String, name: Schema.String, fareCents: Schema.Int });
it.each(["UberX", "Comfort", "Black"])("Uber preserves the reviewed %s fare through request and cancellation", (product) =>
  visit("uber", async ({ page, state, prepare, point }) => {
    await prepare("route", { pickup: "Times Square", dropoff: "Central Park Zoo" });
    await page.goto("/go/product-selection");
    const quotes = Schema.decodeUnknownSync(Schema.Array(Quote))((await state()).quotes);
    const quote = quotes.find((item) => item.name === product);
    if (!quote) throw new Error("Missing quote for " + product);
    const row = page.locator('[data-itemid="' + quote.id + '"]');
    expect(await row.innerText()).toContain("$" + (quote.fareCents / 100).toFixed(2));
    const selected = page.waitForResponse("/api/uber/route");
    await row.click();
    expect((await selected).status()).toBe(200);
    const request = page.getByRole("button", { name: "Request " + product, exact: true });
    await point(request, "Request " + product, (review) => {
      expect(review).toMatchObject({ activeRide: null, selectedProductId: quote.id, paymentMethod: "Personal · Visa •••• 4242" });
    });
    await page.locator("#ub-cancel-ride-trigger").waitFor();
    const terms = { productName: product, fareCents: quote.fareCents, status: "driver_assigned" };
    expect((await state()).activeRide).toMatchObject({
      ...terms, productId: quote.id, pickup: { id: "place-times-sq" }, dropoff: { id: "place-central-park" },
    });
    for (const [name, taskId] of [["UberX", "uber-request-ride"], ["Comfort", "uber-request-comfort"], ["Black", "uber-request-black"]]) {
      const result = await page.request.post("/__control/verify", { data: { taskId }, maxRedirects: 0 });
      expect(result.status()).toBe(200);
      expect(await result.json()).toMatchObject({ taskId, passed: name === product });
    }
    await page.locator("#ub-cancel-ride-trigger").click();
    await point(page.locator("#ub-confirm-cancel-ride"), "Cancel ride", (review) => expect(review.activeRide).toMatchObject(terms));
    await expect.poll(state).toMatchObject({ activeRide: null, rideHistory: [{ ...terms, status: "canceled" }] });
  }), 30_000);

it("a stale cancellation dialog cannot cancel the replacement ride", () =>
  visit("uber", async ({ page, prepare, state }) => {
    const ride = Schema.decodeUnknownSync(Schema.Struct({ id: Schema.NonEmptyString, status: Schema.String }));
    await prepare("route", { pickup: "Times Square", dropoff: "Central Park Zoo", selectedProductId: "39" });
    await prepare("request", { productId: "39" });
    const original = ride((await state()).activeRide);
    await page.goto("/go/dispatching");
    await page.locator("#ub-cancel-ride-trigger").click();
    const cancel = page.locator("#ub-confirm-cancel-ride");
    await cancel.waitFor();
    await prepare("cancel", { rideId: original.id });
    await prepare("request", { productId: "39" });
    const replacement = ride((await state()).activeRide);
    expect(replacement.id).not.toBe(original.id);
    const refused = page.waitForResponse("/api/uber/cancel");
    await cancel.click();
    expect((await refused).status()).toBe(409);
    expect(await page.getByRole("alert").innerText()).toContain("Review the current ride");
    expect(await page.getByRole("status").innerText()).toContain(replacement.id);
    expect((await state()).activeRide).toMatchObject({ id: replacement.id, status: "driver_assigned" });
  }), 30_000);

it("TaskRabbit compares plumbers and includes support fees in the confirmed booking", () =>
  visit("taskrabbit", async ({ page, prepare, point, state }) => {
    await prepare("draft", { skillId: "2055", streetAddress: "350 5th Ave", taskSize: "Medium - Est. 2-3 hrs", description: "Repair a sink drain.", dateLabel: "Dec 12", timeLabel: "9:30am" });
    await page.goto("/book/2055/recommendations");
    expect(await page.locator('[data-tasker-card="tr-dmitrii"]').innerText()).toContain("$98.07/hr");
    expect(await page.locator('[data-tasker-card="tr-elena"]').innerText()).toContain("$74.50/hr");
    await page.locator("#tr-sort-select").selectOption("price-asc");
    expect(await page.locator(".tr-tasker-card").first().innerText()).toContain("Elena M.");
    await page.locator('[data-select-tasker="tr-elena"]').click();
    await page.locator("#tr-schedule-continue").click();
    expect(await page.locator(".tr-price-row.total").innerText()).toContain("$89.40/hr");
    await point(page.locator("#tr-confirm-book-btn"), "Confirm and book", (review) => expect(review.bookings).toEqual([]));
    await expect.poll(async () => (await state()).bookings).toMatchObject([
      {
        status: "confirmed", skillId: "2055", taskerId: "tr-elena", taskerName: "Elena M.", streetAddress: "350 5th Ave",
        description: "Repair a sink drain.", dateLabel: "Dec 12", timeLabel: "9:30am",
        hourlyRateCents: 7450, trustAndSupportFeeCents: 1490, totalRateCents: 8940,
      },
    ]);
  }), 30_000);

it("Facebook distinguishes People from Pages and leaves the draft private until Comment is tapped", () =>
  visit("facebook", async ({ page, state, point }) => {
    for (const [query, filter, result] of [["sarah", "People", "Sarah Holloway"], ["nasa", "Pages", "NASA"]]) {
      await page.goto("/");
      const input = page.locator("#fb-search-input");
      await input.click();
      await input.fill(query);
      await input.press("Enter");
      await page.getByRole("link", { name: filter, exact: true }).click();
      expect(await page.locator('section[aria-label="' + filter + '"]').innerText()).toContain(result);
      await page.waitForURL("**/search/" + filter.toLowerCase() + "/?q=" + query);
    }
    await page.goto("/");
    const draft = "What a lovely garden!";
    const comment = { type: "comment", postId: "post-sarah-garden", text: draft };
    await page.locator('[data-comment-input="post-sarah-garden"]').fill(draft);
    await point(page.locator('[data-action="submit-comment"][data-post-id="post-sarah-garden"]'), "Comment", (review) => {
      expect(review.auditLog).not.toContainEqual(expect.objectContaining(comment));
    });
    await page.getByText(draft, { exact: true }).waitFor();
    await expect.poll(async () => (await state()).auditLog).toContainEqual(expect.objectContaining(comment));
  }), 30_000);

it("Facebook discards a canceled caption and only shares after Share now is tapped", () =>
  visit("facebook", async ({ page, state, point }) => {
    await page.goto("/");
    const share = page.locator('[data-action="open-share"][data-post-id="post-sarah-garden"]');
    const caption = page.locator("#fb-share-caption");
    await share.click();
    await caption.fill("Private draft");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await caption.waitFor({ state: "detached" });
    expect((await state()).auditLog).not.toContainEqual(expect.objectContaining({ type: "share" }));
    await share.click();
    expect(await caption.textContent()).toBe("");
    const text = "This garden looks lovely!";
    await caption.fill(text);
    await point(page.getByRole("button", { name: "Share now", exact: true }), "Share now", (review) => {
      expect(review.auditLog).not.toContainEqual(expect.objectContaining({ type: "share" }));
    });
    await caption.waitFor({ state: "detached" });
    expect((await state()).auditLog).toContainEqual(expect.objectContaining({
      type: "share", postId: "post-sarah-garden", caption: text,
    }));
    await page.reload();
    await page.getByText(text, { exact: true }).waitFor();
    expect(await page.getByText("Private draft", { exact: true }).count()).toBe(0);
  }), 30_000);

it("Instagram finds the account and post and sends only to the selected recipient after Share", () =>
  visit("instagram", async ({ page, state, point }) => {
    await page.goto("/");
    await page.locator('[data-action="toggle-search"]').click();
    await page.locator("#ig-search-input").fill("nasa");
    await page.locator('a.ig-search-row[href="/p/ig-nasa-nebula/"]').waitFor();
    expect(await page.locator('a.ig-search-row[href="/nasa/"]').innerText()).toContain("NASA");
    await page.locator('a.ig-search-row[href="/p/ig-nasa-nebula/"]').click();
    await page.locator('[data-action="open-share"][data-post-id="ig-nasa-nebula"]').click();
    expect(await page.locator('[data-action="confirm-share"]').isDisabled()).toBe(true);
    await page.locator('[data-handle="sarah.holloway"][data-action="toggle-recipient"]').click();
    await page.locator("#ig-share-message").fill("Look at this nebula!");
    const share = { type: "share", postId: "ig-nasa-nebula", recipients: ["sarah.holloway"], message: "Look at this nebula!" };
    await point(page.locator('[data-action="confirm-share"]'), "Share", (review) => {
      expect(review.auditLog).not.toContainEqual(expect.objectContaining({ type: "share" }));
    });
    await page.locator('[role="dialog"]').waitFor({ state: "detached" });
    expect((await state()).auditLog).toContainEqual(share);
  }), 30_000);

it("Wikipedia keeps all three text sizes on article changes, including Random article before sign out", () =>
  visit("wikipedia", async ({ page, state, point }) => {
    await page.goto("/wiki/Solar_System");
    for (const size of ["small", "standard", "large"]) {
      const choice = page.locator('[role="radiogroup"][aria-label="Text"] input[value="' + size + '"]');
      await choice.check();
      await page.locator("html.wiki-size-" + size).waitFor();
      expect((await state()).textSize).toBe(size);
      await page.reload();
      await page.locator("html.wiki-size-" + size).waitFor();
      expect(await choice.isChecked()).toBe(true);
    }
    await page.locator("#vector-main-menu-btn").click();
    await page.locator("#n-randompage").click();
    await page.locator("html.wiki-size-large").waitFor();
    await expect.poll(state).toMatchObject({ signedIn: true, randomClicks: 1, textSize: "large" });
    await point(page.locator("#pt-logout"), "Log out", (review) => expect(review.signedIn).toBe(true));
    await expect.poll(async () => (await state()).signedIn).toBe(false);
  }), 30_000);
