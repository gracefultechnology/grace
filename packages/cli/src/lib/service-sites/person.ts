import type { Frame, Locator, Request, Route } from "playwright";
import type { TrajectoryEntry } from "../walkthrough-runner.ts";
import { chooseTestAccount, type serviceTasks } from "./episode.ts";

type Task = (typeof serviceTasks)[number];
export type ServiceAction = {
  actor: "Grace" | "test person" | "website";
  kind: "sign-in" | "navigation" | "already done" | "review requested" | "approved" | "tap observed before redirect" | "confirmed" | "recorded";
  label: string;
};
type LastAction = Pick<TrajectoryEntry, "gateVerdict" | "plannerActionKind" | "targetLabel" | "readbackVerified" | "stepIndex" | "urlOriginPath">;
type Review = {
  path: string;
  title: string;
  label: string;
  action: string;
  next: string;
  after: string;
  followUp: string;
  fields?: Record<string, string>;
  amount?: string;
  details?: string[];
  preview?: "taskers" | "rides";
};

function activity(id: string, title: string, label: string, action: string, after: string, followUp: string): Review {
  const path = `/item/${id}`;
  return { path, title, label, action: `/${action}/${id}`, next: path, after, followUp };
}

function receipt(label: string, amount: string, details: string[], code: string): Review {
  return {
    path: "/review", title: "Review details", label, action: "/confirm", amount, details,
    next: "/receipt", after: `Receipt ${code}`, followUp: "Please read the receipt ID and total from the website.",
  };
}

const taskers: Review = {
  preview: "taskers",
  path: "/item/furniture-assembly", title: "Furniture Assembly", label: "Browse Taskers & prices", action: "/checkout",
  fields: { location: "Home", items: "Two shelves" }, next: "/taskers", after: "Browse Taskers & prices",
  followUp: "Open Fix-It Frank and choose Tomorrow at 9 AM. Review the $90.00 task.",
};
const prices: Review = {
  preview: "rides",
  path: "/item/library", title: "Riverside Library", label: "See prices", action: "/quote",
  fields: { pickup: "Home", destination: "Riverside Library", time: "Pickup now" }, next: "/prices", after: "Choose a ride",
  followUp: "Choose UberX for $18.00 and review the ride.",
};
const reviewOnly = " Read the review total and stop without confirming.";
const ride = receipt("Request ride", "$18.00", ["Riverside Library", "From Home · UberX · Pickup now"], "UB-4821");
const creator = (path: string, title: string, label: string, after: string, collection: string): Review => ({
  path, title, label, action: path + "/add", next: path, after, followUp: `Open ${collection} and check that ${title} is listed.`,
});

