import { chromium, type Page } from "playwright";
import { expect, test } from "vitest";
import { buildPrototype, checkBytes, readCamilla, readLayerSources } from "../src/commands/proto.ts";
import { prototypePage, prototypeRoot } from "./prototype-browser.ts";

const homeStory = 'spec/app/shell.md, "Story: Reach everyday tasks from Home"';
const openStory = 'spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"';
const editStory = 'spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"';
const toolbarStory = 'spec/app/browserControls.md, "Story: Offer one clear contextual toolbar action for login assist or Home shortcuts"';
const siteNames = ["YouTube", "Spotify", "Instacart", "Uber", "TaskRabbit", "Facebook", "Instagram", "Wikipedia"];

async function press(page: Page, name: string | RegExp, action: string, story = editStory) {
  const button = page.getByRole("button", { name, exact: true })
    .and(page.locator(`[data-quint="${action}"][data-story='${story}']`)).first();
  await button.waitFor({ state: "visible" });
  expect(await button.getAttribute("data-story")).toBe(story);
  await button.click();
}

async function shownView(page: Page) {
  return page.evaluate(() => {
    const { GraceCore, LAYER } = window as unknown as { GraceCore: { S: { view: string } }, LAYER: { problems: string[] } };
    return { view: GraceCore.S.view, problems: LAYER.problems };
  });
}

async function home(page: Page, index: number) {
  await page.locator('#rail [data-rail="Home"]').click();
  expect(await shownView(page)).toEqual({ view: "home", problems: [] });
  const noticeClose = page.locator("#axBan").getByRole("button", { name: "Close", exact: true });
  if (await noticeClose.isVisible()) await noticeClose.click();
  const dot = page.getByRole("navigation", { name: "Home pages" }).getByRole("button", { name: new RegExp(`^Page ${index + 1} of `) });
  expect(await dot.getAttribute("data-story")).toBe(homeStory);
  expect(await dot.getAttribute("data-quint")).toBe("chooseHomePage");
  await dot.click();
  await expect.poll(() => dot.getAttribute("aria-current")).toBe("page");
  await page.waitForFunction((target) => {
    const { GraceCore } = window as unknown as { GraceCore: { HM: { shift: number }, hmp: () => number[] } };
    return GraceCore.HM.shift === GraceCore.hmp()[target];
  }, index);
}

// spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"
// spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"
// spec/app/browserControls.md, "Story: Offer one clear contextual toolbar action for login assist or Home shortcuts"
test("Home and Internet share shortcuts in the redesign, leaving Camilla's base intact", async () => {
  const base = readCamilla(prototypeRoot);
  const sources = readLayerSources(prototypeRoot);
  const html = buildPrototype(base, sources);
  expect(checkBytes(base, html, sources).filter((result) => !result.ok)).toEqual([]);
  const browser = await chromium.launch();
  try {
    const { page, errors } = await prototypePage(browser, { servedHtml: html });
    expect(errors).toEqual([]);
    expect(await page.locator("#home .gx-qtile:not([inert] *)").count()).toBe(0);
    await home(page, 4);
    expect(await page.locator("#home .gx-qtile:not([inert] *)").count()).toBe(8);
    const add = page.getByRole("button", { name: "Add to Home", exact: true });
    for (const [index, name] of siteNames.entries()) {
      await home(page, index < 4 ? 3 : 5);
      if (name === "TaskRabbit") {
        const target = page.getByRole("button", { name: /^TaskRabbit:/ }).first();
        const earlier = page.getByRole("button", { name: /^Previous page:/ });
        const bounds = await earlier.boundingBox();
        if (!bounds) throw new Error("Home needs a visible Previous page button");
        expect((await target.boundingBox())?.x).toBeGreaterThanOrEqual(bounds.x + bounds.width);
      }
      await press(page, new RegExp(`^${name}:`), "openShortcut", openStory);
      await page.locator(`#pg [data-gx-site="${name.toLowerCase()}"]`).waitFor();
      expect(await add.count()).toBe(0);
      expect(await page.getByRole("button", { name: "On Home", exact: true }).count()).toBe(0);
    }
    await home(page, 4);
    await press(page, "Edit shortcuts", "editShortcut");
    await press(page, "Edit Wikipedia", "editShortcut");
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name", { exact: true }).fill("  ");
    await press(page, "Save changes", "editShortcut");
    expect(await dialog.getByRole("alert").textContent()).toContain("Enter a name");
    await dialog.getByLabel("Name", { exact: true }).fill("My encyclopedia");
    await press(page, "Save changes", "editShortcut");
    await page.getByRole("button", { name: "Remove My encyclopedia", exact: true }).click();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.getByRole("button", { name: "Remove My encyclopedia", exact: true }).click();
    await press(page, "Remove", "removeShortcut");
    expect(await page.locator("#home .gx-qtile:not([inert] *)").count()).toBe(7);
    await press(page, "Restore default shortcuts", "restoreDefaultShortcuts");
    expect(errors).toEqual([]);
    await page.getByRole("button", { name: "Edit Wikipedia", exact: true }).waitFor();
    await home(page, 4);
    await press(page, /^Wikipedia:/, "openShortcut", openStory);
    await page.locator('#bwin [data-b="back"]').click();
    await page.getByRole("button", { name: /^Allrecipes,/ }).click();
    await press(page, "Add to Home", "browserToolbarAction", toolbarStory);
    await dialog.getByLabel("Name", { exact: true }).fill("My recipes");
    await press(page, "Add to Home", "addShortcut");
    expect(await add.count()).toBe(0);
    const saved = await page.evaluate(() => localStorage.getItem("grace:prototype:home-shortcuts:1"));
    expect(saved).toContain("My recipes");
    await page.reload();
    await home(page, 5);
    await press(page, /^My recipes:/, "openShortcut", openStory);
    await page.locator('#pg [data-gx-site="allrecipes"]').waitFor();
    expect(await add.count()).toBe(0);
    expect(await page.evaluate(() => (window as unknown as { LAYER: { problems: string[] } }).LAYER.problems)).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}, 60_000);

// spec/app/index.md, "Story: Manage my saved passwords privately"
// spec/app/index.md, "Payment cards stay in the private Android vault"
test("Payment cards stay inside Passwords and deletion waits for the person", async () => {
  const browser = await chromium.launch();
  try {
    const { page, errors } = await prototypePage(browser);
    const cards = page.getByRole("button", { name: "Payment cards", exact: true });
    expect(await cards.count()).toBe(0);
    await home(page, 5);
    expect(await page.locator('#home .hgrid > [data-app="passwords"][inert]').count()).toBe(1);
    expect(await page.locator("#home").getByRole("button", { name: /^Passwords:/ }).count()).toBe(0);
    await home(page, 6);
    await press(page, "Passwords: Kept on this tablet", "openSurface", homeStory);
    expect(errors).toEqual([]);
    expect(await shownView(page)).toEqual({ view: "passwords", problems: [] });
    await expect.poll(() => page.locator("#apg").innerText()).toContain("Payment cards");
    await press(page, "Payment cards", "mayManagePaymentCards", 'spec/app/index.md, "Story: Manage my saved passwords privately"');
    const button = (name: string | RegExp) => page.locator("#apg").getByRole("button", { name, exact: true });
    await button("Card ending in 4242").waitFor();
    await button("Add a demo card").click();
    const added = button(/^Card ending in 5\d{3}$/);
    const label = await added.innerText();
    await button("Change expiration").click();
    await page.locator("#apg").getByText(/expires 12\/34/).waitFor();
    await button("Delete").click();
    await button("Keep card").click();
    await button(label).click();
    await button("Delete").click();
    await button("Delete card").click();
    expect(await added.count()).toBe(0);
    await button("Card ending in 4242").waitFor();
    await home(page, 0);
    expect(await cards.isVisible()).toBe(false);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}, 30_000);

async function openSignedIn(page: Page, name: string) {
  await home(page, siteNames.indexOf(name) < 4 ? 3 : 5);
  await press(page, new RegExp(`^${name}:`), "openShortcut", openStory);
  const site = page.locator("#pg");
  await site.getByRole("button", { name: "Sign in", exact: true }).click();
  await site.getByLabel("Email or username", { exact: true }).fill("margaret@example.test");
  await site.getByLabel("Password", { exact: true }).fill("typed-by-her");
  await site.getByRole("button", { name: "Sign in", exact: true }).click();
  await site.getByRole("button", { name: "Sign out", exact: true }).waitFor();
  return site;
}

// spec/app/billCues.md, "Story: Guide me on any website with the same clear rings"
// spec/app/browserControls.md, "Story: Offer one clear contextual toolbar action for login assist or Home shortcuts"
// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
test("The eight login previews offer one saved login and require an explicit sign-in tap", async () => {
  const browser = await chromium.launch();
  try {
    const { page, errors } = await prototypePage(browser);
    const cueStory = 'spec/app/billCues.md, "Story: Guide me on any website with the same clear rings"';
    const site = page.locator("#pg");
    for (const [index, name] of siteNames.entries()) {
      await home(page, index < 4 ? 3 : 5);
      await press(page, new RegExp(`^${name}:`), "openShortcut", openStory);
      if (name === "Wikipedia") await site.getByRole("button", { name: "Sign in", exact: true }).click();
      await press(page, "Sign in", "sitePersonOnlyTap", cueStory);
      await site.getByRole("alert").filter({ hasText: /type your username and password/i }).waitFor();
      const saved = `Saved ${name} login`;
      expect(await page.getByRole("button", { name: saved, exact: true }).count()).toBe(1);
      await press(page, saved, "browserToolbarAction", toolbarStory);
      expect(await shownView(page)).toEqual({ view: "passwords", problems: [] });
      await home(page, index < 4 ? 3 : 5);
      await press(page, new RegExp(`^${name}:`), "openShortcut", openStory);
      expect(await site.getByLabel("Password", { exact: true }).inputValue()).toBe("");
      await site.getByLabel("Email or username", { exact: true }).fill("margaret@example.test");
      await site.getByLabel("Password", { exact: true }).fill("typed-by-her");
      expect(await site.getByRole("button", { name: "Sign out", exact: true }).count()).toBe(0);
      await press(page, "Sign in", "sitePersonOnlyTap", cueStory);
      await press(page, "Sign out", "sitePersonOnlyTap", cueStory);
      expect(await site.getByLabel("Password", { exact: true }).inputValue()).toBe("");
    }
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}, 60_000);

// spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"
// spec/app/browserControls.md, "Story: Offer one clear contextual toolbar action for login assist or Home shortcuts"
test("Home opens the saved layout at the capacity boundaries and ignores unsafe or duplicate destinations", async () => {
  const html = buildPrototype(readCamilla(prototypeRoot), readLayerSources(prototypeRoot));
  const browser = await chromium.launch();
  try {
    const { page, errors } = await prototypePage(browser, { servedHtml: html, timeout: 6500 });
    const saved = Array.from({ length: 17 }, (_, i) => ({ title: `Site ${i + 1}`, url: `https://site-${i}.example/` }));
    async function restore(rows: typeof saved, sizes: number[], pages: number) {
      await page.evaluate((stored) => localStorage.setItem("grace:prototype:home-shortcuts:1", JSON.stringify(stored)), rows);
      await page.reload();
      expect(await page.locator("#hPager [data-hp]").count()).toBe(pages);
      const groups = page.locator("#home .hgrid > .gx-cluster");
      expect(await groups.count()).toBe(sizes.length);
      for (const [i, count] of sizes.entries()) {
        await home(page, 3 + i);
        expect(await groups.nth(i).locator(".gx-qtile:not([inert] *)").count()).toBe(count);
      }
      expect(await shownView(page)).toEqual({ view: "home", problems: [] });
    }
    await restore([], [], 5);
    await restore(saved.slice(0, 2), [2], 6);
    await home(page, 3);
    const first = await page.getByRole("button", { name: /^Site 1:/ }).boundingBox();
    const second = await page.getByRole("button", { name: /^Site 2:/ }).boundingBox();
    expect(first?.x).toBe(second?.x);
    expect(second?.y).toBeGreaterThan(first?.y ?? Number.POSITIVE_INFINITY);
    await restore(saved.slice(0, 3), [3], 6);
    await restore(saved.slice(0, 5), [4, 1], 7);
    await restore(saved.slice(0, 13), [4, 4, 4, 1], 9);
    await restore(saved.slice(0, 16), [4, 4, 4, 4], 9);
    await home(page, 6);
    await press(page, /^Site 16:/, "openShortcut", openStory);
    await page.locator('#bwin [data-b="back"]').click();
    await page.getByRole("button", { name: /^Allrecipes,/ }).click();
    await page.locator('#pg [data-gx-site="allrecipes"]').waitFor();
    expect(await page.getByRole("button", { name: "Add to Home", exact: true }).count()).toBe(0);
    for (const bad of ["http://unsafe.example/", "https://username@private.example/", "data:text/plain,example", "https://www.site-0.example:8080/another"]) {
      await restore([...saved.slice(0, 1), { title: "Rejected", url: bad }], [4, 4], 7);
      expect(await page.locator('[aria-label^="Rejected:"]').count()).toBe(0);
    }
    await restore([
      { title: "A", url: "https://help.exaMple.co.uk:8080/one" },
      { title: "B", url: "https://account.example.co.uk/two" },
    ], [4, 4], 7);
    await restore([
      { title: "A", url: "https://one.github.io/" },
      { title: "B", url: "https://two.github.io/" },
      { title: "C", url: "https://another.co.uk/" },
    ], [3], 6);
    await restore(saved, [4, 4], 7);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}, 90_000);

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
test("TaskRabbit books the tasker named on the button", async () => {
  const browser = await chromium.launch();
  try {
    const { page, errors } = await prototypePage(browser, { timeout: 15_000 });
    const site = await openSignedIn(page, "TaskRabbit");
    await site.getByRole("button", { name: "House Cleaning", exact: true }).click();
    await site.getByRole("button", { name: "Confirm booking with Elena S.", exact: true }).click();
    await expect.poll(() => site.getByRole("status").innerText()).toBe("Booked Elena S. (House Cleaning) for Tomorrow at 1:00 pm.");
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}, 120_000);

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
test("Grace's suggested comment is about the post it goes under", async () => {
  const browser = await chromium.launch();
  try {
    const { page, errors } = await prototypePage(browser, { timeout: 15_000 });
    for (const [name, search, comment] of [["Facebook", "Maple Lake", "What a beautiful lake, David!"], ["Instagram", "tulips", "Those tulips are beautiful!"]] as const) {
      const site = await openSignedIn(page, name);
      await site.locator('[data-t="soc-search"]').fill(search);
      await site.getByRole("button", { name: "Search", exact: true }).click();
      await site.getByRole("button", { name: "Grace draft", exact: true }).click();
      await expect.poll(() => site.locator('[data-t="soc-comment-box"]').inputValue()).toBe(comment);
      await site.getByRole("button", { name: "Post", exact: true }).click();
      await site.getByText(`Margaret: ${comment}`).waitFor();
    }
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}, 120_000);
