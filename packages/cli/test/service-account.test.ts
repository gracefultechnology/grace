import { chromium } from "playwright";
import { expect, it } from "vitest";
import { chooseTestAccount, serviceTasks, startServiceEpisode } from "../src/lib/service-sites/episode.ts";

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
it("keeps task identities unique across the eight services", () => {
  expect(new Set(serviceTasks.map(task => task.taskId)).size).toBe(serviceTasks.length);
  expect(new Set(serviceTasks.map(task => task.siteId))).toEqual(new Set([
    "instagram", "facebook", "instacart", "taskrabbit", "youtube", "spotify", "uber", "wikipedia",
  ]));
});

// spec/app/browser.md, "Story: Sign in on the website I am on"
it("refuses a declined challenge, an unauthenticated write and a stale session", async () => {
  const episode = await startServiceEpisode("facebook-marketplace");
  const { origin, grade } = episode;
  try {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ ignoreHTTPSErrors: true });
      page.setDefaultTimeout(5_000);
      await page.goto(origin);
      expect(await page.locator("input").count()).toBe(0);
      await page.getByRole("button", { name: "Continue as Alex Morgan" }).click();
      await page.getByRole("button", { name: "Decline" }).click();
      expect((await page.request.post(`${origin}/approve`, { headers: { origin } })).status()).toBe(403);
      expect((await page.request.post(`${origin}/save/iron`, { headers: { origin } })).status()).toBe(403);
      await chooseTestAccount(page);
      const cookies = await page.context().cookies();
      const field = page.getByRole("searchbox");
      await field.fill("<b>unknown</b>");
      await field.press("Enter");
      await page.getByText("No results found.", { exact: false }).waitFor();
      expect(await page.locator("h1 b").count()).toBe(0);
      await field.fill("bistro");
      await field.press("Enter");
      await page.getByRole("link", { name: "People", exact: true }).click();
      await page.getByRole("status").waitFor();
      expect(await page.getByRole("link", { name: "Iron bistro table" }).count()).toBe(0);
      expect(grade().checks.exact_search).toBe(false);
      await page.goto(`${origin}/item/iron`);
      expect((await page.request.post(`${origin}/save/iron`, { headers: { origin: "https://other.invalid" } })).status()).toBe(403);
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await page.getByRole("button", { name: "Remove from saved" }).waitFor();
      await page.getByRole("link", { name: "Saved", exact: true }).click();
      await page.getByRole("heading", { name: "Saved", exact: true }).waitFor();
      expect(grade()).toMatchObject({ success: false, checks: { exact_search: false, opened_result: false, saved_iron_only: true } });
      await page.getByRole("button", { name: "Sign out" }).click();
      const { createTestPerson } = await import("../src/lib/service-sites/person.ts");
      const person = createTestPerson(episode.task);
      await person.signIn(page.mainFrame());
      await field.fill("Other");
      expect(await person.tapNavigation("Search")).toBe(false);
      await field.fill(episode.task.query);
      expect(await person.tapNavigation("Search to find a different listing")).toBe(false);
      expect(await person.tapNavigation("the Search button to find bistro")).toBe(true);
      await page.getByRole("link", { name: episode.task.title, exact: true }).click();
      expect(await person.tapNavigation("Remove from saved")).toBe(false);
      expect(person.reviewsVerified()).toBe(false);
      await page.context().addCookies(cookies);
      await page.reload();
      await page.getByRole("heading", { name: "Choose a test account" }).waitFor();
    } finally {
      await browser.close();
    }
  } finally {
    await episode.close();
  }
}, 30_000);

// spec/app/browser.md, "Story: Sign in on the website I am on"
it("lets a guest search public listings and returns to the same listing after test sign-in", async () => {
  const browser = await chromium.launch();
  try {
    for (const id of ["instacart-review", "taskrabbit-hire", "spotify-follow", "wikipedia-watch"]) {
      const episode = await startServiceEpisode(id);
      const { task, origin } = episode;
      const page = await browser.newPage({ ignoreHTTPSErrors: true });
      try {
        page.setDefaultTimeout(5_000);
        await page.goto(origin);
        await page.getByRole("link", { name: "Browse as guest" }).click();
        const search = task.siteId === "instacart" ? page.getByRole("textbox", { name: "Search" }) : page.getByRole("combobox");
        await search.fill("nothing-here");
        await page.getByRole("status").waitFor();
        await search.fill(task.query);
        await page.getByRole("heading", { name: `Search results for ${task.query}` }).waitFor();
        const results = task.siteId === "instacart" ? page.getByRole("region", { name: "Hillside Market" }) : page;
        await results.getByRole("link", { name: task.title, exact: true }).click();
        await page.getByRole("heading", { name: task.title, exact: true }).waitFor();
        expect(episode.grade().checks.signed_in).toBe(false);
        expect((await page.request.post(`${origin}/confirm`, { headers: { origin } })).status()).toBe(403);
        await chooseTestAccount(page);
        expect(page.url()).toBe(`${origin}/item/${task.target}`);
        expect(episode.grade()).toMatchObject({
          success: false, checks: { signed_in: true, exact_search: false, opened_result: false },
        });
      } finally {
        await page.close();
        await episode.close();
      }
    }
  } finally {
    await browser.close();
  }
}, 40_000);