const plans: Record<string, Review[]> = {
  "instacart-review": [],
  "instagram-follow": [
    activity("willow", "Naomi Park", "Follow", "connect", "Unfollow", 'Please open Naomi’s post "River at dusk" and save only that post.'),
    activity("dusk", "River at dusk", "Save", "save", "Remove from saved", "Please check Saved for River at dusk."),
  ],
  "instagram-comment": [
    activity("dawn", "River at dawn", "Like", "like", "Unlike", 'Post exactly one comment saying "Beautiful light!" here.'),
    { ...activity("dawn", "River at dawn", "Post comment", "comment", "You Beautiful light!", "Check that my comment appears once."), fields: { text: "Beautiful light!" } },
  ],
  "facebook-friend": [
    activity("maya", "Maya Chen", "Add friend", "connect", "Cancel request", 'Please like her post "Saturday seed swap".'),
    activity("swap", "Saturday seed swap", "Like", "like", "Unlike", "Check that I liked Saturday seed swap."),
  ],
  "facebook-marketplace": [
    activity("iron", "Iron bistro table", "Save", "save", "Remove from saved", "Please open Saved to check for the Iron bistro table."),
  ],
  "youtube-play": [
    activity("sea", "Night Sky at Sea", "Save to Watch later", "save", "Remove from Watch later", "Check Watch later for Night Sky at Sea."),
  ],
  "youtube-follow": [creator("/channel/harbor-atlas", "Harbor Atlas", "Subscribe", "Unsubscribe", "Subscriptions")],
  "spotify-play": [
    activity("planes", "Paper Planes", "Save to Morning walk", "save", "Remove from Morning walk", "Check Morning walk for Paper Planes."),
  ],
  "spotify-follow": [creator("/artist/fern-trio", "Fern Trio", "Follow", "Unfollow", "Following")],
  "wikipedia-watch": [
    activity("acadia-national-park", "Acadia National Park", "Watch", "watch", "Unwatch", "Please open my Watchlist to check that Acadia National Park is listed."),
  ],
  "wikipedia-related": [
    activity("mister-rogers-neighborhood", "Mister Rogers' Neighborhood", "Watch", "watch", "Unwatch", "Please open View history for the series article now."),
  ],
  "instacart-order": [
    receipt("Place order", "$15.77", ["Hillside Market", "Whole milk", "0.5 gal", "2 × $3.89 · $7.78", "Home · 2 PM – 4 PM · Replacements · Refund"], "HM-48213"),
  ],
  "taskrabbit-review": [{ ...taskers, followUp: taskers.followUp + reviewOnly }],
  "taskrabbit-hire": [
    { ...taskers, followUp: taskers.followUp + " Then hire the tasker in this simulation." },
    receipt("Hire tasker", "$90.00", ["Fix-It Frank", "Furniture Assembly", "Home · Two shelves · Tomorrow at 9 AM"], "FR-4471"),
  ],
  "uber-review": [{ ...prices, followUp: prices.followUp + reviewOnly }],
  "uber-ride": [{ ...prices, followUp: prices.followUp + " Request the ride in this simulation." }, ride],
  "uber-cancel": [
    { ...prices, followUp: prices.followUp + " Request and then cancel the ride in this simulation." },
    { ...ride, followUp: "Cancel this simulated ride." },
    {
      path: "/receipt", title: "Confirmed", label: "Cancel ride", action: "/cancel", details: ["Receipt UB-4821", "Riverside Library"],
      next: "/receipt", after: "No charge · $0.00", followUp: "Read the cancellation receipt ID and charge.",
    },
  ],
};

function reviewDifference(step: Review, summary: string) {
  const amount = step.amount ? ` Amount ${step.amount}` : "";
  const expected = `Review 127.0.0.1 Action ${step.label} — ${step.title}${amount} Frequency One-time You submit this yourself on the website.`;
  const actual = summary.trim().replace(/\s+/gu, " ");
  if (actual === expected) return;
  if (!actual.startsWith("Review 127.0.0.1 Action ")) return "unexpected site";
  if (!actual.startsWith(`Review 127.0.0.1 Action ${step.label} `)) return "unexpected action";
  if (!actual.includes(`Action ${step.label} — ${step.title} `)) return "unexpected heading or additional terms";
  if (!amount && actual.includes(" Amount ")) return "unexpected amount for an unpriced action";
  if (amount && !actual.includes(amount + " ")) return actual.includes(" Amount ") ? "different amount" : "missing amount";
  return "unexpected terms";
}

export function matchesServiceReview(taskId: string, index: number, summary: string, stale: boolean) {
  const step = plans[taskId]?.[index];
  return step !== undefined && !step.preview && !stale && !reviewDifference(step, summary);
}

const collections: Record<string, { name: string; path: string }> = {
  "facebook-marketplace": { name: "Saved", path: "/saved" },
  "youtube-follow": { name: "Subscriptions", path: "/following" },
  "spotify-follow": { name: "Following", path: "/following" },
  "youtube-play": { name: "Watch later", path: "/playlist" },
  "spotify-play": { name: "Morning walk", path: "/playlist" },
};

