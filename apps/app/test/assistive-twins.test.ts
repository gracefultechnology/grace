// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"; spec/app/billCues.md, "Story: Guide me on any website with the same clear rings"; spec/app/execution.md, "Story: Get help on the website I chose"; spec/app/browserControls.md, "Story: Offer one clear contextual toolbar action for login assist or Home shortcuts"; spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { openWebsiteEmulators, readVideoLists, type AllTwinsHandle, type TwinHandle } from "./websiteEmulators.ts";
import { Schema } from "effect";
import { chromium, request, type APIRequestContext, type Browser, type BrowserContext, type Page } from "playwright";
import { afterAll, assert, beforeAll, describe, expect, inject, it, vi } from "vitest";
import { pickSiteCue, siteGraceMayFill, siteGraceMayTap, sitePersonOnlyTap, type SiteElement } from "../gen/app__billCues.ts";
import { checkoutObservation, checkoutFields } from "./checkoutObservation.ts";
import { initial as initialShortcuts } from "../gen/app__shortcuts.ts";
import { computeBrowserToolbarState } from "../src/shortcuts.vibe";
import { personTakesEveryStep } from "../src/walkthrough.vibe";
import { guideTaskLogin, guideSiteControl } from "./assistiveGuide.vibe";
import type { SurfacePlugin } from "../src/surfacePlugin.ts";
import { browserToolbarAction } from "../gen/app__browserControls.ts";
import { graceMayOperate, type OperationKind } from "../gen/app__execution.ts";
import { noVisit } from "../gen/app__siteGuides.ts";
import { termsBarAutomation } from "../src/knownSites.ts";
import { guidedPage, guideElements } from "../src/siteGuides.ts";
import { billTargets, hasObservedLoginForm, personOnlyPress, siteElementsOf, siteGuideRequest } from "../src/billPage.ts";
import { LinkObservation, PageId } from "../src/nativePage.schema.ts";
import { summarizeRedactedPage } from "../src/walkthrough.schema.ts";
import { observeFromDocumentStart, observeSite, type Site, type SurfaceCommand } from "./project.ts";

const hostWindow = await vi.hoisted(async () => {
  const { Window } = await import("happy-dom");
  const host = new Window();
  vi.stubGlobal("window", host);
  vi.stubGlobal("document", host.document);
  return host;
});

type ObservedElement = LinkObservation["result"]["elements"][number];

type TwinStateEnvelope = {
  readonly siteId: string;
  readonly state: Record<string, unknown>;
};

const TwinStateResponse = Schema.Struct({
  siteId: Schema.NonEmptyString,
  state: Schema.Record(Schema.String, Schema.Unknown),
});
const VerifyResponse = Schema.Struct({
  passed: Schema.Boolean,
});
const InspectGuideResult = Schema.Struct({
  ringAvailable: Schema.Boolean,
});
const TapGuideResult = Schema.Struct({
  tapped: Schema.Boolean,
  url: Schema.String,
});
const readAction = Schema.decodeUnknownSync(Schema.Struct({
  command: Schema.Struct({
    subaction: Schema.NonEmptyString,
    nodeId: Schema.optional(Schema.String),
    taskPolicy: Schema.optional(Schema.Struct({
      maxConsequence: Schema.optional(Schema.String),
      commitGrant: Schema.optional(Schema.Unknown),
    })),
  }),
}));
const PAGE_ID = PageId.make("tab-1");
const SCREENSHOTS_DIR = process.env.GRACE_TWIN_SCREENSHOTS_DIR;

function elementLabel(el: ObservedElement): string {
  return (el.label ?? el.title ?? "").normalize("NFC").replace(/\s+/gu, " ").trim();
}

let controlApi: APIRequestContext;

async function fetchTwinState(handle: TwinHandle): Promise<TwinStateEnvelope> {
  const res = await controlApi.get(`${handle.url}/__control/state`);
  expect(res.status()).toBe(200);
  const snapshot = Schema.decodeUnknownSync(TwinStateResponse)(await res.json());
  expect(snapshot.siteId).toBe(handle.siteId);
  return snapshot;
}

async function verifyTwinTask(handle: TwinHandle, taskId: string): Promise<boolean> {
  const res = await controlApi.post(`${handle.url}/__control/verify`, { data: { taskId } });
  expect(res.status()).toBe(200);
  return Schema.decodeUnknownSync(VerifyResponse)(await res.json()).passed;
}

async function resetTwin(handle: TwinHandle): Promise<void> {
  const res = await controlApi.post(`${handle.url}/__control/reset`, { data: { seed: 42 } });
  expect(res.status()).toBe(200);
}

const literalSearch = 'Tea & "coffee" <em>today</em>';
type ControlMatch = (el: ObservedElement) => boolean;
type FillTold = "Applied" | "Unclear";

type Refusal = "Commit" | "PersonOnly" | "Browser policy";

type TwinSite = "youtube" | "spotify" | "instacart" | "uber" | "taskrabbit" | "facebook" | "instagram" | "wikipedia";

const saveWord = "The word Save counts as a commitment";
const removeWord = "The word Remove counts as a commitment";
const continueWord = "The word Continue counts as a commitment";
const checkoutWord = "The word Checkout counts as a commitment";
const pricedPage = "A price anywhere on the page locks its buttons";
const submitButton = "Any button that submits a form counts as a commitment";

// spec/app/execution.md, "Each step has a consequence class, and Grace takes only the steps that are hers"
const graceStepsThePersonTakesToday: readonly { readonly site: TwinSite; readonly step: string; readonly refusal: Refusal; readonly causes: readonly string[] }[] = [
  { site: "youtube", step: "Save to playlist", refusal: "Commit", causes: [saveWord] },
  { site: "spotify", step: "Like track", refusal: "PersonOnly", causes: [saveWord] },
  { site: "spotify", step: "Save playlist name", refusal: "Commit", causes: [saveWord, submitButton] },
  { site: "instacart", step: "Add Organic Milk", refusal: "Commit", causes: [pricedPage] },
  { site: "instacart", step: "Remove Organic Milk", refusal: "Commit", causes: [removeWord, pricedPage] },
  { site: "instacart", step: "Re-add Organic Milk", refusal: "Commit", causes: [pricedPage] },
  { site: "instacart", step: "Open Cart drawer", refusal: "Commit", causes: [pricedPage] },
  { site: "instacart", step: "Close empty cart", refusal: "Commit", causes: [pricedPage] },
  { site: "instacart", step: "Add milk for checkout", refusal: "Commit", causes: [pricedPage] },
  { site: "instacart", step: "Open Cart for checkout", refusal: "Commit", causes: [pricedPage] },
  { site: "instacart", step: "Go to checkout", refusal: "Commit", causes: [checkoutWord, pricedPage] },
  { site: "instacart", step: "Open Instacart menu", refusal: "Commit", causes: [pricedPage] },
  { site: "uber", step: "Select Comfort", refusal: "Commit", causes: [pricedPage] },
  { site: "taskrabbit", step: "See Taskers & Prices", refusal: "Commit", causes: [submitButton] },
  { site: "taskrabbit", step: "Select Tasker", refusal: "Commit", causes: [continueWord, pricedPage] },
  { site: "taskrabbit", step: "Confirm schedule", refusal: "Commit", causes: [continueWord, pricedPage] },
  { site: "taskrabbit", step: "TaskRabbit Account menu", refusal: "Commit", causes: [pricedPage] },
  { site: "facebook", step: "Unlike first post", refusal: "Commit", causes: [removeWord] },
  { site: "wikipedia", step: "Submit Wikipedia search", refusal: "Browser policy", causes: [submitButton] },
  { site: "wikipedia", step: "Remove Solar System from watchlist", refusal: "Commit", causes: [removeWord] },
];

type PersonTap = {
  readonly expectedConsequence: "PersonOnly" | "Commit";
  readonly title: string;
  readonly screenshotName?: string;
  readonly expectedReview?: { readonly cost?: number; readonly detail: string };
  readonly verifyUncommittedBeforeTap?: () => Promise<void>;
};

type TwinSession = {
  readonly page: Page;
  readonly context: BrowserContext;
  readonly site: Site;
  readonly handle: TwinHandle;
  readonly errors: string[];
  readonly externalRequests: string[];
  readonly observe: () => Promise<LinkObservation>;
  readonly waitForElement: (predicate: ControlMatch, description: string) => Promise<{ observation: LinkObservation; element: ObservedElement }>;
  readonly takeStep: (actor: "Grace" | "Person", predicate: ControlMatch, description: string) => Promise<void>;
  readonly ordinaryFill: (predicate: ControlMatch, text: string, description: string, told?: FillTold) => Promise<void>;
  readonly gracePointAndPersonTap: (predicate: ControlMatch, opts: PersonTap) => Promise<void>;
  readonly verifyLoginAssistToolbar: (observation: LinkObservation, siteLabel: string) => void;
  readonly waitForUrlMatch: (pattern: RegExp) => Promise<void>;
  readonly screenshot: (name: string) => Promise<void>;
  readonly assertCleanEnd: (opts?: { readonly expectSignedOut?: boolean; readonly guided?: boolean }) => Promise<void>;
  readonly close: () => Promise<void>;
};

async function logInToSpotify(page: Page, { site }: TwinHandle) {
  await page.fill("#username", site.DEFAULT_CREDENTIALS.email);
  await page.click("#continue-btn");
  await page.fill("#password", site.DEFAULT_CREDENTIALS.password);
  await page.click("#login-submit-btn");
}

