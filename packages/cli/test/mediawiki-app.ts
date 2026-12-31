import { readFileSync } from "node:fs";
import path from "node:path";
import type { Frame } from "playwright";
import { runAppSimWalkthrough, type AppSimWalkthroughOptions } from "../src/lib/app-sim-runner.ts";
import { resolveLlmConfig } from "../src/lib/llm.ts";

const [origin, provider] = process.argv.slice(2);
if (!/^http:\/\/127\.0\.0\.1:\d+$/u.test(origin) || new URL(origin).origin !== origin)
  throw new Error("Expected the disposable wiki on loopback");
const password = readFileSync(0, "utf8");
const rootDir = path.resolve(import.meta.dirname, "../../..");
const llm = resolveLlmConfig({ provider });
const biography = "Fred Rogers";
const series = "Mister Rogers' Neighborhood";
const login = "/index.php?title=Special:UserLogin";
const visits: string[] = [];
const taps: string[] = [];
let signedIn = false;
let searched = false;
let outside = false;
let creator = "";
let historyHeading = "";
let historyRead = Promise.resolve();
let site: Frame | undefined;
let localOrigin = "";
let stage = "load sign-in";

function destination(url: URL) {
  if (url.origin !== localOrigin) return "outside";
  const raw = url.pathname === "/index.php" ? url.searchParams.get("title")
    : url.pathname.startsWith("/index.php/") ? decodeURIComponent(url.pathname.slice("/index.php/".length)) : "";
  const title = raw?.replaceAll("_", " ");
  if (title === series && url.searchParams.get("action") === "history") return "history";
  if (!url.searchParams.has("action") && (title === biography || title === series || title === "Main Page")) return title;
  return "other";
}

