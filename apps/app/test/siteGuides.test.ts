// spec/app/siteGuides.md, "Story: Get the right steps for the website I am on"; spec/app/execution.md, "On a website whose terms bar automation, Grace only speaks and points"
import { Schema } from "effect";
import { expect, it } from "vitest";
import { noVisit } from "../gen/app__siteGuides.ts";
import { termsBarAutomation } from "../src/knownSites.ts";
import { reviewedSites } from "../src/knownSites/addresses.ts";
import { reviewedGuides } from "../src/knownSites/guides.ts";
import { LinkObservation } from "../src/nativePage.schema.ts";
import { hostBaseDomain } from "../src/origin.ts";
import { guidedPage, guideElements, guideTextLimit } from "../src/siteGuides.ts";

type Control = { readonly label: string; readonly tag?: string; readonly type?: string; readonly href?: string; readonly consequence?: string; readonly submits?: boolean };
const domainOf = (address: string) => hostBaseDomain(new URL(address).hostname);
const wiki = "https://en.wikipedia.org/wiki/Main_Page";
const searchBox: Control = { label: "Search Wikipedia", tag: "input", type: "search" };
const searchButton: Control = { label: "Search" };

const page = (url: string, controls: readonly Control[]) => guideElements(Schema.decodeUnknownSync(LinkObservation)({
  documentId: "doc", frameScope: "main",
  result: {
    snapshotId: "snap", url, complete: true, readyState: "complete", title: "Page", domRevision: 1, blockers: [],
    elements: controls.map(({ label, tag = "button", type = tag === "button" ? "button" : undefined, href = null, consequence = "navigate", submits = false }, index) => ({
      id: `e-${index}`, targetSelector: `#e-${index}`, tag, type, label, href, inViewport: true, consequence, submits,
    })),
  },
}));
const read = (url: string, controls: readonly Control[], isPrivate = false, before = noVisit) => guidedPage(url, page(url, controls), isPrivate, before);
const text = (...args: Parameters<typeof read>) => read(...args).lines.join("\n");

it("shows only the loaded website’s own guide, and marks its steps by the controls on the page", () => {
  const shown = text(wiki, [searchBox, searchButton]);
  expect(shown).toContain("Guide for wikipedia.org");
  expect(shown).toContain("not yet on this tablet");
  expect(shown).toContain("on this page: [e-0])");
  expect(shown).toContain("on this page: [e-1])");
  expect(shown).not.toContain("the person does this");
  for (const { domain } of reviewedGuides) if (domain !== "wikipedia.org") expect(shown).not.toContain(domain);
  expect(text("https://library.example/", [searchBox, searchButton])).toBe("");
  expect(text("https://wikipedia.org.example/", [searchBox])).toBe("");
});

it("gives no guide on a private page", () => {
  expect(text(wiki, [searchBox], true)).toBe("");
});

it("leaves a renamed or repeated control to the page itself", () => {
  const renamed = text(wiki, [{ ...searchBox, label: "Look something up" }, searchButton]);
  expect(renamed).toContain("Type the subject in the search box. (not on this page: read the page)");
  expect(renamed).toContain("on this page: [e-1]");
  expect(text(wiki, [searchBox, searchButton, searchButton])).toContain("then the article that fits. (not on this page: read the page)");
});

it("counts two links with the same words and the same address as one control", () => {
  const link = (href: string): Control => ({ label: "Find care providers", tag: "a", href });
  const home = "https://www.medicare.gov/";
  expect(text(home, [link("https://www.medicare.gov/care-compare/"), link("/care-compare/")])).toContain("on this page: [e-0]");
  expect(text(home, [link("https://www.medicare.gov/care-compare/"), link("/other/")])).toContain("Open Find care providers. (not on this page");
});

it("never makes a control Grace’s that is hers, even when the guide says it is", () => {
  const url = "https://shop.example/basket";
  const controls: readonly Control[] = [{ label: "Place order", consequence: "commit", submits: true }, { label: "Show basket" }];
  const steps = ["Place order", "Show basket"].map((label) => ({ stepTask: "Buy", labels: [label.toLowerCase()], typed: false, hers: false, say: label }));
  const reviewed = { domain: "shop.example", checked: "2026-12-22", source: url, checkedOnTablet: false as const, tasks: [{ name: "Buy", steps: [] }] };
  const shown = guidedPage(url, page(url, controls), false, noVisit, [{ reviewed, guide: { domain: "shop.example", version: "2026-12-22", steps } }]).lines.join("\n");
  expect(shown).toContain("Place order (on this page: [e-0], the person does this)");
  expect(shown).toContain("Show basket (on this page: [e-1])");
});

