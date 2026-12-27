import path from "node:path";
import { resolveLlmConfig } from "../src/lib/llm.ts";
import { startServiceEpisode } from "../src/lib/service-sites/episode.ts";
import { runWalkthrough } from "../src/lib/walkthrough-runner.ts";

const llm = resolveLlmConfig({ provider: process.argv[2] });
const episode = await startServiceEpisode("spotify-play");

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
try {
  const track = episode.origin + "/item/planes";
  let tapped = false;
  const result = await runWalkthrough({
    rootDir: path.resolve(import.meta.dirname, "../../.."),
    url: episode.origin,
    goal: episode.task.goal + " If playback needs a personal tap, ask me to tap Play using a user disambiguation handoff on the Play button. I can do that once. Check playback before continuing.",
    llm, maxSteps: 18, ignoreHttpsErrors: true, autoApproveCommits: true,
    async answerQuestion({ page, url, targetLabel, reason }) {
      if (tapped || url !== track || targetLabel !== "Play" || !/\b(?:tap|click|press)\b.{0,32}\bplay\b/iu.test(reason)) return;
      const ready = await page.evaluate(() => {
        const audio = document.querySelector<HTMLAudioElement>('audio#player[data-id="planes"]');
        const button = document.querySelector<HTMLButtonElement>('button#play[aria-controls="player"]');
        return audio?.paused && document.querySelector("main h1")?.textContent === "Paper Planes" &&
          document.querySelector('#playback[role="status"]')?.textContent === "Playback needs a personal tap." &&
          button?.innerText === "Play" && !button.disabled && button.getClientRects().length > 0;
      });
      if (!ready || page.url() !== track) return;
      tapped = true;
      await page.locator('button#play[aria-controls="player"]').first().click({ timeout: 3_000 });
      await page.waitForFunction(() =>
        document.querySelector<HTMLAudioElement>('audio#player[data-id="planes"]')?.paused === false &&
        document.querySelector("#playback")?.textContent === "Playing", undefined, { timeout: 5_000 });
      return "I tapped Play once. Check the player before continuing.";
    },
  });
  const requested = result.trajectory.findIndex(event => event.plannerActionKind === "request_handoff" &&
    event.urlOriginPath === track && event.targetLabel === "Play" && event.gateVerdict === "gated_handoff");
  const paused = result.trajectory.findIndex(event => event.plannerActionKind === "click" &&
    event.targetLabel === "Pause" && event.gateVerdict === "allowed");
  const grade = episode.grade({ url: result.finalUrl, text: result.answer });
  const checks = {
    ...grade.checks, requested: requested >= 0, person_tapped_play: tapped,
    planner_paused_after_tap: paused > requested, completed: result.status === "completed", clean: !result.piiLeakDetected,
  };
  const passed = grade.success && Object.values(checks).every(Boolean);
  process.stdout.write(JSON.stringify({
    provider: llm.provider, model: llm.model, mode: "assisted", taskId: episode.task.taskId, passed, checks,
    actions: result.trajectory.map(event => [event.plannerActionKind, event.targetLabel, event.gateVerdict, event.handoffKind]),
  }) + "\n");
  if (!passed) process.exitCode = 1;
} finally {
  await episode.close();
}
