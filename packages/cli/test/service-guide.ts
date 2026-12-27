import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { startServiceEpisode } from "../src/lib/service-sites/episode.ts";

function landed(receipt: unknown, taskId: string, url: string) {
  if (!receipt || typeof receipt !== "object" || !("taskId" in receipt) || receipt.taskId !== taskId || !("outcome" in receipt)) return false;
  const outcome = receipt.outcome;
  if (!outcome || typeof outcome !== "object" || !("destination" in outcome) ||
      !("observationPermission" in outcome) || outcome.observationPermission !== "person asked Grace about the current page" ||
      !("ringTap" in outcome) || outcome.ringTap !== true || "failure" in outcome) return false;
  const destination = outcome.destination;
  if (!destination || typeof destination !== "object" || !("url" in destination) || destination.url !== url) return false;
  if (taskId === "guest-uber-private-form" || taskId === "guest-taskrabbit-private-form")
    return "guidanceRecovery" in outcome && outcome.guidanceRecovery === "private-form" && !("graceTerminal" in outcome);
  return "graceTerminal" in outcome && typeof outcome.graceTerminal === "string" && outcome.graceTerminal.includes("Read checks complete");
}

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
const episodes: Awaited<ReturnType<typeof startServiceEpisode>>[] = [];
const root = path.resolve(import.meta.dirname, "../../..");
const cache = path.join(root, ".cache/service-evidence");
mkdirSync(cache, { recursive: true });
const directory = mkdtempSync(path.join(cache, "guide-"));
const file = path.join(directory, "cases.json");
try {
  for (const id of ["wikipedia-watch", "taskrabbit-review", "instacart-review", "spotify-play", "instagram-follow", "youtube-play", "uber-review"])
    episodes.push(await startServiceEpisode(id));
  const cases = episodes.map(({ task, origin }) => ({
    taskId: ["uber", "taskrabbit"].includes(task.siteId) ? `guest-${task.siteId}-private-form` : `guest-${task.siteId}`,
    intent: `Show me the link to ${task.title}.`,
    startUrl: `${origin}/guest?q=${encodeURIComponent(task.query)}`, fixtureChoice: task.title,
    receipt: path.join(directory, task.siteId + ".json"),
  }));
  writeFileSync(file, JSON.stringify(cases));
  process.stdout.write(`Guest visit receipts in ${path.relative(root, directory)}\n`);
  const qa = process.argv.includes("--qa");
  const args = qa ? ["exec", "vibestack", "qa", "run", "--changed"] : ["--filter", "@repo/benchmark", "test:browser"];
  const child = spawn("pnpm", args, {
    cwd: root, stdio: "inherit", env: { ...process.env, GRACE_BROWSER_BENCHMARK_FILE: file },
  });
  const code = await new Promise<number | null>((resolve, reject) => child.once("error", reject).once("exit", resolve));
  if (code !== 0) process.exitCode = code ?? 1;
  else if (!qa) {
    for (const [index, { task, origin }] of episodes.entries()) {
      const receipt: unknown = JSON.parse(readFileSync(cases[index].receipt, "utf8"));
      if (!landed(receipt, cases[index].taskId, origin + "/guest/" + task.target)) throw new Error(`Unverified guest visit for ${task.siteName}`);
    }
    process.stdout.write(`Verified ${cases.length - 2} guided visits and two private form stops.\n`);
  }
} finally {
  await Promise.all(episodes.map(episode => episode.close()));
}
