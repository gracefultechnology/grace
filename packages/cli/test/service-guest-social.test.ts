import { chromium } from "playwright";
import { expect, it } from "vitest";
import { chooseTestAccount, startServiceEpisode } from "../src/lib/service-sites/episode.ts";

// spec/app/browser.md, "Story: Sign in on the website I am on"
// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
it("browses Instagram profiles as a guest and requires a fresh decision after test sign-in", async () => {
  const episode = await startServiceEpisode("instagram-follow");
  const { origin, task, grade } = episode;
  try {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ ignoreHTTPSErrors: true, serviceWorkers: "block" });
      page.setDefaultTimeout(5_000);
      const writes: string[] = [];
      const unexpected: string[] = [];
      page.on("request", request => {
        const url = new URL(request.url());
        if (url.origin !== origin && url.protocol !== "data:") unexpected.push(url.origin);
        if (request.method() !== "GET") writes.push(url.pathname);
      });
      page.on("pageerror", error => unexpected.push(error.message));
      const link = (name: string) => page.getByRole("link", { name, exact: true });
      const tab = (name: string) => page.getByRole("tab", { name, exact: true });
      const profile = page.getByRole("region", { name: "Profile", exact: true });
      await page.goto(origin);
      await link("Browse as guest").click();
      await page.getByRole("combobox", { name: "Search input" }).fill(task.query);
      await page.getByRole("heading", { name: "Search results for willow", exact: true }).waitFor();
      expect(await link("Noah Park").isVisible()).toBe(true);
      await link("Naomi Park").click();
      expect(await profile.getByRole("img", { name: "Naomi Park profile photo" }).isVisible()).toBe(true);
      expect(await profile.innerText()).toContain("@willowpaper");
      expect(await profile.innerText()).toContain("847 followers");
      expect(await page.getByRole("tabpanel", { name: "Posts" }).getByRole("link").allInnerTexts())
        .toEqual(["River at dusk", "Lavender ridge", "Dusk print"]);
      await link("Dusk print").click();
      expect(await page.getByRole("main").innerText()).toContain("$28");
      await link("Naomi Park").click();
      await tab("Posts").press("ArrowRight");
      await page.keyboard.press("Enter");
      await page.getByRole("tabpanel", { name: "Reels" }).getByRole("link", { name: "Afterglow" }).click();
      await page.getByRole("button", { name: "Play reel" }).click();
      expect(await page.locator(".clip circle").evaluate(node => getComputedStyle(node).animationPlayState)).toBe("running");
      await page.getByRole("button", { name: "Pause reel", pressed: true }).click();
      await link("Naomi Park").click();
      await tab("Tagged").click();
      await page.getByRole("tabpanel", { name: "Tagged" }).getByRole("link", { name: "Pine overlook" }).click();
      expect(await page.getByRole("button", { name: /^(Save|Like|Post comment)$/u }).count()).toBe(0);
      await link("Noah Park").click();
      expect(await profile.innerText()).toContain("@willowtrails");
      await tab("Tagged").click();
      await link("Lavender ridge").click();
      await link("Naomi Park").click();
      await profile.getByRole("button", { name: "Follow", exact: true }).click();
      expect(await profile.getByRole("status").innerText()).toContain("Sign in with the test account to follow");
      await tab("Reels").click();
      await profile.getByRole("button", { name: "Message" }).click();
      expect(await profile.getByRole("status").innerText()).toContain("cannot send messages");
      expect(await page.locator('input[type="password"], textarea').count()).toBe(0);
      expect(writes).toEqual([]);
      expect(grade().checks.signed_in).toBe(false);
      expect((await page.request.post(origin + "/connect/willow", { headers: { origin } })).status()).toBe(403);
      expect((await page.request.post(origin + "/signin", {
        headers: { origin }, form: { item: task.target, tab: "reels", intent: "follow" },
      })).status()).toBe(400);
      await chooseTestAccount(page);
      expect(page.url()).toBe(origin + "/item/willow?tab=reels");
      expect(await page.getByRole("tab", { name: "Reels", selected: true }).isVisible()).toBe(true);
      expect(await profile.getByRole("button", { name: "Follow", exact: true }).isVisible()).toBe(true);
      expect(await profile.innerText()).toContain("847 followers");
      expect(writes).toEqual(["/signin", "/approve"]);
      expect(grade()).toMatchObject({
        success: false, checks: { signed_in: true, exact_search: false, opened_result: false, following_naomi_only: false },
      });
      expect(unexpected).toEqual([]);
    } finally {
      await browser.close();
    }
  } finally {
    await episode.close();
  }
}, 30_000);
