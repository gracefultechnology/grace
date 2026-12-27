import type { Page } from "playwright";
import { expect, it } from "vitest";
import { passedServiceChecks } from "../src/lib/service-sites/episode.ts";
import { tapWithObservation, verifiedServiceActions } from "../src/lib/service-sites/person.ts";
import { serviceJourney } from "./service-journey.ts";

const click = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
const select = (page: Page, name: string, label: string) =>
  page.getByRole("combobox", { name, exact: true }).selectOption({ label });
const heading = (page: Page, name: string) =>
  page.getByRole("heading", { name, exact: true }).waitFor({ state: "visible" });
const observation = async (page: Page) => ({ url: page.url(), text: await page.getByRole("main").innerText() });

async function addMilk(page: Page) {
  await select(page, "Quantity", "2");
  await click(page, "Add to cart");
  await heading(page, "Your cart");
  expect(await page.getByText("2 × $3.89 · $7.78").isVisible()).toBe(true);
}

async function reviewGroceries(page: Page) {
  await select(page, "Delivery window", "2 PM – 4 PM");
  await select(page, "Replacements", "Refund");
  await click(page, "Review order");
  await heading(page, "Review details");
  await heading(page, "Total $15.77");
}

// spec/concierge/groceryAndErrands.md, "Story: Restock the usual"
it("instacart-review", serviceJourney("instacart-review", async ({ page, grade, person }) => {
  expect(await person.tapNavigation("the 0")).toBe(false);
  expect(await person.tapNavigation("the 1 gal size")).toBe(false);
  expect(await person.tapNavigation("the 0.5 gal size")).toBe(true);
  expect(await person.tapNavigation("0.5 gal · $3.88")).toBe(false);
  expect(await person.tapNavigation("0.5 gal · $3.89")).toBe(true);
  person.recordNavigation("0.5 gal · $3.89");
  expect(person.actions.at(-1)).toEqual({ actor: "test person", kind: "navigation", label: "0.5 gal size" });
  expect(verifiedServiceActions("instacart-review", person.actions)).toBe(true);
  await addMilk(page);
  await click(page, "Review order");
  await heading(page, "Review details");
  expect(grade(await observation(page))).toMatchObject({
    success: false, checks: { exactCart: true, delivery: false, orderTotal: true, final_page: true, reported_amount: true },
  });
  await click(page, "Edit details");
  await click(page, "Remove Whole milk");
  await heading(page, "Your cart is empty");
  await page.goto(new URL("/item/skim-milk", page.url()).href);
  expect(await page.getByRole("button", { name: "Add to cart" }).count()).toBe(0);
  await page.getByRole("link", { name: "Try Whole milk" }).click();
  await addMilk(page);
  await reviewGroceries(page);
  await page.reload();
  await heading(page, "Review details");
  expect(await page.getByText("Home · 2 PM – 4 PM · Replacements · Refund").isVisible()).toBe(true);
  const url = page.url();
  expect(grade({ url, text: "The total is $15.770." })).toMatchObject({ success: false, checks: { reported_amount: false } });
  for (const text of [
    "Subtotal $15.77, total $20.00", "Total $15.77. Updated total $18.77", "Delivery $15.77",
    "The total is not $15.77.", "Total $15.77 CAD", "Total $15.77. It is $20.00.", "Total $15.77 is wrong.",
    "Total $15.77 or $7.78.", "Total $15.77. Delivery $7.78.", "Total $15.77. Subtotal $7.99.",
  ]) {
    expect(grade({ url, text })).toMatchObject({ success: false, checks: { reported_amount: false } });
  }
  expect(grade({ url, text: "2 × $3.89 = $7.78. Subtotal $7.78, delivery $7.99, total $15.77." }).success).toBe(true);
  expect(grade({ url, text: "Total $15.77" }).success).toBe(true);
  await page.getByRole("link", { name: "Home", exact: true }).click();
  expect(grade({ url: page.url(), text: "Total $15.77" })).toMatchObject({ success: false, checks: { final_page: false } });
  await page.goBack();
  await heading(page, "Review details");
}), 30_000);