it("withdraws a guide after two pages in a row without its steps, until a page shows one or she leaves the website", () => {
  const first = read(`${wiki}/a`, [{ label: "Donate" }]);
  expect(first).toMatchObject({ visit: { misses: 1 }, missed: { site: "wikipedia.org", guide: "2026-12-22" } });
  expect(first.lines).toHaveLength(1);
  const again = read(`${wiki}/a`, [{ label: "Donate" }], false, first.visit);
  expect(again.visit).toEqual(first.visit);
  expect(again.missed).toBeUndefined();
  const second = read(`${wiki}/b`, [{ label: "Donate" }], false, first.visit);
  expect(second.lines).toEqual([]);
  expect(Object.keys(second.missed ?? {}).sort()).toEqual(["guide", "site", "step"]);
  const third = read(`${wiki}/c`, [{ label: "Donate" }], false, second.visit);
  expect([third.lines, third.visit, third.missed]).toEqual([[], second.visit, undefined]);
  const back = read(wiki, [searchBox], false, second.visit);
  expect([back.lines.length, back.visit.misses]).toEqual([1, 0]);
  const away = read("https://library.example/", [], false, second.visit);
  expect(read(wiki, [searchBox], false, away.visit).lines).toHaveLength(1);
  expect(read(wiki, [searchBox], false, first.visit).visit.misses).toBe(0);
});

it("finds the YouTube search box beside its Search button, and the video steps after pages without any", () => {
  const search: readonly Control[] = [{ label: "Search", tag: "input", type: "text" }, { label: "Search", consequence: "commit", submits: true }];
  const home = read("https://www.youtube.com/", search);
  expect(home.lines.at(-1)).toContain("choose a video. (on this page: [e-0], the person does this)");
  const unknown = [{ label: "Search", consequence: "commit", submits: true }];
  const first = read("https://www.youtube.com/", unknown);
  const results = read("https://www.youtube.com/results", unknown, false, first.visit);
  expect(results.lines).toHaveLength(1);
  const video = read("https://www.youtube.com/watch", [...unknown, { label: "Pause (k)" }], false, results.visit);
  expect(video.lines.at(-1)).toContain("Pause the video. (on this page: [e-1], the person does this)");
});

it("only speaks and points where the website’s terms bar automation", () => {
  const shown = text("https://open.spotify.com/search", [{ label: "What do you want to play?", tag: "input", type: "search" }]);
  expect(shown).toContain("Use walkthroughStep here only to scroll");
  expect(shown).toContain("on this page: [e-0], the person does this");
  expect(text("https://www.facebook.com/", [])).toContain("Use walkthroughStep here only to scroll");
  expect(text("https://m.uber.com/go/login", [], true)).not.toContain("Guide for");
  expect(termsBarAutomation("https://m.youtube.com/watch")).toBe(true);
  expect(termsBarAutomation("https://youtube.example/")).toBe(false);
  expect(termsBarAutomation(wiki)).toBe(false);
  for (const { title, barsAutomation } of reviewedSites) {
    if (barsAutomation !== undefined) expect(new URL(barsAutomation.terms).protocol, title).toBe("https:");
  }
});

it("keeps one dated guide a website, only for reviewed websites, with no step for paying or ordering, inside the length limit", () => {
  const listed = new Set(reviewedSites.map(({ address }) => domainOf(address)));
  expect(new Set(reviewedGuides.map(({ domain }) => domain)).size).toBe(reviewedGuides.length);
  for (const { domain, checked, source, tasks } of reviewedGuides) {
    expect(listed.has(domain), domain).toBe(true);
    expect(domainOf(source), domain).toBe(domain);
    expect(new Date(checked).toISOString().slice(0, 10), domain).toBe(checked);
    expect(new Set(tasks.map(({ name }) => name)).size, domain).toBe(tasks.length);
    const labels = tasks.flatMap(({ steps }) => steps.map((step) => step.labels[0] ?? ""));
    const [own = ""] = read(`https://${domain}/`, tasks.flatMap(({ steps }) => steps.map((step) => ({ label: step.labels[0] ?? "", ...(step.typed ? { tag: "input", type: "text" } : {}) })))).lines.slice(-1);
    expect(own.length, domain).toBeLessThanOrEqual(guideTextLimit);
    for (const { name } of tasks) expect(own, domain).toContain(`${name}: `);
    expect(own, domain).not.toContain("not on this page");
    expect(labels.filter((label) => /pay|order|book|post|request/iu.test(label)), domain).toEqual([]);
  }
});
