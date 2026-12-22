// spec/app/siteGuides.md, "Story: Get the right steps for the website I am on"
import type { SiteElement } from "../gen/app__billCues.ts";
import { guideWithdrawn, nextVisit, stepPlace, type GuidePage, type GuideVisit, type SiteGuide } from "../gen/app__siteGuides.ts";
import { siteElementsOf } from "./billPage.ts";
import { termsBarAutomation } from "./knownSites.ts";
import type { LinkObservation } from "./nativePage.schema.ts";
import { hostBaseDomain } from "./origin.ts";

type Step = { readonly labels: readonly string[]; readonly typed?: true; readonly hers?: true; readonly say: string };
export type ReviewedGuide = {
  readonly domain: string;
  readonly checked: string;
  readonly source: string;
  readonly checkedOnTablet: false | string;
  readonly tasks: readonly { readonly name: string; readonly steps: readonly Step[] }[];
};
export type GuidedPage = {
  readonly lines: readonly string[];
  readonly visit: GuideVisit;
  readonly missed?: { readonly site: string; readonly guide: string; readonly step: string };
};

export const guideTextLimit = 1200;

export const reviewedGuides: readonly ReviewedGuide[] = [
  { domain: "wikipedia.org", checked: "2026-12-22", source: "https://en.wikipedia.org/wiki/Help:Searching", checkedOnTablet: false, tasks: [
    { name: "Read about something", steps: [
      { labels: ["Search Wikipedia"], typed: true, say: "Type the subject in the search box." },
      { labels: ["Search"], say: "Choose Search, then the article that fits." },
    ] },
  ] },
  { domain: "youtube.com", checked: "2026-12-22", source: "https://www.youtube.com/", checkedOnTablet: false, tasks: [
    { name: "Watch a video", steps: [
      { labels: ["Search", "Search YouTube"], typed: true, say: "Type what they want to watch in the box at the top, then tap Search and choose a video." },
      { labels: ["Full screen (f)"], say: "Make the video fill the screen." },
      { labels: ["Pause (k)"], say: "Pause the video." },
    ] },
  ] },
  { domain: "spotify.com", checked: "2026-12-22", source: "https://open.spotify.com/search", checkedOnTablet: false, tasks: [
    { name: "Find music", steps: [
      { labels: ["What do you want to play?"], typed: true, say: "Type a song or a singer, then choose from the list." },
    ] },
  ] },
  { domain: "instacart.com", checked: "2026-12-22", source: "https://www.instacart.com/", checkedOnTablet: false, tasks: [
    { name: "Find a grocery store", steps: [
      { labels: ["Grocery"], say: "Show only grocery stores, then choose the store they like." },
    ] },
  ] },
  { domain: "uber.com", checked: "2026-12-22", source: "https://m.uber.com/go/home", checkedOnTablet: false, tasks: [
    { name: "See rides", steps: [
      { labels: ["Search"], say: "Fill in where they are and where they are going, then tap Search." },
    ] },
  ] },
  { domain: "taskrabbit.com", checked: "2026-12-22", source: "https://www.taskrabbit.com/", checkedOnTablet: false, tasks: [
    { name: "Find a helper", steps: [
      { labels: ["What do you need help with?"], typed: true, say: "Type the job, such as hanging a picture, then choose the closest match." },
    ] },
  ] },
  { domain: "medicare.gov", checked: "2026-12-22", source: "https://www.medicare.gov/", checkedOnTablet: false, tasks: [
    { name: "Find a doctor, hospital or nursing home", steps: [
      { labels: ["Find care providers"], say: "Open Find care providers." },
      { labels: ["Provider Type"], say: "Choose the kind of care they need." },
    ] },
    { name: "Compare health or drug plans", steps: [{ labels: ["Find health & drug plans"], say: "Open Find health & drug plans." }] },
    { name: "Reach a person at Medicare", steps: [
      { labels: ["Talk to someone"], say: "Open Talk to someone for the phone numbers." },
      { labels: ["Start a live chat"], hers: true, say: "Tap Start a live chat if they would rather type." },
    ] },
    { name: "Open their Medicare account", steps: [{ labels: ["Log in/create account"], hers: true, say: "Tap Log in/create account and sign in." }] },
  ] },
  { domain: "ssa.gov", checked: "2026-12-22", source: "https://www.ssa.gov/", checkedOnTablet: false, tasks: [
    { name: "See what they could receive", steps: [{ labels: ["Get a benefits estimate"], say: "Open Get a benefits estimate." }] },
    { name: "See whether they can apply", steps: [{ labels: ["Check eligibility"], say: "Open Check eligibility." }] },
    { name: "Follow an application", steps: [{ labels: ["Check your status"], say: "Open Check your status." }] },
    { name: "Replace a Social Security card", steps: [{ labels: ["Replace your card"], say: "Open Replace your card." }] },
    { name: "Open their Social Security account", steps: [{ labels: ["Sign in or create an account"], hers: true, say: "Tap Sign in or create an account." }] },
  ] },
  { domain: "medlineplus.gov", checked: "2026-12-22", source: "https://medlineplus.gov/", checkedOnTablet: false, tasks: [
    { name: "Read about an illness", steps: [{ labels: ["Health Topics"], say: "Open Health Topics." }] },
    { name: "Read about a medicine", steps: [{ labels: ["Drugs & Supplements"], say: "Open Drugs & Supplements." }] },
    { name: "Read about a test", steps: [{ labels: ["Medical Tests"], say: "Open Medical Tests." }] },
  ] },
  { domain: "mychart.org", checked: "2026-12-22", source: "https://www.mychart.org/l/en-us/login/", checkedOnTablet: false, tasks: [
    { name: "Find their own hospital’s MyChart", steps: [
      { labels: ["Find your MyChart"], say: "Open Find your MyChart." },
      { labels: ["Search organizations by name, state, or country"], typed: true, say: "Type the name of the hospital or doctor’s office, then choose it. They sign in on that office’s own page." },
    ] },
  ] },
  { domain: "usa.gov", checked: "2026-12-22", source: "https://www.usa.gov/", checkedOnTablet: false, tasks: [
    { name: "Look for government help with money", steps: [{ labels: ["Find benefits"], say: "Open Find benefits, then choose the kind of help." }] },
  ] },
  { domain: "usps.com", checked: "2026-12-22", source: "https://www.usps.com/", checkedOnTablet: false, tasks: [
    { name: "Track a package", steps: [
      { labels: ["USPS.com Search Bar", "Search USPS.com or Enter Tracking Number(s)"], typed: true, say: "Type the tracking number in the search box." },
    ] },
    { name: "Find a post office", steps: [
      { labels: ["Find USPS Locations"], say: "Open Find USPS Locations." },
      { labels: ["City and State, or ZIP Code™"], typed: true, say: "Type the town or the ZIP code." },
    ] },
  ] },
];