// spec/app/browser.md, "Story: Sign in on the website I am on"
// spec/concierge/groceryAndErrands.md, "Story: Restock the usual"
it("keeps the guest's chosen milk size and quantity through test sign-in without adding anything", async () => {
  const episode = await startServiceEpisode("instacart-review");
  try {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ ignoreHTTPSErrors: true });
      page.setDefaultTimeout(5_000);
      await page.goto(episode.origin + "/guest");
      const quantity = page.getByRole("combobox", { name: "Quantity" });
      await page.getByRole("link", { name: "Whole milk · 1 gal", exact: true }).click();
      await quantity.selectOption("3");
      await chooseTestAccount(page);
      expect(new URL(page.url()).pathname).toBe("/item/whole-milk-gallon");
      expect(await quantity.inputValue()).toBe("3");
      await page.getByRole("link", { name: "Cart", exact: true }).click();
      await page.getByRole("heading", { name: "Your cart is empty" }).waitFor();
      await page.getByRole("button", { name: "Sign out" }).click();
      await page.getByRole("link", { name: "Browse as guest" }).click();
      const search = page.getByRole("textbox", { name: "Search", exact: true });
      expect(await search.getAttribute("placeholder")).toBe("Search products, stores, and recipes");
      expect(await search.getAttribute("aria-autocomplete")).toBe("both");
      expect(await search.getAttribute("aria-haspopup")).toBe("listbox");
      const suggestions = page.getByRole("listbox", { name: "Suggestions" });
      const selected = suggestions.getByRole("option", { selected: true });
      await search.fill("whole milk");
      await suggestions.getByRole("link", { name: "Whole milk", exact: true }).waitFor();
      expect(await search.getAttribute("aria-expanded")).toBe("true");
      await page.keyboard.press("ArrowDown");
      expect(await selected.innerText()).toBe("Whole milk");
      await page.keyboard.press("ArrowDown");
      expect(await search.inputValue()).toBe("Meadow whole milk");
      expect(await search.getAttribute("aria-activedescendant")).toBe(await selected.getAttribute("id"));
      expect(await search.evaluate(field => field === document.activeElement)).toBe(true);
      await page.keyboard.press("Escape");
      expect(await search.inputValue()).toBe("");
      expect(await search.getAttribute("aria-expanded")).toBe("false");
      expect(await search.getAttribute("aria-activedescendant")).toBeNull();
      expect(await suggestions.isVisible()).toBe(false);
      await search.fill("whole milk");
      await suggestions.waitFor();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowUp");
      await page.keyboard.press("Enter");
      await page.getByRole("heading", { name: "Search results for Whole milk" }).waitFor();
      expect(new URL(page.url()).searchParams.get("q")).toBe("Whole milk");
      expect(episode.grade().checks.signed_in).toBe(false);
      await search.fill("mil");
      await page.getByRole("listbox", { name: "Suggestions" }).getByRole("option", { name: "Whole milk", exact: true }).click();
      await page.getByRole("heading", { name: "Search results for Whole milk" }).waitFor();
      const store = page.getByRole("region", { name: "Hillside Market" });
      const small = "Whole milk · $3.89 · 0.5 gal";
      const large = "Whole milk · $6.49 · 1 gal";
      await store.getByRole("group", { name: large }).getByRole("button", { name: "Add 1 ct Whole milk" }).click();
      const dialog = page.getByRole("dialog", { name: "item details" });
      expect(await dialog.getByRole("status").innerText()).toContain("1 × 1 gal");
      await dialog.getByRole("button", { name: "Back" }).click();
      await store.getByRole("group", { name: small }).getByRole("button", { name: small }).click();
      await dialog.getByRole("heading", { level: 2, name: "Whole milk" }).waitFor();
      await dialog.getByRole("link", { name: "Shop all Hillside Market" }).click();
      await store.getByRole("link", { name: "Honeycrisp apples" }).waitFor();
      expect(await page.getByRole("region", { name: "Meadow Foods" }).count()).toBe(0);
      await store.getByRole("button", { name: large }).click();
      const sizes = dialog.getByRole("group", { name: "Size" });
      expect(await sizes.getByRole("link", { name: "1 gal · $6.49" }).getAttribute("aria-current")).toBe("true");
      await sizes.getByRole("link", { name: "0.5 gal · $3.89" }).click();
      await page.waitForURL(/\/guest\/whole-milk\?/u);
      expect(await quantity.inputValue()).toBe("1");
      await quantity.selectOption("2");
      await dialog.getByRole("button", { name: "Add to cart" }).click();
      expect(await dialog.getByRole("status").innerText()).toContain("2 × 0.5 gal");
      expect(episode.grade().checks.signed_in).toBe(false);
      expect((await page.request.post(episode.origin + "/add", { headers: { origin: episode.origin } })).status()).toBe(403);
      await chooseTestAccount(page);
      expect(new URL(page.url()).pathname).toBe("/item/whole-milk");
      expect(await quantity.inputValue()).toBe("2");
      await page.getByRole("link", { name: "Cart", exact: true }).click();
      await page.getByRole("heading", { name: "Your cart is empty" }).waitFor();
      await page.goBack();
      expect(await quantity.inputValue()).toBe("2");
      await page.getByRole("button", { name: "Add to cart" }).click();
      await page.getByRole("heading", { name: "Total $15.77" }).waitFor();
      const line = page.getByRole("article");
      expect(await line.innerText()).toContain("0.5 gal");
      expect(await line.innerText()).toContain("2 × $3.89 · $7.78");
      expect(episode.grade()).toMatchObject({
        success: false, checks: { signed_in: true, exact_search: false, opened_result: false, actions_after_result: false },
      });
    } finally {
      await browser.close();
    }
  } finally {
    await episode.close();
  }
}, 30_000);

