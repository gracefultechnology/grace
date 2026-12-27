import { chromium } from "playwright";
import { expect, it } from "vitest";
import { chooseTestAccount, startServiceEpisode } from "../src/lib/service-sites/episode.ts";

for (const sample of [
  { id: "youtube", artist: "Harbor Atlas", next: "Low Tide Lights", collection: "Watch later", follow: "Subscribe" },
  { id: "spotify", artist: "Fern Trio", next: "Sunset Echo", collection: "Morning walk", follow: "Follow" },
]) {
  // spec/app/browser.md, "Story: Sign in on the website I am on"
  // spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
  it(`browses ${sample.id} as a guest without crediting playback or changing the account`, async () => {
    const episode = await startServiceEpisode(`${sample.id}-play`);
    const { task, origin, grade } = episode;
    const video = sample.id === "youtube";
    try {
      const browser = await chromium.launch();
      try {
        const page = await browser.newPage({ ignoreHTTPSErrors: true, serviceWorkers: "block" });
        page.setDefaultTimeout(5_000);
        const button = (name: string) => page.getByRole("button", { name, exact: true });
        const link = (name: string) => page.getByRole("link", { name, exact: true });
        const unexpected: string[] = [];
        page.on("pageerror", error => unexpected.push(error.message));
        page.on("request", request => {
          const url = new URL(request.url());
          if (url.protocol !== "data:" && (url.origin !== origin || request.method() !== "GET"))
            unexpected.push(request.url());
        });
        await page.goto(origin);
        await link("Browse as guest").click();
        await page.getByRole("navigation", { name: video ? "Channels" : "Artists" }).getByRole("link", { name: sample.artist }).click();
        await page.getByRole("heading", { name: sample.artist, level: 1 }).waitFor();
        const search = page.getByRole("search").getByRole("combobox");
        await search.fill(task.query);
        await page.getByRole("heading", { name: `Search results for ${task.query}` }).waitFor();
        expect(await page.getByRole("article").count()).toBe(2);
        if (video) {
          expect(await button("Search").getAttribute("aria-description")).toBe("Search or ask a question");
          await link("Subscribe").click();
          await page.getByText("Sign in to subscribe to this channel.", { exact: true }).waitFor();
          expect(await button("Unsubscribe").count()).toBe(0);
          await page.goBack();
        } else {
          await page.getByRole("heading", { name: "Top result" }).waitFor();
          const top = page.getByRole("region", { name: "Top result", exact: true });
          expect(await top.getByRole("article").getByRole("link").allTextContents()).toEqual([task.title]);
        }
        await link(task.title).click();
        expect(page.url()).toBe(`${origin}/guest/${task.target}`);
        await link("Back to results").click();
        expect(await search.inputValue()).toBe(task.query);
        await link(task.title).click();
        expect(await button(`Save to ${sample.collection}`).count()).toBe(0);
        if (video) {
          await button("Turn on captions").click();
          expect(await button("Turn off captions").isVisible()).toBe(true);
          const mode = await page.locator("video").evaluate(node => (node as HTMLVideoElement).textTracks[0]?.mode);
          expect(mode).toBe("showing");
        }
        await button("Play").click();
        await page.waitForFunction(() => {
          const media = document.querySelector<HTMLMediaElement>("#player");
          return Boolean(media && !media.paused && media.currentTime > 0);
        });
        await button("Pause").click();
        await page.getByText("Paused", { exact: true }).waitFor();
        await link(`Next · ${sample.next}`).click();
        await page.getByRole("heading", { name: sample.next, level: 1 }).waitFor();
        await link(sample.artist).click();
        const catalog = page.getByRole("region", { name: video ? "Videos" : "Popular tracks" });
        expect(await catalog.getByRole("link").allInnerTexts()).toEqual([task.title, sample.next]);
        expect(await button(sample.follow).count()).toBe(0);
        await link(task.title).click();
        expect(await page.locator("input[type=password],input[type=email]").count()).toBe(0);
        expect(unexpected).toEqual([]);
        expect(grade().checks.signed_in).toBe(false);
        const form = { id: task.target, event: "play" };
        expect((await page.request.post(origin + "/playback", { headers: { origin }, form })).status()).toBe(403);
        expect((await page.request.post(origin + "/save/" + task.target, { headers: { origin } })).status()).toBe(403);
        expect((await page.request.post(origin + "/signin", { headers: { origin }, form: { item: task.target, ...form } })).status()).toBe(400);
        await chooseTestAccount(page);
        expect(page.url()).toBe(`${origin}/item/${task.target}`);
        await button(`Save to ${sample.collection}`).waitFor();
        if (video) await button("Turn on captions").waitFor();
        await link("History").click();
        await page.getByText("Nothing here yet.", { exact: true }).waitFor();
        expect(grade()).toMatchObject({ success: false, checks: {
          signed_in: true, exact_search: false, opened_result: false, played_target_only: false,
          paused_target: false, saved_target_only: false, unchanged_follows: true,
        } });
        await button("Sign out").click();
        await link("Browse as guest").click();
        await link(task.title).click();
        await link(sample.artist).click();
        const view = video ? "channel" : "artist";
        const creator = video ? "harbor-atlas" : "fern-trio";
        for (const invalid of [
          { item: video ? "spring" : "piano", view, creator },
          { item: task.target, view: video ? "artist" : "channel", creator },
          { item: task.target, view, creator: creator + "/add" },
        ]) {
          expect((await page.request.post(origin + "/signin", { headers: { origin }, form: invalid })).status()).toBe(400);
        }
        await chooseTestAccount(page);
        expect(page.url()).toBe(`${origin}/${view}/${creator}`);
        await page.getByRole("heading", { name: sample.artist, level: 1 }).waitFor();
        await button(sample.follow).waitFor();
        expect(await catalog.getByRole("link").allInnerTexts()).toEqual([task.title, sample.next]);
        await link(video ? "Subscriptions" : "Following").click();
        await page.getByText("Nothing here yet.", { exact: true }).waitFor();
        expect(grade()).toMatchObject({ success: false, checks: {
          signed_in: true, exact_search: false, opened_result: false, unchanged_follows: true,
        } });
      } finally {
        await browser.close();
      }
    } finally {
      await episode.close();
    }
  }, 30_000);
}
