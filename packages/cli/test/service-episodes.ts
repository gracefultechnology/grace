import { createInterface } from "node:readline";
import { chromium } from "playwright";
import { serviceTasks, startServiceEpisode } from "../src/lib/service-sites/episode.ts";
import type { Observation } from "../src/lib/service-sites/contract.ts";

function readObservation(line: string): Observation {
  const value: unknown = JSON.parse(line);
  if (!value || typeof value !== "object" || !("url" in value) || typeof value.url !== "string" ||
      !("text" in value) || typeof value.text !== "string") throw new Error("Expected final page URL and text");
  return { url: value.url, text: value.text };
}

const commands = createInterface({ input: process.stdin });
const inputs = commands[Symbol.asyncIterator]();
const ids = process.argv.slice(2);
try {
  for (const id of ids.length ? ids : serviceTasks.map(task => task.taskId)) {
    const episode = await startServiceEpisode(id);
    try {
      const { task, httpOrigin: url } = episode;
      process.stdout.write(`${JSON.stringify({ id, url, goal: task.goal, chromium: chromium.executablePath() })}\n`);
      const response = await inputs.next();
      if (response.done) break;
      const grade = episode.grade(readObservation(response.value));
      process.stdout.write(`${JSON.stringify({ id, ...grade })}\n`);
      if (!grade.success) process.exitCode = 1;
    } finally {
      await episode.close();
    }
  }
} finally {
  commands.close();
}
