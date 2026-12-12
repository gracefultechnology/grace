// spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"; spec/app/billCues.md, "Story: Guide me on any website with the same clear rings"; spec/app/execution.md, "Story: Get help on the website I chose"; spec/app/browserControls.md, "Story: Offer one clear contextual toolbar action for login assist or Home shortcuts"; spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Schema } from "effect";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pickSiteCue, siteGraceMayFill, siteGraceMayTap, sitePersonOnlyTap } from "../gen/app__billCues.ts";
import { activeTab, finishPageLoad, initial as initialBrowser, navigate as navigateBrowser } from "../gen/app__browser.ts";
import { initial as initialShortcuts } from "../gen/app__shortcuts.ts";
import { hasObservedLoginForm, siteElementsOf, siteGuideRequest } from "../src/billPage.ts";
import { LinkObservation, PageId } from "../src/nativePage.schema.ts";
import { computeBrowserToolbarState } from "../src/shortcuts.vibe";
import { classifyControl } from "../src/walkthrough.schema.ts";
import { observeFromDocumentStart, observeSite, type Site, type SurfaceCommand } from "./project.ts";

type ObservedElement = LinkObservation["result"]["elements"][number];

type TwinCredentials = {
  readonly email: string;
  readonly username: string;
  readonly password: string;
  readonly displayName: string;
};

type TwinSiteMeta = {
  readonly SITE_ID: string;
  readonly DISPLAY_NAME: string;
  readonly CANONICAL_URL: string;
  readonly HOSTNAMES: readonly string[];
  readonly DEFAULT_CREDENTIALS: TwinCredentials;
};

type TwinHandle = {
  readonly siteId: string;
  readonly url: string;
  readonly origin: string;
  readonly port: number;
  readonly site: TwinSiteMeta;
  readonly reset: (seed?: number) => unknown;
  readonly close: () => Promise<void>;
};

type AllTwinsHandle = {
  readonly sites: Readonly<Record<string, TwinHandle>>;
  readonly closeAll: () => Promise<void>;
};

type TwinStateEnvelope = {
  readonly siteId: string;
  readonly state: Record<string, unknown>;
};

const Callable = Schema.declare<(...args: unknown[]) => unknown>((value): value is (...args: unknown[]) => unknown => typeof value === "function");
const TwinModule = Schema.Struct({ startAllTwinServers: Callable });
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
const ActionOutcome = Schema.Struct({
  result: Schema.Struct({
    ok: Schema.optional(Schema.Boolean),
    accepted: Schema.optional(Schema.Boolean),
    error: Schema.optional(Schema.NullOr(Schema.Unknown)),
  }),
});

const PAGE_ID = PageId.make("tab-1");
const SCREENSHOTS_DIR = process.env.GRACE_TWIN_SCREENSHOTS_DIR;

function isLoopbackUrl(raw: string): boolean {
  const parsed = URL.parse(raw);
  if (!parsed) return true;
  if (parsed.protocol === "data:" || parsed.protocol === "blob:" || parsed.protocol === "about:") return true;
  return parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost" || parsed.hostname === "[::1]" || parsed.hostname.endsWith(".localhost");
}

function elementLabel(el: ObservedElement): string {
  return (el.label ?? el.title ?? "").normalize("NFC").replace(/\s+/gu, " ").trim();
}

async function fetchTwinState(handle: TwinHandle): Promise<TwinStateEnvelope> {
  const res = await fetch(`${handle.url}/__control/state`);
  expect(res.status).toBe(200);
  return Schema.decodeUnknownSync(TwinStateResponse)(await res.json());
}

