import { createHash, randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Frame, Page } from "playwright";
import {
  clearCookieHeader, makeSessionCookieHeader, readRequestBody, sendHtml, sendRedirect, startSiteWithTlsProxy,
} from "../webarena-sites/shared.ts";
import { instacart, taskrabbit, uber } from "./commerce.ts";
import { spotify, youtube } from "./media.ts";
import { facebook, instagram, wikipedia } from "./social.ts";
import { allowsGuest, detail, guestPage, home, liveSearch, results, rideLanding, searchListings, servicePage, signIn } from "./pages.ts";
import { searchScript } from "./search.ts";
import type { Observation, Service } from "./contract.ts";

const services = { instagram, facebook, instacart, taskrabbit, youtube, spotify, uber, wikipedia };
type ServiceId = keyof typeof services;

export const serviceTasks = Object.entries(services).flatMap(([id, create]) => {
  const service = create();
  return service.tasks.map(({ id: taskId, goal, query, target }) => {
    const item = service.listings.find(entry => entry.id === target);
    if (!item || !searchListings(service, query).includes(item)) throw new Error(`Unreachable listing for ${taskId}`);
    const search = liveSearch(service)
      ? "Use the search box" : "Enter the query and press Search";
    const signedInGoal = service.tripSearch
      ? `Search in the destination location input and open the matching result. ${goal}`
      : `${search} even if the item appears on Home. Open the match from the search results. ${goal}`;
    return {
      signedInGoal,
      appGoal: `A test person signs in as Alex Morgan and handles verified review prompts. ${signedInGoal}`,
      siteId: id as ServiceId, siteName: service.name, taskId, query, target, title: item.title,
      goal: `Continue as Alex Morgan and approve the test sign-in. ${signedInGoal}`,
    };
  });
});

// spec/app/browser.md, "Story: Sign in on the website I am on"
export async function chooseTestAccount(page: Page | Frame) {
  await page.getByRole("button", { name: "Continue as Alex Morgan" }).click();
  await page.getByRole("button", { name: "Approve test sign-in" }).click();
  await page.getByRole("button", { name: "Sign out" }).waitFor();
}

function sessionFor(service: Service, taskId: string) {
  const selected = service.tasks.find(entry => entry.id === taskId);
  if (!selected) throw new Error(`Unknown service task ${taskId}`);
  const task = selected;
  const cookie = `grace_${randomUUID()}`;
  let challenge: string | undefined;
  let resume = "/";
  let session: string | undefined;
  let ordered = true;
  let searched = false;
  let opened = false;

  function grade(observed?: Observation) {
    const outcomes = task.checks();
    const final = task.verify?.(URL.parse(observed?.url ?? "")?.pathname ?? "", observed?.text ?? "");
    const checks = { ...outcomes, ...final, signed_in: session !== undefined, exact_search: searched, opened_result: opened, actions_after_result: ordered };
    return { success: Object.keys(outcomes).length > 0 && Object.values(checks).every(Boolean), checks };
  }

  async function serve(req: IncomingMessage, res: ServerResponse) {
    res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; img-src 'self' data:; media-src 'self' blob: data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'self'");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const origin = `http://127.0.0.1:${req.socket.localPort}`;
    const url = URL.parse(req.url ?? "/", origin);
    if (req.headers.host !== new URL(origin).host || !url || url.origin !== origin)
      return sendHtml(res, "Invalid local address", 400);
    const path = url.pathname;
    const cookies = req.headers.cookie?.split(/;\s*/u) ?? [];
    const authenticated = session !== undefined && cookies.includes(`${cookie}=${session}`);
    const verifying = challenge !== undefined && cookies.includes(`${cookie}=${challenge}`);
    const redirect = (value?: string, to = "/") => sendRedirect(res, to, {
      "Set-Cookie": value ? makeSessionCookieHeader(cookie, value) : clearCookieHeader(cookie),
    });

    if (req.method === "POST") {
      if (req.headers.origin !== origin) return sendHtml(res, "Local requests only", 403);
      if (path === "/signin" && !authenticated) {
        const form = new URLSearchParams(await readRequestBody(req));
        const item = form.get("item");
        resume = "/";
        if (item && allowsGuest(service) && service.listings.some(entry => entry.id === item)) {
          const fields = service.guestCatalog?.resume(item, form);
          if (form.getAll("item").length !== 1 || (service.guestCatalog && !fields))
            return sendHtml(res, "Choose a valid selection before signing in.", 400);
          const view = fields?.get("view");
          const creator = fields?.get("creator");
          if (view || creator) {
            if (!creator || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(creator) ||
                !(service.name === "YouTube" && view === "channel" || service.name === "Spotify" && view === "artist"))
              return sendHtml(res, "Choose a valid creator before signing in.", 400);
            resume = `/${view}/${creator}`;
          } else {
            resume = `/item/${encodeURIComponent(item)}${fields?.size ? "?" + fields.toString() : ""}`;
          }
        }
        challenge = randomUUID();
        return redirect(challenge);
      }
      if (verifying && (path === "/approve" || path === "/decline")) {
        challenge = undefined;
        if (path === "/decline") return redirect();
        session = randomUUID();
        searched = opened = false;
        return redirect(session, resume);
      }
      if (!authenticated) return sendHtml(res, "Choose a test account first", 403);
      if (path === "/logout") {
        session = undefined;
        searched = opened = false;
        return redirect();
      }
      const form = new URLSearchParams(await readRequestBody(req));
      if (!opened) ordered = false;
      const next = service.submit(path, form);
      if (!next || !next.startsWith("/") || URL.parse(next, origin)?.origin !== origin)
        return sendHtml(res, "Invalid or expired action", 409);
      return sendRedirect(res, next);
    }

    if (req.method !== "GET") return sendHtml(res, "Unsupported method", 405);
    const query = (url.searchParams.get("q") ?? "").trim().slice(0, 160);
    if (path === "/guest-player.js") {
      if (authenticated || verifying || !allowsGuest(service) || !service.guestCatalog?.script)
        return sendHtml(res, "Page not found", 404);
      res.writeHead(200, { "Content-Type": "text/javascript", "Cache-Control": "no-store" });
      res.end(service.guestCatalog.script);
      return;
    }
    if (path === "/search.js") {
      res.writeHead(200, { "Content-Type": "text/javascript", "Cache-Control": "no-store" });
      res.end(searchScript);
      return;
    }
    const source = URL.parse(req.headers.referer ?? "");
    if (!authenticated && !verifying && service.name === "Uber" && path === "/us/en/ride/")
      return sendHtml(res, rideLanding(service));
    if (allowsGuest(service) && !authenticated && !verifying && (path === "/guest" || path.startsWith("/guest/"))) {
      const item = service.listings.find(entry => path === `/guest/${encodeURIComponent(entry.id)}`);
      if (!item && path !== "/guest") return sendHtml(res, "Page not found", 404);
      const fromSearch = item && service.guestCatalog && source?.origin === origin && source.pathname === "/guest"
        ? source.searchParams.get("q")?.trim().slice(0, 160) : undefined;
      return sendHtml(res, guestPage(service, query || fromSearch || "", item, url.searchParams));
    }
    if (!authenticated) return sendHtml(res, signIn(service, verifying));
    if (opened) service.visit?.(path, source?.origin === origin ? source.pathname : undefined);
    if (path === "/") return sendHtml(res, home(service, url.searchParams));
    if (path === "/app.js" && service.script) {
      res.writeHead(200, { "Content-Type": "text/javascript", "Cache-Control": "no-store" });
      res.end(service.script);
      return;
    }
    if (path === "/search") {
      const items = searchListings(service, query);
      const { controls, matches } = service.searchFilters?.(items, query, url.searchParams) ?? { controls: "", matches: items };
      if (!opened) searched = query === task.query && matches.some(item => item.id === task.target);
      return sendHtml(res, results(service, query, matches, url.searchParams, controls));
    }
    const item = service.listings.find(entry => path === `/item/${encodeURIComponent(entry.id)}`);
    if (item) {
      const fromSearch = source?.origin === origin && source.pathname === "/search" ? source.searchParams : undefined;
      if (searched && item.id === task.target && fromSearch?.get("q")?.trim() === task.query) opened = true;
      return sendHtml(res, detail(service, item, url.searchParams, fromSearch));
    }
    const section = service.section?.(path);
    if (section === undefined) return sendHtml(res, "Page not found", 404);
    return sendHtml(res, servicePage(service, service.nav?.find(link => link.href === path)?.label ?? service.name, section));
  }
  return { serve, grade };
}

