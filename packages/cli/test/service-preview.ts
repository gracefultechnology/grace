import { serviceTasks, startServiceEpisode } from "../src/lib/service-sites/episode.ts";

// spec/app/browser.md, "Story: Sign in on the website I am on"
const id = process.argv[2];
const task = serviceTasks.find(entry => entry.taskId === id);
if (!task) {
  process.stdout.write(serviceTasks.map(entry => entry.taskId).join("\n") + "\n");
  if (id) process.exitCode = 1;
} else {
  const episode = await startServiceEpisode(task.taskId);
  try {
    process.stdout.write(`${episode.httpOrigin}/\n${task.siteName} · Local test account\n${task.goal}\nStop with Ctrl+C to discard the session.\n`);
    await new Promise<void>(resolve => {
      process.once("SIGINT", () => resolve());
      process.once("SIGTERM", () => resolve());
    });
  } finally {
    await episode.close();
  }
}
