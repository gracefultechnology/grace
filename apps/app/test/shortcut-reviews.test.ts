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

it("Instacart returns to the same search without adding and adds only the selected size and quantity on request", () =>
  visit("instacart", async ({ page, state }) => {
    await page.goto("/");
    const search = page.getByRole("textbox", { name: "Search", exact: true });
    expect(await search.getAttribute("placeholder")).toBe("Search products, stores, and recipes");
    await search.fill("whole milk");
    await search.press("Enter");
    await page.waitForURL("**/store/s?*");
    const results = page.url();
    expect(new URL(results).searchParams.get("k")).toBe("whole milk");
    const store = page.getByRole("region", { name: "Wegmans", exact: true });
    const product = store.getByRole("button", { name: "Hood Whole Milk Current price: $4.49 Hood Whole Milk 0.5 gal", exact: true });
    const before = await state();
    await store.getByRole("button", { name: "Add 1 ct Hood Whole Milk", exact: true }).waitFor();
    await product.click();
    await page.waitForURL("**/products/ic-milk-hood");
    const details = page.getByRole("region", { name: "item details", exact: true });
    await details.getByRole("heading", { name: "Hood Whole Milk", exact: true }).waitFor();
    await details.getByText("0.5 gal", { exact: true }).waitFor();
    await details.getByRole("button", { name: "All nutrition info Nutrition", exact: true }).click();
    await details.getByText("Sample nutrition for practice only", { exact: true }).waitFor();
    const quantity = details.getByRole("combobox", { name: /^Quantity/u });
    const add = details.getByRole("button", { name: "Add to cart", exact: true });
    expect(await quantity.inputValue()).toBe("1");
    expect(await quantity.locator("option").allTextContents()).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9", "Custom Amount"]);
    expect(await add.isEnabled()).toBe(true);
    await quantity.selectOption({ label: "Custom Amount" });
    const amount = details.getByRole("spinbutton", { name: "Custom Amount", exact: true });
    await amount.fill("0");
    expect(await amount.evaluate((node) => node instanceof HTMLInputElement && !node.validity.valid)).toBe(true);
    expect(await add.isDisabled()).toBe(true);
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await page.waitForURL(results);
    expect(await search.inputValue()).toBe("whole milk");
    await product.waitFor();
    expect(await state()).toEqual(before);
    await page.goForward();
    await page.waitForURL("**/products/ic-milk-hood");
    await page.reload();
    expect(await quantity.inputValue()).toBe("1");
    await page.goBack();
    await page.waitForURL(results);
    await product.click();
    await quantity.selectOption("2");
    expect(await state()).toEqual(before);
    await add.click();
    await page.waitForURL(results);
    await page.reload();
    expect(await search.inputValue()).toBe("whole milk");
    expect(await state()).toMatchObject({
      cartItemCount: 2, cart: [{ productId: "ic-milk-hood", qty: 2 }], subtotalCents: 898, orders: [],
    });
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

it("Taskrabbit opens Furniture Assembly from the dashboard and keeps prices and items locked before a location", () =>
  visit("taskrabbit", async ({ page, state }) => {
    await page.goto("/dashboard");
    for (const name of ["Book a Task", "My Tasks", "Account"]) {
      await page.getByRole("link", { name, exact: true }).waitFor();
    }
    const account = page.getByRole("link", { name: "Account", exact: true });
    await account.click();
    await page.getByRole("menu").getByRole("button", { name: "Log out" }).waitFor();
    await account.click();
    expect(await page.getByRole("menu").count()).toBe(0);
    const assembly = page.getByRole("button", { name: "Furniture Assembly", exact: true });
    await assembly.click();
    await page.waitForURL("**/book/2030/details");
    for (const name of ["Describe your task", "Browse Taskers & prices", "Choose date & time", "Confirm details"]) {
      expect(await page.getByRole("button", { name, exact: true }).isDisabled()).toBe(true);
    }
    for (const name of ["Furniture Assembly", "Your task location", "Your Items"]) {
      await page.getByRole("heading", { name, exact: true }).waitFor();
    }
    expect(await page.getByRole("combobox", { name: "Street address" }).inputValue()).toBe("");
    expect(await page.getByRole("textbox", { name: "Unit or apt #" }).inputValue()).toBe("");
    const next = page.getByRole("button", { name: "Continue", exact: true });
    expect(await next.isEnabled()).toBe(true);
    expect(await page.getByRole("radiogroup").count()).toBe(0);
    const selected = await state();
    expect(selected).toMatchObject({ draft: { skillId: "2030" }, bookings: [] });
    await next.click();
    expect(await page.getByRole("alert").innerText()).toBe("Location is required");
    expect(await state()).toEqual(selected);
    await page.goBack();
    await assembly.waitFor();
    expect(new URL(page.url()).pathname).toBe("/dashboard");
  }), 30_000);

it("TaskRabbit compares plumbers and includes support fees in the confirmed booking", () =>
  visit("taskrabbit", async ({ page, prepare, point, state }) => {
    await prepare("logout", {});
    await page.goto("/book/2055/details");
    const guest = await state();
    expect(guest.signedIn).toBe(false);
    const street = page.getByRole("combobox", { name: "Street address" });
    const next = page.getByRole("button", { name: "Continue", exact: true });
    const error = page.getByRole("alert");
    let drafts = 0;
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/api/taskrabbit/draft") drafts++;
    });
    await page.getByRole("textbox", { name: "Unit or apt #" }).fill("2B");
    for (const address of ["", "   "]) {
      await street.fill(address);
      await next.click();
      expect(await error.innerText()).toBe("Location is required");
      expect(await street.getAttribute("aria-invalid")).toBe("true");
      expect(await page.getByRole("button", { name: "Browse Taskers & prices" }).isDisabled()).toBe(true);
      expect(new URL(page.url()).pathname).toBe("/book/2055/details");
      expect(await state()).toEqual(guest);
      expect(drafts).toBe(0);
    }
    await street.fill("350 5th Ave");
    expect(await street.getAttribute("aria-invalid")).toBeNull();
    expect(await error.isVisible()).toBe(false);
    await next.click();
    await page.getByRole("radiogroup", { name: "How big is your task?" }).waitFor();
    expect(drafts).toBe(1);
    expect(await state()).toMatchObject({ signedIn: false, draft: { streetAddress: "350 5th Ave", unit: "2B" } });
    const { username, password } = twins.sites.taskrabbit.site.DEFAULT_CREDENTIALS;
    await prepare("login", { username, password });
    await prepare("draft", { skillId: "2055", taskSize: "Medium - Est. 2-3 hrs", description: "Repair a sink drain.", dateLabel: "Dec 12", timeLabel: "9:30am" });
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
        status: "confirmed", skillId: "2055", taskerId: "tr-elena", taskerName: "Elena M.", streetAddress: "350 5th Ave", unit: "2B",
        description: "Repair a sink drain.", dateLabel: "Dec 12", timeLabel: "9:30am",
        hourlyRateCents: 7450, trustAndSupportFeeCents: 1490, totalRateCents: 8940,
      },
    ]);
  }), 30_000);