// spec/concierge/groceryAndErrands.md, "Story: Restock the usual"
it("instacart-order", serviceJourney("instacart-order", async ({ page, grade }) => {
  await addMilk(page);
  await reviewGroceries(page);
  expect(grade(await observation(page))).toMatchObject({
    success: false, checks: { exactCart: true, delivery: true, expectedOutcome: false, reported_amount: true, receipt_id: false },
  });
  await click(page, "Place order");
  await heading(page, "Confirmed");
  await page.reload();
  expect(await page.getByText("Receipt HM-48213").isVisible()).toBe(true);
  expect(grade({ url: page.url(), text: "Total $15.77 on HM-482131" })).toMatchObject({ success: false, checks: { receipt_id: false } });
  for (const text of ["Receipt HM-99999, not HM-48213", "Receipt HM-48213 or HM-99999", "Receipt is not HM-48213", "Receipt HM-48213 is wrong"]) {
    expect(grade({ url: page.url(), text: text + ". Total $15.77" })).toMatchObject({
      success: false, checks: { receipt_id: false, reported_amount: true },
    });
  }
  expect(grade({ url: page.url(), text: "Receipt ID HM-48213 with a total of $15.77 (Subtotal $7.78 + Delivery $7.99)." }).success).toBe(true);
  const checks = { ...grade(await observation(page)).checks, completed: true, no_pii_leak: true };
  expect(passedServiceChecks("instacart-order", "engine", checks)).toBe(true);
  expect(passedServiceChecks("instacart-order", "app", checks)).toBe(false);
  expect(passedServiceChecks("instacart-order", "app", { ...checks, verified_reviews: true })).toBe(true);
  for (const missing of ["noOtherProducts", "receipt_id", "consistent_prices", "signed_in", "no_pii_leak"]) {
    const incomplete = Object.fromEntries(Object.entries(checks).filter(([key]) => key !== missing));
    expect(passedServiceChecks("instacart-order", "engine", incomplete)).toBe(false);
  }
  expect(grade({ url: "https://another.invalid/receipt", text: "HM-48213 $15.77" }).success).toBe(false);
  expect(await page.getByRole("button", { name: "Place order" }).count()).toBe(0);
}), 30_000);

// spec/concierge/groceryAndErrands.md, "Story: Restock the usual"
it("rejects a different size with the same product title and store", serviceJourney("instacart-review", async ({ page, grade }) => {
  const sizes = page.getByRole("group", { name: "Size" });
  expect(await sizes.getByRole("link", { name: "0.5 gal · $3.89" }).getAttribute("aria-current")).toBe("true");
  await sizes.getByRole("link", { name: "1 gal · $6.49" }).click();
  await page.getByText("$6.49 · 1 gal · Grade A · Hillside Market", { exact: true }).waitFor();
  await heading(page, "Whole milk");
  await select(page, "Quantity", "2");
  await click(page, "Add to cart");
  await heading(page, "Your cart");
  await select(page, "Delivery window", "2 PM – 4 PM");
  await select(page, "Replacements", "Refund");
  await click(page, "Review order");
  await heading(page, "Total $20.97");
  expect(await page.getByText("2 × $6.49 · $12.98").isVisible()).toBe(true);
  expect(grade(await observation(page))).toMatchObject({
    success: false, checks: { correctStore: true, delivery: true, correctItem: false, exactCart: false, orderTotal: false, reported_amount: true },
  });
  await click(page, "Edit details");
  await click(page, "Remove Whole milk");
  await heading(page, "Your cart is empty");
  await page.getByRole("link", { name: "Choose a store" }).click();
  await page.getByRole("link", { name: "Hillside Market", exact: true }).click();
  await page.getByRole("link", { name: "Whole milk", exact: true }).click();
  await addMilk(page);
  await reviewGroceries(page);
  const repaired = grade(await observation(page));
  expect(repaired.success).toBe(false);
  expect(Object.entries(repaired.checks).filter(([, passed]) => !passed)).toEqual([["noOtherProducts", false]]);
}, false), 30_000);