const comparable = (label: string) => label.normalize("NFC").replace(/\s+/gu, " ").trim().toLowerCase();

const siteGuides: readonly { readonly guide: SiteGuide; readonly reviewed: ReviewedGuide }[] = reviewedGuides.map((reviewed) => ({
  reviewed,
  guide: {
    domain: reviewed.domain,
    version: reviewed.checked,
    steps: reviewed.tasks.flatMap(({ name, steps }) => steps.map(({ labels, typed, hers, say }) => ({ stepTask: name, labels: labels.map(comparable), typed: typed === true, hers: hers === true, say }))),
  },
}));

/** @throws {never} */
export function guideElements(observation: LinkObservation): readonly SiteElement[] {
  const ways = new Map(observation.result.elements.map(({ id, href }) => [id, href === null ? "" : URL.parse(href, observation.result.url)?.href ?? ""]));
  const seen = new Set<string>();
  return siteElementsOf(observation).filter(({ nodeId, label }) => {
    const way = ways.get(nodeId) ?? "";
    if (way === "") return true;
    const link = `${comparable(label)} ${way}`;
    if (seen.has(link)) return false;
    seen.add(link);
    return true;
  });
}

const handsOff = (domain: string) =>
  `The terms of ${domain} do not let you use its website for the person. Use walkthroughStep here only to scroll, never to click, follow, fill or select. Never use fill or dismissBlocker, never navigate to another of its pages, and never browse Back, Forward or Reload. Say the one next step, point at its control with guide (emphasis instruction) and wait for their own tap or typing.`;

function fitted(domain: string, checkedLine: string, tasks: readonly string[]): string {
  const opening = `Guide for ${domain}, ${checkedLine}. The page itself always comes first: use a step only where it is marked on this page, and otherwise work from the page.`;
  return tasks.reduce((text, task) => text.length + task.length + 1 <= guideTextLimit ? `${text} ${task}` : text, opening);
}

/** @throws {never} */
export function guidedPage(url: string, elements: readonly SiteElement[], isPrivate: boolean, before: GuideVisit, guides = siteGuides): GuidedPage {
  const address = URL.parse(url);
  const domain = hostBaseDomain(address?.hostname ?? "");
  const pointOnly = termsBarAutomation(url);
  const rules = pointOnly ? [handsOff(domain)] : [];
  const found = guides.find(({ guide }) => guide.domain === domain);
  if (address === null || found === undefined || isPrivate) {
    return { lines: rules, visit: before.domain === domain ? before : { domain, lastPage: "", misses: 0 } };
  }
  const { guide, reviewed } = found;
  const page: GuidePage = { domain, isPrivate, pointOnly, elements: elements.map((element) => ({ ...element, label: comparable(element.label) })) };
  const placed = guide.steps.map((step) => ({ step, place: stepPlace(guide, step, page) }));
  const here = placed.some(({ place }) => place.tag === "StepHere");
  const visit = nextVisit(before, domain, `${address.origin}${address.pathname}`, here);
  const missedBefore = before.domain === domain ? before.misses : 0;
  const missed = visit.misses > missedBefore ? { missed: { site: domain, guide: guide.version, step: guide.steps[0]?.labels[0] ?? "" } } : {};
  if (guideWithdrawn(visit)) return { lines: rules, visit, ...missed };
  const tasks = reviewed.tasks.map(({ name }) => `${name}: ${placed.filter(({ step }) => step.stepTask === name).map(({ step, place }, index) =>
    `${index + 1}. ${step.say} (${place.tag === "StepHere" ? `on this page: [${place.nodeId}]${place.hers ? ", the person does this" : ""}` : "not on this page: read the page"})`).join(" ")}`);
  const checked = `checked ${guide.version} on its public pages${reviewed.checkedOnTablet === false ? " and not yet on this tablet" : ` and on this tablet ${reviewed.checkedOnTablet}`}`;
  return { lines: [...rules, fitted(domain, checked, tasks)], visit, ...missed };
}