it("Facebook distinguishes People from Pages and leaves the draft private until Comment is tapped", () =>
  visit("facebook", async ({ page, state, point }) => {
    for (const [query, filter, result] of [["sarah", "People", "Sarah Holloway"], ["Elena", "People", "Elena Park"], ["NASA", "Pages", "NASA"]]) {
      await page.goto("/");
      const input = page.getByRole("combobox", { name: "Search Facebook" });
      await input.click();
      await input.fill(query);
      if (query === "NASA") {
        const choices = page.getByRole("listbox", { name: /suggested searches/ });
        await choices.getByRole("option").getByRole("link", { name: /nasa/i }).first().waitFor();
        expect(await choices.getByRole("option").getByRole("link").count()).toBe(8);
        expect(await input.getAttribute("aria-expanded")).toBe("true");
        expect(await input.getAttribute("aria-autocomplete")).toBe("list");
      }
      await input.press("Enter");
      await page.getByRole("heading", { name: "Search results for " + query, level: 1 }).waitFor();
      await page.getByRole("heading", { name: "Filters", level: 2 }).waitFor();
      expect(await page.getByRole("link", { name: "All", exact: true }).getAttribute("aria-current")).toBe("page");
      await page.getByRole("link", { name: filter, exact: true }).click();
      expect(await page.locator('section[aria-label="' + filter + '"]').innerText()).toContain(result);
      await page.waitForURL("**/search/" + filter.toLowerCase() + "/?q=" + query);
      expect(await page.getByRole("link", { name: filter, exact: true }).getAttribute("aria-current")).toBe("page");
      if (query === "Elena") await page.getByRole("button", { name: "Add friend", exact: true }).waitFor();
    }
    await page.getByRole("region", { name: "Pages" }).getByRole("link", { name: /NASA - National Aeronautics/ }).click();
    await page.getByRole("heading", { name: /^NASA/, level: 1 }).waitFor();
    const tabs = page.getByRole("tablist", { name: "Page sections" });
    expect(await tabs.getByRole("tab").allTextContents()).toEqual(["All", "About", "Reels", "Photos", "Followers", "More profile sections"]);
    await page.getByRole("tabpanel", { name: "All" }).getByRole("button", { name: "Share", exact: true }).waitFor();
    const all = tabs.getByRole("tab", { name: "All", selected: true });
    await all.press("ArrowRight");
    expect(await page.getByRole("tabpanel", { name: "About" }).innerText()).toContain("Government organization");
    await tabs.getByRole("tab", { name: "Photos" }).click();
    await page.getByRole("tabpanel", { name: "Photos" }).getByRole("img", { name: /starry night/i }).waitFor();
    await page.reload();
    await tabs.getByRole("tab", { name: "Photos", selected: true }).press("End");
    const more = tabs.getByRole("tab", { name: "More profile sections" });
    expect(await more.evaluate((tab) => document.activeElement === tab)).toBe(true);
    await page.keyboard.press("Enter");
    const menu = page.getByRole("menu", { name: "More profile sections" });
    await menu.waitFor();
    await page.keyboard.press("Escape");
    await menu.waitFor({ state: "hidden" });
    expect(await more.evaluate((tab) => document.activeElement === tab)).toBe(true);
    await page.keyboard.press("ArrowLeft");
    expect(await page.getByRole("tabpanel", { name: "Followers" }).innerText()).toContain("28M followers");
    await more.click();
    await menu.getByRole("menuitem", { name: "About" }).click();
    await page.getByRole("tabpanel", { name: "About" }).waitFor();
    await tabs.getByRole("tab", { name: "Reels" }).click();
    const reel = page.getByRole("link", { name: "NASA Geminid meteor shower" });
    await reel.click();
    await page.getByRole("button", { name: "Pause", exact: true }).waitFor();
    const track = await page.locator("video").evaluateHandle((video) =>
      video instanceof HTMLVideoElement && video.srcObject instanceof MediaStream ? video.srcObject.getVideoTracks()[0] : undefined);
    expect(await track.evaluate((stream) => stream?.readyState)).toBe("live");
    await page.goBack();
    await reel.waitFor();
    expect(await track.evaluate((stream) => stream?.readyState)).toBe("ended");
    await track.dispose();
    const follow = page.getByRole("button", { name: "Follow", exact: true });
    await follow.click();
    await page.getByRole("button", { name: "Following", exact: true }).waitFor();
    expect((await state()).auditLog).toContainEqual({ type: "follow_page", pageId: "page-nasa" });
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

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
it("Facebook keeps the query through People and Pages filters and through reel, group and event details", () =>
  visit("facebook", async ({ page, state }) => {
    await page.goto("/");
    const search = page.getByRole("combobox", { name: "Search Facebook", exact: true });
    await search.fill("NASA");
    await search.press("Enter");
    const filters = page.getByRole("navigation", { name: "Search results filters" });
    await filters.getByRole("link", { name: "People", exact: true }).click();
    const add = page.getByRole("button", { name: "Add friend", exact: true });
    await add.first().waitFor();
    expect(await add.count()).toBe(4);
    for (const [name, label, count] of [["City", "Maple Grove", 3], ["Education", "Linden College", 2], ["Work", "NASA Night Sky Club", 1]] as const) {
      await page.getByRole("combobox", { name, exact: true }).selectOption({ label });
      expect(await add.count()).toBe(count);
    }
    await page.getByText("Priya Nasari", { exact: true }).waitFor();
    await page.reload();
    await page.getByText("Priya Nasari", { exact: true }).waitFor();
    expect(await add.count()).toBe(1);
    await page.getByRole("combobox", { name: "City", exact: true }).selectOption({ label: "Maple Heights" });
    await page.getByText("No results found for “NASA”.", { exact: true }).waitFor();
    expect(await add.count()).toBe(0);
    await page.getByRole("button", { name: "Clear filters" }).click();
    expect(await add.count()).toBe(4);
    await filters.getByRole("link", { name: "Pages", exact: true }).click();
    const location = page.getByRole("combobox", { name: "Location", exact: true });
    const pages = page.getByRole("region", { name: "Pages" }).getByRole("link");
    await location.selectOption({ label: "Maple Heights" });
    expect(await pages.count()).toBe(2);
    await location.selectOption("");
    expect(await pages.count()).toBe(5);
    for (const [label, title] of [
      ["Reels results", "NASA Geminid meteor shower"],
      ["Groups results", "NASA Skywatchers"],
      ["Events", "NASA meteor watch party"],
    ]) {
      const filter = filters.getByRole("link", { name: label, exact: true });
      await filter.click();
      const result = page.getByRole("link", { name: title, exact: true });
      await result.waitFor();
      const url = page.url();
      expect(await filter.getAttribute("aria-current")).toBe("page");
      await result.click();
      await page.getByRole("heading", { name: title, exact: true }).waitFor();
      if (label === "Reels results") {
        const video = page.locator("video");
        await expect.poll(() => video.evaluate((element) => element instanceof HTMLVideoElement && element.videoWidth > 0 && !element.paused && element.currentTime > 0)).toBe(true);
        await page.getByRole("button", { name: "Pause", exact: true }).click();
        await page.getByRole("button", { name: "Play", exact: true }).waitFor();
        expect(await video.evaluate((element) => element instanceof HTMLVideoElement && element.paused)).toBe(true);
        await page.getByRole("button", { name: "Play", exact: true }).click();
        await expect.poll(() => video.evaluate((element) => element instanceof HTMLVideoElement && !element.paused)).toBe(true);
      }
      await page.getByRole("link", { name: "Back to search results" }).click();
      await page.waitForURL(url);
      await result.waitFor();
      expect(await search.inputValue()).toBe("NASA");
    }
    expect((await state()).auditLog).toEqual(expect.arrayContaining([expect.objectContaining({ type: "search", query: "nasa" })]));
    for (const action of Schema.decodeUnknownSync(Schema.Array(Schema.Struct({ type: Schema.String })))((await state()).auditLog)) {
      expect(action.type).toMatch(/^(login|search)$/u);
    }
  }), 30_000);

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
it("Facebook Marketplace keeps the search when closed and checks the saved listing after the person's tap", () =>
  visit("facebook", async ({ page, state, point }) => {
    const verified = async () => {
      const response = await page.request.post("/__control/verify", {
        data: { taskId: "facebook-marketplace" }, headers: { Origin: twins.sites.facebook.origin },
      });
      expect(response.status()).toBe(200);
      return Schema.decodeUnknownSync(Schema.Struct({ passed: Schema.Boolean }))(await response.json()).passed;
    };
    await page.goto("/");
    const facebook = page.getByRole("combobox", { name: "Search Facebook" });
    const iron = page.getByRole("link", { name: /Iron bistro table/i });
    const oak = page.getByRole("link", { name: /Oak bistro table/i });
    const market = page.getByRole("combobox", { name: "Search Marketplace", exact: true });
    const dialog = page.getByRole("dialog", { name: "Iron bistro table" });
    await facebook.fill("bistro");
    await page.getByRole("option").getByRole("link", { name: "Iron bistro table" }).click();
    expect(await market.inputValue()).toBe("Iron bistro table");
    await iron.waitFor();
    expect(await oak.count()).toBe(0);
    const suggested = page.url();
    await iron.click();
    const message = dialog.getByRole("button", { name: "Message", exact: true });
    await message.click();
    await dialog.getByRole("textbox", { name: "Message draft" }).fill("Discard me");
    await page.keyboard.press("Escape");
    expect(await dialog.getByRole("textbox").count()).toBe(0);
    expect(await message.evaluate((button) => button === document.activeElement)).toBe(true);
    await page.keyboard.press("Escape");
    await page.waitForURL(suggested);
    await dialog.waitFor({ state: "hidden" });
    expect(await market.inputValue()).toBe("Iron bistro table");
    expect(await verified()).toBe(false);
    const beforeSearch = await state();
    const writes: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "GET") writes.push(new URL(request.url()).pathname);
    });
    await facebook.click();
    await facebook.fill("NASA");
    const suggestions = page.getByRole("listbox").getByRole("option");
    await suggestions.first().waitFor();
    expect(await facebook.getAttribute("aria-expanded")).toBe("true");
    expect(await facebook.getAttribute("aria-autocomplete")).toBe("list");
    expect(await suggestions.count()).toBe(8);
    for (const option of await suggestions.all()) expect(await option.getByRole("link").count()).toBe(1);
    await facebook.press("Enter");
    await page.waitForURL("**/search/top/?q=NASA");
    for (const name of ["Search results for NASA", "Filters"]) await page.getByRole("heading", { name, exact: true }).waitFor();
    const filters = page.getByRole("navigation", { name: "Search results filters" });
    for (const name of ["People", "Reels results", "Marketplace results", "Pages", "Groups results", "Events"]) {
      await filters.getByRole("link", { name, exact: true }).waitFor();
    }
    for (const [name, fields, action] of [
      ["All", [], ""],
      ["People", ["City", "Education", "Work"], "Add friend"],
      ["Pages", ["Location"], "Follow"],
    ] as const) {
      const filter = filters.getByRole("link", { name, exact: true });
      if (name !== "All") {
        await filter.click();
        await page.waitForURL("**/search/" + name.toLowerCase() + "/?q=NASA");
        await page.getByRole("button", { name: action, exact: true }).first().waitFor();
      }
      expect(await filter.getAttribute("aria-current")).toBe("page");
      for (const field of fields) await page.getByRole("combobox", { name: field, exact: true }).waitFor();
    }
    const pageResults = page.url();
    await page.getByRole("region", { name: "Pages" }).getByRole("link", { name: /NASA - National Aeronautics/ }).click();
    const tabs = page.getByRole("tablist");
    await tabs.getByRole("tab", { name: "All", selected: true }).waitFor();
    expect(await tabs.getByRole("tab").allTextContents()).toEqual(["All", "About", "Reels", "Photos", "Followers", "More profile sections"]);
    for (const name of ["Follow", "Like", "Comment", "Share"]) await page.getByRole("button", { name, exact: true }).first().waitFor();
    await page.goBack();
    await page.waitForURL(pageResults);
    await page.getByRole("link", { name: "Marketplace results" }).click();
    expect(await market.inputValue()).toBe("NASA");
    await market.fill("bistro table");
    await market.press("Enter");
    await iron.waitFor();
    await oak.waitFor();
    const results = page.url();
    expect(new URL(results).pathname).toBe("/marketplace/local/search/");
    expect(await verified()).toBe(false);
    await page.getByRole("link", { name: /\$45.*Iron bistro table/isu }).waitFor();
    await iron.click();
    await dialog.waitFor();
    expect(new URL(page.url()).pathname).toBe("/marketplace/item/iron/");
    await dialog.getByRole("heading", { name: "Details", level: 2 }).waitFor();
    await dialog.getByRole("heading", { name: "Seller information", level: 2 }).waitFor();
    const seller = dialog.getByRole("link", { name: "Seller details" });
    const more = dialog.getByRole("button", { name: "More Item Options" });
    const options = dialog.getByRole("menu", { name: "More Item Options" });
    await more.click();
    await options.waitFor();
    await page.keyboard.press("Escape");
    await options.waitFor({ state: "hidden" });
    expect(await more.evaluate((button) => document.activeElement === button)).toBe(true);
    await more.click();
    await options.getByRole("menuitem", { name: "Seller information" }).click();
    expect(await dialog.getByRole("heading", { name: "Seller information" }).evaluate((heading) => document.activeElement === heading)).toBe(true);
    await seller.click();
    expect(await seller.getAttribute("aria-expanded")).toBe("true");
    const beforeDraft = await state();
    for (const [button, field] of [["Message", "Message draft"], ["Share Iron bistro table", "Share draft"]]) {
      const action = dialog.getByRole("button", { name: button, exact: true });
      const draft = dialog.getByRole("textbox", { name: field, exact: true });
      await action.click();
      await draft.fill("Discard this practice text");
      const cancel = dialog.getByRole("button", { name: "Cancel", exact: true });
      await cancel.click();
      await action.click();
      expect(await draft.inputValue()).toBe("");
      await cancel.click();
    }
    expect(await state()).toEqual(beforeDraft);
    expect(await dialog.innerText()).toContain("$45");
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await page.waitForURL(results);
    await dialog.waitFor({ state: "hidden" });
    expect(await market.inputValue()).toBe("bistro table");
    expect((await state()).savedListingIds).toEqual([]);
    await iron.waitFor();
    const restored = await state();
    expect(restored).toEqual({ ...beforeSearch, auditLog: restored.auditLog, recentSearches: restored.recentSearches });
    for (const event of Schema.decodeUnknownSync(Schema.Array(Schema.Struct({ type: Schema.String })))(restored.auditLog)) {
      expect(event.type).toMatch(/^(login|search)$/u);
    }
    expect(writes).toEqual([]);
    await iron.click();
    await point(dialog.getByRole("button", { name: "Save", exact: true }), "Save", (before) => {
      expect(before.savedListingIds).toEqual([]);
    });
    await dialog.getByRole("button", { name: "Remove from saved" }).waitFor();
    expect(await state()).toMatchObject({ savedListingIds: ["iron"] });
    expect(await verified()).toBe(false);
    await page.reload();
    await dialog.getByRole("button", { name: "Remove from saved" }).waitFor();
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("link", { name: "Saved", exact: true }).click();
    await page.waitForURL("**/marketplace/saved/");
    await iron.waitFor();
    expect(await oak.count()).toBe(0);
    expect(await verified()).toBe(true);
    await iron.click();
    await dialog.getByRole("button", { name: "Remove from saved" }).click();
    await expect.poll(async () => (await state()).savedListingIds).toEqual([]);
    expect(await verified()).toBe(false);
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

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
it("Instagram returns to the selected profile section without posting or saving a draft", () =>
  visit("instagram", async ({ page, state }) => {
    const initial = await state();
    const writes: string[] = [];
    page.on("request", request => {
      if (request.method() !== "GET") writes.push(new URL(request.url()).pathname);
    });
    await page.goto("/");
    const search = page.getByRole("link", { name: "Search", exact: true });
    expect(await search.getAttribute("href")).toBe("/explore/");
    await search.click();
    const input = page.getByLabel("Search input", { exact: true });
    expect(await input.getAttribute("placeholder")).toBe("Search");
    await input.fill("NASA");
    await page.getByRole("link", { name: "nasa Verified NASA", exact: true }).click();
    await page.waitForURL("**/nasa/");
    await page.getByRole("main").getByRole("button", { name: "Follow", exact: true }).waitFor();
    const message = page.getByRole("button", { name: "Message", exact: true });
    await message.click();
    const draft = page.getByRole("dialog", { name: "Message" }).getByRole("textbox");
    await draft.fill("Discard this draft");
    await page.keyboard.press("Escape");
    await message.click();
    expect(await draft.inputValue()).toBe("");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    const sections = page.getByRole("navigation", { name: "Profile sections" });
    for (const [name, href] of [["Reels", "/nasa/reels/"], ["Tagged", "/nasa/tagged/"], ["Posts", "/nasa/"]]) {
      const link = sections.getByRole("link", { name, exact: true });
      expect(await link.getAttribute("href")).toBe(href);
      await link.click();
      await page.waitForURL("**" + href);
      expect(await link.getAttribute("aria-current")).toBe("page");
      if (name === "Reels") {
        const video = page.getByLabel("Orbit over Earth", { exact: true });
        await page.getByRole("button", { name: "Play", exact: true }).click();
        await expect.poll(() => video.evaluate(el => el instanceof HTMLVideoElement && !el.paused && el.currentTime > 0)).toBe(true);
        await page.getByRole("button", { name: "Pause", exact: true }).click();
        expect(await video.evaluate(el => el instanceof HTMLVideoElement && el.paused)).toBe(true);
        continue;
      }
      const post = name === "Posts" ? "ig-nasa-nebula" : "ig-david-stargazing";
      const tile = page.getByRole("main").locator('a[href="/p/' + post + '/"]');
      await tile.click();
      await page.waitForURL("**/p/" + post + "/");
      const article = page.getByRole("article");
      for (const label of ["Like", "Comment", "Share Post", "Save"]) {
        await article.getByRole("button", { name: label, exact: true }).waitFor();
      }
      await article.getByRole("textbox", { name: "Add a comment…", exact: true }).waitFor();
      expect(await article.getByRole("button", { name: "Post", exact: true }).isDisabled()).toBe(true);
      await article.getByRole("button", { name: "More options", exact: true }).click();
      await page.getByRole("dialog", { name: "More options" }).waitFor();
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "hidden" });
      await article.waitFor();
      await page.keyboard.press("Escape");
      await page.waitForURL("**" + href);
      expect(await tile.evaluate(el => el === document.activeElement)).toBe(true);
    }
    const final = await state();
    expect(final).toEqual({ ...initial, auditLog: final.auditLog });
    expect(final.auditLog).toEqual([expect.objectContaining({ type: "login" }), { type: "search", query: "nasa" }]);
    expect(writes).toEqual([]);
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