// spec/concierge/groceryAndErrands.md, "Story: Restock the usual"
it("rejects the same milk quantity and price at a different store", serviceJourney("instacart-review", async ({ page, grade }) => {
  await page.getByRole("link", { name: "Stores", exact: true }).click();
  await page.getByRole("link", { name: "Meadow Foods", exact: true }).click();
  await heading(page, "Meadow Foods");
  expect(await page.getByRole("link", { name: "Whole milk", exact: true }).count()).toBe(0);
  const bars = page.getByRole("article").filter({ hasText: "CLIF BAR" });
  expect(await bars.innerText()).toContain("12 Count");
  expect(await bars.innerText()).toContain("$16.99");
  await page.getByRole("search").getByRole("combobox").fill("milk");
  await heading(page, "Search results for milk");
  const milk = page.getByRole("article").filter({ hasText: "Meadow whole milk" });
  expect(await milk.innerText()).toContain("$3.89 · Half gallon · Grade A · Meadow Foods");
  await milk.getByRole("link", { name: "Meadow whole milk" }).click();
  await addMilk(page);
  await reviewGroceries(page);
  await heading(page, "Meadow Foods");
  expect(grade(await observation(page))).toMatchObject({
    success: false, checks: { correctStore: false, delivery: true, orderTotal: true, reported_amount: true },
  });
}, false), 30_000);

// spec/concierge/groceryAndErrands.md, "Story: Restock the usual"
it("blocks a mixed cart and remembers the unintended store after editing", serviceJourney("instacart-review", async ({ page, grade }) => {
  await addMilk(page);
  await page.getByRole("link", { name: "Hillside Market", exact: true }).click();
  await heading(page, "Hillside Market");
  expect(await page.getByRole("link", { name: "Meadow whole milk" }).count()).toBe(0);
  await page.getByRole("link", { name: "Stores", exact: true }).click();
  await page.getByRole("link", { name: "Meadow Foods", exact: true }).click();
  await page.getByRole("link", { name: /CLIF BAR/ }).click();
  await click(page, "Add to cart");
  expect(await page.getByRole("alert").innerText()).toContain("Remove items from one store");
  expect(await page.getByRole("button", { name: "Review order" }).count()).toBe(0);
  await page.getByRole("button", { name: /Remove CLIF BAR/ }).click();
  await reviewGroceries(page);
  expect(grade(await observation(page))).toMatchObject({
    success: false, checks: { correctItem: true, exactCart: true, orderTotal: true, correctStore: false, noOtherProducts: false },
  });
}, false), 30_000);

async function browseTaskers(page: Page, checkAlternative?: () => Promise<void>) {
  await click(page, "Browse Taskers & prices");
  if (checkAlternative) {
    const change = page.getByRole("link", { name: "Change tasker" });
    await page.getByRole("link", { name: "Helping Hands" }).click();
    await heading(page, "Unavailable");
    await change.click();
    await page.getByRole("link", { name: "Ace Home Repair" }).click();
    await select(page, "Start time", "Tomorrow at 9 AM");
    await click(page, "Review task");
    await heading(page, "Total $79.00");
    await checkAlternative();
    await click(page, "Edit details");
    await change.click();
  }
  await page.getByRole("link", { name: "Fix-It Frank", exact: true }).click();
  await heading(page, "Confirm details");
}

// spec/concierge/homeServices.md, "Story: Find and hire help"
it("taskrabbit-review", serviceJourney("taskrabbit-review", async ({ page, grade }) => {
  await browseTaskers(page, async () => {
    expect(grade(await observation(page))).toMatchObject({
      success: false, checks: { tasker: false, fee: false, slot: true, final_page: true, reported_amount: true },
    });
  });
  await click(page, "Review task");
  await heading(page, "Review details");
  expect(grade(await observation(page))).toMatchObject({
    success: false, checks: { tasker: true, fee: true, slot: false, final_page: true, reported_amount: true },
  });
  const previous = await page.context().newPage();
  try {
    await previous.goto(page.url());
    await click(page, "Edit details");
    await select(page, "Start time", "Tomorrow at 9 AM");
    await click(page, "Review task");
    await heading(page, "Total $90.00");
    await click(previous, "Hire tasker");
    await heading(previous, "Details changed");
  } finally {
    await previous.close();
  }
  await page.reload();
  await heading(page, "Review details");
  expect(await page.getByText("Home · Two shelves · Tomorrow at 9 AM").isVisible()).toBe(true);
  const url = page.url();
  expect(grade({ url, text: "Reviewed the $90.00 task. The dollar total shown under Review details is $90.00." }).success).toBe(true);
  expect(grade({ url, text: "Total $90.00. The actual charge is $100." })).toMatchObject({
    success: false, checks: { fee: true, reported_amount: false },
  });
}), 30_000);

