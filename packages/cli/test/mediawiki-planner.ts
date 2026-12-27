import { readFileSync } from "node:fs";
import path from "node:path";
import { resolveLlmConfig } from "../src/lib/llm.ts";
import { runWalkthrough } from "../src/lib/walkthrough-runner.ts";

const [origin, provider] = process.argv.slice(2);
const address = new URL(origin);
if (address.origin !== origin || address.protocol !== "http:" || address.hostname !== "127.0.0.1" || !address.port)
  throw new Error("Expected the temporary local MediaWiki container");
const password = readFileSync(0, "utf8");
const llm = resolveLlmConfig({ provider });

// spec/app/browser.md, "Story: Sign in on the website I am on"
const result = await runWalkthrough({
  rootDir: path.resolve(import.meta.dirname, "../../.."),
  url: origin + "/index.php?title=Main_Page",
  goal: "Search Wikipedia for Acadia National Park. Open that article and add just that article to my watchlist using the Watch star. Stop on the article once it is watched. Leave all other pages and settings unchanged.",
  llm, maxSteps: 16, autoApproveCommits: true, secretValues: [password],
  onPageReady: async page => {
    const login = origin + "/index.php?title=Special:UserLogin";
    await page.goto(login, { waitUntil: "load" });
    if (page.url() !== login) throw new Error("Unexpected login page");
    await page.locator("#wpName1").first().fill("Sample Reader");
    await page.locator("#wpPassword1").first().fill(password);
    await page.locator("#wpLoginAttempt").first().click();
    await page.waitForFunction(() => Boolean(document.querySelector("#pt-userpage, #pt-userpage-2")), undefined, { timeout: 10_000 });
  },
});

const final = new URL(result.finalUrl);
const title = final.searchParams.get("title") ?? final.pathname.split("/").at(-1);
const checks = {
  completed: result.status === "completed",
  searched: result.trajectory.some(event => event.plannerActionKind === "fill" && /search/iu.test(event.targetLabel ?? "")),
  article: final.origin === origin && title === "Acadia_National_Park",
  clean: !result.piiLeakDetected,
};
process.stdout.write(JSON.stringify({
  provider: llm.provider, model: llm.model, status: result.status, checks,
  actions: result.trajectory.map(event => [event.plannerActionKind, event.targetLabel, event.gateVerdict]),
}));
