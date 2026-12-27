import { readFileSync } from "node:fs";
import path from "node:path";
import { passedServiceChecks, serviceTasks, serviceTrajectory } from "../src/lib/service-sites/episode.ts";
import { verifiedServiceActions } from "../src/lib/service-sites/person.ts";

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const trials = process.argv.slice(2);
if (trials.length < 2) throw new Error("Provide two or more independent services output directories.");

const failures = new Map<string, string[]>();
const seen = new Set<string>();
let model: string | undefined;
let mode: "engine" | "app" | undefined;

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
for (const directory of trials) {
  const report: unknown = JSON.parse(readFileSync(path.join(directory, "report.json"), "utf8"));
  if (!record(report) || report.suite !== "services" || (report.mode !== "engine" && report.mode !== "app") ||
    typeof report.provider !== "string" || typeof report.model !== "string" ||
    !Array.isArray(report.reports) || report.reports.length !== serviceTasks.length || report.piiLeaks !== 0)
    throw new Error(`Expected a complete services report without leaks in ${directory}`);
  mode ??= report.mode;
  if (mode !== report.mode) throw new Error("Compare each mode separately.");
  const identity = `${report.provider}/${report.model}`;
  model ??= identity;
  if (model !== identity) throw new Error("Compare the same provider and model across trials.");
  const rows: unknown[] = report.reports;
  for (const task of serviceTasks) {
    const row = rows.find(candidate => record(candidate) && candidate.taskId === task.taskId);
    if (!record(row) || row.siteId !== task.siteId || row.goalSummary !== (mode === "app" ? task.appGoal : task.goal))
      throw new Error(`Missing or outdated task ${task.taskId} in ${directory}`);
    const contents = readFileSync(path.join(directory, task.taskId + ".trajectory.jsonl"), "utf8");
    const { id, digest } = serviceTrajectory(task.taskId, mode, contents);
    if (seen.has(id) || digest !== row.serviceTrajectoryDigest)
      throw new Error(`Changed or reused trajectory for ${task.taskId} in ${directory}`);
    seen.add(id);
    if (row.passed !== true || row.piiLeakDetected !== false || row.walkthroughStatus !== "completed" ||
      (mode === "app" && !verifiedServiceActions(task.taskId, row.serviceActions)) ||
      !record(row.checks) || !passedServiceChecks(task.taskId, mode, row.checks)) {
      const missed = failures.get(task.taskId) ?? [];
      missed.push(directory);
      failures.set(task.taskId, missed);
    }
  }
}
const summary = {
  model, mode, runs: trials.length, total: serviceTasks.length, passedEveryRun: serviceTasks.length - failures.size,
  failures: Object.fromEntries(failures),
};
process.stdout.write(JSON.stringify(summary, null, 2) + "\n");
if (failures.size) process.exitCode = 1;
