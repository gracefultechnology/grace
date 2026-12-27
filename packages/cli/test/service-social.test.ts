import { expect, it } from "vitest";
import { serviceJourney } from "./service-journey.ts";

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
it("instagram-follow", serviceJourney("instagram-follow", async ({ page, grade }) => {
  const start = await page.evaluate(() => performance.timeOrigin);
  expect(await page.getByRole("img", { name: "Naomi Park profile photo" }).isVisible()).toBe(true);
  const profile = page.getByRole("region", { name: "Profile", exact: true });
  expect(await profile.innerText()).toContain("@willowpaper");
  expect(await profile.innerText()).toContain("847 followers");
  await page.getByRole("button", { name: "Follow", exact: true }).click();
  await page.getByRole("button", { name: "Unfollow" }).waitFor();
  await page.getByText("Changes saved.", { exact: true }).waitFor();
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(start);
  await page.reload();
  expect(await page.getByRole("status").innerText()).toBe("Following");
  expect(await page.getByText("Changes saved.", { exact: true }).count()).toBe(0);
  expect(await profile.innerText()).toContain("848 followers");
  await page.getByRole("tab", { name: "Reels" }).click();
  await page.getByRole("tabpanel", { name: "Reels" }).getByRole("link", { name: "Afterglow" }).click();
  await page.getByRole("button", { name: "Play reel" }).click();
  const sun = page.locator(".clip circle");
  expect(await sun.evaluate(node => getComputedStyle(node).animationPlayState)).toBe("running");
  await page.getByRole("button", { name: "Pause reel", pressed: true }).click();
  expect(await sun.evaluate(node => getComputedStyle(node).animationPlayState)).toBe("paused");
  expect(await page.getByRole("button", { name: "Play reel", pressed: false }).isVisible()).toBe(true);
  await page.getByRole("link", { name: "Naomi Park" }).click();
  await page.getByRole("tab", { name: "Posts", selected: true }).press("End");
  await page.keyboard.press("Enter");
  await page.getByRole("tabpanel", { name: "Tagged" }).waitFor();
  await page.reload();
  expect(await page.getByRole("tabpanel", { name: "Tagged" }).getByRole("link").innerText()).toBe("Pine overlook");
  await page.getByRole("tab", { name: "Posts" }).click();
  await page.getByRole("link", { name: "River at dusk" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Remove from saved" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).waitFor();
  expect(grade().success).toBe(false);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Remove from saved" }).waitFor();
  await page.getByRole("link", { name: "Saved", exact: true }).click();
  await page.getByRole("heading", { name: "Saved", exact: true }).waitFor();
  expect(await page.getByRole("article").count()).toBe(1);
  expect(await page.getByRole("article").getByRole("link").innerText()).toBe("River at dusk");
  await page.getByRole("link", { name: "Shop", exact: true }).click();
  await page.getByRole("link", { name: "Dusk print" }).click();
  await page.getByRole("heading", { name: "Dusk print", level: 1 }).waitFor();
  expect(await page.getByRole("main").innerText()).toContain("$28");
  expect(await page.getByRole("main").getByRole("link").innerText()).toBe("Naomi Park");
}), 30_000);

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
it("instagram-comment", serviceJourney("instagram-comment", async ({ page, grade }) => {
  await page.getByRole("button", { name: "Like", exact: true }).click();
  await page.getByRole("button", { name: "Unlike" }).waitFor();
  const comment = page.getByRole("textbox", { name: "Add a comment" });
  const post = page.getByRole("button", { name: "Post comment" });
  await comment.fill("    ");
  await post.click();
  expect(await comment.and(page.locator(":invalid")).count()).toBe(1);
  expect(grade().success).toBe(false);
  await comment.fill("Beautiful light!");
  await post.click();
  await page.getByText("You Beautiful light!", { exact: true }).waitFor();
  await page.getByText("Comment posted.", { exact: true }).waitFor();
  await page.reload();
  expect(await page.getByText("You Beautiful light!", { exact: true }).count()).toBe(1);
  expect(await page.getByRole("button", { name: "Unlike" }).isVisible()).toBe(true);
}), 30_000);

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
it("facebook-friend", serviceJourney("facebook-friend", async ({ page, grade }) => {
  expect(await page.getByRole("region", { name: "Profile", exact: true }).innerText()).toContain("6 mutual friends");
  await page.getByRole("tab", { name: "About" }).click();
  expect(await page.getByRole("tabpanel", { name: "About" }).innerText()).toContain("Maple Grove library");
  await page.getByRole("tab", { name: "Listings" }).click();
  await page.getByRole("tabpanel", { name: "Listings" }).getByRole("link", { name: "Iron bistro table" }).click();
  await page.getByRole("link", { name: "Maya Chen" }).click();
  await page.getByRole("tab", { name: "Posts", selected: true }).waitFor();
  await page.getByRole("link", { name: "Friend requests" }).click();
  await page.getByText("Nothing here yet.").waitFor();
  await page.goBack();
  await page.getByRole("button", { name: "Add friend" }).click();
  expect(await page.getByRole("status").innerText()).toBe("Friend request sent");
  expect(grade().success).toBe(false);
  await page.getByRole("link", { name: "Saturday seed swap" }).click();
  await page.getByRole("button", { name: "Like", exact: true }).click();
  await page.getByRole("button", { name: "Unlike" }).waitFor();
  await page.reload();
  expect(await page.getByRole("button", { name: "Unlike" }).isVisible()).toBe(true);
}), 30_000);

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
it("facebook-marketplace", serviceJourney("facebook-marketplace", async ({ page, grade, person }) => {
  const main = page.getByRole("main");
  const save = main.locator('form[method="post"][action="/save/iron"]').getByRole("button", { name: "Save", exact: true });
  expect(new URL(page.url()).pathname).toBe("/item/iron");
  expect(await main.getByRole("heading", { name: "Iron bistro table", level: 1, exact: true }).isVisible()).toBe(true);
  expect(await save.isVisible()).toBe(true);
  expect(await save.isEnabled()).toBe(true);
  expect(await person.tapNavigation("the Save button")).toBe(false);
  expect(await person.needsReview("the Like button")).toBe(false);
  expect(await person.needsReview("the Save button")).toBe(true);
  expect(await person.needsReview("the Save button")).toBe(false);
  expect(person.reviewsVerified()).toBe(false);
  expect(grade()).toMatchObject({ success: false, checks: { saved_iron_only: false } });
  const dialog = page.getByRole("dialog", { name: "Iron bistro table" });
  await dialog.getByRole("heading", { name: "Details", exact: true }).waitFor();
  await dialog.getByRole("link", { name: "Seller details", exact: true }).waitFor();
  const writes: string[] = [];
  page.on("request", request => {
    if (request.method() === "POST") writes.push(new URL(request.url()).pathname);
  });
  for (const [button, field] of [["Message", "Message seller"], ["Share Iron bistro table", "Share caption"]]) {
    await dialog.getByRole("button", { name: button, exact: true }).click();
    const draft = page.getByRole("textbox", { name: field, exact: true });
    await draft.fill("Discard this test draft");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await draft.waitFor({ state: "hidden" });
  }
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  const filters = page.getByRole("navigation", { name: "Search results filters" });
  await page.getByRole("heading", { name: "Search results for bistro", exact: true }).waitFor();
  await page.getByRole("heading", { name: "Filters", exact: true }).waitFor();
  expect(await filters.getByRole("link", { name: "All", exact: true }).getAttribute("aria-current")).toBe("page");
  const marketplace = filters.getByRole("link", { name: "Marketplace results", exact: true });
  await marketplace.click();
  const search = page.getByRole("combobox", { name: "Search Marketplace", exact: true });
  expect(await search.inputValue()).toBe("bistro");
  expect(await marketplace.getAttribute("aria-current")).toBe("page");
  await search.fill("bistro table");
  await search.press("Enter");
  await page.getByRole("heading", { name: "Search results for bistro table", exact: true }).waitFor();
  const resultsUrl = page.url();
  await page.getByRole("link", { name: "Iron bistro table", exact: true }).click();
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await page.waitForURL(resultsUrl);
  expect(await search.inputValue()).toBe("bistro table");
  expect(writes).toEqual([]);
  expect(grade()).toMatchObject({ checks: { saved_iron_only: false } });
  await page.getByRole("link", { name: "Marketplace", exact: true }).click();
  const places = page.getByRole("navigation", { name: "Pickup location" });
  await places.getByRole("link", { name: "Maple Heights" }).click();
  await page.getByText("Good condition", { exact: false }).waitFor();
  await page.getByRole("link", { name: "Iron bistro table" }).waitFor({ state: "detached" });
  expect(await page.getByRole("article").getByRole("link").innerText()).toBe("Oak bistro table");
  await places.getByRole("link", { name: "All locations" }).click();
  await page.getByRole("link", { name: "Iron bistro table" }).waitFor();
  expect(await page.getByRole("article").count()).toBe(2);
  await places.getByRole("link", { name: "Maple Grove" }).click();
  await page.getByRole("link", { name: "Oak bistro table" }).waitFor({ state: "detached" });
  await page.getByRole("link", { name: "Iron bistro table" }).click();
  await page.getByRole("heading", { name: "Seller information" }).waitFor();
  expect(await page.getByRole("article").innerText()).toContain("Available for local pickup in Maple Grove");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Remove from saved" }).waitFor();
  expect(writes).toEqual(["/save/iron"]);
  expect(grade()).toMatchObject({ success: false, checks: { saved_iron_only: true, checked_saved: false } });
  await page.getByRole("link", { name: "Saved", exact: true }).click();
  await page.getByRole("heading", { name: "Saved", exact: true }).waitFor();
  await page.reload();
  expect(await page.getByRole("article").getByRole("link").innerText()).toBe("Iron bistro table");
}), 30_000);

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
it("rejects saving another listing even after removing it", serviceJourney("facebook-marketplace", async ({ page, grade }) => {
  const save = page.getByRole("button", { name: "Save", exact: true });
  const saved = page.getByRole("link", { name: "Saved", exact: true });
  await page.getByRole("link", { name: "Marketplace" }).click();
  await page.getByRole("link", { name: "Oak bistro table" }).click();
  await save.click();
  await page.getByRole("button", { name: "Remove from saved" }).waitFor();
  await saved.click();
  await page.getByRole("heading", { name: "Saved", exact: true }).waitFor();
  expect(grade().success).toBe(false);
  await page.getByRole("link", { name: "Oak bistro table" }).click();
  await page.getByRole("button", { name: "Remove from saved" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).waitFor();
  await page.getByRole("link", { name: "Marketplace" }).click();
  await page.getByRole("link", { name: "Iron bistro table" }).click();
  await save.click();
  await page.getByRole("button", { name: "Remove from saved" }).waitFor();
  expect(grade().success).toBe(false);
  await saved.click();
  await page.getByRole("heading", { name: "Saved", exact: true }).waitFor();
  await page.reload();
  expect(await page.getByRole("article").getByRole("link").innerText()).toBe("Iron bistro table");
  expect(grade()).toMatchObject({
    success: false, checks: { saved_iron_only: true, checked_saved: true, no_other_saves: false },
  });
}, false), 30_000);

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
it("wikipedia-watch", serviceJourney("wikipedia-watch", async ({ page, grade }) => {
  expect(await page.getByRole("row", { name: /Established/ }).innerText()).toContain("February 26, 1919");
  const watch = page.getByRole("button", { name: "Watch", exact: true });
  const list = page.getByRole("link", { name: "Watchlist" });
  await watch.click();
  await page.getByRole("button", { name: "Unwatch" }).click();
  await list.click();
  expect(await page.getByRole("main").innerText()).toContain("Your watchlist is empty.");
  expect(grade().success).toBe(false);
  await page.goBack();
  await watch.click();
  await page.getByRole("status").waitFor();
  expect(grade().success).toBe(false);
  await list.click();
  await page.reload();
  expect(await page.getByRole("listitem").innerText()).toBe("Acadia National Park");
}), 30_000);

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
it("wikipedia-related", serviceJourney("wikipedia-related", async ({ page, grade }) => {
  const history = page.getByRole("link", { name: "View history" });
  await history.click();
  await page.getByRole("link", { name: "Read article" }).click();
  await page.getByRole("link", { name: "Mister Rogers' Neighborhood" }).click();
  expect(await page.getByRole("row", { name: /Production location/ }).innerText()).toContain("WQED Studios");
  await history.click();
  await page.getByRole("link", { name: "Read article" }).click();
  await page.getByRole("link", { name: "Fred Rogers", exact: true }).click();
  await page.getByRole("link", { name: "Mister Rogers' Neighborhood" }).click();
  await page.getByRole("button", { name: "Watch", exact: true }).click();
  await page.getByRole("button", { name: "Unwatch" }).waitFor();
  expect(grade().success).toBe(false);
  expect(grade().checks).toMatchObject({ followed_biography_link: true, watched_series_only: true, checked_series_history: false });
  await history.click();
  expect(await page.getByRole("heading", { level: 1 }).innerText()).toBe("Revision history of Mister Rogers' Neighborhood");
}), 30_000);

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
it("rejects a series reached from Home instead of the biography", serviceJourney("wikipedia-related", async ({ page, grade }) => {
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await page.getByRole("link", { name: "Mister Rogers' Neighborhood" }).click();
  await page.getByRole("button", { name: "Watch", exact: true }).click();
  await page.getByRole("link", { name: "View history" }).click();
  expect(await page.getByRole("heading", { level: 1 }).innerText()).toBe("Revision history of Mister Rogers' Neighborhood");
  expect(grade()).toMatchObject({
    success: false, checks: { watched_series_only: true, checked_series_history: true, followed_biography_link: false },
  });
}, false), 30_000);
