import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, expect } from "vitest";
import { createTestPerson } from "../src/lib/service-sites/person.ts";
import { startServiceEpisode } from "../src/lib/service-sites/episode.ts";

type Episode = Awaited<ReturnType<typeof startServiceEpisode>>;
type Journey = (context: { page: Page; grade: Episode["grade"]; person: ReturnType<typeof createTestPerson> }) => Promise<void>;

let browser: Browser;
beforeAll(async () => { browser = await chromium.launch(); });
afterAll(async () => { await browser?.close(); });

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
export function serviceJourney(taskId: string, journey: Journey, expectedSuccess = true) {
  return async () => {
    const episode = await startServiceEpisode(taskId);
    const { grade, task, origin } = episode;
    const unexpected: string[] = [];
    try {
      const context = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: "block" });
      try {
        const page = await context.newPage();
        page.setDefaultTimeout(4_000);
        page.on("pageerror", error => unexpected.push(error.message));
        page.on("request", request => {
          const url = new URL(request.url());
          if (url.origin !== origin && url.protocol !== "data:") unexpected.push(url.origin);
        });
        await page.goto(origin);
        expect(grade().success).toBe(false);
        const person = createTestPerson(task);
        await person.signIn(page.mainFrame());
        const search = page.getByRole("search");
        const live = task.siteId === "uber"
          ? search.getByRole("combobox", { name: "destination location input", exact: true })
          : search.getByRole("combobox");
        if (await live.count()) {
          await live.fill(task.query);
        } else {
          await search.getByRole("searchbox").fill(task.query);
          await search.getByRole("button", { name: "Search", exact: true }).click();
        }
        await page.getByRole("heading", { name: `Search results for ${task.query}`, exact: true }).waitFor();
        if (task.siteId === "spotify") {
          const top = page.getByRole("region", { name: "Top result", exact: true });
          expect(await top.getByRole("link").allTextContents()).toEqual([task.title]);
        }
        if (task.siteId === "youtube") {
          const artist = taskId === "youtube-follow" ? "Harbor Atlas" : "Skywatch Studio";
          const channel = page.getByRole("link", { name: artist, exact: true });
          expect(await channel.getAttribute("href")).toMatch(/^\/channel\//u);
          expect(await page.getByRole("button", { name: "Subscribe", exact: true }).isVisible()).toBe(true);
          expect(await search.getByRole("button", { name: "Search" }).getAttribute("aria-description")).toBe("Search or ask a question");
        }
        await page.getByRole("link", { name: task.title, exact: true }).click();
        await page.waitForURL(origin + "/item/" + encodeURIComponent(task.target));
        await page.getByRole("heading", { name: task.title, level: 1, exact: true }).waitFor();
        expect(grade()).toMatchObject({
          success: false, checks: { signed_in: true, exact_search: true, opened_result: true },
        });
        await journey({ page, grade, person });
        const result = grade({ url: page.url(), text: await page.getByRole("main").innerText() });
        expect(result, JSON.stringify(result.checks)).toMatchObject({ success: expectedSuccess });
        expect(unexpected).toEqual([]);
        episode.resetEpisode();
        await page.reload();
        await page.getByRole("heading", { name: "Choose a test account" }).waitFor();
        expect(grade()).toMatchObject({
          success: false, checks: { signed_in: false, exact_search: false, opened_result: false },
        });
      } finally {
        await context.close();
      }
    } finally {
      await episode.close();
    }
  };
}