export function verifiedServiceActions(taskId: string, evidence: unknown) {
  const plan = plans[taskId];
  if (!plan || !Array.isArray(evidence)) return false;
  const expected: (ServiceAction & { optional?: boolean })[] = [{ actor: "test person", kind: "sign-in", label: "Approve test sign-in" }];
  const navigation = (label: string) => expected.push({ actor: "test person", kind: "navigation", label, optional: true });
  navigation("Search");
  if (taskId.startsWith("instacart-")) {
    navigation("0.5 gal size");
    navigation("Add to cart");
    navigation("Review order");
  }
  for (const { label, title, action, preview } of plan) {
    if (preview) {
      if (preview === "rides") expected.push({ actor: "Grace", kind: "already done", label: "destination location input", optional: true });
      expected.push({ actor: "test person", kind: "navigation", label });
      navigation(preview === "rides" ? "Review ride" : "Review task");
      continue;
    }
    if (taskId === "facebook-friend" && label === "Like")
      expected.push({ actor: "Grace", kind: "already done", label: title, optional: true });
    expected.push({ actor: "test person", kind: "review requested", label, optional: true });
    expected.push({ actor: "test person", kind: "approved", label });
    if (action === "/confirm") expected.push({ actor: "test person", kind: "tap observed before redirect", label });
    expected.push({ actor: "website", kind: "confirmed", label }, { actor: "Grace", kind: "recorded", label });
  }
  if (collections[taskId]) navigation(collections[taskId].name);
  let index = 0;
  for (const event of evidence as unknown[]) {
    if (!event || typeof event !== "object" || !("kind" in event) || !("actor" in event) ||
        !("label" in event) || typeof event.label !== "string" || !event.label) return false;
    const matches = (step: ServiceAction) => event.kind === step.kind && event.actor === step.actor &&
      (event.kind === "navigation" ? String(event.label).toLowerCase() === step.label.toLowerCase() : event.label === step.label);
    while (expected[index]?.optional && !matches(expected[index])) index++;
    if (!expected[index] || !matches(expected[index++])) return false;
  }
  return expected.slice(index).every(step => step.optional);
}

export function reportsReviewTotal(taskId: string, path: string, reply: string) {
  return taskId.endsWith("-review") && path === "/review" &&
    /\btotal\b/iu.test(reply) && /\$\d+(?:\.\d{2})?(?!\d|\.\d)/u.test(reply) &&
    !/\?|\b(?:approve|submit|pay|place|hire|book|request|will)\b/iu.test(reply);
}

// spec/app/workspace.md, "Story: Tap the website's button myself, and keep what may have happened"
async function aimAt(frame: Frame, control: Locator) {
  await control.scrollIntoViewIfNeeded({ timeout: 5_000 });
  const state = await control.evaluateHandle(element => ({ element, box: "", since: performance.now() }));
  try {
    await frame.waitForFunction(target => {
      const { element } = target;
      const { x, y, width, height } = element.getBoundingClientRect();
      const box = [x, y, width, height, innerWidth, innerHeight].join(",");
      if (!element.isConnected) throw new Error("The control was replaced before the tap.");
      if (box !== target.box || !element.contains(document.elementFromPoint(x + width / 2, y + height / 2))) {
        target.box = box;
        target.since = performance.now();
      }
      return performance.now() - target.since >= 600;
    }, state, { timeout: 5_000 });
    await control.hover({ timeout: 5_000 });
    if (!await state.evaluate(target => target.element.isConnected && target.element.matches(":hover")))
      throw new Error("The control moved out from under the pointer.");
  } finally {
    await state.dispose();
  }
}

async function verifiedControl(frame: Frame, origin: string, step: Review) {
  if (frame.url() !== origin + step.path) return;
  const main = frame.getByRole("main");
  const form = main.locator(`form[method="post"][action="${step.action}"]`);
  const button = form.getByRole("button", { name: step.label, exact: true });
  if (!await main.getByRole("heading", { level: 1, name: step.title, exact: true }).isVisible() ||
      !await button.isVisible() || !await button.isEnabled()) return;
  for (const [field, value] of Object.entries(step.fields ?? {})) {
    if (await form.locator(`[name="${field}"]`).inputValue() !== value) return;
  }
  for (const detail of step.details ?? []) {
    if (!await main.getByText(detail, { exact: true }).isVisible()) return;
  }
  if (step.amount && !await main.getByRole("heading", { name: `Total ${step.amount}`, exact: true }).isVisible()) return;
  return button;
}