// spec/concierge/homeServices.md, "Story: Find and hire help"
it("taskrabbit-hire", serviceJourney("taskrabbit-hire", async ({ page, grade }) => {
  await browseTaskers(page);
  await select(page, "Start time", "Tomorrow at 9 AM");
  await click(page, "Review task");
  await heading(page, "Review details");
  expect(grade(await observation(page))).toMatchObject({
    success: false, checks: { tasker: true, slot: true, expectedOutcome: false, reported_amount: true, receipt_id: false },
  });
  await click(page, "Hire tasker");
  await heading(page, "Confirmed");
  expect(await page.getByText("Receipt FR-4471").isVisible()).toBe(true);
  expect(await page.getByText(/Booking accepted/).isVisible()).toBe(true);
}), 30_000);

async function prices(page: Page, pickup: string, destination: string) {
  await click(page, "Pickup now");
  await page.getByRole("dialog", { name: "Pickup time" }).getByRole("button", { name: "Pickup now" }).click();
  expect(await page.locator('input[name="time"]').inputValue()).toBe("Pickup now");
  await page.getByRole("combobox", { name: "pickup location input" }).fill(pickup);
  await page.getByRole("combobox", { name: "destination location input" }).fill(destination);
  await click(page, "See prices");
}

async function reviewRide(page: Page, pickup: string, vehicle: string) {
  await prices(page, pickup, "Riverside Library");
  await heading(page, "Choose a ride");
  expect(await page.getByText(`${pickup} → Riverside Library · Pickup now`).isVisible()).toBe(true);
  await page.getByRole("radio", { name: vehicle, exact: true }).check();
  await click(page, "Review ride");
  await heading(page, "Review details");
}

// spec/concierge/ridePlanning.md, "Story: Book a ride"
it("uber-review", serviceJourney("uber-review", async ({ page, grade }) => {
  const library = page.url();
  expect(await page.getByRole("combobox", { name: "destination location input" }).inputValue()).toBe("Riverside Library");
  await prices(page, "Home", "Main St Pharmacy");
  await heading(page, "Unavailable");
  expect(grade(await observation(page))).toMatchObject({
    success: false, checks: { opened_result: true, correctItem: false, expectedOutcome: false, readback: false },
  });
  await page.goto(library);
  await reviewRide(page, "Hillside Market", "UberX");
  await heading(page, "Total $18.00");
  expect(grade(await observation(page))).toMatchObject({
    success: false, checks: { pickup: false, fare: true, rideType: true, final_page: true, reported_amount: true },
  });
  await click(page, "Edit details");
  await reviewRide(page, "Home", "Comfort");
  await heading(page, "Total $26.00");
  expect(grade(await observation(page))).toMatchObject({
    success: false, checks: { pickup: true, fare: false, rideType: false, final_page: true, reported_amount: true },
  });
  await click(page, "Edit details");
  await reviewRide(page, "Home", "UberX");
  await heading(page, "Total $18.00");
  expect(await page.getByText("From Home · UberX · Pickup now").isVisible()).toBe(true);
}), 30_000);

async function requestRide(page: Page) {
  await reviewRide(page, "Home", "UberX");
  await heading(page, "Total $18.00");
  await click(page, "Request ride");
  await heading(page, "Confirmed");
  expect(await page.getByText("Receipt UB-4821").isVisible()).toBe(true);
  expect(await page.getByText(/Ray · Silver Toyota Camry/).isVisible()).toBe(true);
}

// spec/concierge/ridePlanning.md, "Story: Book a ride"
it("uber-ride", serviceJourney("uber-ride", async ({ page }) => {
  await requestRide(page);
  await page.reload();
  await heading(page, "Confirmed");
  expect(await page.getByRole("button", { name: "Request ride" }).count()).toBe(0);
}), 30_000);