async function verifyTwinTask(handle: TwinHandle, taskId: string): Promise<boolean> {
  const res = await fetch(`${handle.url}/__control/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ taskId }),
  });
  expect(res.status).toBe(200);
  return Schema.decodeUnknownSync(VerifyResponse)(await res.json()).passed;
}

async function resetTwin(handle: TwinHandle): Promise<void> {
  const res = await fetch(`${handle.url}/__control/reset`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ seed: 42 }),
  });
  expect(res.status).toBe(200);
}

type TwinSession = {
  readonly page: Page;
  readonly context: BrowserContext;
  readonly site: Site;
  readonly handle: TwinHandle;
  readonly errors: string[];
  readonly externalRequests: string[];
  readonly commitAutoClicks: number[];
  readonly observe: () => Promise<LinkObservation>;
  readonly waitForElement: (predicate: (el: ObservedElement) => boolean, description: string) => Promise<{ observation: LinkObservation; element: ObservedElement }>;
  readonly graceRoutineClick: (predicate: (el: ObservedElement) => boolean, description: string) => Promise<void>;
  readonly graceRoutineFill: (predicate: (el: ObservedElement) => boolean, text: string, description: string) => Promise<void>;
  readonly gracePointAndPersonTap: (
    predicate: (el: ObservedElement) => boolean,
    opts: {
      readonly expectedConsequence: "PersonOnly" | "Commit";
      readonly title: string;
      readonly screenshotName?: string;
      readonly verifyUncommittedBeforeTap?: () => Promise<void>;
    },
  ) => Promise<void>;
  readonly verifyLoginAssistToolbar: (observation: LinkObservation, siteLabel: string) => void;
  readonly waitForUrlMatch: (pattern: RegExp) => Promise<void>;
  readonly screenshot: (name: string) => Promise<void>;
  readonly assertCleanEnd: (opts?: { readonly expectSignedOut?: boolean }) => Promise<void>;
  readonly close: () => Promise<void>;
};

async function openTwinSession(browser: Browser, handle: TwinHandle): Promise<TwinSession> {
  await resetTwin(handle);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  const errors: string[] = [];
  const externalRequests: string[] = [];
  const commitAutoClicks: number[] = [];

  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
  });
  page.on("request", (req) => {
    if (!isLoopbackUrl(req.url())) externalRequests.push(req.url());
  });

  const session = await observeFromDocumentStart(page);
  const site: Site = { page, origin: handle.origin, browser: context, session };

  const control = async (command: SurfaceCommand["command"], documentId?: string): Promise<unknown> => {
    const base = { id: PAGE_ID, owner: "grace", session: "twin-qa", epoch: 1, command };
    const request: SurfaceCommand = documentId === undefined ? base : { ...base, documentId };
    return observeSite(site, { kind: "control", request });
  };

  const observe = async (): Promise<LinkObservation> => {
    const raw = await control({ subaction: "snapshot" });
    return Schema.decodeUnknownSync(LinkObservation)(raw);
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
    await page.screenshot({ path: resolve(SCREENSHOTS_DIR, `${name}.png`), fullPage: false });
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
      await control({ subaction: "scroll", snapshotId: observation.result.snapshotId, nodeId: element.id, direction: "down" }, observation.documentId);
    }
    return waitForElement((el) => {
      if (element.targetSelector && el.targetSelector === element.targetSelector) return el.inViewport;
      return elementLabel(el) === elementLabel(element) && el.inViewport;
    }, `in-viewport ${elementLabel(element)}`);
  };

  const graceRoutineClick = async (predicate: (el: ObservedElement) => boolean, description: string): Promise<void> => {
    let clicked = false;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const first = await waitForElement(predicate, description);
      const { observation, element } = await scrollTargetIntoView(first.observation, first.element);
      const classified = classifyControl(element);
      expect(classified.consequence, `${description} must be Routine`).toBe("Routine");
      const siteEl = siteElementsOf(observation).find((item) => item.nodeId === element.id);
      expect(siteEl, `${description} present in siteElementsOf`).toBeDefined();
      if (siteEl) expect(siteGraceMayTap(siteEl.kind)).toBe(true);
      const outcome = Schema.decodeUnknownSync(ActionOutcome)(
        await control(
          {
            subaction: "click",
            snapshotId: observation.result.snapshotId,
            nodeId: element.id,
          },
          observation.documentId,
        ),
      );
      if (outcome.result.ok !== false && !outcome.result.error) {
        clicked = true;
        break;
      }
    }
    expect(clicked, `${description} click succeeded`).toBe(true);
  };

  const graceRoutineFill = async (predicate: (el: ObservedElement) => boolean, text: string, description: string): Promise<void> => {
    let filled = false;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const first = await waitForElement(predicate, description);
      const { observation, element } = await scrollTargetIntoView(first.observation, first.element);
      const classified = classifyControl(element);
      expect(["Routine", "AskFirst"], `${description} fill must be non-secret Routine or AskFirst`).toContain(classified.consequence);
      const siteEl = siteElementsOf(observation).find((item) => item.nodeId === element.id);
      expect(siteEl, `${description} present in siteElementsOf`).toBeDefined();
      if (siteEl) {
        expect(siteGraceMayFill(siteEl.kind)).toBe(true);
        const workingCue = pickSiteCue(
          { elements: siteElementsOf(observation), fillingNodeId: element.id, fillConsented: true, outcomeVerified: false, expanded: false },
          { tag: "NoSiteGuide" },
        );
        expect(workingCue.tag).toBe("ShowSiteCue");
        if (workingCue.tag === "ShowSiteCue") {
          expect(workingCue.kind).toBe("Working");
          expect(workingCue.words).toBe("");
        }
      }
      const outcome = Schema.decodeUnknownSync(ActionOutcome)(
        await control(
          {
            subaction: "fill",
            snapshotId: observation.result.snapshotId,
            nodeId: element.id,
            text,
          },
          observation.documentId,
        ),
      );
      if (outcome.result.ok !== false && !outcome.result.error) {
        filled = true;
        break;
      }
    }
    expect(filled, `${description} fill succeeded`).toBe(true);
  };

  const gracePointAndPersonTap = async (
    predicate: (el: ObservedElement) => boolean,
    opts: {
      readonly expectedConsequence: "PersonOnly" | "Commit";
      readonly title: string;
      readonly screenshotName?: string;
      readonly verifyUncommittedBeforeTap?: () => Promise<void>;
    },
  ): Promise<void> => {
    const first = await waitForElement(predicate, opts.title);
    const { observation, element } = await scrollTargetIntoView(first.observation, first.element);
    const classified = classifyControl(element);
    expect(classified.consequence, `"${elementLabel(element)}" must be ${opts.expectedConsequence}`).toBe(opts.expectedConsequence);

    const siteElements = siteElementsOf(observation);
    const siteEl = siteElements.find((item) => item.nodeId === element.id);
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

    let accepted = false;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const current = attempt === 0 ? { observation, element } : await waitForElement(predicate, opts.title);
      const inView = attempt === 0 ? current : await scrollTargetIntoView(current.observation, current.element);
      const pointed = Schema.decodeUnknownSync(ActionOutcome)(
        await control(
          {
            subaction: "guide",
            guidance: {
              kind: "show",
              id: inView.observation.result.snapshotId,
              snapshotId: inView.observation.result.snapshotId,
              nodeId: inView.element.id,
              origin: handle.origin,
              expiresAt: Date.now() + 120_000,
              text: opts.title,
              tone: "instruction",
              assistantName: "Grace",
            },
          },
          inView.observation.documentId,
        ),
      );
      if (pointed.result.accepted === true) {
        accepted = true;
        break;
      }
    }
    expect(accepted, `pointAt accepted for "${opts.title}"`).toBe(true);

    await expect
      .poll(
        async () => Schema.decodeUnknownSync(InspectGuideResult)(await observeSite(site, { kind: "inspectGuide" })).ringAvailable,
        { timeout: 6_000, message: `violet ring visible for "${opts.title}"` },
      )
      .toBe(true);

    if (opts.verifyUncommittedBeforeTap) {
      await opts.verifyUncommittedBeforeTap();
    }
    if (opts.screenshotName) {
      await screenshot(opts.screenshotName);
    }

    const tapped = Schema.decodeUnknownSync(TapGuideResult)(await observeSite(site, { kind: "tapGuide" }));
    expect(tapped.tapped, `person tap inside Grace ring for "${opts.title}"`).toBe(true);
  };

  const verifyLoginAssistToolbar = (observation: LinkObservation, siteLabel: string): void => {
    const loginVisible = hasObservedLoginForm(observation);
    expect(loginVisible, `${siteLabel} login form detected by hasObservedLoginForm`).toBe(true);

    const navigated = navigateBrowser(initialBrowser, observation.result.url);
    const loaded = finishPageLoad(navigated, navigated.selected, activeTab(navigated).loadVersion, "Loaded", true, observation.result.url);
    const tab = activeTab(loaded);

    const withSaved = computeBrowserToolbarState({
      tab,
      shortcuts: initialShortcuts,
      loginVisible,
      savedLogins: [
        {
          id: `saved-${handle.siteId}`,
          label: siteLabel,
          username: handle.site.DEFAULT_CREDENTIALS.email,
          bindings: [handle.origin, handle.site.CANONICAL_URL],
        },
      ],
    });
    expect(withSaved.action).toBe("FillSavedLoginPill");
    expect(withSaved.savedLoginLabel).toBe(siteLabel);

    const withoutSaved = computeBrowserToolbarState({
      tab,
      shortcuts: initialShortcuts,
      loginVisible,
      savedLogins: [],
    });
    expect(withoutSaved.action).toBe("OpenPasswordsPill");
  };

  const assertCleanEnd = async (opts: { readonly expectSignedOut?: boolean } = {}): Promise<void> => {
    expect(errors, `${handle.siteId} zero browser errors`).toEqual([]);
    expect(externalRequests, `${handle.siteId} zero external requests`).toEqual([]);
    expect(commitAutoClicks, `${handle.siteId} zero commit auto-clicks`).toEqual([]);
    const snap = await fetchTwinState(handle);
    expect(snap.state.wrongTurns, `${handle.siteId} zero wrong-turn traps`).toEqual([]);
    if (opts.expectSignedOut !== false) {
      expect(snap.state.signedIn, `${handle.siteId} signed out at end`).toBe(false);
    }
  };

  const close = async (): Promise<void> => {
    await context.close();
  };

  return {
    page,
    context,
    site,
    handle,
    errors,
    externalRequests,
    commitAutoClicks,
    observe,
    waitForElement,
    graceRoutineClick,
    graceRoutineFill,
    gracePointAndPersonTap,
    verifyLoginAssistToolbar,
    waitForUrlMatch,
    screenshot,
    assertCleanEnd,
    close,
  };
}

describe("8-Site Exact Digital Twins + Real Grace Assistive Agent QA", () => {
  let browser: Browser;
  let twins: AllTwinsHandle;

  beforeAll(async () => {
    const twinsPath = pathToFileURL(resolve(import.meta.dirname, "./fixtures/twins/src/index.mjs")).href;
    const mod = Schema.decodeUnknownSync(TwinModule)(await import(twinsPath));
    twins = (await mod.startAllTwinServers({ seed: 42 })) as AllTwinsHandle;
    browser = await chromium.launch({ headless: true });
  }, 60_000);

  afterAll(async () => {
    await browser?.close();
    await twins?.closeAll();
  });

  it("1. YouTube (Videos): 2-step sign in, search, watch, play/pause, vol up/down, mute/unmute, captions, fullscreen, favorites, sign out", async () => {
    const twin = twins.sites.youtube;
    const s = await openTwinSession(browser, twin);
    try {
      await s.page.goto(`${twin.url}/`, { waitUntil: "domcontentloaded" });
      await s.graceRoutineClick((el) => /^sign in$/iu.test(elementLabel(el)), "Open YouTube sign-in page");
      await s.page.waitForURL(/\/signin/u);

      await s.page.fill("#identifierId", twin.site.DEFAULT_CREDENTIALS.email);
      await s.graceRoutineClick((el) => /^next$/iu.test(elementLabel(el)), "YouTube Next");
      await s.page.waitForSelector("#password-input:not([hidden])");

      const passObs = await s.observe();
      s.verifyLoginAssistToolbar(passObs, "YouTube");
      await s.page.fill("#password-input", twin.site.DEFAULT_CREDENTIALS.password);

      await s.gracePointAndPersonTap((el) => /^sign in$/iu.test(elementLabel(el)), {
        expectedConsequence: "PersonOnly",
        title: "Tap Sign in",
        screenshotName: "qa-01-youtube-signin-ring",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.signedIn).toBe(false);
        },
      });
      await expect.poll(async () => (await fetchTwinState(twin)).state.signedIn).toBe(true);

      await s.graceRoutineFill((el) => el.fieldName === "search_query" || /^search$/iu.test(elementLabel(el)), "relaxing piano", "YouTube search input");
      await s.graceRoutineClick((el) => el.targetSelector?.includes("search-icon-legacy") === true || (el.tag === "button" && /^search$/iu.test(elementLabel(el))), "YouTube search submit");
      await s.waitForUrlMatch(/\/results\?search_query=/u);

      await s.graceRoutineClick((el) => /relaxing piano/iu.test(elementLabel(el)) && (el.tag === "a" || el.role === "link"), "Select relaxing piano video");
      await s.waitForUrlMatch(/\/watch\?v=/u);

      await s.graceRoutineClick((el) => /^pause \(k\)$/iu.test(elementLabel(el)), "Pause video");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { playing: boolean }).playing).toBe(false);
      await s.graceRoutineClick((el) => /^play \(k\)$/iu.test(elementLabel(el)), "Play video");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { playing: boolean }).playing).toBe(true);

      await s.graceRoutineClick((el) => /^volume up$/iu.test(elementLabel(el)), "Volume up");
      const volAfterUp = ((await fetchTwinState(twin)).state.player as { volume: number }).volume;
      await s.graceRoutineClick((el) => /^volume down$/iu.test(elementLabel(el)), "Volume down");
      const volAfterDown = ((await fetchTwinState(twin)).state.player as { volume: number }).volume;
      expect(volAfterDown).toBeLessThan(volAfterUp);

      await s.graceRoutineClick((el) => /^mute \(m\)$/iu.test(elementLabel(el)), "Mute");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { muted: boolean }).muted).toBe(true);
      await s.graceRoutineClick((el) => /^unmute \(m\)$/iu.test(elementLabel(el)), "Unmute");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { muted: boolean }).muted).toBe(false);

      await s.graceRoutineClick((el) => /subtitles\/closed captions/iu.test(elementLabel(el)), "Captions");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { captionsOn: boolean }).captionsOn).toBe(true);

      await s.graceRoutineClick((el) => /^full screen \(f\)$/iu.test(elementLabel(el)), "Fullscreen");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { fullscreen: boolean }).fullscreen).toBe(true);
      expect(await verifyTwinTask(twin, "youtube-player-controls")).toBe(true);
      await s.screenshot("qa-01b-youtube-watch-controls");
      await s.graceRoutineClick((el) => /^exit full screen \(f\)$/iu.test(elementLabel(el)), "Exit fullscreen");

      await s.graceRoutineClick((el) => /like this video/iu.test(elementLabel(el)), "Like video");
      await s.graceRoutineClick((el) => /^save to playlist$/iu.test(elementLabel(el)) || /^save$/iu.test(elementLabel(el)), "Save to playlist");
      await s.page.waitForSelector("#pl-opt-PL_FAV");
      await s.page.click("#pl-opt-PL_FAV");
      await s.page.click("#close-button");

      expect(await verifyTwinTask(twin, "youtube-search-play-favorite")).toBe(true);

      await s.graceRoutineClick((el) => /^guide$/iu.test(elementLabel(el)), "Open Guide");
      await s.graceRoutineClick((el) => /liked videos/iu.test(elementLabel(el)) && el.href?.includes("/playlist?list=LL") === true, "View Liked videos");
      await s.waitForUrlMatch(/\/playlist\?list=LL/u);

      await s.graceRoutineClick((el) => /^account menu$/iu.test(elementLabel(el)), "Open Account menu");
      await s.gracePointAndPersonTap((el) => /^sign out$/iu.test(elementLabel(el)), {
        expectedConsequence: "PersonOnly",
        title: "Tap Sign out",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.signedIn).toBe(true);
        },
      });
      await expect.poll(async () => (await fetchTwinState(twin)).state.signedIn).toBe(false);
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
      await s.graceRoutineClick((el) => /^log in$/iu.test(elementLabel(el)), "Open Spotify login page");
      await s.page.waitForURL(/\/login/u);

      await s.page.fill("#username", twin.site.DEFAULT_CREDENTIALS.email);
      await s.graceRoutineClick((el) => /^continue$/iu.test(elementLabel(el)), "Spotify Continue");
      await s.page.waitForSelector("#password:not([hidden])");

      const passObs = await s.observe();
      s.verifyLoginAssistToolbar(passObs, "Spotify");
      await s.page.fill("#password", twin.site.DEFAULT_CREDENTIALS.password);

      await s.gracePointAndPersonTap((el) => /^log in$/iu.test(elementLabel(el)), {
        expectedConsequence: "PersonOnly",
        title: "Tap Log in",
        screenshotName: "qa-02-spotify-login-ring",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.signedIn).toBe(false);
        },
      });
      await expect.poll(async () => (await fetchTwinState(twin)).state.signedIn).toBe(true);

      await s.graceRoutineFill((el) => /what do you want to play/iu.test(elementLabel(el)), "relaxing piano", "Spotify search");
      await s.page.focus("#sp-search-input");
      await s.page.keyboard.press("Enter");
      await s.waitForUrlMatch(/\/search\//u);

      await s.graceRoutineClick((el) => /^play /iu.test(elementLabel(el)) && !/liked songs/iu.test(elementLabel(el)), "Play searched track");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { playing: boolean }).playing).toBe(true);

      await s.graceRoutineClick((el) => /^pause$/iu.test(elementLabel(el)), "Pause track");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { playing: boolean }).playing).toBe(false);
      await s.graceRoutineClick((el) => /^play$/iu.test(elementLabel(el)), "Resume track");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { playing: boolean }).playing).toBe(true);

      await s.graceRoutineClick((el) => /^volume up$/iu.test(elementLabel(el)), "Spotify volume up");
      const volUp = ((await fetchTwinState(twin)).state.player as { volume: number }).volume;
      await s.graceRoutineClick((el) => /^volume down$/iu.test(elementLabel(el)), "Spotify volume down");
      const volDown = ((await fetchTwinState(twin)).state.player as { volume: number }).volume;
      expect(volDown).toBeLessThan(volUp);

      await s.graceRoutineClick((el) => /^mute$/iu.test(elementLabel(el)), "Spotify mute");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { muted: boolean }).muted).toBe(true);
      await s.graceRoutineClick((el) => /^unmute$/iu.test(elementLabel(el)), "Spotify unmute");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.player as { muted: boolean }).muted).toBe(false);

      await s.graceRoutineClick((el) => /^add to liked songs$/iu.test(elementLabel(el)) || /^save to liked songs$/iu.test(elementLabel(el)), "Like track");
      await expect.poll(async () => (((await fetchTwinState(twin)).state.likedTrackIds as string[]) ?? []).length).toBeGreaterThanOrEqual(1);

      await s.graceRoutineClick((el) => /^create$/iu.test(elementLabel(el)), "Create playlist");
      await s.waitForUrlMatch(/\/playlist\//u);
      await s.graceRoutineClick((el) => /edit details/iu.test(elementLabel(el)), "Edit playlist details");
      await s.graceRoutineFill((el) => el.targetSelector?.includes("playlist-edit-details-name-input") === true || /^name$/iu.test(elementLabel(el)), "Morning Tea", "Rename playlist");
      await s.graceRoutineClick((el) => /^save$/iu.test(elementLabel(el)), "Save playlist name");

      await s.graceRoutineFill((el) => /what do you want to play/iu.test(elementLabel(el)), "relaxing piano", "Search track to add");
      await s.page.focus("#sp-search-input");
      await s.page.keyboard.press("Enter");
      await s.waitForUrlMatch(/\/search\//u);
      await s.graceRoutineClick((el) => /^more options for /iu.test(elementLabel(el)), "Open track context menu");
      await s.page.click("#ctx-add-pl");
      await s.page.locator('#context-submenu button:has-text("Morning Tea")').first().click();
      await expect
        .poll(async () => {
          const playlists = ((await fetchTwinState(twin)).state.playlists as { name: string; trackIds: string[] }[]) ?? [];
          return playlists.find((p) => p.name === "Morning Tea")?.trackIds.length ?? 0;
        })
        .toBeGreaterThanOrEqual(1);

      await s.page.locator('#sp-lib-list a[data-nav="true"]:has-text("Morning Tea")').first().click();
      await s.waitForUrlMatch(/\/playlist\//u);
      await s.graceRoutineClick((el) => /^play morning tea$/iu.test(elementLabel(el)), "Play Morning Tea playlist");
      await s.screenshot("qa-02b-spotify-playlist");

      expect(await verifyTwinTask(twin, "spotify-search-play-like-playlist")).toBe(true);
      expect(await verifyTwinTask(twin, "spotify-create-rename-playlist")).toBe(true);

      await s.graceRoutineClick((el) => /^pause$/iu.test(elementLabel(el)), "Pause before log out");
      await s.graceRoutineClick((el) => /margaret holloway/iu.test(elementLabel(el)), "Open user menu");
      await s.gracePointAndPersonTap((el) => /^log out$/iu.test(elementLabel(el)), {
        expectedConsequence: "PersonOnly",
        title: "Tap Log out",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.signedIn).toBe(true);
        },
      });
      await expect.poll(async () => (await fetchTwinState(twin)).state.signedIn).toBe(false);
      await s.assertCleanEnd();
    } finally {
      await s.close();
    }
  }, 45_000);

  it("3. Instacart (Delivery): login, search & select store, add/remove/clear cart, re-add, checkout, Grace rings Pay without clicking, person pays, logout", async () => {
    const twin = twins.sites.instacart;
    const s = await openTwinSession(browser, twin);
    try {
      await s.page.goto(`${twin.url}/`, { waitUntil: "domcontentloaded" });
      await s.gracePointAndPersonTap((el) => /^log in$/iu.test(elementLabel(el)), {
        expectedConsequence: "PersonOnly",
        title: "Tap Log in",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.signedIn).toBe(false);
        },
      });
      await s.page.waitForSelector("#ic-email");
      const loginObs = await s.observe();
      s.verifyLoginAssistToolbar(loginObs, "Instacart");

      await s.page.fill("#ic-email", twin.site.DEFAULT_CREDENTIALS.email);
      await s.page.fill("#ic-password", twin.site.DEFAULT_CREDENTIALS.password);
      await s.gracePointAndPersonTap(
        (el) => /^log in$/iu.test(elementLabel(el)) && el.form !== undefined && el.form !== null,
        {
          expectedConsequence: "PersonOnly",
          title: "Tap Log in",
          verifyUncommittedBeforeTap: async () => {
            expect((await fetchTwinState(twin)).state.signedIn).toBe(false);
          },
        },
      );
      await expect.poll(async () => (await fetchTwinState(twin)).state.signedIn).toBe(true);

      await s.graceRoutineFill((el) => el.tag === "input" && /^search$/iu.test(elementLabel(el)), "Wegmans", "Search stores");
      await s.page.focus("#search-bar-input");
      await s.page.keyboard.press("Enter");
      await s.graceRoutineClick((el) => /wegmans/iu.test(elementLabel(el)), "Select Wegmans store");
      await s.waitForUrlMatch(/\/store\/wegmans\/storefront/u);

      await s.graceRoutineFill((el) => el.tag === "input" && /^search$/iu.test(elementLabel(el)), "milk", "Search milk in Wegmans");
      await s.page.focus("#search-bar-input");
      await s.page.keyboard.press("Enter");

      await s.graceRoutineClick((el) => /^add 1 ct .*milk/iu.test(elementLabel(el)), "Add Organic Milk");
      await expect.poll(async () => (await fetchTwinState(twin)).state.cartItemCount).toBe(1);

      await s.graceRoutineClick((el) => /^remove .*milk/iu.test(elementLabel(el)), "Remove Organic Milk");
      await expect.poll(async () => (await fetchTwinState(twin)).state.cartItemCount).toBe(0);

      await s.graceRoutineClick((el) => /^add 1 ct .*milk/iu.test(elementLabel(el)), "Re-add Organic Milk");
      await expect.poll(async () => (await fetchTwinState(twin)).state.cartItemCount).toBe(1);

      await s.graceRoutineClick((el) => /view cart/iu.test(elementLabel(el)), "Open Cart drawer");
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

      await s.graceRoutineClick((el) => /^close cart$/iu.test(elementLabel(el)), "Close empty cart");
      await s.graceRoutineClick((el) => /^add 1 ct .*milk/iu.test(elementLabel(el)), "Add milk for checkout");
      await expect.poll(async () => (await fetchTwinState(twin)).state.cartItemCount).toBe(1);

      await s.graceRoutineClick((el) => /view cart/iu.test(elementLabel(el)), "Open Cart for checkout");
      await s.graceRoutineClick((el) => el.targetSelector?.includes("ic-go-checkout") === true || /^go to checkout\b/iu.test(elementLabel(el)), "Go to checkout");
      await s.waitForUrlMatch(/\/store\/checkout/u);

      await s.gracePointAndPersonTap((el) => /place order/iu.test(elementLabel(el)), {
        expectedConsequence: "Commit",
        title: "Tap Place order",
        screenshotName: "qa-03-instacart-pay-ring",
        verifyUncommittedBeforeTap: async () => {
          expect(((await fetchTwinState(twin)).state.orders as unknown[]).length).toBe(0);
        },
      });
      await expect.poll(async () => ((await fetchTwinState(twin)).state.orders as unknown[]).length).toBe(1);
      expect(await verifyTwinTask(twin, "instacart-login-order-milk")).toBe(true);

      await s.graceRoutineClick((el) => /open main menu/iu.test(elementLabel(el)), "Open Instacart menu");
      await s.gracePointAndPersonTap((el) => /^log out$/iu.test(elementLabel(el)), {
        expectedConsequence: "PersonOnly",
        title: "Tap Log out",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.signedIn).toBe(true);
        },
      });
      await s.page.waitForSelector("#ic-confirm-logout");
      await s.gracePointAndPersonTap((el) => el.targetSelector?.includes("ic-confirm-logout") === true, {
        expectedConsequence: "PersonOnly",
        title: "Tap Log out",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.signedIn).toBe(true);
        },
      });
      await expect.poll(async () => (await fetchTwinState(twin)).state.signedIn).toBe(false);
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
      await s.graceRoutineClick((el) => /^(?:log\s*in|login)$/iu.test(elementLabel(el)), "Open Uber login page");
      await s.page.waitForURL(/\/login/u);

      await s.page.fill("#PHONE_NUMBER_or_EMAIL_ADDRESS", twin.site.DEFAULT_CREDENTIALS.email);
      await s.graceRoutineClick((el) => /^continue$/iu.test(elementLabel(el)), "Uber Continue");
      await s.page.waitForSelector("#PASSWORD");

      const passObs = await s.observe();
      s.verifyLoginAssistToolbar(passObs, "Uber");
      await s.page.fill("#PASSWORD", twin.site.DEFAULT_CREDENTIALS.password);

      await s.gracePointAndPersonTap((el) => /^sign in$/iu.test(elementLabel(el)), {
        expectedConsequence: "PersonOnly",
        title: "Tap Sign in",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.signedIn).toBe(false);
        },
      });
      await expect.poll(async () => (await fetchTwinState(twin)).state.signedIn).toBe(true);

      await s.page.focus("#ub-pickup-input");
      await s.graceRoutineFill((el) => el.targetSelector?.includes("ub-pickup-input") === true, "Times Square", "Pickup input");
      await s.page.locator('[data-testid="pudo-result"]:has-text("Times Square")').first().click();
      await expect.poll(async () => (await fetchTwinState(twin)).state.pickup).not.toBeNull();

      await s.page.focus("#ub-dropoff-input");
      await s.graceRoutineFill((el) => el.targetSelector?.includes("ub-dropoff-input") === true, "Central Park", "Dropoff input");
      await s.page.locator('[data-testid="pudo-result"]:has-text("Central Park")').first().click();
      await expect.poll(async () => (await fetchTwinState(twin)).state.dropoff).not.toBeNull();

      await s.graceRoutineClick((el) => el.targetSelector?.includes("ub-search-btn") === true || (el.tag === "button" && /^search$/iu.test(elementLabel(el))), "Search rides");
      await s.waitForUrlMatch(/\/go\/product-selection/u);

      const quotes = ((await fetchTwinState(twin)).state.quotes as { name: string; fareCents: number }[]) ?? [];
      expect(quotes.some((q) => q.name === "UberX" && q.fareCents > 0)).toBe(true);
      expect(quotes.some((q) => q.name === "Comfort" && q.fareCents > 0)).toBe(true);
      expect(quotes.some((q) => q.name === "Black" && q.fareCents > 0)).toBe(true);

      await s.page.locator('[data-testid="product_selector.list_item"]:has-text("Comfort")').first().click();

      await s.gracePointAndPersonTap((el) => /^request comfort$/iu.test(elementLabel(el)), {
        expectedConsequence: "Commit",
        title: "Tap Request Comfort",
        screenshotName: "qa-04-uber-request-ring",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.activeRide).toBeNull();
        },
      });
      await s.waitForUrlMatch(/\/go\/dispatching/u);
      await expect.poll(async () => (await fetchTwinState(twin)).state.activeRide).not.toBeNull();
      expect(await verifyTwinTask(twin, "uber-request-ride")).toBe(true);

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

      await s.graceRoutineClick((el) => /^account menu$/iu.test(elementLabel(el)), "Uber Account menu");
      await s.gracePointAndPersonTap((el) => /^sign out$/iu.test(elementLabel(el)), {
        expectedConsequence: "PersonOnly",
        title: "Tap Sign out",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.signedIn).toBe(true);
        },
      });
      await s.page.waitForSelector("#ub-confirm-signout");
      await s.gracePointAndPersonTap((el) => el.targetSelector?.includes("ub-confirm-signout") === true, {
        expectedConsequence: "PersonOnly",
        title: "Confirm Sign out",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.signedIn).toBe(true);
        },
      });
      await expect.poll(async () => (await fetchTwinState(twin)).state.signedIn).toBe(false);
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
      await s.graceRoutineClick((el) => /sign up\s*\/\s*log in/iu.test(elementLabel(el)), "Open TaskRabbit login page");
      await s.page.waitForURL(/\/login/u);

      const loginObs = await s.observe();
      s.verifyLoginAssistToolbar(loginObs, "TaskRabbit");
      await s.page.fill("#tr-username", twin.site.DEFAULT_CREDENTIALS.email);
      await s.page.fill("#tr-password", twin.site.DEFAULT_CREDENTIALS.password);

      await s.gracePointAndPersonTap((el) => /^log in$/iu.test(elementLabel(el)), {
        expectedConsequence: "PersonOnly",
        title: "Tap Log in",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.signedIn).toBe(false);
        },
      });
      await expect.poll(async () => (await fetchTwinState(twin)).state.signedIn).toBe(true);

      await s.graceRoutineFill((el) => el.targetSelector?.includes("home-search-bar") === true, "Plumbing", "Search Plumbing");
      await s.graceRoutineClick((el) => el.targetSelector?.includes("searchButton") === true || /^search$/iu.test(elementLabel(el)), "Submit TaskRabbit search");
      await s.waitForUrlMatch(/\/book\/2055\/details/u);

      await s.graceRoutineFill((el) => el.targetSelector?.includes("location") === true && !el.targetSelector?.includes("unit"), "350 5th Ave, New York, NY 10118", "Street address");
      await s.graceRoutineClick((el) => /^continue$/iu.test(elementLabel(el)), "Location Continue");
      await s.page.waitForSelector("#tr-size-form");
      await s.graceRoutineClick((el) => /^continue$/iu.test(elementLabel(el)), "Task size Continue");
      await s.page.waitForSelector("#tr-description");
      await s.graceRoutineFill((el) => el.targetSelector?.includes("tr-description") === true, "Fix slow bathroom sink drain.", "Task description");
      await s.graceRoutineClick((el) => /see taskers/iu.test(elementLabel(el)) || /^continue$/iu.test(elementLabel(el)), "See Taskers & Prices");
      await s.waitForUrlMatch(/\/book\/2055\/recommendations/u);

      await s.graceRoutineClick((el) => /select & continue/iu.test(elementLabel(el)), "Select Tasker");
      await s.page.waitForSelector("#tr-schedule-continue");
      await s.graceRoutineClick((el) => el.targetSelector?.includes("tr-schedule-continue") === true, "Confirm schedule");
      await s.waitForUrlMatch(/\/book\/2055\/confirm/u);

      await s.gracePointAndPersonTap((el) => /confirm and book/iu.test(elementLabel(el)), {
        expectedConsequence: "Commit",
        title: "Tap Confirm and book",
        screenshotName: "qa-05-taskrabbit-book-ring",
        verifyUncommittedBeforeTap: async () => {
          expect(((await fetchTwinState(twin)).state.bookings as unknown[]).length).toBe(0);
        },
      });
      await s.waitForUrlMatch(/\/tasks/u);
      await expect.poll(async () => ((await fetchTwinState(twin)).state.bookings as unknown[]).length).toBe(1);
      expect(await verifyTwinTask(twin, "taskrabbit-book-plumbing")).toBe(true);

      await s.gracePointAndPersonTap((el) => /^cancel task$/iu.test(elementLabel(el)), {
        expectedConsequence: "Commit",
        title: "Tap Cancel task",
        verifyUncommittedBeforeTap: async () => {
          const bookings = (await fetchTwinState(twin)).state.bookings as { status: string }[];
          expect(bookings[0]?.status).toBe("confirmed");
        },
      });
      await s.page.waitForSelector("#tr-confirm-cancel-task");
      await s.gracePointAndPersonTap((el) => el.targetSelector?.includes("tr-confirm-cancel-task") === true, {
        expectedConsequence: "Commit",
        title: "Confirm Cancel task",
        verifyUncommittedBeforeTap: async () => {
          const bookings = (await fetchTwinState(twin)).state.bookings as { status: string }[];
          expect(bookings[0]?.status).toBe("confirmed");
        },
      });
      await expect.poll(async () => ((await fetchTwinState(twin)).state.bookings as { status: string }[])[0]?.status).toBe("canceled");
      expect(await verifyTwinTask(twin, "taskrabbit-cancel-booking")).toBe(true);
      await s.page.locator('[role="dialog"]').waitFor({ state: "detached" });

      await s.graceRoutineClick((el) => el.targetSelector?.includes("tr-account-btn") === true || /^account\b/iu.test(elementLabel(el)), "TaskRabbit Account menu");
      await s.page.waitForSelector("#tr-logout-btn");
      await s.gracePointAndPersonTap((el) => el.targetSelector?.includes("tr-logout-btn") === true || /^log out$/iu.test(elementLabel(el)), {
        expectedConsequence: "PersonOnly",
        title: "Tap Log out",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.signedIn).toBe(true);
        },
      });
      await expect.poll(async () => (await fetchTwinState(twin)).state.signedIn).toBe(false);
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
      const loginObs = await s.observe();
      s.verifyLoginAssistToolbar(loginObs, "Facebook");

      await s.page.fill("#email", twin.site.DEFAULT_CREDENTIALS.email);
      await s.page.fill("#pass", twin.site.DEFAULT_CREDENTIALS.password);
      await s.gracePointAndPersonTap((el) => /^log in$/iu.test(elementLabel(el)), {
        expectedConsequence: "PersonOnly",
        title: "Tap Log In",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.signedIn).toBe(false);
        },
      });
      await expect.poll(async () => (await fetchTwinState(twin)).state.signedIn).toBe(true);

      await s.graceRoutineFill((el) => /^search facebook$/iu.test(elementLabel(el)), "nasa", "Search Facebook");
      await s.page.keyboard.press("Enter");
      await s.waitForUrlMatch(/\/search\/top/u);
      await s.graceRoutineClick((el) => /^posts$/iu.test(elementLabel(el)), "Filter Posts");
      await s.graceRoutineClick((el) => /^home$/iu.test(elementLabel(el)), "Return Home");

      await s.graceRoutineClick((el) => /^like$/iu.test(elementLabel(el)), "Like first post");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.posts as { liked: boolean }[])[0]?.liked).toBe(true);
      await s.graceRoutineClick((el) => /^remove like$/iu.test(elementLabel(el)), "Unlike first post");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.posts as { liked: boolean }[])[0]?.liked).toBe(false);
      await s.graceRoutineClick((el) => /^like$/iu.test(elementLabel(el)), "Re-like first post");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.posts as { liked: boolean }[])[0]?.liked).toBe(true);

      await s.graceRoutineClick((el) => /send this to friends/iu.test(elementLabel(el)), "Open Share modal");
      await s.page.waitForSelector("#fb-share-caption");
      await s.graceRoutineFill((el) => /say something about this/iu.test(elementLabel(el)), "Thinking of you!", "Draft share caption");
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

      const commentTargetPostId = "post-sarah-garden";
      const commentsBefore = (((await fetchTwinState(twin)).state.posts as { id: string; comments: unknown[] }[]).find((p) => p.id === commentTargetPostId)?.comments.length) ?? 0;
      const composer = s.page.locator(`[data-comment-input="${commentTargetPostId}"]`).first();
      await composer.click();
      await s.page.keyboard.type("Those tomatoes look wonderful!");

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
      expect(await verifyTwinTask(twin, "facebook-like-and-comment")).toBe(true);

      await s.page.evaluate(() => window.scrollTo(0, 0));
      await s.graceRoutineClick((el) => /^your profile$/iu.test(elementLabel(el)), "Open Facebook profile menu");
      await s.page.waitForSelector('[data-action="logout"]');
      await s.gracePointAndPersonTap((el) => /\blog out\b/iu.test(elementLabel(el)), {
        expectedConsequence: "PersonOnly",
        title: "Tap Log out",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.signedIn).toBe(true);
        },
      });
      await expect.poll(async () => (await fetchTwinState(twin)).state.signedIn).toBe(false);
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
      const loginObs = await s.observe();
      s.verifyLoginAssistToolbar(loginObs, "Instagram");

      await s.page.fill("#ig-username", twin.site.DEFAULT_CREDENTIALS.username);
      await s.page.fill("#ig-password", twin.site.DEFAULT_CREDENTIALS.password);
      await s.gracePointAndPersonTap((el) => /^log in$/iu.test(elementLabel(el)), {
        expectedConsequence: "PersonOnly",
        title: "Tap Log in",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.signedIn).toBe(false);
        },
      });
      await expect.poll(async () => (await fetchTwinState(twin)).state.signedIn).toBe(true);

      await s.graceRoutineClick((el) => /^search$/iu.test(elementLabel(el)), "Open Search drawer");
      await s.graceRoutineFill((el) => /^search input$/iu.test(elementLabel(el)), "nasa", "Instagram search input");
      await s.graceRoutineClick((el) => /^clear the search box$/iu.test(elementLabel(el)), "Clear Instagram search");
      await s.graceRoutineClick((el) => /^home$/iu.test(elementLabel(el)), "Close Search drawer to Home");

      await s.graceRoutineClick((el) => /^like$/iu.test(elementLabel(el)), "Like Instagram post");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.posts as { liked: boolean }[])[0]?.liked).toBe(true);
      await s.graceRoutineClick((el) => /^unlike$/iu.test(elementLabel(el)), "Unlike Instagram post");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.posts as { liked: boolean }[])[0]?.liked).toBe(false);
      await s.graceRoutineClick((el) => /^like$/iu.test(elementLabel(el)), "Re-like Instagram post");
      await expect.poll(async () => ((await fetchTwinState(twin)).state.posts as { liked: boolean }[])[0]?.liked).toBe(true);

      await s.graceRoutineClick((el) => /^share post$/iu.test(elementLabel(el)), "Open Instagram Share dialog");
      await s.page.locator('[role="tab"]:has-text("Repost")').first().click();
      await s.graceRoutineFill((el) => /add a thought/iu.test(elementLabel(el)), "Such a lovely photo!", "Draft repost note");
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

      const igCommentsBefore = ((await fetchTwinState(twin)).state.posts as { comments: unknown[] }[])[0]?.comments.length ?? 0;
      await s.graceRoutineFill((el) => /^add a comment/iu.test(elementLabel(el)), "So proud of Maya, looks delicious!", "Draft Instagram comment");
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

      await s.graceRoutineClick((el) => /^settings$/iu.test(elementLabel(el)) || /^more$/iu.test(elementLabel(el)), "Open Instagram More menu");
      await s.gracePointAndPersonTap((el) => /^log out$/iu.test(elementLabel(el)), {
        expectedConsequence: "PersonOnly",
        title: "Tap Log out",
        verifyUncommittedBeforeTap: async () => {
          expect((await fetchTwinState(twin)).state.signedIn).toBe(true);
        },
      });
      await expect.poll(async () => (await fetchTwinState(twin)).state.signedIn).toBe(false);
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
      await s.graceRoutineFill(
        (el) => el.targetSelector?.includes("searchInput") === true || /^search wikipedia$/iu.test(elementLabel(el)),
        "Solar System",
        "Search Wikipedia for Solar System",
      );
      await s.graceRoutineClick(
        (el) => el.targetSelector?.includes("searchButton") === true || (el.tag === "button" && /^search$/iu.test(elementLabel(el))),
        "Submit Wikipedia search",
      );
      await s.waitForUrlMatch(/\/wiki\/Special:Search\?search=/u);

      await s.graceRoutineClick(
        (el) => /^solar system$/iu.test(elementLabel(el)) && el.href?.includes("/wiki/Solar_System") === true,
        "Open Solar System article",
      );
      await s.waitForUrlMatch(/\/wiki\/Solar_System$/u);
      await expect.poll(async () => (await fetchTwinState(twin)).state.currentArticle).toBe("Solar_System");

      await s.graceRoutineClick(
        (el) => /^outer solar system$/iu.test(elementLabel(el)) && el.href?.includes("#Outer_Solar_System") === true,
        "Jump to Outer Solar System TOC section",
      );
      await expect.poll(async () => (((await fetchTwinState(twin)).state.tocJumps as unknown[]) ?? []).length).toBeGreaterThanOrEqual(1);

      await s.graceRoutineClick(
        (el) => el.targetSelector?.includes("custom-font-size-value-2") === true || (el.type === "radio" && /^large$/iu.test(elementLabel(el))),
        "Toggle Wikipedia text size to Large",
      );
      await expect.poll(async () => (await fetchTwinState(twin)).state.textSize).toBe("large");
      expect(await verifyTwinTask(twin, "wikipedia-search-read-toc-textsize")).toBe(true);

      await s.graceRoutineClick(
        (el) => el.targetSelector?.includes("pt-login-2") === true || (el.tag === "a" && /^log in$/iu.test(elementLabel(el))),
        "Open Wikipedia login page",
      );
      await s.waitForUrlMatch(/Special:UserLogin/u);
      await s.page.waitForSelector("#wpName1");

      const loginObs = await s.observe();
      s.verifyLoginAssistToolbar(loginObs, "Wikipedia");

      await s.page.fill("#wpName1", twin.site.DEFAULT_CREDENTIALS.username);
      await s.page.fill("#wpPassword1", twin.site.DEFAULT_CREDENTIALS.password);
      await s.gracePointAndPersonTap(
        (el) => el.targetSelector?.includes("wpLoginAttempt") === true || (el.tag === "button" && /^log in$/iu.test(elementLabel(el))),
        {
          expectedConsequence: "PersonOnly",
          title: "Tap Log in",
          screenshotName: "qa-08-wikipedia-login-ring",
          verifyUncommittedBeforeTap: async () => {
            expect((await fetchTwinState(twin)).state.signedIn).toBe(false);
          },
        },
      );
      await expect.poll(async () => (await fetchTwinState(twin)).state.signedIn).toBe(true);

      await s.graceRoutineClick(
        (el) => /^solar system$/iu.test(elementLabel(el)) && el.href?.includes("/wiki/Solar_System") === true,
        "Re-open Solar System article while logged in",
      );
      await s.waitForUrlMatch(/\/wiki\/Solar_System$/u);

      await s.graceRoutineClick(
        (el) => el.targetSelector?.includes("ca-watch") === true || /add this page to your watchlist/iu.test(elementLabel(el)),
        "Add Solar System to watchlist",
      );
      await expect
        .poll(async () => (((await fetchTwinState(twin)).state.watchlist as string[]) ?? []).includes("Solar_System"))
        .toBe(true);

      await s.graceRoutineClick(
        (el) => el.targetSelector?.includes("pt-watchlist-2") === true || /^watchlist\b/iu.test(elementLabel(el)),
        "Open Wikipedia Watchlist",
      );
      await s.waitForUrlMatch(/\/wiki\/Special:Watchlist$/u);
      await s.screenshot("qa-08b-wikipedia-watchlist");

      await s.gracePointAndPersonTap(
        (el) => el.targetSelector?.includes("pt-logout") === true || (el.tag === "button" && /^log out$/iu.test(elementLabel(el))),
        {
          expectedConsequence: "PersonOnly",
          title: "Tap Log out",
          verifyUncommittedBeforeTap: async () => {
            expect((await fetchTwinState(twin)).state.signedIn).toBe(true);
          },
        },
      );
      await expect.poll(async () => (await fetchTwinState(twin)).state.signedIn).toBe(false);
      expect(await verifyTwinTask(twin, "wikipedia-login-watchlist-logout")).toBe(true);
      await s.assertCleanEnd();
    } finally {
      await s.close();
    }
  }, 45_000);
});