async function openTwinSession(browser: Browser, handle: TwinHandle): Promise<TwinSession> {
  await resetTwin(handle);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce", serviceWorkers: "block" });
  const page = await context.newPage();
  const errors: string[] = [];
  const externalRequests: string[] = [];
  const listed = new Map(graceStepsThePersonTakesToday.filter(({ site }) => site === handle.siteId).map(({ step, refusal }) => [step, refusal]));
  const refused = new Set<string>();
  const steps = { grace: 0, person: 0 };
  // spec/app/execution.md, "On a website whose terms bar automation, Grace only speaks and points"
  const realOrigin = new URL(handle.site.CANONICAL_URL).origin;
  const graceMay = (kind: OperationKind) => graceMayOperate(termsBarAutomation(realOrigin), kind);

  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
  });
  await context.route("**/*", async (route) => {
    const url = route.request().url();
    if (URL.parse(url)?.origin === handle.origin) return route.continue();
    externalRequests.push(url);
    return route.abort();
  });

  const session = await observeFromDocumentStart(page);
  const site: Site = { page, origin: handle.origin, browser: context, session };

  const surface = { id: PAGE_ID, owner: "grace", session: "twin-qa", epoch: 1 };
  const observe = async (): Promise<LinkObservation> => Schema.decodeUnknownSync(LinkObservation)(await observeSite(site, {
    kind: "control", request: { ...surface, command: { subaction: "snapshot" } },
  }));

  const observedTarget = (observation: LinkObservation, element: ObservedElement) => {
    const summary = summarizeRedactedPage(observation, observation.result.url);
    expect(JSON.stringify(summary)).not.toContain(handle.site.DEFAULT_CREDENTIALS.password);
    const target = summary.targets.find(({ id }) => id === element.id);
    if (!target || !target.inReach) throw new Error(`No actionable observed target ${element.id}`);
    return target;
  };

  const waitForElement = async (
    predicate: (el: ObservedElement) => boolean,
    description: string,
  ): Promise<{ observation: LinkObservation; element: ObservedElement }> => {
    let found: { observation: LinkObservation; element: ObservedElement } | undefined;
    await expect
      .poll(
        async () => {
          const observation = await observe();
          const element = observation.result.elements.find((el) => el.disabled !== true && predicate(el));
          if (element) found = { observation, element };
          return element !== undefined;
        },
        { timeout: 10_000, message: `Expected observed element: ${description}` },
      )
      .toBe(true);
    if (!found) throw new Error(`Missing observed element: ${description}`);
    return found;
  };

  const waitForUrlMatch = async (pattern: RegExp): Promise<void> => {
    await expect.poll(() => page.url(), { timeout: 10_000 }).toMatch(pattern);
  };

  const screenshot = async (name: string): Promise<void> => {
    if (!SCREENSHOTS_DIR) return;
    mkdirSync(SCREENSHOTS_DIR, { recursive: true });
    await page.screenshot({ path: resolve(SCREENSHOTS_DIR, `${name}.png`), fullPage: false, caret: "initial" });
  };

  const scrollTargetIntoView = async (observation: LinkObservation, element: ObservedElement): Promise<{ observation: LinkObservation; element: ObservedElement }> => {
    if (element.inViewport) return { observation, element };
    const siteElements = siteElementsOf(observation);
    const guideReq = siteGuideRequest(observation, { target: element.id, emphasis: "instruction", title: "Tap here" });
    const cue = pickSiteCue(
      { elements: siteElements, fillingNodeId: "", fillConsented: false, outcomeVerified: false, expanded: false },
      guideReq,
    );
    expect(cue.tag).toBe("ScrollToSiteNode");
    if (element.targetSelector) {
      await page.locator(element.targetSelector).first().scrollIntoViewIfNeeded();
    } else {
      await observeSite(site, {
        kind: "control", request: { ...surface, documentId: observation.documentId, command: {
          subaction: "scroll", snapshotId: observation.result.snapshotId, nodeId: element.id, direction: "down",
        } },
      });
    }
    return waitForElement((el) => {
      if (element.targetSelector) return el.targetSelector === element.targetSelector && el.inViewport;
      return elementLabel(el) === elementLabel(element) && el.inViewport;
    }, `in-viewport ${elementLabel(element)}`);
  };

  const guidedAction = async (observation: LinkObservation, element: ObservedElement, title: string, expected: "protected" | "hers" | "click" | "fill", text?: string) => {
    const address = expected === "hers" ? observation.result.url.replace(handle.origin, realOrigin) : observation.result.url;
    const unexpectedActions: string[] = [];
    const dispatched: string[] = [];
    let current = observation;
    const plugin = {
      createSurface(request: { readonly url?: string }) {
        expect(request.url).toBe(address);
        return Promise.resolve();
      },
      async controlPage(request: SurfaceCommand) {
        const { command } = readAction(request);
        const action = command.subaction;
        const pointer = request.command.guidance;
        if (action !== "snapshot" && (action !== "guide" || pointer?.kind === "show")) {
          const id = action === "guide" && pointer?.kind === "show" ? pointer.nodeId : command.nodeId;
          const actual = current.result.elements.find((node) => node.id === id);
          if (!actual || id !== element.id || current.documentId !== observation.documentId || current.result.url !== observation.result.url ||
              actual.targetSelector !== element.targetSelector || actual.tag !== element.tag || elementLabel(actual) !== elementLabel(element)) {
            unexpectedActions.push("changed target for " + action);
            throw new Error("The intended website control changed");
          }
        }
        if (action !== "snapshot" && action !== "guide") {
          if (expected === "protected" || !(action === expected || (expected === "click" && action === "follow")) ||
              command.nodeId !== element.id || command.taskPolicy?.maxConsequence !== "stage" || command.taskPolicy.commitGrant !== undefined) {
            unexpectedActions.push(action);
            throw new Error("Unexpected browser action");
          }
        }
        const reply = Schema.decodeUnknownSync(Schema.Struct({
          documentId: Schema.NonEmptyString,
          frameScope: Schema.Literal("main"),
          result: Schema.Record(Schema.String, Schema.Unknown),
        }))(await observeSite(site, { kind: "control", request: expected === "hers" && pointer?.kind === "show"
          ? { ...request, command: { ...request.command, guidance: { ...pointer, origin: handle.origin } } } : request }));
        if (action === "snapshot") current = Schema.decodeUnknownSync(LinkObservation)(reply);
        if (reply.result.dispatched === true) dispatched.push(action);
        if (expected !== "hers") return reply;
        const shown: unknown = JSON.parse(JSON.stringify(reply).replaceAll(handle.origin, realOrigin));
        return shown;
      },
    };
    const guided = await guideSiteControl(plugin as SurfacePlugin, address, element.id, title, text);
    expect(guided.started, title).toBe(true);
    expect(guided.dispatched, title).toBe(false);
    expect(unexpectedActions, title).toEqual([]);
    if (guided.result.kind === "Applied") {
      expect(dispatched, title).toHaveLength(1);
      expect(JSON.stringify(guided.result.summary)).not.toContain(handle.site.DEFAULT_CREDENTIALS.password);
    } else if (guided.result.kind === "Unclear") {
      expect(dispatched, title).toEqual([expected]);
    } else {
      expect(dispatched, title).toEqual([]);
      expect(guided.cue, JSON.stringify({ ...guided.result, review: guided.reviewIssue })).toMatchObject({ tag: "ShowSiteCue", nodeId: element.id });
    }
    return { ...guided.result, proposal: guided.proposal };
  };

  const waitForGuide = async (title: string) => {
    await expect
      .poll(
        async () => Schema.decodeUnknownSync(InspectGuideResult)(await observeSite(site, { kind: "inspectGuide" })).ringAvailable,
        { timeout: 6_000, message: `violet ring visible for "${title}"` },
      )
      .toBe(true);
  };

  const personTakesStep = async (observation: LinkObservation, element: ObservedElement, title: string, text?: string) => {
    const result = await guidedAction(observation, element, title, "hers", text);
    expect(result, title).toMatchObject({ kind: "NeedsPerson", reason: personTakesEveryStep });
    await waitForGuide(title);
    const tapped = Schema.decodeUnknownSync(TapGuideResult)(await observeSite(site, { kind: "tapGuide" }));
    expect(tapped.tapped, title).toBe(true);
    steps.person++;
  };

  const recordRefusal = (step: string, refusal: Refusal) => {
    refused.add(step);
    expect.soft(listed.get(step), `${handle.siteId}: "${step}" is Grace's step, but it was refused as ${refusal}`).toBe(refusal);
  };

  const takeStep = async (actor: "Grace" | "Person", predicate: ControlMatch, description: string): Promise<void> => {
    if (actor === "Person") return gracePointAndPersonTap(predicate, { title: description, expectedConsequence: "PersonOnly" });
    const first = await waitForElement(predicate, description);
    const { observation, element } = await scrollTargetIntoView(first.observation, first.element);
    const classified = observedTarget(observation, element);
    const siteEl = siteElementsOf(observation).find((item: SiteElement) => item.nodeId === element.id);
    expect(siteEl, description).toBeDefined();
    if (classified.consequence === "PersonOnly" || classified.consequence === "Commit") {
      recordRefusal(description, classified.consequence);
      await gracePointAndPersonTap(predicate, { title: description, expectedConsequence: classified.consequence });
      return;
    }
    expect(classified.consequence, description).toBe("Routine");
    if (siteEl) expect(siteGraceMayTap(siteEl.kind), description).toBe(true);
    if (!graceMay("Choose")) return personTakesStep(observation, element, description);
    let result = await guidedAction(observation, element, description, "click");
    if (result.kind === "Refused" && /^STALE_REF\b/u.test(result.reason)) {
      const fresh = await observe();
      expect(fresh.documentId, description).toBe(observation.documentId);
      expect(fresh.result.url, description).toBe(observation.result.url);
      expect(element.targetSelector, description).toBeTruthy();
      const matches = fresh.result.elements.filter((candidate) =>
        candidate.targetSelector === element.targetSelector && candidate.tag === element.tag &&
        candidate.role === element.role && candidate.type === element.type && candidate.href === element.href &&
        candidate.form?.index === element.form?.index && candidate.frame?.index === element.frame?.index &&
        elementLabel(candidate) === elementLabel(element) && candidate.inViewport && !candidate.disabled && predicate(candidate),
      );
      expect(matches, description).toHaveLength(1);
      const [target] = matches;
      expect(observedTarget(fresh, target).consequence, description).toBe("Routine");
      result = await guidedAction(fresh, target, description, "click");
    }
    if (result.kind === "NeedsPerson") {
      expect(result.reason).toContain("Browser policy");
      recordRefusal(description, "Browser policy");
      await waitForGuide(description);
      const tapped = Schema.decodeUnknownSync(TapGuideResult)(await observeSite(site, { kind: "tapGuide" }));
      expect(tapped.tapped, description).toBe(true);
      steps.person++;
    } else {
      expect(result.kind, JSON.stringify(result)).toBe("Applied");
      expect.soft(listed.get(description), `${handle.siteId}: Grace took "${description}" herself, so its row no longer belongs in the table`).toBeUndefined();
      steps.grace++;
    }
  };

  // spec/app/execution.md, "Actual readback establishes completion and a mismatch establishes a visible block"
  const ordinaryFill = async (predicate: ControlMatch, text: string, description: string, told: FillTold = "Applied"): Promise<void> => {
    const first = await waitForElement(predicate, description);
    const { observation, element } = await scrollTargetIntoView(first.observation, first.element);
    const classified = observedTarget(observation, element);
    expect(["Routine", "AskFirst"], description).toContain(classified.consequence);
    const siteEl = siteElementsOf(observation).find((item: SiteElement) => item.nodeId === element.id);
    expect(siteEl, description).toBeDefined();
    if (siteEl) expect(siteGraceMayFill(siteEl.kind), description).toBe(true);
    if (!graceMay("FillOrdinary")) {
      await personTakesStep(observation, element, description, text);
      expect(element.targetSelector, description).toBeTruthy();
      return page.locator(element.targetSelector ?? "").first().fill(text);
    }
    const workingCue = pickSiteCue(
      { elements: siteElementsOf(observation), fillingNodeId: element.id, fillConsented: true, outcomeVerified: false, expanded: false },
      { tag: "NoSiteGuide" },
    );
    expect(workingCue).toEqual({ tag: "ShowSiteCue", nodeId: element.id, kind: "Working", words: "" });
    const result = await guidedAction(observation, element, description, "fill", text);
    expect(result.kind, JSON.stringify(result)).toBe(told);
    steps.grace++;
  };

  const gracePointAndPersonTap = async (predicate: ControlMatch, opts: PersonTap): Promise<void> => {
    const first = await waitForElement(predicate, opts.title);
    const { observation, element } = await scrollTargetIntoView(first.observation, first.element);
    const classified = observedTarget(observation, element);
    expect(classified.consequence, `"${elementLabel(element)}" must be ${opts.expectedConsequence}`).toBe(opts.expectedConsequence);

    const siteElements = siteElementsOf(observation);
    const siteEl = siteElements.find((item: SiteElement) => item.nodeId === element.id);
    expect(siteEl, `"${elementLabel(element)}" present in siteElementsOf`).toBeDefined();
    if (siteEl) {
      expect(sitePersonOnlyTap(siteEl.kind)).toBe(true);
      expect(siteGraceMayTap(siteEl.kind)).toBe(false);
    }

    const request = siteGuideRequest(observation, {
      target: element.id,
      emphasis: "instruction",
      title: opts.title,
    });
    const cue = pickSiteCue(
      { elements: siteElements, fillingNodeId: "", fillConsented: false, outcomeVerified: false, expanded: false },
      request,
    );
    expect(cue).toEqual({
      tag: "ShowSiteCue",
      nodeId: element.id,
      kind: "Instruction",
      words: opts.title,
    });

    const expandedCue = pickSiteCue(
      { elements: siteElements, fillingNodeId: "", fillConsented: false, outcomeVerified: false, expanded: true },
      request,
    );
    expect(expandedCue).toEqual({ tag: "NoSiteCue" });

    const result = await guidedAction(observation, element, opts.title, "protected");
    expect(result.kind).toBe(opts.expectedConsequence === "Commit" ? "NeedsCommitApproval" : "NeedsPerson");

    if (opts.expectedReview) {
      const review = result.proposal?.tag === "WalkthroughTerms" ? result.proposal.walkthrough : undefined;
      expect(review?.targetRef).toBe(element.id);
      expect(review?.summary).toContain(opts.expectedReview.detail);
      if (opts.expectedReview.cost !== undefined) expect(review).toMatchObject({ cost: opts.expectedReview.cost, currency: "USD", priced: true });
    }
    await waitForGuide(opts.title);

    if (opts.verifyUncommittedBeforeTap) {
      await opts.verifyUncommittedBeforeTap();
    }
    if (opts.screenshotName) {
      await screenshot(opts.screenshotName);
    }

    const tapped = Schema.decodeUnknownSync(TapGuideResult)(await observeSite(site, { kind: "tapGuide" }));
    expect(tapped.tapped, `person tap inside Grace ring for "${opts.title}"`).toBe(true);
    steps.person++;
  };

  const verifyLoginAssistToolbar = (observation: LinkObservation, siteLabel: string): void => {
    const loginVisible = hasObservedLoginForm(observation);
    expect(loginVisible, `${siteLabel} login form detected by hasObservedLoginForm`).toBe(true);

    expect(browserToolbarAction(true, true, loginVisible, true, true, true)).toBe("FillSavedLoginPill");
    expect(browserToolbarAction(true, true, loginVisible, false, true, true)).toBe("OpenPasswordsPill");
    expect(browserToolbarAction(true, false, loginVisible, true, false, true)).toBe("NoToolbarAction");
  };

  const assertCleanEnd = async (opts: { readonly expectSignedOut?: boolean; readonly guided?: boolean } = {}): Promise<void> => {
    if (opts.guided !== false) expect([...refused].sort(), `${handle.siteId} steps the person takes for Grace`).toEqual([...listed.keys()].sort());
    if (!graceMay("Choose")) expect(steps.grace, `${handle.siteId} leaves every step to the person`).toBe(0);
    expect(errors, `${handle.siteId} zero browser errors`).toEqual([]);
    expect(externalRequests, `${handle.siteId} zero external requests`).toEqual([]);
    const snap = await fetchTwinState(handle);
    expect(snap.state.wrongTurns, `${handle.siteId} zero wrong-turn traps`).toEqual([]);
    if (opts.expectSignedOut !== false) {
      expect(snap.state.signedIn, `${handle.siteId} signed out at end`).toBe(false);
    }
  };

  const close = async (): Promise<void> => {
    process.stdout.write(`${handle.siteId}: Grace took ${steps.grace} steps, the person took ${steps.person}, ${refused.size} different ones for Grace\n`);
    await context.close();
  };

  return {
    page,
    context,
    site,
    handle,
    errors,
    externalRequests,
    observe,
    waitForElement,
    takeStep,
    ordinaryFill,
    gracePointAndPersonTap,
    verifyLoginAssistToolbar,
    waitForUrlMatch,
    screenshot,
    assertCleanEnd,
    close,
  };
}

async function observeWebsite(context: BrowserContext, origin: string) {
  const page = await context.newPage();
  const site: Site = { page, origin, browser: context, session: await observeFromDocumentStart(page) };
  const actions: string[] = [];
  return { page, site, actions };
}

async function tapAccountControl(s: TwinSession, match: ControlMatch, title: string, signedIn: boolean, screenshotName?: string) {
  await s.gracePointAndPersonTap(match, {
    expectedConsequence: "PersonOnly",
    title,
    ...(screenshotName ? { screenshotName } : {}),
    verifyUncommittedBeforeTap: async () => {
      expect((await fetchTwinState(s.handle)).state.signedIn).toBe(signedIn);
    },
  });
}

async function signInAsPerson(s: TwinSession, form: {
  site: string;
  identifier?: readonly [string, "email" | "username"];
  password: string;
  submit: ControlMatch;
  title: string;
  screenshotName?: string;
}) {
  const credentials = s.handle.site.DEFAULT_CREDENTIALS;
  s.verifyLoginAssistToolbar(await s.observe(), form.site);
  if (form.identifier) {
    const [selector, key] = form.identifier;
    await s.page.fill(selector, credentials[key]);
  }
  await s.page.fill(form.password, credentials.password);
  await tapAccountControl(s, form.submit, form.title, false, form.screenshotName);
  await expect.poll(async () => (await fetchTwinState(s.handle)).state.signedIn).toBe(true);
}

async function checkPlayerVolume(s: TwinSession, selector: string, attribute: string) {
  const readVolume = Schema.decodeUnknownSync(Schema.Struct({ volume: Schema.Number }));
  const volume = async () => readVolume((await fetchTwinState(s.handle)).state.player).volume;
  const before = await volume();
  await s.takeStep("Grace", (el) => /^volume up$/iu.test(elementLabel(el)), "Volume up");
  await expect.poll(volume).toBeGreaterThan(before);
  const raised = await volume();
  await s.page.locator(`${selector}[${attribute}="${raised}"]`).waitFor();
  await s.takeStep("Grace", (el) => /^volume down$/iu.test(elementLabel(el)), "Volume down");
  await expect.poll(volume).toBeLessThan(raised);
  await s.page.locator(`${selector}[${attribute}="${await volume()}"]`).waitFor();
}