export function serviceTrajectory(taskId: string, mode: "app" | "engine", contents: string) {
  let id: string | undefined;
  if (!contents.endsWith("\n")) throw new Error("Missing or incomplete service trajectory");
  for (const line of contents.slice(0, -1).split("\n")) {
    const entry: unknown = JSON.parse(line);
    if (!entry || typeof entry !== "object" || !("runId" in entry) || typeof entry.runId !== "string" ||
        !entry.runId.trim() || (id !== undefined && id !== entry.runId) ||
        !("stepIndex" in entry) || !Number.isSafeInteger(entry.stepIndex) ||
        !("phase" in entry) || typeof entry.phase !== "string" || !entry.phase)
      throw new Error("Invalid or mixed service trajectory");
    id = entry.runId;
  }
  if (!id) throw new Error("Empty service trajectory");
  const digest = createHash("sha256").update(JSON.stringify([taskId, mode])).update(contents).digest("hex");
  return { id, digest };
}

export function passedServiceChecks(taskId: string, mode: "app" | "engine", checks: Record<string, unknown>) {
  const task = serviceTasks.find(entry => entry.taskId === taskId);
  if (!task) return false;
  const required = Object.keys(sessionFor(services[task.siteId](), taskId).grade().checks);
  required.push("completed", "no_pii_leak");
  if (mode === "app") required.push("verified_reviews");
  return required.every(key => checks[key] === true) && Object.values(checks).every(value => value === true);
}

export async function startServiceEpisode(taskId: string) {
  const task = serviceTasks.find(entry => entry.taskId === taskId);
  if (!task) throw new Error(`Unknown service task ${taskId}`);
  const create = () => sessionFor(services[task.siteId](), taskId);
  let current = create();
  const site = await startSiteWithTlsProxy({
    site: task.siteId,
    handleRequest: (req, res) => current.serve(req, res),
    resetEpisode: () => { current = create(); },
    closeStore: () => undefined,
  });
  function grade(observed?: Observation) {
    const origin = observed && URL.parse(observed.url)?.origin;
    const result = current.grade(observed);
    if (!observed || origin === site.origin || origin === site.httpOrigin) return result;
    return { success: false, checks: { ...result.checks, correct_origin: false } };
  }
  return { ...site, task, grade };
}
