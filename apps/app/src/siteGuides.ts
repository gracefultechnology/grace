// spec/app/siteGuides.md, "Story: Get the right steps for the website I am on"
import type { SiteElement } from "../gen/app__billCues.ts";
import { guideWithdrawn, nextVisit, placeOfStep, type GuidePage, type GuideVisit, type SiteGuide } from "../gen/app__siteGuides.ts";
import { siteElementsOf } from "./billPage.ts";
import { termsBarAutomation } from "./knownSites.ts";
import { reviewedGuides, type ReviewedGuide } from "./knownSites/guides.ts";
import type { LinkObservation } from "./nativePage.schema.ts";
import { hostBaseDomain } from "./origin.ts";

export type GuidedPage = {
  readonly lines: readonly string[];
  readonly visit: GuideVisit;
  readonly missed?: { readonly site: string; readonly guide: string; readonly step: string };
};

export const guideTextLimit = 1200;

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
  const placed = guide.steps.map((step) => ({ step, place: placeOfStep(guide, step, page) }));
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