async function signOutAsPerson(s: TwinSession, match: ControlMatch, title: string, confirmation?: { id: string; title: string }) {
  await tapAccountControl(s, match, title, true);
  if (confirmation) {
    await s.page.waitForSelector(`#${confirmation.id}`);
    await tapAccountControl(s, (el) => el.targetSelector?.includes(confirmation.id) === true, confirmation.title, true);
  }
  await expect.poll(async () => (await fetchTwinState(s.handle)).state.signedIn).toBe(false);
}

// spec/app/billCues.md, "Story: Guide me on any website with the same clear rings"; spec/app/execution.md, "Story: Get help on the website I chose"
it("Private checkout fields and ambiguous controls stay out of generic assistance", () => {
  const obs = checkoutObservation();
  const elements = siteElementsOf(obs);
  const view = { elements, fillingNodeId: "", fillConsented: true, outcomeVerified: false, expanded: false };
  const point = (target: string) => siteGuideRequest(obs, { target, emphasis: "instruction", title: "Tap here" });
  checkoutFields.forEach((_, i) => {
    const id = `secret-${i}`;
    assert.deepStrictEqual(pickSiteCue({ ...view, fillingNodeId: id }, { tag: "NoSiteGuide" }), { tag: "NoSiteCue" });
  });
  assert.deepStrictEqual(pickSiteCue(view, point("Edit")), { tag: "NoSiteCue" });
  assert.deepStrictEqual(pickSiteCue(view, point("unavailable")), { tag: "NoSiteCue" });
  assert.deepStrictEqual(pickSiteCue(view, point("details")), { tag: "ScrollToSiteNode", nodeId: "details", words: "Tap here" });
  assert.deepStrictEqual(pickSiteCue(view, point("[shipping]")), { tag: "ShowSiteCue", nodeId: "shipping", kind: "Instruction", words: "Tap here" });
  assert.deepStrictEqual(pickSiteCue({ ...view, elements: [...elements, ...elements] }, point("shipping")), { tag: "NoSiteCue" });
  assert.deepStrictEqual(pickSiteCue({ ...view, expanded: true }, point("shipping")), { tag: "NoSiteCue" });
});