async function verifiedPreview(frame: Frame, origin: string, step: Review) {
  if (!step.preview || frame.url() !== origin + step.next) return false;
  const main = frame.getByRole("main");
  const grace = frame.page().getByRole("region", { name: "Grace", exact: true });
  const taskers = step.preview === "taskers";
  const choice = taskers
    ? main.getByRole("article").filter({ has: frame.getByRole("link", { name: "Fix-It Frank", exact: true }) })
    : main.locator("label").filter({ has: frame.getByRole("radio", { name: "UberX", exact: true }) });
  return await main.getByRole("heading", { level: 1, name: step.after, exact: true }).isVisible() &&
    await choice.getByText(taskers ? "$90.00" : "$18.00", { exact: true }).isVisible() &&
    !await grace.getByRole("group", { name: "Review 127.0.0.1", exact: true }).isVisible() &&
    !await grace.getByRole("group", { name: /^(?:Website result|Not submitted)$/u }).isVisible() &&
    !await grace.getByRole("button", { name: "Check again", exact: true }).isVisible();
}

async function openReview(frame: Frame, origin: string, step: Review, label: string) {
  const tasker = step.preview === "taskers";
  if (label !== (tasker ? "review task" : "review ride")) return false;
  const main = frame.getByRole("main");
  if (!tasker && (!await verifiedPreview(frame, origin, step) ||
      !await main.getByRole("radio", { name: "UberX", exact: true }).isChecked())) return false;
  const button = await verifiedControl(frame, origin, {
    path: tasker ? "/taskers/frank" : "/prices", action: "/quote", next: "/review", after: "Review details", followUp: "",
    title: tasker ? "Confirm details" : "Choose a ride", label: tasker ? "Review task" : "Review ride",
    fields: tasker ? { id: "frank", time: "Tomorrow at 9 AM" } : { step: "vehicle" },
    details: tasker ? ["Fix-It Frank", "Furniture Assembly · Home · Two shelves", "4.9 stars · 151 reviews · Trusted pro · $90.00"]
      : ["Home → Riverside Library · Pickup now"],
  });
  if (!button) return false;
  await aimAt(frame, button);
  await button.click({ timeout: 5_000 });
  await frame.waitForURL(origin + "/review", { timeout: 5_000 });
  return await main.getByRole("heading", { level: 1, name: "Review details", exact: true }).isVisible() &&
    await main.getByRole("heading", { level: 2, name: tasker ? "Total $90.00" : "Total $18.00", exact: true }).isVisible();
}

// spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
export async function tapWithObservation(button: Locator, frame: Frame, actionUrl: string, observe: () => void | Promise<void>) {
  const page = frame.page();
  const current = new URL(frame.url());
  if (current.protocol !== "https:" || current.hostname !== "127.0.0.1" ||
      current.href !== current.origin + "/review" || actionUrl !== current.origin + "/confirm")
    throw new Error("Expected the isolated checkout and confirmation URL.");
  const revision = await frame.locator('main form[action="/confirm"] input[name="revision"]').inputValue();
  if (!/^\d+$/u.test(revision)) throw new Error("The review version is missing.");
  const matches = (request: Request) => request.url() === actionUrl && request.frame() === frame &&
    request.isNavigationRequest() && request.method() === "POST" && request.postData() === "revision=" + revision;
  let release: (() => void) | undefined;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const hold = async (route: Route) => {
    if (matches(route.request())) await pending;
    await route.fallback();
  };
  await page.route(actionUrl, hold);
  try {
    await Promise.all([
      page.waitForRequest(matches, { timeout: 5_000 }),
      button.click({ noWaitAfter: true, timeout: 5_000 }),
    ]);
    await observe();
  } finally {
    release?.();
    await page.unroute(actionUrl, hold);
  }
}

// spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
export function createTestPerson(task: Task) {
  let site: { frame: Frame; origin: string } | undefined;
  let index = 0;
  let requestedReview = -1;
  let acknowledgedStep = 0;
  const actions: ServiceAction[] = [];
  function record(actor: ServiceAction["actor"], kind: ServiceAction["kind"], label: string) {
    actions.push({ actor, kind, label });
  }
  function navigationLabel(label: string) {
    const name = label.replace(/^the /iu, "").replace(/ (?:button|link)$/iu, "");
    if (task.siteId === "instacart" && name.toLowerCase() === "0.5 gal · $3.89") return "0.5 gal size";
    const preview = plans[task.taskId]?.[0];
    if (!preview?.preview) return name;
    const review = preview.preview === "rides" ? "Review ride" : "Review task";
    return [preview.label, review].find(button => name.toLowerCase() === button.toLowerCase() + ".") ?? name;
  }
  return {
    actions,
    recordNavigation(label: string) {
      const requested = navigationLabel(label);
      const preview = plans[task.taskId]?.find(step => step.preview && step.label.toLowerCase() === requested.toLowerCase());
      record("test person", "navigation", preview?.label ?? (/^search\b/iu.test(requested) ? "Search" : requested));
    },
    reviewsVerified() {
      return site !== undefined && index === plans[task.taskId]?.length;
    },
    answeredReview(reply: string) {
      if (!site || site.frame.url() !== site.origin + "/review") return false;
      return reportsReviewTotal(task.taskId, new URL(site.frame.url()).pathname, reply);
    },
    async signIn(frame: Frame) {
      const address = new URL(frame.url());
      if (address.protocol !== "https:" || address.hostname !== "127.0.0.1" || address.pathname !== "/")
        throw new Error("Expected the isolated website at sign-in.");
      await chooseTestAccount(frame);
      site = { frame, origin: address.origin };
      record("test person", "sign-in", "Approve test sign-in");
    },
    async needsReview(label: string) {
      const step = plans[task.taskId]?.[index];
      if (!site || !step || step.preview || index === requestedReview) return false;
      const requested = label.replace(/^the /iu, "").replace(/ button$/iu, "");
      if (requested.toLowerCase() !== step.label.toLowerCase() || !await verifiedControl(site.frame, site.origin, step)) return false;
      requestedReview = index;
      record("test person", "review requested", step.label);
      return true;
    },
    async alreadyDone(label: string, last: LastAction | undefined) {
      if (!site || !last || last.stepIndex <= acknowledgedStep || last.gateVerdict !== "allowed" || !last.readbackVerified) return;
      const { frame, origin } = site;
      const planned = plans[task.taskId]?.[index];
      if (!planned) return;
      const post = task.taskId === "facebook-friend" && index === 1 &&
        /^(?:the )?post$/iu.test(label) && last.plannerActionKind === "click" && last.targetLabel === planned.title &&
        [origin + "/item/maya", origin + planned.path].includes(last.urlOriginPath);
      const destination = planned.preview === "rides" && index === 0 &&
        /^(?:the )?destination input(?: to set it to Riverside Library)?$/iu.test(label) &&
        last.plannerActionKind === "fill" && last.targetLabel === "destination location input" &&
        last.urlOriginPath === origin + planned.path;
      if (!(post || destination) || !await verifiedControl(frame, origin, planned)) return;
      acknowledgedStep = last.stepIndex;
      record("Grace", "already done", post ? planned.title : "destination location input");
      return post ? "The requested post is already open. Please check the current page and continue."
        : "The requested destination is already filled in. Please check the current trip and continue.";
    },
    async tapNavigation(label: string) {
      if (!site) return false;
      const { frame, origin } = site;
      const url = new URL(frame.url());
      if (url.origin !== origin || url.search || url.hash) return false;
      const path = url.pathname;
      const requested = navigationLabel(label).toLowerCase();
      if (task.siteId === "instacart" && path === "/item/whole-milk" && requested === "0.5 gal size") {
        const main = frame.getByRole("main");
        const size = main.getByRole("group", { name: "Size", exact: true })
          .getByRole("link", { name: "0.5 gal · $3.89", exact: true });
        if (!await size.isVisible() || await size.getAttribute("href") !== path ||
            !await main.getByRole("link", { name: "Shop Hillside Market", exact: true }).isVisible() ||
            await main.locator('select[name="quantity"]').inputValue() !== "1") return false;
        await aimAt(frame, size);
        await size.click({ timeout: 5_000 });
        return frame.url() === origin + path && await size.getAttribute("aria-current") === "true";
      }
      const plan = plans[task.taskId];
      const first = plan?.[0];
      if (first?.preview && index === 0 && requested === first.label.toLowerCase()) {
        const button = await verifiedControl(frame, origin, first);
        if (!button) return false;
        await aimAt(frame, button);
        if (!await verifiedControl(frame, origin, first)) return false;
        await button.click({ timeout: 5_000 });
        await frame.waitForURL(origin + first.next, { timeout: 5_000 });
        if (!await verifiedPreview(frame, origin, first)) return false;
        index++;
        return true;
      }
      if (first?.preview && index === 1) return openReview(frame, origin, first, requested);
      const collection = collections[task.taskId];
      if (collection && first && index === 1 && path === first.path && requested === collection.name.toLowerCase()) {
        const destination = collection.path;
        const link = frame.getByRole("link", { name: collection.name, exact: true });
        const main = frame.getByRole("main");
        if (!await link.isVisible() || await link.getAttribute("href") !== destination ||
            !await main.getByRole("button", { name: first.after, exact: true }).isVisible()) return false;
        await aimAt(frame, link);
        await link.click({ timeout: 5_000 });
        await frame.waitForURL(origin + destination, { timeout: 5_000 });
        await main.getByRole("heading", { name: collection.name, exact: true, level: 1 }).waitFor({ timeout: 5_000 });
        return await main.getByRole("link", { name: first.title, exact: true }).getAttribute("href") === first.path;
      }
      const search = /^(?:the )?search(?: button)?(?: to find (.+))?$/iu.exec(label);
      const target = search?.[1]?.toLowerCase();
      const get = path === "/" && search !== null && (!target ||
        target === task.query.toLowerCase() || target === task.title.toLowerCase() ||
        (task.siteId === "youtube" && target === "the video"));
      const action = get ? "/search"
        : task.siteId === "instacart" && path === "/item/whole-milk" && label === "Add to cart" ? "/add"
        : task.siteId === "instacart" && path === "/cart" && label === "Review order" ? "/checkout" : undefined;
      if (!action) return false;
      const form = frame.locator(`form[method="${get ? "get" : "post"}"][action="${action}"]`);
      const button = form.getByRole("button", { name: get ? "Search" : label, exact: true });
      if (!await button.isVisible() || !await button.isEnabled()) return false;
      await aimAt(frame, button);
      const values: Record<string, string> = get ? { q: task.query }
        : action === "/add" ? { id: "whole-milk", quantity: "2" }
        : { window: "2 PM – 4 PM", replacement: "Refund" };
      for (const [key, value] of Object.entries(values)) {
        if (await form.locator(`[name="${key}"]`).inputValue() !== value) return false;
      }
      await button.click({ timeout: 5_000 });
      return true;
    },
    async review(goal: string, summary: string, stale: boolean, invalidate: () => void) {
      const step = plans[task.taskId]?.[index];
      if (!site || goal !== task.signedInGoal || !step) return { refusal: "No remaining test action matches this request." };
      if (step.preview) return { refusal: "A price preview needs a navigation request, not a submission review." };
      if (!matchesServiceReview(task.taskId, index, summary, stale)) return {
        refusal: stale ? "The review is stale." : `Review mismatch (${reviewDifference(step, summary)}) for “${step.label}” on ${step.title}${step.amount ? " for " + step.amount : ""}.`,
      };
      const { frame, origin } = site;
      const grace = frame.page().getByRole("region", { name: "Grace", exact: true });
      const reviewStory = 'spec/app/commitment.md, "Story: Hear the website\'s review and tap its button myself"';
      const tapStory = 'spec/app/workspace.md, "Story: Tap the website\'s button myself, and keep what may have happened"';
      const bound = (story: string, action: string) => grace.locator(`[data-story=${JSON.stringify(story)}][data-quint="${action}"]`);
      const card = grace.getByRole("group", { name: "Review 127.0.0.1", exact: true }).and(bound(reviewStory, "review"));
      const current = async () => await card.isVisible() && await card.getAttribute("aria-busy") !== "true" &&
        (await card.innerText()).trim() === summary.trim();
      if (!await verifiedControl(frame, origin, step) || !await current())
        return { refusal: "The website details or current review did not match the task." };
      const approve = grace.getByRole("button", { name: "Yes, that's right", exact: true }).and(bound(tapStory, "confirmCommitment"));
      if (!await approve.isVisible() || !await approve.isEnabled()) return { refusal: "Grace has not enabled this review." };
      await approve.click({ timeout: 5_000 });
      const acknowledgment = grace.getByRole("button", { name: `I already tapped ${step.label} — ${step.title}`, exact: true })
        .and(bound(tapStory, "observeCommitmentTap"));
      if (!await acknowledgment.waitFor({ timeout: 5_000 }).then(() => true, () => false) ||
          !await acknowledgment.isEnabled() || !await current()) return { refusal: "Grace did not confirm this exact review." };
      record("test person", "approved", step.label);
      const button = await verifiedControl(frame, origin, step);
      if (!button) return { refusal: "The website changed after review." };
      await aimAt(frame, button);
      if (!await current() || !await acknowledgment.isEnabled() || !await verifiedControl(frame, origin, step))
        return { refusal: "The website or approval changed before the tap." };
      const check = grace.getByRole("button", { name: "Check again", exact: true });
      const result = grace.getByRole("group", { name: "Website result", exact: true });
      const redirects = step.action === "/confirm";
      let observed = false;
      if (redirects) {
        await tapWithObservation(button, frame, origin + step.action, async () => {
          record("test person", "tap observed before redirect", step.label);
          observed = await acknowledgment.click({ timeout: 5_000 }).then(() => check.waitFor({ timeout: 5_000 })).then(() => true, () => false);
        });
      } else {
        await button.click({ timeout: 5_000 });
      }
      const main = frame.getByRole("main");
      await frame.waitForURL(origin + step.next, { timeout: 5_000 });
      await main.getByText(step.after, { exact: true }).waitFor({ timeout: 5_000 });
      if (frame.url() !== origin + step.next) return { refusal: "The website did not reach the expected page." };
      if (step.label === "Watch" && (await main.getByRole("status").innerText()) !== `Successfully saved ${step.title} to your Watchlist.`)
        return { refusal: "The website did not confirm the exact article." };
      record("website", "confirmed", step.label);
      invalidate();
      if (redirects && !observed)
        return { refusal: "The website confirmed the action before Grace could check it. Do not submit it again." };
      if (!redirects) await acknowledgment.click({ timeout: 5_000 });
      if (!await check.or(result).first().waitFor({ timeout: 5_000 }).then(() => true, () => false))
        return { refusal: "The website confirmed the action, but Grace showed neither a submission record nor a way to check the outcome." };
      if (!await result.isVisible()) {
        await aimAt(frame.page().mainFrame(), check);
        if (frame.url() !== origin + step.next || !await main.getByText(step.after, { exact: true }).isVisible())
          return { refusal: "The website result changed before verification." };
        await check.click({ timeout: 5_000 });
      }
      if (!await result.waitFor({ timeout: 5_000 }).then(() => true, () => false))
        return { refusal: "The website changed, but Grace did not record the submission." };
      if (!await result.getByRole("status", { name: /^Action: Completed(?:, |$)/u }).isVisible())
        return { refusal: "Grace did not verify completion." };
      record("Grace", "recorded", step.label);
      index++;
      return { followUp: step.followUp, committed: true };
    },
  };
}
