// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
import process from "node:process";
import { startAllTwinServers } from "./fixtures/twins/src/index.mjs";

const twins = await startAllTwinServers({ seed: 42 });
try {
  process.stdout.write(JSON.stringify(twins.origins) + "\n");
  await new Promise(resolve => process.stdin.once("end", resolve).resume());
} finally {
  await twins.closeAll();
}
