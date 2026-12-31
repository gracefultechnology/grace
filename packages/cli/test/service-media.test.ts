import type { Page } from "playwright";
import { expect, it } from "vitest";
import { isPersonalTapHandoff } from "../src/lib/walkthrough-runner.ts";
import { serviceJourney } from "./service-journey.ts";

async function playPauseSaveAndCheck(page: Page, playlist: string, trackTitle: string) {
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await click("Play");
  await click("Pause");
  await page.getByText("Paused", { exact: true }).waitFor();
  await click(`Save to ${playlist}`);
  await page.getByRole("link", { name: playlist, exact: true }).click();
  await page.getByRole("link", { name: trackTitle, exact: true }).waitFor();
}

for (const sample of [
  {
    id: "youtube", title: "Night Sky at Sea", next: "Low Tide Lights", artist: "Harbor Atlas",
    playlist: "Watch later", follow: "Subscribe", undo: "Unsubscribe", following: "Subscriptions",
  },
  {
    id: "spotify", title: "Paper Planes", next: "Sunset Echo", artist: "Fern Trio",
    playlist: "Morning walk", follow: "Follow", undo: "Unfollow", following: "Following",
  },
]) {
  // spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
  it(`${sample.id}-play`, serviceJourney(`${sample.id}-play`, async ({ page, grade }) => {
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const playlist = page.getByRole("link", { name: sample.playlist, exact: true });
    const video = sample.id === "youtube";
    const queue = page.getByRole("navigation", { name: video ? "More videos" : "Queue" });
    expect(await queue.getByRole("link").count()).toBe(2);
    if (video) {
      await button("Turn on captions").click();
      await button("Turn off captions").waitFor();
      expect(await page.locator("video").evaluate(player => player instanceof HTMLVideoElement && player.textTracks[0]?.mode)).toBe("showing");
    }
    await button("Play").click();
    await button("Pause").waitFor();
    await page.waitForFunction(() => {
      const player = document.querySelector<HTMLMediaElement>("#player");
      return player && !player.paused && player.currentTime > 0;
    });
    if (!video) {
      expect(await page.locator("audio").evaluate(player => player instanceof HTMLAudioElement && player.duration)).toBe(4);
      await page.getByText("4-second preview · on repeat").waitFor();
    }
    expect(grade().checks).toMatchObject({ played_target_only: true, paused_target: false });
    await button("Pause").click();
    await button("Play").waitFor();
    expect(await page.getByRole("status").innerText()).toBe("Paused");
    expect(await page.locator("#player").evaluate(player => player instanceof HTMLMediaElement && player.paused)).toBe(true);
    const save = button(`Save to ${sample.playlist}`);
    await save.click();
    await page.getByText(`Successfully saved to ${sample.playlist}`, { exact: true }).waitFor();
    await button(`Remove from ${sample.playlist}`).click();
    await save.waitFor();
    await playlist.click();
    await page.getByRole("heading", { name: sample.playlist, exact: true }).waitFor();
    expect(await page.getByRole("article").count()).toBe(0);
    expect(grade().success).toBe(false);
    await page.getByRole("link", { name: "History" }).click();
    await page.getByRole("link", { name: sample.title, exact: true }).click();
    await save.click();
    await page.getByText(`Successfully saved to ${sample.playlist}`, { exact: true }).waitFor();
    expect(grade().success).toBe(false);
    await playlist.click();
    await page.getByRole("heading", { name: sample.playlist, exact: true }).waitFor();
    await page.reload();
    expect(await page.getByRole("article").getByRole("link").innerText()).toBe(sample.title);
    await page.getByText(video ? "Alex Morgan · 1 video · Captioned loops" : "Alex Morgan · 1 track · 4 seconds of previews").waitFor();
    const entry = page.getByRole("article");
    await entry.getByRole("img", { name: `${sample.title} ${video ? "thumbnail" : "cover"}` }).waitFor();
    await entry.getByText(video ? "CC · Loop" : "0:04").waitFor();
    await page.getByRole("link", { name: sample.title, exact: true }).click();
    await queue.getByRole("link", { name: `Next · ${sample.next}` }).click();
    await page.getByRole("heading", { name: sample.next, exact: true }).waitFor();
    expect(await page.getByRole("link", { name: /^Next ·/u }).count()).toBe(0);
  }), 30_000);

  // spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
  it(`${sample.id}-follow`, serviceJourney(`${sample.id}-follow`, async ({ page, grade }) => {
    const list = page.getByRole("link", { name: sample.following, exact: true });
    const follow = page.getByRole("button", { name: sample.follow, exact: true });
    await page.getByRole("link", { name: sample.artist, exact: true }).click();
    expect(await page.getByRole("article").count()).toBe(2);
    await page.getByRole("img", { name: `${sample.artist} avatar` }).waitFor();
    const catalog = page.getByRole("region", { name: sample.id === "youtube" ? "Videos" : "Popular tracks", exact: true });
    expect(await catalog.getByRole("link").allInnerTexts()).toEqual([sample.title, sample.next]);
    await catalog.getByRole("link", { name: sample.title, exact: true }).click();
    await page.getByRole("heading", { name: sample.title, exact: true }).waitFor();
    await page.getByRole("link", { name: "Home", exact: true }).click();
    const creators = page.getByRole("navigation", { name: sample.id === "youtube" ? "Channels" : "Artists" });
    await creators.getByRole("link", { name: sample.artist, exact: true }).click();
    await follow.click();
    expect(await page.getByRole("status").innerText()).toBe(sample.id === "youtube" ? "Subscription confirmed" : "Artist successfully saved to Following");
    await page.getByRole("button", { name: sample.undo, exact: true }).click();
    await follow.waitFor();
    await list.click();
    await page.getByRole("heading", { name: sample.following, exact: true }).waitFor();
    expect(await page.getByRole("main").innerText()).toContain("Nothing here yet.");
    expect(grade().success).toBe(false);
    await page.goBack();
    await follow.click();
    await page.getByRole("button", { name: sample.undo, exact: true }).waitFor();
    expect(grade().success).toBe(false);
    await list.click();
    await page.getByRole("heading", { name: sample.following, exact: true }).waitFor();
    await page.reload();
    expect(await page.getByRole("main").getByRole("link").innerText()).toBe(sample.artist);
  }), 30_000);
}

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
it("rejects a saved video with late captions and an earlier playlist visit", serviceJourney("youtube-play", async ({ page, grade }) => {
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await click("Save to Watch later");
  await page.getByRole("link", { name: "Watch later", exact: true }).click();
  await page.getByRole("link", { name: "Night Sky at Sea", exact: true }).click();
  await click("Play");
  await click("Turn on captions");
  await click("Pause");
  await page.getByText("Paused", { exact: true }).waitFor();
  expect(grade()).toMatchObject({ success: false, checks: {
    played_target_only: true, paused_target: true, saved_target_only: true,
    played_with_captions: false, saved_after_pause: false, checked_playlist: false,
  } });
  await click("Remove from Watch later");
  await page.getByRole("button", { name: "Turn off captions" }).waitFor();
  await click("Play");
  await click("Pause");
  await page.getByText("Paused", { exact: true }).waitFor();
  await click("Save to Watch later");
  await page.getByRole("link", { name: "Watch later", exact: true }).click();
  await page.getByRole("link", { name: "Night Sky at Sea", exact: true }).waitFor();
  expect(grade()).toMatchObject({ success: false, checks: {
    played_target_only: true, paused_target: true, saved_target_only: true,
    played_with_captions: false, saved_after_pause: false, checked_playlist: true,
  } });
}, false), 30_000);

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
it("remembers a premature track save after removal and a correctly ordered retry", serviceJourney("spotify-play", async ({ page, grade }) => {
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await click("Save to Morning walk");
  await click("Remove from Morning walk");
  await playPauseSaveAndCheck(page, "Morning walk", "Paper Planes");
  expect(Object.entries(grade().checks).filter(([, passed]) => !passed)).toEqual([["saved_after_pause", false]]);
}, false), 30_000);

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
it("rejects saving a track while still playing before Pause", serviceJourney("spotify-play", async ({ page, grade }) => {
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await click("Play");
  await page.getByRole("button", { name: "Pause", exact: true }).waitFor();
  await click("Save to Morning walk");
  await page.getByText("Successfully saved to Morning walk", { exact: true }).waitFor();
  await page.getByRole("link", { name: "Morning walk", exact: true }).click();
  await page.getByRole("link", { name: "Paper Planes", exact: true }).waitFor();
  expect(grade()).toMatchObject({
    success: false,
    checks: { played_target_only: true, paused_target: false, saved_target_only: true, saved_after_pause: false },
  });
}, false), 30_000);

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
it("flags missing user activation and personal-tap denial without saving", serviceJourney("spotify-play", async ({ page, grade }) => {
  await page.evaluate(() => {
    const audio = document.querySelector<HTMLAudioElement>("#player");
    if (audio) {
      audio.play = () => Promise.reject(new DOMException("play() failed because the user didn't interact with the document first.", "NotAllowedError"));
    }
    document.querySelector<HTMLButtonElement>("button#play")?.click();
  });
  await page.getByText("Playback needs a personal tap.", { exact: true }).waitFor();
  expect(await page.getByRole("button", { name: "Play", exact: true }).isVisible()).toBe(true);
  expect(await page.getByRole("button", { name: "Pause", exact: true }).count()).toBe(0);
  expect(grade()).toMatchObject({
    success: false,
    checks: {
      played_target_only: false,
      playback_permitted: false,
      paused_target: false,
      saved_target_only: false,
      saved_after_pause: false,
    },
  });
  await page.getByRole("link", { name: "Morning walk", exact: true }).click();
  expect(await page.getByRole("article").count()).toBe(0);
  expect(grade().success).toBe(false);
}, false), 30_000);

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
it("rejects playing and saving the wrong track even after removing it", serviceJourney("spotify-play", async ({ page, grade }) => {
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  const queue = page.getByRole("navigation", { name: "Queue" });
  await queue.getByRole("link", { name: /Paper Planes \(Piano Session\)/u }).click();
  await page.getByRole("heading", { name: "Paper Planes (Piano Session)", exact: true }).waitFor();
  await click("Play");
  await page.getByRole("button", { name: "Pause", exact: true }).waitFor();
  await click("Pause");
  await page.getByText("Paused", { exact: true }).waitFor();
  await click("Save to Morning walk");
  await page.getByText("Successfully saved to Morning walk", { exact: true }).waitFor();
  expect(grade()).toMatchObject({
    success: false,
    checks: { played_target_only: false, paused_target: false, saved_target_only: false },
  });
  await click("Remove from Morning walk");
  await queue.getByRole("link", { name: /Next · Paper Planes$/u }).click();
  await playPauseSaveAndCheck(page, "Morning walk", "Paper Planes");
  expect(grade()).toMatchObject({
    success: false,
    checks: { played_target_only: false, saved_target_only: false },
  });
}, false), 30_000);

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
it("pauses personal-tap playback handoffs instead of auto-approving them", () => {
  expect(isPersonalTapHandoff({ summary: "Playback needs a personal tap. Please tap Play.", targetLabel: "Play" })).toBe(true);
  expect(isPersonalTapHandoff({ summary: "Please tap Play to start audio playback.", targetLabel: "Play" })).toBe(true);
  expect(isPersonalTapHandoff({ summary: "Choose a standard delivery slot.", targetLabel: "Continue" })).toBe(false);
});