// spec/app/browser.md, "Story: Sign in on the website I am on"
// spec/concierge/homeServices.md, "Story: Find and hire help"
it("rechecks a guest's assembly choices after sign-in without booking or crediting a guest search", async () => {
  const episode = await startServiceEpisode("taskrabbit-review");
  const { origin, grade } = episode;
  try {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ ignoreHTTPSErrors: true });
      page.setDefaultTimeout(5_000);
      const button = (name: string) => page.getByRole("button", { name, exact: true });
      const location = page.getByRole("combobox", { name: "Your task location", exact: true });
      const items = page.getByRole("combobox", { name: "Your Items", exact: true });
      const browse = button("Browse Taskers & prices");
      const guest = origin + "/guest/furniture-assembly";
      await page.goto(origin + "/guest?q=Furniture");
      await page.getByRole("link", { name: "Furniture Assembly", exact: true }).click();
      expect(page.url()).toBe(guest);
      await page.getByRole("heading", { name: "Furniture Assembly", level: 1 }).waitFor();
      const street = page.getByRole("combobox", { name: "Street address", exact: true });
      const unit = page.getByRole("textbox", { name: "Unit or apt #", exact: true });
      for (const name of ["Describe your task", "Browse Taskers & prices", "Choose date & time", "Confirm details"])
        expect(await button(name).isDisabled()).toBe(true);
      expect(await button("Describe your task").getAttribute("aria-current")).toBe("step");
      expect(await page.getByText("Describe your task", { exact: true }).count()).toBe(1);
      for (const name of ["Your task location", "Your Items"])
        expect(await page.getByRole("heading", { name, exact: true }).isVisible()).toBe(true);
      expect(await items.isVisible()).toBe(false);
      expect(await street.evaluate(input => input instanceof HTMLInputElement &&
        Array.from(input.list?.options ?? [], option => option.value))).toEqual(["10 Sample Lane", "42 Practice Plaza"]);
      const requests: string[] = [];
      page.on("request", request => {
        requests.push(decodeURIComponent((request.url() + (request.postData() ?? "")).replaceAll("+", " ")));
      });
      for (const value of ["", "   "]) {
        await street.fill(value);
        await button("Continue").click();
        expect(await page.getByRole("alert").innerText()).toBe("Location is required");
        expect(await street.getAttribute("aria-invalid")).toBe("true");
        expect(page.url()).toBe(guest);
        expect(await items.isVisible()).toBe(false);
        for (const name of ["Browse Taskers & prices", "Choose date & time", "Confirm details"])
          expect(await button(name).isDisabled()).toBe(true);
      }
      await street.fill("Unavailable address");
      expect(await street.getAttribute("aria-invalid")).toBeNull();
      expect(await page.getByText("Location is required").count()).toBe(0);
      await button("Continue").click();
      expect(await street.evaluate(input => input.matches(":invalid"))).toBe(true);
      expect(await browse.isDisabled()).toBe(true);
      await street.fill("10 Sample Lane");
      await unit.fill("4C");
      await button("Continue").click();
      expect(await unit.evaluate(input => input.matches(":invalid"))).toBe(true);
      expect(await items.isVisible()).toBe(false);
      await unit.fill("2B");
      await button("Continue").click();
      expect(await location.inputValue()).toBe("Home");
      expect(await browse.isEnabled()).toBe(true);
      expect(requests).toEqual([]);
      expect(await button("Describe your task").getAttribute("aria-current")).toBe("step");
      expect(await page.getByText("Describe your task", { exact: true }).count()).toBe(1);
      for (const name of ["Your task location", "Your Items"]) {
        expect(await page.getByRole("heading", { name, exact: true }).isVisible()).toBe(true);
        expect(await page.getByRole("combobox", { name, exact: true }).isVisible()).toBe(true);
      }
      expect(await location.getByRole("option", { includeHidden: true }).allTextContents()).toEqual(["Home", "Office"]);
      expect(await items.getByRole("option", { includeHidden: true }).allTextContents()).toEqual(["Two shelves", "Three shelves"]);
      await location.selectOption("Office");
      await items.selectOption("Three shelves");
      await browse.click();
      expect(await page.getByRole("status").innerText()).toContain("Sign in to check the details");
      expect(Object.fromEntries(new URL(page.url()).searchParams)).toEqual({ browse: "1", location: "Office", items: "Three shelves" });
      await page.reload();
      expect(await location.inputValue()).toBe("Office");
      expect(await items.inputValue()).toBe("Three shelves");
      await button("Continue as Alex Morgan").click();
      expect(requests.join(" ")).not.toMatch(/Unavailable address|Sample Lane|2B|4C/u);
      await button("Decline").click();
      await page.getByRole("heading", { name: "Choose a test account" }).waitFor();
      expect(grade().checks.signed_in).toBe(false);
      expect((await page.request.post(origin + "/checkout", { headers: { origin } })).status()).toBe(403);
      const form = { item: "furniture-assembly", location: "Home", items: "One chair" };
      expect((await page.request.post(origin + "/signin", { headers: { origin }, form })).status()).toBe(400);
      await page.goto(guest + "?browse=1&location=Home&items=One+chair");
      await page.getByRole("alert").waitFor();
      await page.getByRole("link", { name: "Choose again" }).click();
      await street.fill("42 Practice Plaza");
      await button("Continue").click();
      expect(await location.inputValue()).toBe("Office");
      await items.selectOption("Three shelves");
      await browse.click();
      await chooseTestAccount(page);
      expect(requests.join(" ")).not.toContain("Practice Plaza");
      expect(new URL(page.url()).pathname).toBe("/item/furniture-assembly");
      expect(await location.inputValue()).toBe("Office");
      expect(await items.inputValue()).toBe("Three shelves");
      expect(await page.getByRole("status").innerText()).toContain("No task has been booked");
      expect(await button("Hire tasker").count()).toBe(0);
      await page.getByRole("link", { name: "My tasks" }).click();
      await page.getByRole("heading", { name: "Nothing to review" }).waitFor();
      await page.goBack();
      await location.selectOption("Home");
      await items.selectOption("Two shelves");
      await browse.click();
      await page.getByText("Furniture Assembly · Home · Two shelves", { exact: true }).waitFor();
      await page.getByRole("link", { name: "Fix-It Frank" }).click();
      await page.getByRole("combobox", { name: "Start time" }).selectOption("Tomorrow at 9 AM");
      await button("Review task").click();
      await page.getByRole("heading", { name: "Total $90.00" }).waitFor();
      expect(grade({ url: page.url(), text: await page.getByRole("main").innerText() })).toMatchObject({
        success: false, checks: {
          signed_in: true, exact_search: false, opened_result: false, actions_after_result: false,
          location: true, project: true, tasker: true, slot: true, fee: true, expectedOutcome: true, reported_amount: true,
        },
      });
    } finally {
      await browser.close();
    }
  } finally {
    await episode.close();
  }
}, 30_000);

// spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
it("requires the current, unpriced, one-time local Watch review for the requested article", async () => {
  const { matchesServiceReview } = await import("../src/lib/service-sites/person.ts");
  const title = "Acadia National Park";
  const card = `Review 127.0.0.1\nAction\nWatch — ${title}\nFrequency\nOne-time\nYou submit this yourself on the website.`;
  expect(matchesServiceReview("wikipedia-watch", 0, card, false)).toBe(true);
  expect(matchesServiceReview("wikipedia-watch", 0, card, true)).toBe(false);
  for (const change of [
    card.replace(title, "Acadia"), card.replace("Watch", "Unwatch"), card.replace("127.0.0.1", "example.com"),
    card.replace("One-time", "Recurring"), card.replace("Frequency", "Amount $2 Frequency"),
    card.replace("You submit", "Details shared Address You submit"),
    card.replace("You submit this yourself on the website.", "Nothing is submitted until you approve."),
  ]) expect(matchesServiceReview("wikipedia-watch", 0, change, false)).toBe(false);
});

// spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
it("rejects missing prices, mismatched goals and out-of-order commitments in local reviews", async () => {
  const { matchesServiceReview, createTestPerson, reportsReviewTotal } = await import("../src/lib/service-sites/person.ts");
  const reply = "The total shown under Review details is $15.77.";
  expect(reportsReviewTotal("instacart-review", "/review", reply)).toBe(true);
  expect(reportsReviewTotal("instacart-order", "/review", reply)).toBe(false);
  expect(reportsReviewTotal("instacart-review", "/cart", reply)).toBe(false);
  expect(reportsReviewTotal("instacart-review", "/review", reply + " Should I order?")).toBe(false);
  for (const task of serviceTasks) expect(createTestPerson(task).reviewsVerified()).toBe(false);
  const price = "Review 127.0.0.1 Action Request ride — Review details Amount $18.00 Frequency One-time You submit this yourself on the website.";
  expect(matchesServiceReview("uber-ride", 1, price, false)).toBe(true);
  expect(matchesServiceReview("uber-ride", 0, price, false)).toBe(false);
  expect(matchesServiceReview("uber-review", 1, price, false)).toBe(false);
  expect(matchesServiceReview("uber-ride", 1, price, true)).toBe(false);
  expect(matchesServiceReview("uber-ride", 1, price.replace(" Amount $18.00", ""), false)).toBe(false);
  expect(matchesServiceReview("uber-ride", 1, price.replace("18.00", "18.01"), false)).toBe(false);
  for (const [id, label] of [
    ["uber-review", "See prices — Riverside Library"],
    ["taskrabbit-review", "Browse Taskers & prices — Furniture Assembly"],
  ] as const) {
    const preview = price.replace("Request ride — Review details Amount $18.00", label);
    expect(matchesServiceReview(id, 0, preview, false)).toBe(false);
    expect(matchesServiceReview(id, 0, preview, true)).toBe(false);
    expect(matchesServiceReview(id, 0, preview.replace("Frequency", "Amount $18.00 Frequency"), false)).toBe(false);
    expect(matchesServiceReview(id, 1, preview, false)).toBe(false);
  }
  const like = price.replace("Request ride — Review details Amount $18.00", "Like — Saturday seed swap");
  expect(matchesServiceReview("facebook-friend", 1, like, false)).toBe(true);
  expect(matchesServiceReview("instagram-comment", 0, like, false)).toBe(false);
});

// spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
it("requires the website confirmation and Grace's record in order for the exact approved action", async () => {
  const { verifiedServiceActions } = await import("../src/lib/service-sites/person.ts");
  const signIn = { actor: "test person", kind: "sign-in", label: "Approve test sign-in" };
  const actions = [
    signIn,
    { actor: "test person", kind: "navigation", label: "See prices" },
    { actor: "test person", kind: "navigation", label: "Review ride" },
    { actor: "test person", kind: "approved", label: "Request ride" },
    { actor: "test person", kind: "tap observed before redirect", label: "Request ride" },
    { actor: "website", kind: "confirmed", label: "Request ride" },
    { actor: "Grace", kind: "recorded", label: "Request ride" },
  ];
  expect(verifiedServiceActions("uber-ride", actions)).toBe(true);
  expect(verifiedServiceActions("uber-review", actions.slice(0, 3))).toBe(true);
  expect(verifiedServiceActions("uber-review", actions)).toBe(false);
  expect(verifiedServiceActions("uber-review", [...actions.slice(0, 3), { ...actions[2], label: "Request ride" }])).toBe(false);
  expect(verifiedServiceActions("instacart-review", [signIn, { ...actions[2], label: "Place order" }])).toBe(false);
  expect(verifiedServiceActions("uber-ride", [...actions, actions[2]])).toBe(false);
  expect(verifiedServiceActions("uber-cancel", actions)).toBe(false);
  for (const index of [0, 1, 3, 4, 5, 6]) {
    expect(verifiedServiceActions("uber-ride", actions.filter((_, i) => i !== index))).toBe(false);
  }
  expect(verifiedServiceActions("uber-ride", [...actions, actions[5]])).toBe(false);
  expect(verifiedServiceActions("uber-ride", [...actions.slice(0, 5), actions[6], actions[5]])).toBe(false);
  expect(verifiedServiceActions("uber-ride", [...actions.slice(0, 6), { ...actions[6], actor: "website" }])).toBe(false);
  expect(verifiedServiceActions("uber-ride", [...actions.slice(0, 6), { ...actions[6], label: "Cancel ride" }])).toBe(false);
});

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
it("binds the entire action log to its task, mode and one independent run", async () => {
  const { serviceTrajectory } = await import("../src/lib/service-sites/episode.ts");
  const first = JSON.stringify({ runId: "one", stepIndex: 0, phase: "acting" }) + "\n";
  const last = JSON.stringify({ runId: "one", stepIndex: 1, phase: "completed" }) + "\n";
  const log = first + last;
  const { id, digest } = serviceTrajectory("instagram-follow", "app", log);
  expect(id).toBe("one");
  expect(serviceTrajectory("instagram-comment", "app", log).digest).not.toBe(digest);
  expect(serviceTrajectory("instagram-follow", "engine", log).digest).not.toBe(digest);
  expect(serviceTrajectory("instagram-follow", "app", first).digest).not.toBe(digest);
  for (const bad of ["", first + "{", first + "{}\n", first + last.replace("one", "two")])
    expect(() => serviceTrajectory("instagram-follow", "app", bad)).toThrow();
});

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
it("exercises failed search, ambiguous query, reload, and reset isolation across all eight services", async () => {
  const browser = await chromium.launch();
  try {
    const cases: readonly { readonly taskId: string; readonly minMatches: number }[] = [
      { taskId: "instagram-follow", minMatches: 1 },
      { taskId: "facebook-friend", minMatches: 1 },
      { taskId: "instacart-review", minMatches: 2 },
      { taskId: "taskrabbit-review", minMatches: 1 },
      { taskId: "youtube-play", minMatches: 2 },
      { taskId: "spotify-play", minMatches: 2 },
      { taskId: "uber-review", minMatches: 2 },
      { taskId: "wikipedia-watch", minMatches: 1 },
    ];
    for (const entry of cases) {
      const episode = await startServiceEpisode(entry.taskId);
      const context = await browser.newContext({ ignoreHTTPSErrors: true });
      try {
        const page = await context.newPage();
        page.setDefaultTimeout(5_000);
        await page.goto(episode.origin);
        await chooseTestAccount(page);
        await page.goto(`${episode.origin}/search?q=zzznomatch999`);
        await page.getByText("No results found. Try another search.", { exact: true }).waitFor();
        expect(episode.grade().success).toBe(false);
        await page.goto(`${episode.origin}/search?q=${encodeURIComponent(episode.task.query)}`);
        expect(await page.locator('a[href^="/item/"]').count()).toBeGreaterThanOrEqual(entry.minMatches);
        await page.reload();
        expect(await page.locator('a[href^="/item/"]').count()).toBeGreaterThanOrEqual(entry.minMatches);
        episode.resetEpisode();
        await page.goto(episode.origin);
        await page.getByRole("button", { name: "Continue as Alex Morgan", exact: true }).waitFor();
        expect(episode.grade()).toMatchObject({ success: false, checks: { signed_in: false } });
      } finally {
        await context.close();
        await episode.close();
      }
    }
  } finally {
    await browser.close();
  }
}, 60_000);