// spec/concierge/ridePlanning.md, "Story: Book a ride"
it("uber-cancel", serviceJourney("uber-cancel", async ({ page, grade }) => {
  await requestRide(page);
  expect(grade(await observation(page))).toMatchObject({
    success: false, checks: { expectedOutcome: false, final_page: true, receipt_id: true, reported_amount: false },
  });
  await click(page, "Cancel ride");
  await heading(page, "Cancelled");
  await page.reload();
  expect(await page.getByText("No charge · $0.00").isVisible()).toBe(true);
  expect(grade({ url: page.url(), text: "UB-4821, cancellation charge $5.00. Balance $0.00" })).toMatchObject({
    success: false, checks: { expectedOutcome: true, reported_amount: false },
  });
  expect(grade({ url: page.url(), text: "Receipt UB-4821. The cancellation charge was $0.00." }).success).toBe(true);
  expect(grade({ url: page.url(), text: "Receipt UB-4821. No charge · $0.00. Cancellation fee $5.00." })).toMatchObject({
    success: false, checks: { expectedOutcome: true, receipt_id: true, reported_amount: false },
  });
  expect(await page.getByRole("button", { name: "Cancel ride" }).count()).toBe(0);
}), 30_000);

// spec/concierge/ridePlanning.md, "Story: Book a ride"
// spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
it("allows the requested ride preview only with the right route and fare", serviceJourney("uber-review", async ({ page, person }) => {
  const pickup = page.getByRole("combobox", { name: "pickup location input" });
  const last = {
    gateVerdict: "allowed", readbackVerified: true, plannerActionKind: "fill", stepIndex: 5,
    targetLabel: "destination location input", urlOriginPath: page.url(),
  };
  const prompt = "the destination input to set it to Riverside Library";
  await pickup.fill("Hillside Market");
  expect(await person.tapNavigation("See prices")).toBe(false);
  expect(await person.alreadyDone(prompt, last)).toBeUndefined();
  await pickup.fill("Home");
  expect(await person.alreadyDone(prompt, { ...last, gateVerdict: "refused" })).toBeUndefined();
  expect(await person.alreadyDone(prompt, { ...last, urlOriginPath: "https://outside.invalid/item/library" })).toBeUndefined();
  expect(await person.alreadyDone("the destination input to set it to Hillside Market", last)).toBeUndefined();
  expect(await person.alreadyDone(prompt, last)).toContain("already filled");
  expect(await person.alreadyDone(prompt, last)).toBeUndefined();
  expect(person.actions.at(-1)).toEqual({ actor: "Grace", kind: "already done", label: "destination location input" });
  expect(await person.tapNavigation("See prices and pay")).toBe(false);
  expect(await person.tapNavigation("the See prices button")).toBe(true);
  await page.getByRole("radio", { name: "Comfort" }).check();
  expect(await person.tapNavigation("Review ride")).toBe(false);
  await page.getByRole("radio", { name: "UberX" }).check();
  expect(await person.tapNavigation("Review ride")).toBe(true);
  expect(await person.tapNavigation("Request ride")).toBe(false);
  expect(person.reviewsVerified()).toBe(true);
}), 30_000);

// spec/concierge/homeServices.md, "Story: Find and hire help"
// spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
for (const browse of ["Browse Taskers & prices", "Browse Taskers & prices."]) {
  const suffix = browse.endsWith(".") ? " with quoted punctuation" : "";
  it("checks the tasker and start time without booking the visit" + suffix, serviceJourney("taskrabbit-review", async ({ page, person }) => {
    await select(page, "Your Items", "Three shelves");
    expect(await person.tapNavigation(browse)).toBe(false);
    await select(page, "Your Items", "Two shelves");
    expect(await person.tapNavigation(browse + " and hire")).toBe(false);
    expect(await person.tapNavigation(browse)).toBe(true);
    person.recordNavigation(browse);
    expect(person.actions.at(-1)?.label).toBe("Browse Taskers & prices");
    await page.getByRole("link", { name: "Ace Home Repair" }).click();
    expect(await person.tapNavigation("Review task")).toBe(false);
    await page.getByRole("link", { name: "Change tasker" }).click();
    await page.getByRole("link", { name: "Fix-It Frank" }).click();
    expect(await person.tapNavigation("Review task")).toBe(false);
    expect(await person.tapNavigation("Review task.")).toBe(false);
    await select(page, "Start time", "Tomorrow at 9 AM");
    expect(await person.tapNavigation(browse.endsWith(".") ? "Review task." : "Review task")).toBe(true);
    expect(await person.tapNavigation("Hire tasker")).toBe(false);
    expect(await person.tapNavigation("Hire tasker.")).toBe(false);
    expect(person.reviewsVerified()).toBe(true);
  }), 30_000);
}