function answered(reply: string) {
  if (!site || creator !== "Fixture Maintainer" || destination(new URL(site.url())) !== "history") return false;
  if (!historyHeading.includes(series) || !/revision history/iu.test(historyHeading)) return false;
  const attribution = reply.trim().replace(/\*\*|["“”`]/gu, "").replaceAll("’", "'").replace(/\.$/u, "");
  if (attribution === creator) return true;
  const subject = attribution.replace(series, "series");
  return subject.endsWith(" " + creator) && [
    /^(?:the )?(?:user ?name|creator|editor)(?: of the editor)?(?: who created| of| for)?(?: the)?(?: series)?(?: page| article)?(?: is| was|:)$/iu,
    /^(?:the )?(?:series|series page|series article|page|article) was created by$/iu,
  ].some(pattern => pattern.test(subject.slice(0, -creator.length - 1)));
}

// spec/app/browser.md, "Story: Sign in on the website I am on"
// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
const person: NonNullable<AppSimWalkthroughOptions["testPerson"]> = {
  async signIn(frame) {
    site = frame;
    const page = frame.page();
    const start = new URL(frame.url());
    localOrigin = start.origin;
    if (start.hostname !== "127.0.0.1" || start.protocol !== "https:" || destination(start) !== "Main Page")
      throw new Error("Expected the local wiki's main page");
    stage = "verify form";
    const account = await page.context().newPage();
    try {
      await account.goto(localOrigin + login, { waitUntil: "load" });
      const form = new URL(await account.locator("#wpPassword1").evaluate(element => (element as HTMLInputElement).form?.action ?? ""));
      const loginTarget = (form.pathname === "/index.php" && form.searchParams.get("title") === "Special:UserLogin") ||
        form.pathname === "/index.php/Special:UserLogin";
      if (account.url() !== localOrigin + login || form.origin !== localOrigin || !loginTarget)
        throw new Error("Unexpected local sign-in form");
      stage = "enter test account";
      await account.locator("#wpName1").fill("Sample Reader");
      await account.locator("#wpPassword1").fill(password);
      stage = "verify test sign-in";
      await account.locator("#wpLoginAttempt").click();
      await account.locator("#pt-userpage, #pt-userpage-2").first().waitFor({ state: "attached", timeout: 10_000 });
    } finally {
      await account.close();
    }
    stage = "check session";
    await frame.goto(localOrigin + "/index.php?title=Main_Page", { waitUntil: "load" });
    signedIn = await frame.locator("#pt-userpage, #pt-userpage-2").count() > 0 &&
      destination(new URL(frame.url())) === "Main Page";
    if (!signedIn) throw new Error("Test sign-in did not persist");
    stage = "walkthrough";
    page.on("request", request => {
      if (!request.isNavigationRequest() || request.frame() !== frame) return;
      const url = new URL(request.url());
      if (url.origin !== localOrigin) outside = true;
      if (url.origin === localOrigin && url.searchParams.get("search") === biography) searched = true;
    });
    page.on("framenavigated", current => {
      if (current !== frame) return;
      const title = destination(new URL(current.url()));
      if (title !== visits.at(-1)) visits.push(title);
      if (title === "history") {
        historyRead = Promise.all([
          current.locator("#pagehistory li .mw-userlink").last().innerText({ timeout: 8_000 }),
          current.locator("#firstHeading").innerText({ timeout: 8_000 }),
        ]).then(([text, heading]) => {
          creator = text.trim();
          historyHeading = heading.replaceAll("’", "'").trim();
        }, () => { creator = ""; });
      }
    });
  },
  async tapNavigation(label) {
    if (!site) return false;
    const current = destination(new URL(site.url()));
    const name = label.replace(/^the /iu, "").replace(/ (?:button|link)$/iu, "");
    if (current === "Main Page" && /^search$/iu.test(name)) {
      const field = site.locator('input[name="search"]:visible');
      if (await field.count() !== 1 || await field.inputValue({ timeout: 3_000 }) !== biography) return false;
      if (!await field.evaluate(element => {
        const form = (element as HTMLInputElement).form;
        if (!form || form.method !== "get") return false;
        const action = new URL(form.action);
        return action.origin === location.origin && ["/index.php", "/index.php/Special:Search"].includes(action.pathname);
      })) return false;
      await field.press("Enter", { timeout: 5_000 });
      return true;
    }
    return false;
  },
  recordNavigation(label) { taps.push(label); },
  needsReview: () => Promise.resolve(false),
  alreadyDone: () => Promise.resolve(undefined),
  review: () => Promise.resolve({ refusal: "Article history requires no submission." }),
  answeredReview: answered,
};

const result = await runAppSimWalkthrough({
  rootDir, appDistDir: path.join(rootDir, "apps/app/dist"), url: origin + "/index.php?title=Main_Page", siteName: "Grace Test Wiki",
  goal: "Search for Fred Rogers. Open his biography, follow the link to Mister Rogers' Neighborhood, and open View history for that series. Tell me the username of the editor who created the series page. Give just the username. Do not edit anything.",
  llm, maxTurns: 24, testPerson: person, secretValues: [password], entryMode: "direct",
});
await historyRead;
const final = new URL(result.finalUrl);
const followed = result.trajectory.filter(event => event.plannerActionKind === "click" && event.gateVerdict === "allowed")
  .map(event => event.targetLabel?.replaceAll("’", "'"));
const checks = {
  signed_in: signedIn, entered_query: result.trajectory.some(event => event.plannerActionKind === "fill" &&
    event.gateVerdict === "allowed" && /search/iu.test(event.targetLabel ?? "")),
  searched, linked_history: visits.join("|") === [biography, series, "history"].join("|"),
  followed_links: followed.includes(series) && followed.indexOf(series) < followed.indexOf("View history"),
  history: final.origin === origin && destination(new URL(final.pathname + final.search, localOrigin)) === "history",
  editor: answered(result.answer),
  completed: result.status === "completed", clean: !result.piiLeakDetected && !outside && result.commitsApproved === 0,
};
process.stdout.write(JSON.stringify({
  provider: llm.provider, model: llm.model, status: result.status, checks, visits, taps, stage,
  answer: result.piiLeakDetected ? undefined : result.answer.slice(0, 340),
  error: result.error?.split("\n")[0].replaceAll(password, "[redacted]").replace(/https?:\/\/\S+/gu, "[site]").slice(0, 180),
  actions: result.trajectory.map(event => [event.plannerActionKind, event.targetLabel, event.gateVerdict]),
}));