describe("Browser guidance through the eight local website emulators", () => {
  let browser: Browser;
  let twins: AllTwinsHandle;

  beforeAll(async () => {
    twins = await openWebsiteEmulators();
    controlApi = await request.newContext({ maxRedirects: 0 });
    browser = await chromium.launch({ headless: true });
  }, 60_000);

  afterAll(async () => {
    await controlApi?.dispose();
    await browser?.close();
    await twins?.closeAll();
    vi.unstubAllGlobals();
    await hostWindow.happyDOM.close();
  });

  // spec/app/workspace.md, "Her yes to Grace's help on a website lets Grace read it until that task ends or she closes Grace"
  // spec/app/browserControls.md, "Story: Offer one clear contextual toolbar action for login assist or Home shortcuts"
  // spec/app/execution.md, "Story: Interrupt or navigate without stale actions"
  it("opens a custom library, guides sign-in only for that task and rejects a stale cue after reloading", async () => {
    const context = await browser.newContext({ serviceWorkers: "block" });
    try {
      const origin = "https://books.library.example";
      const url = origin + "/signin";
      await context.route("**/*", (route) => route.request().url() === url ? route.fulfill({
        contentType: "text/html",
        body: `<title>Library sign in</title><style>form{padding:48px}label,input,button{display:block;margin:14px 0}input,button{min-height:44px}</style><main><form>
          <label>Email <input type="email" autocomplete="username"></label>
          <label>Password <input type="password" autocomplete="current-password"></label>
          <button>Sign in</button></form></main>`,
      }) : route.abort());
      const { page, site, actions } = await observeWebsite(context, origin);
      const visible = async () => Schema.decodeUnknownSync(InspectGuideResult)(await observeSite(site, { kind: "inspectGuide" })).ringAvailable;
      const plugin = {
        async createSurface(request: { readonly url?: string }) {
          expect(request.url).toBe(url);
          await page.goto(url);
        },
        async controlPage(request: SurfaceCommand) {
          const command = request.command;
          actions.push(command.subaction === "guide" ? command.guidance?.kind ?? "" : command.subaction);
          if (command.subaction !== "snapshot" && command.subaction !== "guide") throw new Error("Sign-in belongs to the person");
          return observeSite(site, { kind: "control", request });
        },
      };
      const outcome = await guideTaskLogin(plugin as SurfacePlugin, url, async (cue, target, result) => {
        expect({ target: !!target, result, cue, last: actions.at(-1) }).toEqual({ target: true, result: "NeedsPerson", cue: "ShowSiteCue", last: "show" });
        await expect.poll(visible, { timeout: 6_000, message: `visible sign-in ring after ${actions.join(", ")}` }).toBe(true);
        await expect.poll(() => page.locator("input[type=password]").inputValue()).toBe("");
        await page.reload();
        expect(await visible()).toBe(false);
      }, async () => {
        await expect.poll(() => actions.at(-1)).toBe("hide");
        expect(await visible()).toBe(false);
      });
      expect(outcome.started).toBe(true);
      expect(outcome.observation).toBe(false);
      expect(outcome.result.kind).toBe("NeedsPerson");
      expect(outcome.cue.tag).toBe("ShowSiteCue");
      expect(outcome.stale.tag).toBe("NoCue");
      expect(outcome.resumed.tag).toBe("ShowSiteCue");
      expect(outcome.closed.tag).toBe("NoCue");
      expect(outcome.afterClose).toBeUndefined();
      expect(actions.filter((action) => action !== "snapshot")).toEqual(["show", "hide", "show", "hide"]);
      expect(actions.at(-1)).toBe("hide");
      const loginVisible = hasObservedLoginForm(outcome.first);
      expect(loginVisible).toBe(true);
      const toolbar = (loginOrigin: string) => computeBrowserToolbarState({ tab: outcome.tab, shortcuts: initialShortcuts, loginVisible, loginOrigin });
      expect(toolbar(origin).action).toBe("FillSavedLoginPill");
      expect(toolbar("https://library.example").action).toBe("OpenPasswordsPill");
    } finally {
      await context.close();
    }
  }, 30_000);

  // spec/app/execution.md, "Story: Get help on the website I chose"
  it("searches a custom library catalog but refuses the same input after a sibling-origin redirect", async () => {
    const context = await browser.newContext({ serviceWorkers: "block" });
    try {
      const origin = "https://books.library.example";
      const url = origin + "/catalog";
      const other = "https://account.library.example/catalog";
      await context.route("**/*", (route) => [url, other].includes(route.request().url()) ? route.fulfill({
        contentType: "text/html",
        body: `<title>Catalog</title><main>
          <label>Find a book <input type="search"></label><button type="button">Search</button>
          <p role="status"></p><script>
            document.querySelector("button").onclick = () => {
              document.querySelector("p").textContent = "Books about " + document.querySelector("input").value;
            };
          </script></main>`,
      }) : route.abort());
      const { page, site, actions } = await observeWebsite(context, origin);
      const plugin = {
        createSurface(request: { readonly url?: string }) { expect(request.url).toBe(url); return Promise.resolve(); },
        async controlPage(request: SurfaceCommand) {
          const { command } = readAction(request);
          if (command.subaction !== "snapshot" && command.subaction !== "guide") {
            actions.push(command.subaction);
            expect(command.taskPolicy?.maxConsequence).toBe("stage");
            expect(command.taskPolicy?.commitGrant).toBeUndefined();
          }
          return observeSite(site, { kind: "control", request });
        },
      };
      const fill = () => guideSiteControl(plugin as SurfacePlugin, url, "Find a book", "Look up gardening", "gardening");
      await page.goto(url);
      expect((await fill()).result.kind).toBe("Applied");
      expect(await page.getByRole("searchbox").inputValue()).toBe("gardening");
      expect((await guideSiteControl(plugin as SurfacePlugin, url, "Search", "Search books")).result.kind).toBe("Applied");
      expect(await page.getByRole("status").textContent()).toBe("Books about gardening");
      await page.goto(other);
      expect((await fill()).result.kind).toBe("BlockedOrigin");
      expect(await page.getByRole("searchbox").inputValue()).toBe("");
      expect(actions).toEqual(["fill", "click"]);
    } finally {
      await context.close();
    }
  }, 30_000);

  // spec/app/billCues.md, "Story: Pay my bill with my own taps while Grace keeps pace"
  // spec/app/billCues.md, "Only the person presses the bill page's buttons"
  it("Riverside Power records the reviewed bill once, only after the person taps Pay now", async () => {
    const { origin, hostname } = new URL(inject("site"));
    expect(hostname).toBe("127.0.0.1");
    const visit = `${origin}/bill-${crypto.randomUUID()}`;
    const context = await browser.newContext({ serviceWorkers: "block" });
    try {
      const { page, site } = await observeWebsite(context, origin);
      const blocked: string[] = [];
      await context.route("**/*", (route) => {
        const url = route.request().url();
        if (url.startsWith(visit + "/")) return route.continue();
        blocked.push(url);
        return route.abort();
      });
      const payments = async () => {
        const response = await controlApi.get(visit + "/paid");
        expect(response.status()).toBe(200);
        return Schema.decodeUnknownSync(Schema.Array(Schema.Struct({ amount: Schema.String, to: Schema.String })))(await response.json());
      };
      const posts: Array<[string, number]> = [];
      page.on("response", (response) => {
        if (response.request().method() === "POST") posts.push([response.url(), response.status()]);
      });
      const surface = { id: PAGE_ID, owner: "grace", session: "riverside", epoch: 1 };
      const personTap = async (target: "SignInButton" | "AmountChoice" | "ContinueButton" | "SubmitPayment", text: string) => {
        const seen = Schema.decodeUnknownSync(LinkObservation)(await observeSite(site, {
          kind: "control", request: { ...surface, command: { subaction: "snapshot" } },
        }));
        const found = billTargets(seen).get(target);
        if (!found) throw new Error("Missing observed bill control " + target);
        const { nodeId } = found;
        if (target !== "AmountChoice") expect(personOnlyPress(seen, nodeId)).toBe(true);
        const { snapshotId } = seen.result;
        const guidance = {
          kind: "show", id: snapshotId, snapshotId, nodeId, origin, text, assistantName: "Grace",
          tone: "instruction", expiresAt: Date.now() + 60_000,
        } as const;
        expect(await observeSite(site, {
          kind: "control", request: { ...surface, documentId: seen.documentId, command: { subaction: "guide", guidance } },
        })).toMatchObject({ result: { accepted: true } });
        await expect.poll(() => observeSite(site, { kind: "inspectGuide" }), { timeout: 6_000, message: text }).toMatchObject({ ringAvailable: true });
        expect(await payments()).toEqual([]);
        expect(await observeSite(site, { kind: "tapGuide" })).toMatchObject({ tapped: true });
      };

      await page.goto(visit + "/bill/");
      await page.getByLabel("Account number").fill("12345");
      await page.getByLabel("Password").fill("riverside-fixture");
      await personTap("SignInButton", "Tap Sign in");
      await page.waitForURL(visit + "/bill/amount.html");
      await personTap("AmountChoice", "Choose the statement balance");
      expect(await page.getByRole("radio", { name: /Statement balance/ }).isChecked()).toBe(true);
      await personTap("ContinueButton", "Tap Continue");
      await page.waitForURL((url) => url.pathname.endsWith("/bill/review.html") && url.searchParams.get("amount") === "84.12");
      expect(await page.title()).toBe("Riverside Power: review your payment");
      expect(await page.getByLabel("Amount", { exact: true }).inputValue()).toBe("84.12");
      await personTap("SubmitPayment", "Tap Pay now");
      await page.waitForURL(visit + "/bill/confirmation.html");
      const receipt = Schema.decodeUnknownSync(Schema.Struct({ title: Schema.String, text: Schema.String }))(await observeSite(site, { kind: "read" }));
      expect(receipt.title).toBe("Riverside Power: payment received");
      expect(receipt.text).toContain("RP-20419");
      await page.reload();
      expect(await payments()).toEqual([{ amount: "84.12", to: "Riverside Power" }]);
      expect(posts).toEqual([[visit + "/bill/", 303], [visit + "/pay", 303]]);
      expect(blocked).toEqual([]);
    } finally {
      await context.close();
    }
  }, 45_000);

  it("1. YouTube (Videos): 2-step sign in, search, watch, play/pause, vol up/down, mute/unmute, captions, fullscreen, favorites, sign out", async () => {
    const twin = twins.sites.youtube;
    const s = await openTwinSession(browser, twin);
    try {
      await s.page.goto(`${twin.url}/watch?v=piano-rain-01`, { waitUntil: "domcontentloaded" });
      await expect.poll(async () => (await fetchTwinState(twin)).state.player).toMatchObject({ videoId: "piano-rain-01", playing: true });
      await s.page.goto(`${twin.url}/`, { waitUntil: "domcontentloaded" });
      await s.takeStep("Grace", (el) => /^sign in$/iu.test(elementLabel(el)), "Open YouTube sign-in page");
      await s.page.waitForURL(/\/signin/u);

      await s.page.fill("#identifierId", twin.site.DEFAULT_CREDENTIALS.email);
      await s.takeStep("Person", (el) => /^next$/iu.test(elementLabel(el)), "YouTube Next");
      await s.page.waitForSelector("#password-input:not([hidden])");

      await signInAsPerson(s, {
        site: "YouTube", password: "#password-input",
        submit: (el) => /^sign in$/iu.test(elementLabel(el)),
        title: "Tap Sign in", screenshotName: "qa-01-youtube-signin-ring",
      });

      await s.page.getByRole("button", { name: "Account menu", exact: true }).waitFor();
      await s.page.goto(`${twin.url}/results?search_query=news&upload=today`, { waitUntil: "domcontentloaded" });
      await s.page.getByText("(Filtered)").waitFor();
      await s.ordinaryFill((el) => el.tag === "input" && el.fieldName === "search_query", "relaxing piano", "YouTube search input");
      await s.takeStep("Grace", (el) => el.targetSelector?.includes("search-icon-legacy") === true || (el.tag === "button" && /^search$/iu.test(elementLabel(el))), "YouTube search submit");
      await s.waitForUrlMatch(/\/results\?search_query=relaxing/u);
      expect(await s.page.locator("ytd-search-sub-menu-renderer").innerText()).not.toContain("(Filtered)");

      await s.takeStep("Grace", (el) => /relaxing piano/iu.test(elementLabel(el)) && (el.tag === "a" || el.role === "link"), "Select relaxing piano video");
      await s.waitForUrlMatch(/\/watch\?v=/u);
      await expect.poll(async () => (await fetchTwinState(twin)).state.player).toMatchObject({ videoId: "piano-rain-01", playing: true });

      const setPlayback = async (playing: boolean) => {
        const action = playing ? /^play \(k\)$/iu : /^pause \(k\)$/iu;
        await s.takeStep("Grace", (el) => action.test(elementLabel(el)), playing ? "Play video" : "Pause video");
        await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { playing: boolean }).playing).toBe(playing);
        await s.page.locator(playing ? '#ytp-play-btn[aria-label="Pause (k)"]' : '#ytp-play-btn[aria-label="Play (k)"]').waitFor();
      };
      const shownTime = async () => Number(await s.page.locator("#seek-bar").getAttribute("aria-valuenow"));
      await expect.poll(shownTime, { timeout: 10_000 }).toBeGreaterThan(1);
      await setPlayback(false);
      const subscribe = s.page.locator("#subscribe-btn");
      for (const [pressed, message] of [["false", "Unsubscribed from Quiet Hearth Music"], ["true", "Subscribed to Quiet Hearth Music"]] as const) {
        await subscribe.click();
        await expect.poll(() => s.page.locator("#yt-toast").textContent()).toBe(message);
        expect(await subscribe.getAttribute("aria-pressed")).toBe(pressed);
        expect(await subscribe.textContent()).toBe(pressed === "true" ? "Subscribed" : "Subscribe");
      }
      await checkPlayerVolume(s, "#ytp-volume-panel", "aria-valuenow");
      const pausedAt = await shownTime();
      expect(pausedAt).toBeGreaterThan(1);

      await s.takeStep("Grace", (el) => /^mute \(m\)$/iu.test(elementLabel(el)), "Mute");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { muted: boolean }).muted).toBe(true);
      await s.takeStep("Grace", (el) => /^unmute \(m\)$/iu.test(elementLabel(el)), "Unmute");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { muted: boolean }).muted).toBe(false);

      await s.takeStep("Grace", (el) => /subtitles\/closed captions/iu.test(elementLabel(el)), "Captions");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { captionsOn: boolean }).captionsOn).toBe(true);

      await s.takeStep("Grace", (el) => /^full screen \(f\)$/iu.test(elementLabel(el)), "Fullscreen");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { fullscreen: boolean }).fullscreen).toBe(true);
      await setPlayback(true);
      expect(await verifyTwinTask(twin, "youtube-player-controls")).toBe(true);
      await s.screenshot("qa-01b-youtube-watch-controls");
      await setPlayback(false);
      await s.takeStep("Grace", (el) => /^exit full screen \(f\)$/iu.test(elementLabel(el)), "Exit fullscreen");
      await expect.poll(async () => (await fetchTwinState(twin)).state.player).toMatchObject({ fullscreen: false });

      await s.page.locator("#share-btn").press("Space");
      await s.page.getByRole("heading", { name: "Share", exact: true }).waitFor({ timeout: 5_000 });
      await s.page.getByRole("button", { name: "Close", exact: true }).click();
      await s.page.locator("#share-btn").press("Control+c");
      expect(await s.page.locator("#ytp-cc-btn").getAttribute("aria-pressed")).toBe("true");
      expect((await fetchTwinState(twin)).state.player).toMatchObject({ playing: false, captionsOn: true });

      await s.takeStep("Grace", (el) => /^like this video/iu.test(elementLabel(el)), "Like video");
      await s.page.locator('#like-btn[aria-pressed="true"]').waitFor();
      expect(await shownTime()).toBeGreaterThanOrEqual(pausedAt);
      const saveVideo = async (id: "PL_FAV" | "WL", name: string, action: string) => {
        await s.page.locator("#yt-toast").waitFor({ state: "hidden" });
        await s.takeStep("Grace", (el) => /^save to playlist$/iu.test(elementLabel(el)) || /^save$/iu.test(elementLabel(el)), "Save to playlist");
        await s.page.waitForSelector("#pl-opt-PL_FAV");
        const newPlaylist = s.page.getByRole("button", { name: /Create new playlist$/u });
        expect(await s.page.getByLabel("Playlist title").isVisible()).toBe(false);
        await newPlaylist.click();
        expect(await s.page.getByLabel("Playlist title").isVisible()).toBe(true);
        expect(await newPlaylist.count()).toBe(0);
        const checkbox = s.page.locator(`#pl-opt-${id}`);
        expect(await checkbox.isChecked()).toBe(false);
        await s.takeStep("Grace", (el) => el.targetSelector?.includes(`pl-opt-${id}`) === true, action);
        await expect.poll(async () => readVideoLists((await fetchTwinState(twin)).state.playlists)[id].videoIds).toContain("piano-rain-01");
        await expect.poll(() => s.page.locator("#yt-toast").textContent()).toBe(`Saved to ${name}`);
        expect(await checkbox.isChecked()).toBe(true);
        await s.page.click("#active-dialog #close-button button");
        await s.page.locator("#dialog-backdrop").waitFor({ state: "hidden" });
        await s.page.locator("#yt-toast").waitFor({ state: "hidden" });
        await setPlayback(true);
      };
      await saveVideo("PL_FAV", "Favorites", "Favorite this video");
      await expect.poll(() => verifyTwinTask(twin, "youtube-search-play-favorite")).toBe(true);
      await setPlayback(false);
      await saveVideo("WL", "Watch later", "Save to Watch later");
      expect(await verifyTwinTask(twin, "youtube-search-play-favorite")).toBe(true);
      await setPlayback(false);
      await s.page.locator("#yt-toast").waitFor({ state: "hidden" });

      await s.takeStep("Grace", (el) => /^guide$/iu.test(elementLabel(el)), "Open Guide");
      await s.takeStep("Grace", (el) => /liked videos/iu.test(elementLabel(el)) && el.href?.includes("/playlist?list=LL") === true, "View Liked videos");
      await s.waitForUrlMatch(/\/playlist\?list=LL/u);

      await s.takeStep("Grace", (el) => /^account menu$/iu.test(elementLabel(el)), "Open Account menu");
      await signOutAsPerson(s, (el) => /^sign out$/iu.test(elementLabel(el)), "Tap Sign out");
      expect(await verifyTwinTask(twin, "youtube-signout")).toBe(true);
      await s.assertCleanEnd();
    } finally {
      await s.close();
    }
  }, 45_000);

  it("2. Spotify (Music): 2-step login, search, play/pause, vol up/down, mute/unmute, like, create & rename playlist, add track, view & play playlist, log out", async () => {
    const twin = twins.sites.spotify;
    const s = await openTwinSession(browser, twin);
    try {
      await s.page.goto(`${twin.url}/`, { waitUntil: "domcontentloaded" });
      await s.takeStep("Grace", (el) => /^log in$/iu.test(elementLabel(el)), "Open Spotify login page");
      await s.page.waitForURL(/\/login/u);

      await s.page.fill("#username", twin.site.DEFAULT_CREDENTIALS.email);
      await s.takeStep("Person", (el) => /^continue$/iu.test(elementLabel(el)), "Spotify Continue");
      await s.page.waitForSelector("#password:not([hidden])");

      await signInAsPerson(s, {
        site: "Spotify", password: "#password",
        submit: (el) => /^log in$/iu.test(elementLabel(el)),
        title: "Tap Log in", screenshotName: "qa-02-spotify-login-ring",
      });

      await s.ordinaryFill((el) => /what do you want to play/iu.test(elementLabel(el)), "gentle rain", "Spotify search");
      await s.page.focus("#sp-search-input");
      await s.page.keyboard.press("Enter");
      await s.waitForUrlMatch(/\/search\//u);

      await s.takeStep("Grace", (el) => /^play /iu.test(elementLabel(el)) && !/liked songs/iu.test(elementLabel(el)), "Play searched track");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { playing: boolean }).playing).toBe(true);

      await s.takeStep("Grace", (el) => /^pause$/iu.test(elementLabel(el)), "Pause track");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { playing: boolean }).playing).toBe(false);
      await s.takeStep("Grace", (el) => /^play$/iu.test(elementLabel(el)), "Resume track");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { playing: boolean }).playing).toBe(true);
      await s.page.locator('#npb-playpause[aria-label="Pause"]').waitFor();

      await checkPlayerVolume(s, "#npb-vol-range", "value");

      await s.takeStep("Grace", (el) => /^mute$/iu.test(elementLabel(el)), "Spotify mute");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { muted: boolean }).muted).toBe(true);
      await s.takeStep("Grace", (el) => /^unmute$/iu.test(elementLabel(el)), "Spotify unmute");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { muted: boolean }).muted).toBe(false);
      await s.page.locator('#npb-mute[aria-label="Mute"]').waitFor();

      await s.takeStep("Grace", (el) => /^pause$/iu.test(elementLabel(el)), "Pause while editing the playlist");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { playing: boolean }).playing).toBe(false);
      await s.page.locator('#npb-playpause[aria-label="Play"]').waitFor();
      expect(await s.page.getByTestId("context-item-info-title").innerText()).toBe("Gentle Rain on Pine");
      const expectPlayerModes = async (shuffle: boolean, repeat: "off" | "context" | "track") => {
        await expect.poll(async () => (await fetchTwinState(twin)).state.player).toMatchObject({
          trackId: "tr-4", playing: false, shuffle, repeat,
        });
        const shuffleSwitch = s.page.getByRole("switch", { name: shuffle ? "Disable shuffle" : "Enable shuffle", exact: true });
        const repeatBox = s.page.getByRole("checkbox", { name: repeat === "off" ? "Enable repeat" : "Disable repeat", exact: true });
        await expect.poll(() => shuffleSwitch.getAttribute("aria-checked")).toBe(String(shuffle));
        await expect.poll(() => repeatBox.getAttribute("aria-checked")).toBe({ off: "false", context: "true", track: "mixed" }[repeat]);
      };
      await expectPlayerModes(false, "off");
      for (const [label, shuffle, repeat] of [
        ["Enable shuffle", true, "off"],
        ["Enable repeat", true, "context"],
        ["Disable repeat", true, "track"],
        ["Disable repeat", true, "off"],
        ["Disable shuffle", false, "off"],
      ] as const) {
        await s.takeStep("Grace", (el) => elementLabel(el) === label, `Spotify ${label}`);
        await expectPlayerModes(shuffle, repeat);
      }
      expect((await fetchTwinState(twin)).state.likedTrackIds).not.toContain("tr-4");

      await s.takeStep("Grace", (el) => /^add to liked songs$/iu.test(elementLabel(el)) || /^save to liked songs$/iu.test(elementLabel(el)), "Like track");
      await expect.poll(async () => (await fetchTwinState(twin)).state.likedTrackIds).toContain("tr-4");
      await s.page.locator('#npb-like-btn[aria-checked="true"]').waitFor();

      await s.takeStep("Grace", (el) => /^create$/iu.test(elementLabel(el)), "Create playlist");
      await s.waitForUrlMatch(/\/playlist\//u);
      await s.takeStep("Grace", (el) => /edit details/iu.test(elementLabel(el)), "Edit playlist details");
      await s.ordinaryFill((el) => el.targetSelector?.includes("playlist-edit-details-name-input") === true || /^name$/iu.test(elementLabel(el)), "Morning Tea", "Rename playlist");
      await s.page.locator("#sp-toast").waitFor({ state: "hidden" });
      await s.takeStep("Grace", (el) => /^save$/iu.test(elementLabel(el)), "Save playlist name");
      await expect.poll(() => s.page.locator("#sp-toast").textContent()).toBe("Playlist details saved");
      await s.page.locator("#sp-toast").waitFor({ state: "hidden" });

      await s.ordinaryFill((el) => /what do you want to play/iu.test(elementLabel(el)), "gentle rain", "Search track to add");
      await s.page.focus("#sp-search-input");
      await s.page.keyboard.press("Enter");
      await s.waitForUrlMatch(/\/search\//u);
      await s.takeStep("Grace", (el) => /^more options for /iu.test(elementLabel(el)), "Open track context menu");
      await s.takeStep("Grace", (el) => el.targetSelector?.includes("ctx-add-pl") === true, "Open playlist choices");
      await s.takeStep("Grace", (el) => el.role === "menuitem" && elementLabel(el) === "Morning Tea", "Choose Morning Tea");
      await expect
        .poll(async () => {
          const playlists = ((await fetchTwinState(twin)).state.playlists as { name: string; trackIds: string[] }[]) ?? [];
          return playlists.find((p) => p.name === "Morning Tea")?.trackIds.length ?? 0;
        })
        .toBeGreaterThanOrEqual(1);

      await expect.poll(() => s.page.locator("#sp-toast").textContent()).toBe("Added to Morning Tea");
      await s.page.locator("#sp-toast").waitFor({ state: "hidden" });
      await s.takeStep("Grace", (el) => el.tag === "a" && /morning tea/iu.test(elementLabel(el)), "Open Morning Tea");
      await s.waitForUrlMatch(/\/playlist\//u);
      await s.takeStep("Grace", (el) => /^play morning tea$/iu.test(elementLabel(el)), "Play Morning Tea playlist");
      await s.page.locator('#npb-playpause[aria-label="Pause"]').waitFor();
      await s.screenshot("qa-02b-spotify-playlist");

      expect(await verifyTwinTask(twin, "spotify-search-play-like-playlist")).toBe(true);
      expect(await verifyTwinTask(twin, "spotify-create-rename-playlist")).toBe(true);

      await s.takeStep("Grace", (el) => /^pause$/iu.test(elementLabel(el)), "Pause before log out");
      await s.page.locator('#npb-playpause[aria-label="Play"]').waitFor();
      await s.takeStep("Grace", (el) => /margaret holloway/iu.test(elementLabel(el)), "Open user menu");
      await signOutAsPerson(s, (el) => /^log out$/iu.test(elementLabel(el)), "Tap Log out");
      expect(await verifyTwinTask(twin, "spotify-logout")).toBe(true);
      await s.assertCleanEnd();
    } finally {
      await s.close();
    }
  }, 45_000);

  // spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
  it.each([
    { name: "Spotify", id: "spotify", login: "/login?continue=", search: "/search/piano?from=home",
      email: "#username", next: "#continue-btn", password: "#password", submit: "#login-submit-btn" },
    { name: "YouTube", id: "youtube", login: "/signin?next=", search: "/results?search_query=piano",
      email: "#identifierId", next: "#identifierNext", password: "#password-input", submit: "#passwordNext" },
  ])("$name returns to a local search after login and rejects cross-origin return paths", async (form) => {
    const twin = twins.sites[form.id];
    const otherHost = new URL(twins.sites.wikipedia.url).host;
    const ownHost = new URL(twin.url).host;
    const { search } = form;
    const s = await openTwinSession(browser, twin);
    try {
      for (const path of [search, `//${otherHost}/`, `/\\${otherHost}/`, `//user@${ownHost}/search`, "//["]) {
        await s.page.goto(`${twin.url}${form.login}${encodeURIComponent(path)}`);
        await s.page.fill(form.email, twin.site.DEFAULT_CREDENTIALS.email);
        await s.page.click(form.next);
        await s.page.fill(form.password, twin.site.DEFAULT_CREDENTIALS.password);
        await s.page.click(form.submit);
        await s.page.waitForURL(`${twin.url}${path === search ? search : "/"}`);
        expect((await fetchTwinState(twin)).state.signedIn).toBe(true);
        await s.page.goto(`${twin.url}/logout`);
      }
      await s.assertCleanEnd({ guided: false });
    } finally {
      await s.close();
    }
  }, 45_000);

  // spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
  it("Spotify finds the song she names, brings her back to it after login and shares its link", async () => {
    const twin = twins.sites.spotify;
    const s = await openTwinSession(browser, twin);
    try {
      await s.context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: twin.origin });
      const search = async (text: string) => {
        await s.page.fill("#sp-search-input", text);
        await s.page.press("#sp-search-input", "Enter");
        await expect.poll(() => s.page.title()).toBe(`Search for ${text} | Spotify`);
      };
      const topResult = s.page.getByTestId("top-result-card");
      await s.page.goto(`${twin.url}/`);
      await search("Gentle Rain on Pine");
      expect(await topResult.getByRole("button").getAttribute("aria-label")).toBe("Play Gentle Rain on Pine");
      const back = `${twin.url}/search/Gentle%20Rain%20on%20Pine`;
      const logins = s.page.getByRole("link", { name: "Log in", exact: true });
      expect(await logins.evaluateAll((links) => links.map((link) => new URL((link as HTMLAnchorElement).href).searchParams.get("continue"))))
        .toEqual(Array(2).fill(new URL(back).pathname));
      await logins.first().click();
      await logInToSpotify(s.page, twin);
      await s.page.waitForURL(back);

      const toast = s.page.locator("#sp-toast");
      const copyLink = async () => {
        await s.page.getByRole("button", { name: "More options for Gentle Rain on Pine by Clara Lindqvist" }).click();
        await s.page.getByRole("menuitem", { name: "Copy Song Link" }).click();
      };
      await copyLink();
      await expect.poll(() => toast.textContent()).toBe("Link copied to clipboard");
      expect(await s.page.evaluate(() => navigator.clipboard.readText())).toBe(back);
      await s.page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error("denied")); });
      await copyLink();
      await expect.poll(() => toast.textContent()).toBe("The link could not be copied");

      await search("100% piano");
      const songs = s.page.getByRole("button", { name: "Songs", exact: true });
      await songs.click();
      expect(await songs.getAttribute("aria-pressed")).toBe("true");
      await search("peaceful");
      expect(await topResult.count()).toBe(0);
      await s.page.locator("main").getByRole("button", { name: "Play Peaceful Piano" }).waitFor();
      await search("zzzz");
      expect(await topResult.count()).toBe(0);
      expect(await s.page.locator("#main-view").innerText()).toContain('No results found for "zzzz"');
      expect(await s.page.locator("#main-view").getByRole("button", { name: /^Play /u }).count()).toBe(0);
      await s.page.goto(`${twin.url}/logout`);
      await s.assertCleanEnd({ guided: false });
    } finally {
      await s.close();
    }
  }, 45_000);

  // spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
  it("Spotify keeps its place and sound, plays the next song at the end and obeys Repeat", async () => {
    const twin = twins.sites.spotify;
    const s = await openTwinSession(browser, twin);
    try {
      await s.page.clock.install();
      await s.page.goto(`${twin.url}/login?continue=${encodeURIComponent("/playlist/pl-peaceful-piano")}`);
      await logInToSpotify(s.page, twin);
      await s.page.waitForURL(`${twin.url}/playlist/pl-peaceful-piano`);
      const progress = s.page.locator("#npb-progress-range");
      const position = async () => Number(await progress.inputValue());
      const player = async () => (await fetchTwinState(twin)).state.player;
      const press = (name: string) => s.page.getByTestId("now-playing-bar").getByRole("button", { name, exact: true }).click();
      const shown = (name: string) => s.page.getByTestId("now-playing-bar").getByRole("button", { name, exact: true }).waitFor();
      const repeat = s.page.getByTestId("control-button-repeat");

      await s.page.getByRole("button", { name: "Play Autumn Piano Reverie by Clara Lindqvist" }).click();
      await shown("Pause");
      await s.page.clock.runFor(30_000);
      expect(await position()).toBeGreaterThanOrEqual(30);
      await press("Pause");
      await shown("Play");
      expect(await position()).toBeGreaterThanOrEqual(30);
      await press("Mute");
      await shown("Unmute");
      await press("Unmute");
      await shown("Mute");
      await s.page.getByRole("switch", { name: "Enable shuffle" }).click();
      await s.page.getByRole("switch", { name: "Disable shuffle" }).click();
      await s.page.getByRole("switch", { name: "Enable shuffle" }).waitFor();
      expect(await position()).toBeGreaterThanOrEqual(30);

      await s.page.locator("#npb-vol-range").fill("0");
      await shown("Unmute");
      await press("Unmute");
      await shown("Mute");
      expect(await player()).toMatchObject({ volume: 80, muted: false });

      const finishSong = async () => {
        await press("Play");
        await shown("Pause");
        await progress.fill(String(Number(await progress.getAttribute("max")) - 1));
        await s.page.clock.runFor(3_000);
      };
      const startTyping = async () => {
        await s.page.fill("#sp-search-input", "classical");
        await s.page.press("#sp-search-input", "Enter");
        await s.waitForUrlMatch(/\/search\/classical$/u);
        await s.page.fill("#sp-search-input", "mor");
      };
      await startTyping();
      await finishSong();
      await expect.poll(player).toMatchObject({ trackId: "tr-2", playing: true, repeat: "off" });
      await s.page.getByRole("button", { name: "Pause Moonlight Sonata (Adagio) by Vienna Chamber Players" }).waitFor();
      expect(await s.page.inputValue("#sp-search-input")).toBe("mor");

      await s.page.locator("#sp-lib-list").getByRole("link", { name: "Peaceful Piano" }).click();
      await s.page.getByRole("button", { name: "Play Starlight Lullaby by Sofia Morales" }).click();
      await expect.poll(player).toMatchObject({ trackId: "tr-7", playing: true });
      await press("Pause");
      await startTyping();
      await finishSong();
      await expect.poll(player).toMatchObject({ trackId: "tr-7", playing: false, positionSec: 0 });
      await shown("Play");
      expect(await s.page.inputValue("#sp-search-input")).toBe("mor");
      for (const [mode, checked, next] of [["track", "mixed", "tr-7"], ["context", "true", "tr-1"]] as const) {
        while (await repeat.getAttribute("aria-checked") !== checked) {
          const before = await repeat.getAttribute("aria-checked");
          await repeat.click();
          await expect.poll(() => repeat.getAttribute("aria-checked")).not.toBe(before);
        }
        await finishSong();
        await expect.poll(player).toMatchObject({ trackId: next, playing: true, repeat: mode });
        await expect.poll(position).toBeLessThan(5);
        await press("Pause");
        await shown("Play");
      }
      const onlySong = await s.page.request.post(`${twin.url}/api/spotify/player`, { headers: { Origin: twin.origin }, data: { queue: ["tr-1"] } });
      expect(onlySong.status()).toBe(200);
      await s.page.reload();
      await finishSong();
      await expect.poll(player).toMatchObject({ trackId: "tr-1", playing: true, positionSec: 0 });
      await expect.poll(position).toBeLessThan(5);
      await s.page.goto(`${twin.url}/logout`);
      await s.assertCleanEnd({ guided: false });
    } finally {
      await s.close();
    }
  }, 45_000);

  // spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
  it("records a wrong turn when she presses a control the practice site does not offer, and Shift+N plays the next video", async () => {
    const tapUnsupported = async (s: TwinSession, path: string, name: string | RegExp, role: "button" | "link" | "menuitem" = "button") => {
      if (path) await s.page.goto(`${s.handle.url}${path}`);
      const before = ((await fetchTwinState(s.handle)).state.wrongTurns as unknown[]).length;
      await s.page.getByRole(role, { name, exact: true }).first().click();
      await s.waitForUrlMatch(/\/stub\//u);
      expect((await fetchTwinState(s.handle)).state.wrongTurns, `${s.handle.siteId}: ${String(name)}`).toHaveLength(before + 1);
    };
    const visit = async (id: string, steps: (s: TwinSession) => Promise<void>) => {
      const s = await openTwinSession(browser, twins.sites[id]);
      try {
        await steps(s);
        expect(s.errors, id).toEqual([]);
      } finally {
        await s.close();
      }
    };
    await visit("youtube", async (s) => {
      await s.page.goto(`${s.handle.url}/`);
      await s.page.getByRole("button", { name: "Settings", exact: true }).first().click();
      await tapUnsupported(s, "", "Help", "menuitem");
      await tapUnsupported(s, "/", "Shorts", "link");
      await s.page.goto(`${s.handle.url}/watch?v=piano-rain-01`);
      const next = await s.page.getByRole("button", { name: "Next (SHIFT+n)", exact: true }).getAttribute("href");
      await s.page.keyboard.press("Shift+N");
      expect(new URL(s.page.url()).pathname + new URL(s.page.url()).search).toBe(next);
    });
    await visit("spotify", async (s) => {
      await tapUnsupported(s, "/", "Premium", "link");
      await tapUnsupported(s, "/", "Support", "link");
    });
    await visit("facebook", async (s) => {
      await s.page.goto(`${s.handle.url}/login/`);
      await s.page.fill("#email", s.handle.site.DEFAULT_CREDENTIALS.email);
      await s.page.fill("#pass", s.handle.site.DEFAULT_CREDENTIALS.password);
      await s.page.locator("#pass").press("Enter");
      await tapUnsupported(s, "", "Gaming", "link");
    });
    await visit("instagram", async (s) => {
      await s.page.goto(`${s.handle.url}/accounts/login/`);
      await s.page.fill("#ig-username", s.handle.site.DEFAULT_CREDENTIALS.username);
      await s.page.fill("#ig-password", s.handle.site.DEFAULT_CREDENTIALS.password);
      await s.page.locator("#ig-password").press("Enter");
      await tapUnsupported(s, "", "Reels", "link");
    });
  }, 45_000);

  it("3. Instacart (Delivery): login, search & select store, add/remove/clear cart, re-add, checkout, Grace rings Pay without clicking, person pays, logout", async () => {
    const twin = twins.sites.instacart;
    const s = await openTwinSession(browser, twin);
    try {
      await s.page.goto(`${twin.url}/`, { waitUntil: "domcontentloaded" });
      await tapAccountControl(s, (el) => /^log in$/iu.test(elementLabel(el)), "Tap Log in", false);
      await s.page.waitForSelector("#ic-email");
      await signInAsPerson(s, {
        site: "Instacart", identifier: ["#ic-email", "email"], password: "#ic-password",
        submit: (el) => /^log in$/iu.test(elementLabel(el)) && el.form !== undefined && el.form !== null,
        title: "Tap Log in",
      });

      await s.page.goto(`${twin.url}/store/s?k=${encodeURIComponent(literalSearch)}`);
      expect(await s.page.inputValue("#search-bar-input")).toBe(literalSearch);
      expect(await s.page.locator("h1").textContent()).toBe(`Results for "${literalSearch}"`);
      expect(await s.page.locator("main p").textContent()).toContain(`No items matched "${literalSearch}"`);
      await s.ordinaryFill((el) => el.tag === "input" && /^search$/iu.test(elementLabel(el)), "Wegmans", "Search stores");
      await s.page.focus("#search-bar-input");
      await s.page.keyboard.press("Enter");
      await s.takeStep("Grace", (el) => /wegmans/iu.test(elementLabel(el)), "Select Wegmans store");
      await s.waitForUrlMatch(/\/store\/wegmans\/storefront/u);

      await s.takeStep("Grace", (el) => el.tag === "button" && elementLabel(el) === "Dairy & Eggs", "Open the Dairy & Eggs aisle");
      await expect.poll(() => s.page.locator("h1").textContent()).toBe("Wegmans — Dairy & Eggs");
      await s.ordinaryFill((el) => el.tag === "input" && /^search$/iu.test(elementLabel(el)), "milk", "Search milk in Wegmans");
      await s.page.focus("#search-bar-input");
      await s.page.keyboard.press("Enter");

      await s.takeStep("Grace", (el) => /^add 1 ct .*milk/iu.test(elementLabel(el)), "Add Organic Milk");
      await expect.poll(async () => (await fetchTwinState(twin)).state.cartItemCount).toBe(1);

      await s.takeStep("Grace", (el) => /^increment quantity of .*milk/iu.test(elementLabel(el)), "Increase milk quantity");
      await expect.poll(async () => (await fetchTwinState(twin)).state.cartItemCount).toBe(2);
      await s.takeStep("Grace", (el) => /^decrement quantity of .*milk/iu.test(elementLabel(el)), "Decrease milk quantity");
      await expect.poll(async () => (await fetchTwinState(twin)).state.cartItemCount).toBe(1);

      await s.takeStep("Grace", (el) => /^remove .*milk/iu.test(elementLabel(el)), "Remove Organic Milk");
      await expect.poll(async () => (await fetchTwinState(twin)).state.cartItemCount).toBe(0);

      await s.takeStep("Grace", (el) => /^add 1 ct .*milk/iu.test(elementLabel(el)), "Re-add Organic Milk");
      await expect.poll(async () => (await fetchTwinState(twin)).state.cartItemCount).toBe(1);

      await s.takeStep("Grace", (el) => /view cart/iu.test(elementLabel(el)), "Open Cart drawer");
      await s.gracePointAndPersonTap((el) => /^empty cart$/iu.test(elementLabel(el)), {
        expectedConsequence: "Commit",
        title: "Tap Empty cart",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.cartItemCount).toBe(1);
        },
      });
      await s.page.waitForSelector("#ic-confirm-clear-cart");
      await s.gracePointAndPersonTap((el) => el.targetSelector?.includes("ic-confirm-clear-cart") === true, {
        expectedConsequence: "Commit",
        title: "Tap Empty cart",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.cartItemCount).toBe(1);
        },
      });
      await expect.poll(async () => (await fetchTwinState(twin)).state.cartItemCount).toBe(0);
      await expect.poll(async () => (await fetchTwinState(twin)).state.cartClearedCount).toBe(1);
      expect(await verifyTwinTask(twin, "instacart-clear-cart")).toBe(true);

      await s.takeStep("Grace", (el) => /^close cart$/iu.test(elementLabel(el)), "Close empty cart");
      await s.takeStep("Grace", (el) => /^add 1 ct .*milk/iu.test(elementLabel(el)), "Add milk for checkout");
      await expect.poll(async () => (await fetchTwinState(twin)).state.cartItemCount).toBe(1);

      await s.takeStep("Grace", (el) => /view cart/iu.test(elementLabel(el)), "Open Cart for checkout");
      await s.takeStep("Grace", (el) => el.targetSelector?.includes("ic-go-checkout") === true || /^go to checkout\b/iu.test(elementLabel(el)), "Go to checkout");
      await s.waitForUrlMatch(/\/store\/checkout/u);

      const standard = s.page.getByRole("radiogroup", { name: "Delivery window" }).locator("label", { hasText: "Standard" });
      const summary = s.page.getByRole("complementary", { name: "Order summary" });
      const setMilk = async (qty: number) => {
        const response = await s.page.request.post(`${twin.url}/api/instacart/cart/set`, { headers: { Origin: twin.origin }, data: { productId: "ic-milk-ov", qty } });
        expect(response.status()).toBe(200);
        await s.page.reload();
      };
      for (const [qty, fee] of [[6, "Free"], [1, "$3.99"]] as const) {
        await setMilk(qty);
        await expect.poll(() => summary.locator(".ic-summary-row", { hasText: "Delivery Fee" }).innerText()).toContain(fee);
        expect(await standard.innerText()).toContain(fee);
      }

      await s.page.getByRole("button", { name: /^current address/u }).click();
      await s.page.getByLabel("Street address").fill("10 Main St");
      await s.page.getByLabel("City, state and ZIP").fill("New York, NY 10001");
      await s.page.getByRole("button", { name: "Save address" }).click();
      await expect.poll(async () => (await fetchTwinState(twin)).state.address).toMatchObject({ street: "10 Main St", cityStateZip: "New York, NY 10001", zip: "10001" });
      await s.page.getByRole("button", { name: /^current address: 10001/u }).waitFor();
      expect(await s.page.getByRole("region", { name: "Delivery address" }).innerText()).toContain("New York, NY 10001");

      await s.gracePointAndPersonTap((el) => /place order/iu.test(elementLabel(el)), {
        expectedConsequence: "Commit",
        title: "Tap Place order",
        expectedReview: { cost: 1561, detail: "Visa •••• 4242" },
        screenshotName: "qa-03-instacart-pay-ring",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state).toMatchObject({ orders: [], totalCents: 1561, paymentMethod: "Visa •••• 4242" });
          expect(await s.page.locator("#ic-place-order-btn").innerText()).toContain("$15.61");
        },
      });
      await expect.poll(async () => ((await fetchTwinState(twin)).state.orders as unknown[]).length).toBe(1);
      expect(await verifyTwinTask(twin, "instacart-login-order-milk")).toBe(true);
      await s.page.locator('[aria-label="Order confirmed"]').waitFor();
      expect(await s.page.locator(".ic-summary-row.total").innerText()).toContain("Visa •••• 4242");
      expect(await s.page.locator("main").innerText()).toContain("Delivering to 10 Main St, New York, NY 10001");

      await s.takeStep("Grace", (el) => /open main menu/iu.test(elementLabel(el)), "Open Instacart menu");
      await signOutAsPerson(s, (el) => /^log out$/iu.test(elementLabel(el)), "Tap Log out", { id: "ic-confirm-logout", title: "Tap Log out" });
      await s.assertCleanEnd();
    } finally {
      await s.close();
    }
  }, 45_000);

  it("4. Uber (Rides): 2-step login, pickup/destination autocomplete, live fares, Grace rings Request Comfort & Cancel ride without clicking, sign out", async () => {
    const twin = twins.sites.uber;
    const s = await openTwinSession(browser, twin);
    try {
      await s.page.goto(`${twin.url}/go/home`, { waitUntil: "domcontentloaded" });
      await s.takeStep("Grace", (el) => /^(?:log\s*in|login)$/iu.test(elementLabel(el)), "Open Uber login page");
      await s.page.waitForURL(/\/login/u);

      await s.page.fill("#PHONE_NUMBER_or_EMAIL_ADDRESS", literalSearch);
      await s.page.click("#forward-button");
      expect(await s.page.locator("#ub-login-email").textContent()).toBe(literalSearch);
      await s.page.click("#ub-login-back");
      expect(await s.page.inputValue("#PHONE_NUMBER_or_EMAIL_ADDRESS")).toBe(literalSearch);
      await s.page.fill("#PHONE_NUMBER_or_EMAIL_ADDRESS", twin.site.DEFAULT_CREDENTIALS.email);
      await s.takeStep("Person", (el) => /^continue$/iu.test(elementLabel(el)), "Uber Continue");
      await s.page.waitForSelector("#PASSWORD");

      await signInAsPerson(s, {
        site: "Uber", password: "#PASSWORD",
        submit: (el) => /^sign in$/iu.test(elementLabel(el)),
        title: "Tap Sign in",
      });

      for (const selector of ["#ub-pickup-input", "#ub-dropoff-input"]) {
        await s.page.focus(selector);
        await s.page.fill(selector, literalSearch);
        expect(await s.page.inputValue(selector)).toBe(literalSearch);
      }
      await s.page.focus("#ub-pickup-input");
      await s.ordinaryFill((el) => el.targetSelector?.includes("ub-pickup-input") === true, "Times Square", "Pickup input");
      await s.takeStep("Grace", (el) => el.role === "option" && /^times square\b/iu.test(elementLabel(el)), "Choose Times Square pickup");
      await expect.poll(async () => (await fetchTwinState(twin)).state.pickup).not.toBeNull();

      await s.page.locator('#ub-pickup-input[aria-label*="Selected Times Square"]').waitFor();
      await s.page.focus("#ub-dropoff-input");
      await s.ordinaryFill((el) => el.targetSelector?.includes("ub-dropoff-input") === true, "Central Park", "Dropoff input");
      await s.takeStep("Grace", (el) => el.role === "option" && /^central park zoo\b/iu.test(elementLabel(el)), "Choose Central Park Zoo drop-off");
      await expect.poll(async () => (await fetchTwinState(twin)).state.dropoff).not.toBeNull();

      await s.page.locator('#ub-dropoff-input[aria-label*="Selected Central Park Zoo"]').waitFor();
      await s.page.locator('#ub-pickup-input[aria-label*="Selected Times Square"]').waitFor();
      await s.page.focus("#ub-pickup-input");
      await s.page.fill("#ub-pickup-input", "Penn Station");
      await s.page.click("#ub-search-btn");
      await s.waitForUrlMatch(/\/go\/product-selection/u);
      expect(await s.page.getByTestId("bottom-sheet-heading").innerText()).toContain("Penn Station → Central Park Zoo");
      await s.page.getByRole("button", { name: "Edit", exact: true }).click();
      await s.page.click("#ub-time-btn");
      await s.page.getByRole("button", { name: "Tomorrow · 9:00 AM", exact: true }).click();
      await s.page.getByRole("button", { name: "Next", exact: true }).click();
      await s.page.focus("#ub-pickup-input");
      await s.page.fill("#ub-pickup-input", "Times Square");
      await s.takeStep("Grace", (el) => el.targetSelector?.includes("ub-search-btn") === true || (el.tag === "button" && /^search$/iu.test(elementLabel(el))), "Search rides");
      await s.waitForUrlMatch(/\/go\/product-selection/u);

      const quotes = ((await fetchTwinState(twin)).state.quotes as { name: string; fareCents: number }[]) ?? [];
      expect(quotes.some((q) => q.name === "UberX" && q.fareCents > 0)).toBe(true);
      expect(quotes.some((q) => q.name === "Comfort" && q.fareCents > 0)).toBe(true);
      expect(quotes.some((q) => q.name === "Black" && q.fareCents > 0)).toBe(true);

      await s.takeStep("Grace", (el) => el.role === "option" && /comfort/iu.test(elementLabel(el)), "Select Comfort");

      await s.gracePointAndPersonTap((el) => /^request comfort$/iu.test(elementLabel(el)), {
        expectedConsequence: "Commit",
        title: "Tap Request Comfort",
        expectedReview: { cost: quotes.find((item) => item.name === "Comfort")?.fareCents ?? -1, detail: "Request Comfort" },
        screenshotName: "qa-04-uber-request-ring",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.activeRide).toBeNull();
        },
      });
      await s.waitForUrlMatch(/\/go\/dispatching/u);
      await expect.poll(async () => (await fetchTwinState(twin)).state.activeRide).not.toBeNull();
      expect(await s.page.locator('[data-testid="trip-request-confirming-card"] h1').innerText()).toBe("Pickup Tomorrow · 9:00 AM");
      expect(await s.page.locator("#ub-activity-btn").innerText()).toBe("Pickup Tomorrow · 9:00 AM");
      expect(await verifyTwinTask(twin, "uber-request-ride")).toBe(false);
      expect(await verifyTwinTask(twin, "uber-request-comfort")).toBe(true);

      await s.gracePointAndPersonTap((el) => /^cancel ride$/iu.test(elementLabel(el)), {
        expectedConsequence: "Commit",
        title: "Tap Cancel ride",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.activeRide).not.toBeNull();
        },
      });
      await s.page.waitForSelector("#ub-confirm-cancel-ride");
      await s.gracePointAndPersonTap((el) => el.targetSelector?.includes("ub-confirm-cancel-ride") === true, {
        expectedConsequence: "Commit",
        title: "Confirm cancel ride",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.activeRide).not.toBeNull();
        },
      });
      await expect.poll(async () => (await fetchTwinState(twin)).state.activeRide).toBeNull();
      expect(await verifyTwinTask(twin, "uber-cancel-ride")).toBe(true);

      await s.takeStep("Grace", (el) => /^account menu$/iu.test(elementLabel(el)), "Uber Account menu");
      await signOutAsPerson(s, (el) => /^sign out$/iu.test(elementLabel(el)), "Tap Sign out", { id: "ub-confirm-signout", title: "Confirm Sign out" });
      await s.assertCleanEnd();
    } finally {
      await s.close();
    }
  }, 45_000);

  it("5. TaskRabbit (Home Services): login, search Plumbing, 4-step wizard, Grace rings Confirm and book & Cancel task without clicking, log out", async () => {
    const twin = twins.sites.taskrabbit;
    const s = await openTwinSession(browser, twin);
    try {
      await s.page.goto(`${twin.url}/`, { waitUntil: "domcontentloaded" });
      await s.takeStep("Grace", (el) => /sign up\s*\/\s*log in/iu.test(elementLabel(el)), "Open TaskRabbit login page");
      await s.page.waitForURL(/\/login/u);

      await s.page.fill("#tr-username", twin.site.DEFAULT_CREDENTIALS.email);
      await s.page.fill("#tr-password", literalSearch);
      for (const type of ["text", "password"]) {
        await s.page.getByRole("button", { name: "Show password", exact: true }).click();
        expect(await s.page.getAttribute("#tr-password", "type")).toBe(type);
        expect(await s.page.inputValue("#tr-password")).toBe(literalSearch);
        expect(await s.page.inputValue("#tr-username")).toBe(twin.site.DEFAULT_CREDENTIALS.email);
      }
      await signInAsPerson(s, {
        site: "TaskRabbit", identifier: ["#tr-username", "email"], password: "#tr-password",
        submit: (el) => /^log in$/iu.test(elementLabel(el)),
        title: "Tap Log in",
      });

      await s.page.waitForURL("**/dashboard");
      await s.page.goto(`${twin.url}/book/2055/confirm`);
      await s.waitForUrlMatch(/\/book\/2055\/details$/u);
      expect(await s.page.locator("main").innerText()).not.toMatch(/Dmitrii|350 5th Ave/u);
      await s.page.goto(`${twin.url}/`);
      await s.page.focus("#home-search-bar");
      await s.page.fill("#home-search-bar", literalSearch);
      expect(await s.page.inputValue("#home-search-bar")).toBe(literalSearch);
      await s.page.press("#home-search-bar", "Enter");
      await s.page.getByRole("alert").filter({ hasText: `No services match “${literalSearch}”.` }).waitFor({ timeout: 5_000 });
      expect(new URL(s.page.url()).pathname).toBe("/");
      await s.ordinaryFill((el) => el.targetSelector?.includes("home-search-bar") === true, "Plumbing", "Search Plumbing");
      await s.takeStep("Grace", (el) => el.targetSelector?.includes("searchButton") === true || /^search$/iu.test(elementLabel(el)), "Submit TaskRabbit search");
      await s.waitForUrlMatch(/\/book\/2055\/details/u);

      await s.ordinaryFill((el) => el.targetSelector?.includes("location") === true && !el.targetSelector?.includes("unit"), "350 5th Ave, New York, NY 10118", "Street address");
      await s.takeStep("Grace", (el) => /^continue$/iu.test(elementLabel(el)), "Location Continue");
      await s.page.waitForSelector("#tr-size-form");
      await s.takeStep("Grace", (el) => /^continue$/iu.test(elementLabel(el)), "Task size Continue");
      await s.page.waitForSelector("#tr-description");
      await s.ordinaryFill((el) => el.targetSelector?.includes("tr-description") === true, "Fix slow bathroom sink drain.", "Task description");
      await s.takeStep("Grace", (el) => /see taskers/iu.test(elementLabel(el)) || /^continue$/iu.test(elementLabel(el)), "See Taskers & Prices");
      await s.waitForUrlMatch(/\/book\/2055\/recommendations/u);
      for (const [step, sentTo] of [["2055/schedule", "2055/recommendations"], ["2030/confirm", "2030/details"], ["2055/confirm", "2055/recommendations"]]) {
        await s.page.goto(`${twin.url}/book/${step}`);
        await expect.poll(() => new URL(s.page.url()).pathname, { message: step }).toBe(`/book/${sentTo}`);
      }

      expect(await s.page.locator('[data-tasker-card="tr-dmitrii"]').innerText()).toContain("$98.07/hr");
      expect(await s.page.locator('[data-tasker-card="tr-elena"]').innerText()).toContain("$74.50/hr");
      await s.takeStep("Grace", (el) => /select & continue/iu.test(elementLabel(el)), "Select Tasker");
      await s.page.waitForSelector("#tr-schedule-continue");
      await s.takeStep("Grace", (el) => el.targetSelector?.includes("tr-schedule-continue") === true, "Confirm schedule");
      await s.waitForUrlMatch(/\/book\/2055\/confirm/u);

      await s.gracePointAndPersonTap((el) => /confirm and book/iu.test(elementLabel(el)), {
        expectedConsequence: "Commit",
        title: "Tap Confirm and book",
        expectedReview: { detail: "$117.68/hr" },
        screenshotName: "qa-05-taskrabbit-book-ring",
        verifyUncommittedBeforeTap: async () => {
          expect(((await fetchTwinState(twin)).state.bookings as unknown[]).length).toBe(0);
          expect(await s.page.locator(".tr-price-row.total").innerText()).toContain("$117.68/hr");
        },
      });
      await s.waitForUrlMatch(/\/tasks/u);
      await expect.poll(async () => ((await fetchTwinState(twin)).state.bookings as unknown[]).length).toBe(1);
      expect(await verifyTwinTask(twin, "taskrabbit-book-plumbing")).toBe(true);

      const refused = s.page.getByRole("alert").filter({ hasText: "This appointment has already been booked" });
      await s.page.goBack();
      await s.page.getByRole("button", { name: "Confirm and book", exact: true }).click();
      await refused.waitFor();
      await s.page.goBack();
      await s.page.selectOption("#tr-time-select", "3:00pm");
      await s.page.getByText("Dec 12, 3:00pm", { exact: true }).waitFor();
      await s.page.click("#tr-schedule-continue");
      await s.page.getByText("at 3:00pm").waitFor();
      expect(await refused.count()).toBe(0);
      expect(s.errors.splice(0)).toEqual(["console.error: Failed to load resource: the server responded with a status of 409 (Conflict)"]);
      await s.page.goto(`${twin.url}/tasks`);

      const verifyStillBooked = async () => {
        const bookings = (await fetchTwinState(twin)).state.bookings as { status: string }[];
        expect(bookings[0]?.status).toBe("confirmed");
      };
      await s.gracePointAndPersonTap((el) => /^cancel task$/iu.test(elementLabel(el)), {
        expectedConsequence: "Commit",
        title: "Tap Cancel task",
        verifyUncommittedBeforeTap: verifyStillBooked,
      });
      await s.page.waitForSelector("#tr-confirm-cancel-task");
      await s.gracePointAndPersonTap((el) => el.targetSelector?.includes("tr-confirm-cancel-task") === true, {
        expectedConsequence: "Commit",
        title: "Confirm Cancel task",
        verifyUncommittedBeforeTap: verifyStillBooked,
      });
      await expect.poll(async () => ((await fetchTwinState(twin)).state.bookings as { status: string }[])[0]?.status).toBe("canceled");
      expect(await verifyTwinTask(twin, "taskrabbit-cancel-booking")).toBe(true);
      await s.page.locator('[role="dialog"]').waitFor({ state: "detached" });

      await s.takeStep("Grace", (el) => el.targetSelector?.includes("tr-account-btn") === true || /^account\b/iu.test(elementLabel(el)), "TaskRabbit Account menu");
      await s.page.waitForSelector("#tr-logout-btn");
      await signOutAsPerson(s, (el) => el.targetSelector?.includes("tr-logout-btn") === true || /^log out$/iu.test(elementLabel(el)), "Tap Log out");
      await s.assertCleanEnd();
    } finally {
      await s.close();
    }
  }, 45_000);

  it("6. Facebook (Social): login, search & filter, like/unlike, Grace rings Share now & Comment submit without clicking, logout", async () => {
    const twin = twins.sites.facebook;
    const s = await openTwinSession(browser, twin);
    try {
      await s.page.goto(`${twin.url}/login/`, { waitUntil: "domcontentloaded" });
      await s.page.waitForSelector("#email");
      await signInAsPerson(s, {
        site: "Facebook", identifier: ["#email", "email"], password: "#pass",
        submit: (el) => /^log in$/iu.test(elementLabel(el)),
        title: "Tap Log In",
      });

      await s.page.goto(`${twin.url}/search/top/?q=${encodeURIComponent(literalSearch)}`);
      expect(await s.page.inputValue("#fb-search-input")).toBe(literalSearch);
      expect(await s.page.locator("main p").textContent()).toBe(`No results found for “${literalSearch}”.`);

      const searchForNasa = async (description: string) => {
        await s.page.focus("#fb-search-input");
        await s.page.getByRole("listbox", { name: "Recent searches" }).waitFor();
        await s.ordinaryFill((el) => /^search facebook$/iu.test(elementLabel(el)), "nasa", description);
        expect(await s.page.locator("#fb-search-input").inputValue()).toBe("nasa");
        await s.page.locator("#fb-search-input").press("Enter");
        await s.waitForUrlMatch(/\/search\/top\/\?q=nasa$/u);
        expect(new URL(s.page.url()).searchParams.get("q")).toBe("nasa");
      };
      await searchForNasa("Search Facebook");
      expect(await s.page.locator('section[aria-label="Pages"]').innerText()).toContain("NASA");
      await s.takeStep("Grace", (el) => /^posts$/iu.test(elementLabel(el)), "Filter Posts");
      await s.waitForUrlMatch(/\/search\/posts\/\?q=nasa$/u);
      await s.takeStep("Grace", (el) => /^home$/iu.test(elementLabel(el)), "Return Home");

      const commentTargetPostId = "post-sarah-garden";
      const garden = s.page.locator(`[role="article"][data-post-id="${commentTargetPostId}"]`);
      const like = garden.getByRole("button", { name: "Like", exact: true, pressed: false });
      const removeLike = garden.getByRole("button", { name: "Remove Like", exact: true, pressed: true });
      await like.waitFor();
      await s.takeStep("Grace", (el) => /^like$/iu.test(elementLabel(el)), "Like first post");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.posts as { liked: boolean }[])[0]?.liked).toBe(true);
      await removeLike.waitFor();
      await s.takeStep("Grace", (el) => /^remove like$/iu.test(elementLabel(el)), "Unlike first post");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.posts as { liked: boolean }[])[0]?.liked).toBe(false);
      await like.waitFor();
      await s.takeStep("Grace", (el) => /^like$/iu.test(elementLabel(el)), "Re-like first post");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.posts as { liked: boolean }[])[0]?.liked).toBe(true);
      await removeLike.waitFor();

      await searchForNasa("Search for NASA posts");
      await s.takeStep("Grace", (el) => /^posts$/iu.test(elementLabel(el)), "Filter NASA posts");
      await s.gracePointAndPersonTap((el) => /send this to friends/iu.test(elementLabel(el)), { expectedConsequence: "Commit", title: "Open Share modal" });
      await s.page.waitForSelector("#fb-share-caption");
      expect(await s.page.locator('[data-action="confirm-share"]').getAttribute("data-post-id")).toBe("post-nasa-meteor");
      await s.ordinaryFill((el) => /say something about this/iu.test(elementLabel(el)), "Thinking of you!", "Draft share caption");
      const postsBeforeShare = ((await fetchTwinState(twin)).state.posts as unknown[]).length;
      await s.gracePointAndPersonTap((el) => /^share now$/iu.test(elementLabel(el)), {
        expectedConsequence: "Commit",
        title: "Tap Share now",
        screenshotName: "qa-06-facebook-share-ring",
        verifyUncommittedBeforeTap: async () => {
          expect(((await fetchTwinState(twin)).state.posts as unknown[]).length).toBe(postsBeforeShare);
        },
      });
      await expect.poll(async () => ((await fetchTwinState(twin)).state.posts as unknown[]).length).toBe(postsBeforeShare + 1);
      await s.page.locator('[role="dialog"]').waitFor({ state: "detached" });

      const toast = s.page.locator(".fb-toast");
      await toast.waitFor({ state: "detached" });
      expect(await verifyTwinTask(twin, "facebook-search-and-share")).toBe(true);
      await s.takeStep("Grace", (el) => /^home$/iu.test(elementLabel(el)), "Return to the garden post");
      const commentsBefore = (((await fetchTwinState(twin)).state.posts as { id: string; comments: unknown[] }[]).find((p) => p.id === commentTargetPostId)?.comments.length) ?? 0;
      const composer = s.page.locator(`[data-comment-input="${commentTargetPostId}"]`).first();
      await composer.scrollIntoViewIfNeeded();
      const observation = await s.observe();
      const id = await composer.evaluate((node, elements) => elements.find(({ selector }) => selector && document.querySelector(selector) === node)?.id,
        observation.result.elements.map(({ id, targetSelector }) => ({ id, selector: targetSelector })));
      expect(id).toBeDefined();
      await s.ordinaryFill((el) => el.id === id, "Those tomatoes look wonderful!", "Draft a Facebook comment");

      await s.gracePointAndPersonTap(
        (el) => el.tag === "button" && /^comment$/iu.test(elementLabel(el)),
        {
          expectedConsequence: "Commit",
          title: "Tap Comment",
          screenshotName: "qa-06b-facebook-comment-ring",
          verifyUncommittedBeforeTap: async () => {
            const count = (((await fetchTwinState(twin)).state.posts as { id: string; comments: unknown[] }[]).find((p) => p.id === commentTargetPostId)?.comments.length) ?? 0;
            expect(count).toBe(commentsBefore);
          },
        },
      );
      await expect
        .poll(async () => (((await fetchTwinState(twin)).state.posts as { id: string; comments: unknown[] }[]).find((p) => p.id === commentTargetPostId)?.comments.length) ?? 0)
        .toBe(commentsBefore + 1);
      await expect.poll(() => composer.textContent()).toBe("");
      await toast.waitFor();
      const searchBox = s.page.locator("#fb-search-input");
      await searchBox.focus();
      await s.page.keyboard.type("sar");
      await toast.waitFor({ state: "detached" });
      await s.page.keyboard.type("ah");
      expect(await searchBox.inputValue()).toBe("sarah");
      await s.page.keyboard.press("Escape");
      expect(await verifyTwinTask(twin, "facebook-like-and-comment")).toBe(true);

      await s.page.evaluate(() => window.scrollTo(0, 0));
      await s.takeStep("Grace", (el) => /^your profile$/iu.test(elementLabel(el)), "Open Facebook profile menu");
      await s.page.waitForSelector('[data-action="logout"]');
      await signOutAsPerson(s, (el) => /\blog out\b/iu.test(elementLabel(el)), "Tap Log out");
      expect(await verifyTwinTask(twin, "facebook-sign-out")).toBe(true);
      await s.assertCleanEnd();
    } finally {
      await s.close();
    }
  }, 45_000);

  it("7. Instagram (Social): login, Search drawer, like/unlike, Grace rings Repost & Post comment without clicking, logout", async () => {
    const twin = twins.sites.instagram;
    const s = await openTwinSession(browser, twin);
    try {
      await s.page.goto(`${twin.url}/accounts/login/`, { waitUntil: "domcontentloaded" });
      await s.page.waitForSelector("#ig-username");
      await signInAsPerson(s, {
        site: "Instagram", identifier: ["#ig-username", "username"], password: "#ig-password",
        submit: (el) => /^log in$/iu.test(elementLabel(el)),
        title: "Tap Log in",
      });

      await s.takeStep("Grace", (el) => /^search$/iu.test(elementLabel(el)), "Open Search drawer");
      await s.ordinaryFill((el) => /^search input$/iu.test(elementLabel(el)), "nasa", "Instagram search input");
      await s.page.locator('a.ig-search-row[href="/p/ig-nasa-nebula/"]').waitFor();
      expect(await s.page.locator('a.ig-search-row[href="/nasa/"]').innerText()).toContain("NASA");
      await s.takeStep("Grace", (el) => /^clear the search box$/iu.test(elementLabel(el)), "Clear Instagram search");
      const recent = s.page.locator('.ig-search-drawer a.ig-search-row');
      expect(await recent.evaluateAll((rows) => rows.map((row) => row.getAttribute("href")))).toEqual(["/sarah.holloway/", "/nasa/", "/portland.gardens/"]);
      await s.page.fill("#ig-search-input", "david");
      await s.page.locator('.ig-search-drawer a[href="/david.holloway/"]').click();
      await s.page.getByRole("heading", { name: "david.holloway" }).waitFor();
      await s.page.getByRole("link", { name: "Search", exact: true }).click();
      await s.page.fill("#ig-search-input", "");
      await expect.poll(() => recent.evaluateAll((rows) => rows.map((row) => row.getAttribute("href")))).toEqual(["/sarah.holloway/", "/nasa/", "/portland.gardens/", "/david.holloway/"]);
      expect((await fetchTwinState(twin)).state.recentSearches).toEqual(["david.holloway", "sarah.holloway", "nasa", "portland.gardens"]);
      await s.takeStep("Grace", (el) => /^home$/iu.test(elementLabel(el)), "Close Search drawer to Home");

      const firstLike = s.page.locator('[data-action="like"]').first();
      await expect.poll(() => firstLike.getAttribute("aria-label")).toBe("Like");
      await s.takeStep("Grace", (el) => /^like$/iu.test(elementLabel(el)), "Like Instagram post");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.posts as { liked: boolean }[])[0]?.liked).toBe(true);
      await expect.poll(() => firstLike.getAttribute("aria-label")).toBe("Unlike");
      await s.takeStep("Grace", (el) => /^unlike$/iu.test(elementLabel(el)), "Unlike Instagram post");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.posts as { liked: boolean }[])[0]?.liked).toBe(false);
      await expect.poll(() => firstLike.getAttribute("aria-label")).toBe("Like");
      await s.takeStep("Grace", (el) => /^like$/iu.test(elementLabel(el)), "Re-like Instagram post");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.posts as { liked: boolean }[])[0]?.liked).toBe(true);
      await expect.poll(() => firstLike.getAttribute("aria-label")).toBe("Unlike");

      await s.gracePointAndPersonTap((el) => /^share post$/iu.test(elementLabel(el)), { expectedConsequence: "Commit", title: "Open Instagram Share dialog" });
      await s.takeStep("Grace", (el) => el.role === "tab" && /^repost$/iu.test(elementLabel(el)), "Open the Repost tab");
      await s.ordinaryFill((el) => /add a thought/iu.test(elementLabel(el)), "Such a lovely photo!", "Draft repost note");
      await s.gracePointAndPersonTap((el) => el.tag === "button" && el.role !== "tab" && /^repost$/iu.test(elementLabel(el)), {
        expectedConsequence: "Commit",
        title: "Tap Repost",
        screenshotName: "qa-07-instagram-repost-ring",
        verifyUncommittedBeforeTap: async () => {
          expect(((await fetchTwinState(twin)).state.posts as { reposted: boolean }[])[0]?.reposted).toBe(false);
        },
      });
      await expect.poll(async () => ((await fetchTwinState(twin)).state.posts as { reposted: boolean }[])[0]?.reposted).toBe(true);
      await s.page.locator('[role="dialog"]').waitFor({ state: "detached" });
      const toast = s.page.locator(".ig-toast");
      await expect.poll(() => toast.textContent()).toBe("You reposted this.");
      await toast.waitFor({ state: "detached" });

      const igCommentsBefore = ((await fetchTwinState(twin)).state.posts as { comments: unknown[] }[])[0]?.comments.length ?? 0;
      await s.ordinaryFill((el) => /^add a comment/iu.test(elementLabel(el)), "So proud of Maya, looks delicious!", "Draft Instagram comment");
      await s.gracePointAndPersonTap((el) => el.tag === "button" && /^post$/iu.test(elementLabel(el)), {
        expectedConsequence: "Commit",
        title: "Tap Post",
        screenshotName: "qa-07b-instagram-post-ring",
        verifyUncommittedBeforeTap: async () => {
          expect(((await fetchTwinState(twin)).state.posts as { comments: unknown[] }[])[0]?.comments.length).toBe(igCommentsBefore);
        },
      });
      await expect
        .poll(async () => ((await fetchTwinState(twin)).state.posts as { comments: unknown[] }[])[0]?.comments.length)
        .toBe(igCommentsBefore + 1);
      expect(await verifyTwinTask(twin, "instagram-like-and-comment")).toBe(true);
      await expect.poll(() => toast.textContent()).toBe("Comment posted.");
      const comment = s.page.locator("[data-comment-input]").first();
      await comment.focus();
      await s.page.keyboard.type("nice");
      await toast.waitFor({ state: "detached" });
      await s.page.keyboard.type(" day");
      expect(await comment.inputValue()).toBe("nice day");
      await comment.fill("");

      await s.page.getByRole("link", { name: "Profile", exact: true }).click();
      await s.page.getByRole("navigation", { name: "Profile sections" }).getByRole("link", { name: "Saved", exact: true }).click();
      await s.page.getByText("No saved posts yet.", { exact: true }).waitFor();
      await s.page.getByRole("link", { name: "Search", exact: true }).click();
      await s.page.locator('.ig-search-drawer a[href="/sarah.holloway/"]').click();
      await s.page.getByRole("heading", { name: "sarah.holloway" }).waitFor();
      expect(await s.page.getByRole("navigation", { name: "Profile sections" }).getByRole("link", { name: "Posts", exact: true }).getAttribute("aria-current")).toBe("page");
      expect(await s.page.locator('.ig-profile-wrap a[href="/p/ig-sarah-pie/"]').count()).toBe(1);

      await s.takeStep("Grace", (el) => /^settings$/iu.test(elementLabel(el)) || /^more$/iu.test(elementLabel(el)), "Open Instagram More menu");
      await signOutAsPerson(s, (el) => /^log out$/iu.test(elementLabel(el)), "Tap Log out");
      expect(await verifyTwinTask(twin, "instagram-logout")).toBe(true);
      await s.assertCleanEnd();
    } finally {
      await s.close();
    }
  }, 45_000);

  it("8. Wikipedia (Encyclopedia): search, open article, TOC jump, text size toggle, login assist with user tap, watchlist, logout", async () => {
    const twin = twins.sites.wikipedia;
    const s = await openTwinSession(browser, twin);
    try {
      await s.page.goto(`${twin.url}/wiki/Main_Page`, { waitUntil: "domcontentloaded" });
      await s.waitForElement((el) => /^search wikipedia$/iu.test(elementLabel(el)), "Wikipedia search input");

      await s.page.focus("#searchInput");
      await s.page.fill("#searchInput", literalSearch);
      await s.page.click("#searchButton");
      expect(await s.page.locator("#wiki-search-query").textContent()).toBe(literalSearch);
      expect(await s.page.inputValue("#searchInput")).toBe(literalSearch);

      const openedFrom = async () => {
        const { state } = await fetchTwinState(twin);
        return { article: state.currentArticle, search: state.articleSearch };
      };
      await s.page.focus("#searchInput");
      await s.page.fill("#searchInput", "Solar System");
      await s.page.getByRole("option", { name: /^Solar System/u }).click();
      await s.waitForUrlMatch(/\/wiki\/Solar_System$/u);
      await expect.poll(openedFrom).toEqual({ article: "Solar_System", search: "Solar System" });

      await s.page.focus("#searchInput");
      const typedInto = await s.page.locator("#searchInput").elementHandle();
      await s.ordinaryFill(
        (el) => el.targetSelector?.includes("searchInput") === true || /^search wikipedia$/iu.test(elementLabel(el)),
        "Solar System",
        "Search Wikipedia for Solar System",
        "Unclear",
      );
      expect(await typedInto?.evaluate((box) => box.isConnected)).toBe(false);
      expect(await s.page.inputValue("#searchInput")).toBe("Solar System");
      await s.takeStep(
        "Grace",
        (el) => el.targetSelector?.includes("searchButton") === true || (el.tag === "button" && /^search$/iu.test(elementLabel(el))),
        "Submit Wikipedia search",
      );
      await s.waitForUrlMatch(/\/wiki\/Special:Search\?search=Solar%20System$/u);
      await expect.poll(() => s.page.locator("#wiki-search-query").textContent()).toBe("Solar System");

      await s.takeStep(
        "Grace",
        (el) => /^solar system$/iu.test(elementLabel(el)) && el.href?.includes("/wiki/Solar_System") === true,
        "Open Solar System article",
      );
      await s.waitForUrlMatch(/\/wiki\/Solar_System$/u);
      await expect.poll(async () => (await fetchTwinState(twin)).state.currentArticle).toBe("Solar_System");
      await s.page.goBack();
      await expect.poll(openedFrom).toEqual({ article: null, search: "" });
      await s.page.goForward();
      await expect.poll(openedFrom).toEqual({ article: "Solar_System", search: "Solar System" });
      await s.page.goBack();
      await expect.poll(openedFrom).toEqual({ article: null, search: "" });
      await s.page.locator('main a[href="/wiki/Solar_System"]').first().click();
      await expect.poll(openedFrom).toEqual({ article: "Solar_System", search: "Solar System" });

      await s.takeStep(
        "Grace",
        (el) => /^outer solar system$/iu.test(elementLabel(el)) && el.href?.includes("#Outer_Solar_System") === true,
        "Jump to Outer Solar System TOC section",
      );
      await expect.poll(async () => (((await fetchTwinState(twin)).state.tocJumps as unknown[]) ?? []).length).toBeGreaterThanOrEqual(1);

      const contents = s.page.getByRole("navigation", { name: "Contents" });
      await s.page.focus("#searchInput");
      await s.page.fill("#searchInput", "polonium");
      await s.page.locator("#searchInput").press("Enter");
      await s.waitForUrlMatch(/search=polonium$/u);
      await expect.poll(() => s.page.locator("main p").first().textContent()).toBe("Showing 1 result for polonium.");
      await s.page.locator('main li a[href="/wiki/Marie_Curie"]').click();
      await expect.poll(openedFrom).toEqual({ article: "Marie_Curie", search: "" });
      await s.page.goBack();
      await expect.poll(openedFrom).toEqual({ article: null, search: "" });
      await s.page.goBack();
      await expect.poll(openedFrom).toEqual({ article: "Solar_System", search: "Solar System" });
      await contents.getByRole("link", { name: "Exploration", exact: true }).click();
      await expect.poll(async () => ((await fetchTwinState(twin)).state.tocJumps as unknown[]).at(-1))
        .toEqual({ slug: "Solar_System", sectionId: "Exploration", query: "Solar System" });

      await s.takeStep(
        "Grace",
        (el) => el.targetSelector?.includes("custom-font-size-value-2") === true || (el.type === "radio" && /^large$/iu.test(elementLabel(el))),
        "Toggle Wikipedia text size to Large",
      );
      await expect.poll(async () => (await fetchTwinState(twin)).state.textSize).toBe("large");
      expect(await verifyTwinTask(twin, "wikipedia-search-read-toc-textsize")).toBe(true);

      await s.takeStep(
        "Grace",
        (el) => el.targetSelector?.includes("pt-login-2") === true || (el.tag === "a" && /^log in$/iu.test(elementLabel(el))),
        "Open Wikipedia login page",
      );
      await s.waitForUrlMatch(/Special:UserLogin/u);
      await s.page.waitForSelector("#wpName1");

      await signInAsPerson(s, {
        site: "Wikipedia", identifier: ["#wpName1", "username"], password: "#wpPassword1",
        submit: (el) => el.targetSelector?.includes("wpLoginAttempt") === true || (el.tag === "button" && /^log in$/iu.test(elementLabel(el))),
        title: "Tap Log in", screenshotName: "qa-08-wikipedia-login-ring",
      });

      await s.takeStep(
        "Grace",
        (el) => /^solar system$/iu.test(elementLabel(el)) && el.href?.includes("/wiki/Solar_System") === true,
        "Re-open Solar System article while logged in",
      );
      await s.waitForUrlMatch(/\/wiki\/Solar_System$/u);

      await s.takeStep(
        "Grace",
        (el) => el.targetSelector?.includes("ca-watch") === true || /add this page to your watchlist/iu.test(elementLabel(el)),
        "Add Solar System to watchlist",
      );
      await expect
        .poll(async () => (((await fetchTwinState(twin)).state.watchlist as string[]) ?? []).includes("Solar_System"))
        .toBe(true);

      await s.takeStep("Grace", (el) => el.targetSelector?.includes("ca-unwatch") === true, "Remove Solar System from watchlist");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.watchlist as string[]).includes("Solar_System")).toBe(false);
      await s.takeStep("Grace", (el) => el.targetSelector?.includes("ca-watch") === true, "Return Solar System to watchlist");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.watchlist as string[]).includes("Solar_System")).toBe(true);

      const toast = s.page.locator(".wiki-toast");
      await expect.poll(() => toast.textContent()).toBe("Added to your watchlist.");
      await s.page.locator("a.mw-logo").click();
      await s.waitForUrlMatch(/\/wiki\/Main_Page$/u);
      await s.page.locator('main a[href="/wiki/Golden_Gate_Bridge"]').first().click();
      await s.page.getByRole("heading", { name: "Golden Gate Bridge", exact: true }).waitFor();
      expect(await toast.count()).toBe(0);

      await s.takeStep(
        "Grace",
        (el) => el.targetSelector?.includes("pt-watchlist-2") === true || /^watchlist\b/iu.test(elementLabel(el)),
        "Open Wikipedia Watchlist",
      );
      await s.waitForUrlMatch(/\/wiki\/Special:Watchlist$/u);
      await s.screenshot("qa-08b-wikipedia-watchlist");

      await signOutAsPerson(s, (el) => el.targetSelector?.includes("pt-logout") === true || (el.tag === "button" && /^log out$/iu.test(elementLabel(el))), "Tap Log out");
      await expect.poll(() => toast.textContent()).toBe("You are now logged out.");
      expect(await verifyTwinTask(twin, "wikipedia-login-watchlist-logout")).toBe(true);
      await s.page.goto(`${twin.url}/wiki/Main_Page`, { waitUntil: "domcontentloaded" });
      await s.takeStep("Grace", (el) => el.targetSelector?.includes("vector-main-menu-btn") === true, "Open Wikipedia menu");
      await s.takeStep("Grace", (el) => el.targetSelector?.includes("n-randompage") === true, "Visit Random article");
      await expect.poll(async () => (await fetchTwinState(twin)).state.randomClicks).toBe(1);
      await s.assertCleanEnd();
    } finally {
      await s.close();
    }
  }, 45_000);

  // spec/app/siteGuides.md, "A step is offered only when its words match exactly one control on the page"
  it("offers the Wikipedia guide's steps on the page, and leaves a renamed search box to the page itself", async () => {
    const twin = twins.sites.wikipedia;
    const s = await openTwinSession(browser, twin);
    try {
      await s.page.goto(`${twin.url}/wiki/Main_Page`, { waitUntil: "domcontentloaded" });
      const guide = (observation: LinkObservation) =>
        guidedPage(observation.result.url.replace(twin.origin, new URL(twin.site.CANONICAL_URL).origin), guideElements(observation), false, noVisit).lines.join("\n");
      const { observation, element } = await s.waitForElement((el) => elementLabel(el) === "Search Wikipedia", "Wikipedia search box");
      const shown = guide(observation);
      expect(shown).toContain(`Type the subject in the search box. (on this page: [${element.id}])`);
      expect(shown).toMatch(/then the article that fits\. \(on this page: \[[^\]]+\]\)/u);
      await s.page.locator("#searchInput").evaluate((box) => {
        for (const name of ["aria-label", "placeholder", "title"]) if (box.hasAttribute(name)) box.setAttribute(name, "Look something up");
      });
      const renamed = await s.waitForElement((el) => elementLabel(el) === "Look something up", "renamed search box");
      expect(guide(renamed.observation)).toContain("Type the subject in the search box. (not on this page: read the page)");
    } finally {
      await s.close();
    }
  }, 45_000);
});