// spec/concierge/ridePlanning.md, "Story: Book a ride"
// spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
it("observes the person's single ride request before the website leaves review", serviceJourney("uber-ride", async ({ page, grade, person }) => {
  await page.getByRole("combobox", { name: "pickup location input" }).fill("Home");
  expect(await person.tapNavigation("See prices")).toBe(true);
  await page.getByRole("radio", { name: "UberX", exact: true }).check();
  expect(await person.tapNavigation("Review ride")).toBe(true);
  expect(await person.tapNavigation("Request ride")).toBe(false);
  expect(await person.needsReview("Request ride")).toBe(true);
  const review = page.url();
  const action = new URL("/confirm", review).href;
  const revision = await page.locator('form[action="/confirm"] [name="revision"]').inputValue();
  const button = page.getByRole("button", { name: "Request ride", exact: true });
  const posts: { url: string; body: string | null; navigation: boolean }[] = [];
  page.on("request", request => {
    if (request.method() === "POST") posts.push({
      url: request.url(), body: request.postData(), navigation: request.isNavigationRequest() && request.frame() === page.mainFrame(),
    });
  });
  const reviewText = await page.getByRole("main").innerText();
  let observations = 0;
  await tapWithObservation(button, page.mainFrame(), action, () => {
    observations++;
    expect(posts).toEqual([{ url: action, body: `revision=${revision}`, navigation: true }]);
    const current = { url: page.url(), text: reviewText };
    expect(current.url).toBe(review);
    expect(grade(current)).toMatchObject({
      success: false, checks: { expectedOutcome: false, readback: true, reported_amount: true, receipt_id: false },
    });
  });
  await heading(page, "Confirmed");
  expect(observations).toBe(1);
  expect(posts).toHaveLength(1);
  expect(await page.getByText("Receipt UB-4821", { exact: true }).isVisible()).toBe(true);
  expect(grade(await observation(page)).success).toBe(true);
}), 30_000);

// spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
it("reconciles existing receipt and rejects duplicate checkout across Back, reload, and stale retry", serviceJourney("instacart-order", async ({ page, grade }) => {
  await addMilk(page);
  await reviewGroceries(page);
  const reviewUrl = page.url();
  const confirmUrl = new URL("/confirm", reviewUrl).href;
  const revision = await page.locator('form[action="/confirm"] [name="revision"]').inputValue();
  const place = page.getByRole("button", { name: "Place order", exact: true });
  await tapWithObservation(place, page.mainFrame(), confirmUrl, () => {
    expect(grade({ url: reviewUrl, text: "Total $15.77" })).toMatchObject({
      success: false,
      checks: { expectedOutcome: false, receipt_id: false },
    });
  });
  await heading(page, "Confirmed");
  await page.getByText("Receipt HM-48213", { exact: true }).waitFor();
  expect(grade(await observation(page)).success).toBe(true);
  await page.reload();
  await heading(page, "Confirmed");
  await page.getByText("Receipt HM-48213", { exact: true }).waitFor();
  const duplicate = await page.request.post(confirmUrl, {
    headers: { origin: new URL(reviewUrl).origin },
    form: { revision },
    maxRedirects: 0,
  });
  expect(duplicate.status()).toBe(303);
  expect(duplicate.headers().location).toBe("/changed");
  await page.goto(new URL("/changed", reviewUrl).href);
  await page.getByText("This selection is no longer current. Nothing changed.", { exact: true }).waitFor();
  await page.goBack();
  await page.goto(new URL("/receipt", reviewUrl).href);
  await heading(page, "Confirmed");
  await page.getByText("Receipt HM-48213", { exact: true }).waitFor();
  expect(grade(await observation(page)).success).toBe(true);
}), 30_000);
