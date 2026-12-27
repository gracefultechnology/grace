import fs from "node:fs";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";
import type { Browser, BrowserContext, Locator, Page } from "playwright";
import { chromium, expect } from "playwright/test";
import type { Site } from "./apps.ts";
import { playVideo, stillProblem, type Filmed, type Footage, type Period, type Shot } from "./footage.ts";
import { devices, type Device, type Expectation, type Scene, type Step, type Steps, type Target } from "./scenes.ts";

const STEP_TIMEOUT_MS = 30_000;
const EFFECT_TIMEOUT_MS = 5_000;
const PROBE_TIMEOUT_MS = 2_000;
const MIN_COVER = 0.8;
const MAX_STILL_PAGES = 12;
const MORNING_HOUR = 10;
const DWELL_MS = 1_000;
const VIDEO_TOLERANCE_SECONDS = 2;

interface OutputFile {
  readonly file: string;
  readonly bytes: number;
}

interface Picture extends Shot {
  readonly published: boolean;
}

interface Still extends OutputFile {
  readonly takenAtSeconds: number;
}

interface Video extends OutputFile {
  readonly seconds: number | null;
  readonly frames: number | null;
}

interface Failure {
  readonly step: number | null;
  readonly action: string;
  readonly message: string;
}

interface StepResult {
  readonly step: number;
  readonly action: string;
  readonly startedAtSeconds: number;
  readonly proved: boolean;
  readonly filmed: boolean;
}

export interface TakeResult {
  readonly device: Device;
  readonly timezoneId: string;
  readonly video: Video | null;
  readonly stills: readonly Still[];
  readonly steps: readonly StepResult[];
  readonly failures: readonly Failure[];
  readonly blocked: readonly string[];
  readonly unserved: readonly string[];
}

export interface TakeRequest {
  readonly browser: Browser;
  readonly device: Device;
  readonly site: Pick<Site, "origin" | "blocked" | "unserved">;
  readonly opens: Expectation;
  readonly alive: Target;
  readonly sceneId: string;
  readonly title: string;
  readonly kind: Exclude<Scene["kind"], "unfilmable">;
  readonly steps: Steps;
  readonly outDir: string;
  readonly workDir: string;
  readonly signal?: AbortSignal;
  readonly stepTimeoutMs?: number;
  readonly dwellMs?: number;
}

const kindNotes: Readonly<Record<TakeRequest["kind"], string>> = {
  live: "Real app logic, recorded from a local build.",
  demoData: "Demo data. No real call, message, order or payment is made.",
  staged: "Staged with demo data. Each device is recorded separately; the two apps are not connected.",
};

export function morningZone(utcHour: number): string {
  const ahead = MORNING_HOUR - utcHour;
  const offset = ahead < -12 ? ahead + 24 : ahead;
  return `Etc/GMT${offset > 0 ? "-" : "+"}${String(Math.abs(offset))}`;
}

export function launchBrowser(device: Device): Promise<Browser> {
  const { width, height } = devices[device].viewport;
  return chromium.launch({
    handleSIGINT: false,
    handleSIGTERM: false,
    handleSIGHUP: false,
    args: [
      `--window-size=${String(width)},${String(height)}`,
      "--disable-quic",
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
      "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
      "--mute-audio",
    ],
  });
}

function describeTarget(target: Target): string {
  const own = target.by === "role" ? `${target.role} ${String(target.name ?? "")}` : target.by === "text" ? `text ${String(target.text)}` : `label ${target.label}`;
  return `${own.trim()}${target.beside === undefined ? "" : ` beside ${target.beside}`}${target.in ? ` in ${describeTarget(target.in)}` : ""}`;
}

function describeExpectation(expectation: Expectation): string {
  if (expectation.state === "appears") return `page appears ${expectation.scheme}`;
  const total = expectation.state === "count" ? ` ${String(expectation.count)}` : "";
  return `${describeTarget(expectation.target)} is ${expectation.state}${total}`;
}

function describeStep(step: Step): string {
  switch (step.kind) {
    case "press":
      return `press ${describeTarget(step.target)}${step.times === undefined ? "" : ` ${String(step.times)} times`}, then ${describeExpectation(step.then)}`;
    case "fill":
      return `fill ${describeTarget(step.target)}`;
    case "wait":
      return `wait until ${describeExpectation(step.then)}`;
    case "verify":
      return `verify ${describeExpectation(step.that)}`;
    case "swipe":
      return `swipe left, then ${describeExpectation(step.then)}`;
    case "restart":
      return "restart the app";
    case "scheme":
      return `switch to ${step.scheme} mode`;
    case "still":
      return `still ${step.name}`;
    default: {
      const _exhaustive: never = step;
      return _exhaustive;
    }
  }
}

function pick(scope: Page | Locator, target: Target): Locator {
  switch (target.by) {
    case "role":
      return scope.getByRole(target.role, target.name === undefined ? {} : { name: target.name, exact: typeof target.name === "string" });
    case "text":
      return scope.getByText(target.text, { exact: typeof target.text === "string" });
    case "label":
      return scope.getByLabel(target.label, { exact: true });
    default: {
      const _exhaustive: never = target;
      return _exhaustive;
    }
  }
}

function locate(page: Page, target: Target): Locator {
  const scope = target.in ? locate(page, target.in) : page;
  const area = target.beside === undefined
    ? scope
    : scope.locator("div").filter({ has: page.getByText(target.beside, { exact: true }) }).filter({ has: pick(page, target) }).last();
  return pick(area, target).filter({ visible: true });
}

interface Clip {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

async function measure(page: Page, clip?: Clip): Promise<{ readonly dark: boolean; readonly contrast: number }> {
  const shot = await page.screenshot();
  return page.evaluate(async ({ encoded, clip }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${encoded}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = clip?.width ?? image.width;
    canvas.height = clip?.height ?? image.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("the browser cannot read its own pixels");
    context.drawImage(image, -(clip?.x ?? 0), -(clip?.y ?? 0));
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    let total = 0;
    let lowest = 255;
    let highest = 0;
    for (let at = 0; at < data.length; at += 4) {
      const light = (data[at] ?? 0) * 0.2126 + (data[at + 1] ?? 0) * 0.7152 + (data[at + 2] ?? 0) * 0.0722;
      total += light;
      lowest = Math.min(lowest, light);
      highest = Math.max(highest, light);
    }
    return { dark: total / (data.length / 4) < 128, contrast: highest - lowest };
  }, { encoded: shot.toString("base64"), clip });
}

async function pageScheme(page: Page): Promise<"light" | "dark"> {
  return (await measure(page)).dark ? "dark" : "light";
}

async function frame(target: Locator): Promise<Clip | string> {
  return target.evaluate((element, opaque) => {
    const clipped = [...document.querySelectorAll("*")].filter((box) => /^(?:hidden|clip)$/.test(getComputedStyle(box).overflowY));
    const shown = () => {
      const box = element.getBoundingClientRect();
      const visible = { left: Math.max(0, box.left), top: Math.max(0, box.top), right: Math.min(innerWidth, box.right), bottom: Math.min(innerHeight, box.bottom) };
      let node: Element | null = element;
      while (node && getComputedStyle(node).position !== "fixed") {
        node = node.parentElement;
        if (!node || node === document.body || node === document.documentElement) break;
        if (getComputedStyle(node).overflowX === "visible") continue;
        const limit = node.getBoundingClientRect();
        visible.left = Math.max(visible.left, limit.left);
        visible.top = Math.max(visible.top, limit.top);
        visible.right = Math.min(visible.right, limit.right);
        visible.bottom = Math.min(visible.bottom, limit.bottom);
      }
      const width = Math.max(0, visible.right - visible.left);
      const height = Math.max(0, visible.bottom - visible.top);
      return { x: visible.left, y: visible.top, width, height, ratio: (width * height) / Math.max(1, box.width * box.height) };
    };
    const strongest = (painted: string) => Math.max(0, ...[...painted.matchAll(/(rgba?|oklab|oklch|lab|lch|color)\(([^()]*)\)/g)].map(([, space, parts = ""]) => {
      const alpha = /\/\s*([\d.]+)/.exec(parts)?.[1] ?? (space === "rgba" ? parts.split(",")[3] : undefined);
      return alpha === undefined ? 1 : Number(alpha);
    }));
    const paints = (box: Element) => [undefined, "::before", "::after"].some((pseudo) => {
      const style = getComputedStyle(box, pseudo);
      if (style.visibility !== "visible" || (pseudo !== undefined && style.content === "none")) return false;
      if (style.backgroundImage.includes("url(") || style.backdropFilter !== "none") return true;
      return Math.max(strongest(style.backgroundColor), strongest(style.backgroundImage)) * Number(style.opacity) >= opaque;
    }) || /^(?:img|svg|canvas|video|iframe|object|embed)$/i.test(box.tagName) || box.closest("svg") !== null || [...box.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
    const covering = (x: number, y: number) => {
      const solid = document.elementFromPoint(x, y);
      const reachable = new CSSStyleSheet();
      reachable.replaceSync("*, ::before, ::after { pointer-events: auto !important }");
      const sheets = [...document.adoptedStyleSheets];
      document.adoptedStyleSheets = [...sheets, reachable];
      const stack = document.elementsFromPoint(x, y);
      document.adoptedStyleSheets = sheets;
      const own = stack.findIndex((box) => element.contains(box));
      const above = own < 0 ? stack.filter((box) => !box.contains(element)) : stack.slice(0, own);
      const cover = above.find(paints) ?? (solid && (element.contains(solid) || solid.contains(element)) ? undefined : solid ?? document.documentElement);
      return cover === undefined ? undefined : `covered by ${cover.outerHTML.slice(0, 120)}`;
    };
    const look = () => {
      let opacity = 1;
      for (let node: Element | null = element; node; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
      if (opacity < 0.3) return "invisible";
      const clip = shown();
      if (clip.ratio < 0.9 || clip.width < 1 || clip.height < 1) return "outside what the camera shows";
      return covering(clip.x + clip.width / 2, clip.y + clip.height / 2) ?? { x: Math.ceil(clip.x), y: Math.ceil(clip.y), width: Math.max(1, Math.floor(clip.width - 1)), height: Math.max(1, Math.floor(clip.height - 1)) };
    };
    const first = look();
    if (typeof first !== "string") return first;
    const before = clipped.map((box) => ({ box, top: box.scrollTop, left: box.scrollLeft }));
    element.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    for (const { box, top, left } of before) box.scrollTo({ top, left, behavior: "instant" });
    return look();
  }, MIN_COVER, { timeout: PROBE_TIMEOUT_MS });
}

async function onCamera(page: Page, target: Locator, state: string): Promise<string> {
  const clip = await frame(target);
  if (typeof clip === "string") return clip;
  const { dark, contrast } = await measure(page, clip);
  if (contrast < 24) return "invisible";
  return state === "filled" && !dark ? "not filled" : "on camera";
}

async function holds(page: Page, expectation: Expectation): Promise<boolean> {
  if (expectation.state === "appears") return (await pageScheme(page)) === expectation.scheme;
  const target = locate(page, expectation.target);
  const total = await target.count();
  switch (expectation.state) {
    case "seen":
      return total > 0;
    case "gone":
      return total === 0;
    case "count":
      return total === expectation.count;
    case "enabled":
      return total === 1 && (await target.isEnabled({ timeout: PROBE_TIMEOUT_MS }));
    case "disabled":
      return total === 1 && (await target.isDisabled({ timeout: PROBE_TIMEOUT_MS }));
    case "checked":
      return total === 1 && (await target.isChecked({ timeout: PROBE_TIMEOUT_MS }));
    case "current":
      return total === 1 && /^(?:true|page)$/.test((await target.getAttribute("aria-current", { timeout: PROBE_TIMEOUT_MS })) ?? "");
    case "filled":
      return total === 1 && (await onCamera(page, target, "filled")) === "on camera";
    default: {
      const _exhaustive: never = expectation;
      return _exhaustive;
    }
  }
}

async function prove(page: Page, expectation: Expectation, timeout: number): Promise<void> {
  if (expectation.state === "appears") {
    await expect.poll(() => pageScheme(page), { timeout }).toBe(expectation.scheme);
    return;
  }
  const { state } = expectation;
  const target = locate(page, expectation.target);
  const name = describeTarget(expectation.target);
  const total = state === "gone" ? 0 : state === "count" ? expectation.count : 1;
  await expect(target, `${name} on the page`).toHaveCount(total, { timeout });
  switch (state) {
    case "gone":
      return;
    case "enabled":
      await expect(target).toBeEnabled({ timeout });
      break;
    case "disabled":
      await expect(target).toBeDisabled({ timeout });
      break;
    case "checked":
      await expect(target).toBeChecked({ timeout });
      break;
    case "current":
      await expect(target).toHaveAttribute("aria-current", /^(?:true|page)$/, { timeout });
      break;
    case "seen":
    case "filled":
    case "count":
      break;
    default: {
      const _exhaustive: never = state;
      return _exhaustive;
    }
  }
  for (let index = 0; index < total; index += 1) {
    await expect.poll(() => onCamera(page, target.nth(index), state), { timeout, message: name }).toBe("on camera");
  }
}

async function refuseVacuous(page: Page, expectation: Expectation): Promise<void> {
  if (await holds(page, expectation)) throw new Error(`already true before the action: ${describeExpectation(expectation)}`);
}

async function shootTo(page: Page, file: string, shots: Picture[], published: boolean): Promise<void> {
  const from = Date.now();
  const at = shots.push({ file, from, to: from, published }) - 1;
  await page.screenshot({ path: file });
  shots[at] = { file, from, to: Date.now(), published };
}

async function captureStill(page: Page, stem: string, shots: Picture[], dwellMs: number): Promise<void> {
  const shoot = async () => {
    if (shots.length - already >= MAX_STILL_PAGES) throw new Error(`the page is longer than ${String(MAX_STILL_PAGES)} screens`);
    const file = `${stem}-${String(shots.length - already + 1)}.png`;
    await shootTo(page, file, shots, true);
    await page.waitForTimeout(dwellMs / 2);
  };
  const already = shots.length;
  const handle = await page.evaluateHandle(() => {
    const visible = (element: Element) => {
      const box = element === document.scrollingElement ? new DOMRect(0, 0, innerWidth, innerHeight) : element.getBoundingClientRect();
      const left = Math.max(0, box.left);
      const top = Math.max(0, box.top);
      const width = Math.min(innerWidth, box.right) - left;
      const height = Math.min(innerHeight, box.bottom) - top;
      const front = width > 0 && height > 0 && element.contains(document.elementFromPoint(left + width / 2, top + height / 2));
      return front ? width * height : 0;
    };
    return [...document.querySelectorAll("*")]
      .filter((element) => element.scrollHeight > element.clientHeight + 1
        && (element === document.scrollingElement || /^(?:auto|scroll)$/.test(getComputedStyle(element).overflowY)))
      .map((element) => ({ element, area: visible(element) }))
      .filter(({ area }) => area > 0)
      .sort((a, b) => b.area - a.area)[0]?.element ?? null;
  });
  const scroller = handle.asElement();
  if (!scroller) return shoot();
  const start = await scroller.evaluate((element) => element.scrollTop);
  let top = 0;
  let previous = -1;
  for (;;) {
    const view = await scroller.evaluate((element, offset) => {
      element.scrollTo({ top: offset, behavior: "instant" });
      return { top: element.scrollTop, height: element.clientHeight, total: element.scrollHeight };
    }, top);
    if (view.top <= previous) throw new Error("the page stopped scrolling before its end");
    await page.waitForTimeout(dwellMs / 2);
    await shoot();
    if (view.top + view.height >= view.total - 1) break;
    previous = view.top;
    top = view.top + Math.floor(view.height * 0.7);
  }
  await scroller.evaluate((element, offset) => {
    element.scrollTo({ top: offset, behavior: "instant" });
  }, start);
}

type Proof = (timeout: number) => Promise<void>;

async function act(page: Page, step: Exclude<Step, { readonly kind: "still" }>, request: TakeRequest, timeout: number): Promise<Proof> {
  const shows = (expectation: Expectation): Proof => (limit) => prove(page, expectation, limit);
  const effect = Math.min(timeout, EFFECT_TIMEOUT_MS);
  switch (step.kind) {
    case "press": {
      await refuseVacuous(page, step.then);
      const target = locate(page, step.target);
      for (let pressed = 0; pressed < (step.times ?? 1); pressed += 1) {
        await expect(target, describeTarget(step.target)).toHaveCount(1, { timeout });
        await target.click({ timeout });
      }
      await prove(page, step.then, effect);
      return shows(step.then);
    }
    case "swipe": {
      await refuseVacuous(page, step.then);
      const { width, height } = devices[request.device].viewport;
      await page.mouse.move(width * 0.8, height / 2);
      await page.mouse.down();
      await page.mouse.move(width * 0.2, height / 2, { steps: 20 });
      await page.mouse.up();
      await prove(page, step.then, effect);
      return shows(step.then);
    }
    case "fill": {
      const field = locate(page, step.target);
      await expect(field, describeTarget(step.target)).toHaveCount(1, { timeout });
      if ((await field.inputValue({ timeout })) === step.value) throw new Error("the field already held this value");
      await field.fill(step.value, { timeout });
      const filled: Proof = async (limit) => {
        await expect(field).toHaveValue(step.value, { timeout: limit });
        await prove(page, { state: "seen", target: step.target }, limit);
      };
      await filled(effect);
      return filled;
    }
    case "wait":
      await refuseVacuous(page, step.then);
      await prove(page, step.then, step.timeoutMs);
      return shows(step.then);
    case "verify":
      await prove(page, step.that, timeout);
      return shows(step.that);
    case "restart":
      await page.goto(request.site.origin, { timeout });
      await prove(page, request.opens, timeout);
      return shows(request.opens);
    case "scheme": {
      const appears: Expectation = { state: "appears", scheme: step.scheme };
      await refuseVacuous(page, appears);
      await page.emulateMedia({ colorScheme: step.scheme });
      await prove(page, appears, timeout);
      return shows(appears);
    }
    default: {
      const _exhaustive: never = step;
      return _exhaustive;
    }
  }
}

function hidesTarget(step: Step): boolean {
  return (step.kind === "press" || step.kind === "swipe" || step.kind === "wait") && step.then.state === "gone";
}

async function isolate(context: BrowserContext, { origin, blocked }: TakeRequest["site"], failures: Failure[]): Promise<Page> {
  await context.exposeBinding("reportBlocked", (_, what: unknown) => {
    blocked.add(String(what));
  });
  await context.addInitScript({
    content: `for (const name of ["RTCPeerConnection", "webkitRTCPeerConnection", "WebTransport"]) {
      globalThis[name] = function () { void globalThis.reportBlocked(name); throw new Error(name + " is blocked"); };
    }`,
  });
  const page = await context.newPage();
  context.on("page", (popup) => {
    blocked.add(`a new window at ${popup.url()}`);
  });
  context.on("requestfailed", (request) => {
    const url = URL.parse(request.url());
    if (url && /^https?:$/.test(url.protocol) && url.origin !== origin) blocked.add(url.href);
  });
  page.on("pageerror", (error) => {
    failures.push({ step: null, action: "page error", message: error.message });
  });
  page.on("console", (message) => {
    if (message.type() === "error") failures.push({ step: null, action: "console error", message: message.text() });
  });
  const session = await context.newCDPSession(page);
  await session.send("Page.enable");
  session.on("Page.frameRequestedNavigation", ({ url }) => {
    if (URL.parse(url)?.origin !== origin) blocked.add(url);
  });
  return page;
}

function firstLines(error: unknown): string {
  const message = stripVTControlCharacters(error instanceof Error ? error.message : String(error));
  return message.split("\n").map((line) => line.trim()).filter((line) => line !== "").slice(0, 8).join(" | ");
}

function outputFile(outDir: string, file: string): OutputFile {
  return { file: path.relative(outDir, file), bytes: fs.existsSync(file) ? fs.statSync(file).size : 0 };
}

async function saveVideo(page: Page | undefined, base: string, request: TakeRequest, filmed: Filmed, failures: Failure[]): Promise<Video | null> {
  try {
    const recorded = await page?.video()?.path();
    if (recorded === undefined || !fs.existsSync(recorded)) throw new Error("no video was written");
    let footage: Footage | null = null;
    if (failures.length === 0) {
      try {
        footage = await playVideo(request.browser, recorded, filmed, request.signal);
      } catch (error: unknown) {
        failures.push({ step: null, action: "play video", message: firstLines(error) });
      }
    }
    const file = failures.length > 0 ? `${base}.failed.webm` : `${base}.webm`;
    fs.renameSync(recorded, file);
    return { ...outputFile(request.outDir, file), seconds: footage?.seconds ?? null, frames: footage?.frames ?? null };
  } catch (error: unknown) {
    failures.push({ step: null, action: "save video", message: firstLines(error) });
    return null;
  }
}

interface Film {
  readonly firstAfter: (time: number) => number;
  readonly lagMs: () => number;
}

async function watchFrames(page: Page): Promise<Film> {
  const times: number[] = [];
  let lagMs = 0;
  await page.screencast.start({
    onFrame: ({ timestamp }) => {
      times.push(timestamp);
      lagMs = Math.max(lagMs, Date.now() - timestamp);
    },
  });
  return { firstAfter: (time) => times.find((at) => at >= time) ?? Infinity, lagMs: () => lagMs };
}

function finalStill(outDir: string, { file, from }: Shot, shownAt: number, failed: boolean): Still {
  const kept = failed && fs.existsSync(file) ? file.replace(/\.png$/, ".failed.png") : file;
  if (kept !== file) fs.renameSync(file, kept);
  return { ...outputFile(outDir, kept), takenAtSeconds: (from - shownAt) / 1000 };
}

export async function recordTake(request: TakeRequest): Promise<TakeResult> {
  const { browser, device, site, opens, alive, sceneId, title, kind, steps, outDir, workDir, signal, stepTimeoutMs: timeout = STEP_TIMEOUT_MS, dwellMs = DWELL_MS } = request;
  const { viewport, mobile } = devices[device];
  const base = path.join(outDir, `${sceneId}-${device}.${kind}`);
  const timezoneId = morningZone(new Date().getUTCHours());
  const failures: Failure[] = [];
  const shots: Picture[] = [];
  const loading: Period[] = [];
  const log: StepResult[] = [];
  let step: number | null = null;
  let action = `open ${device}`;
  let page: Page | undefined;
  let context: BrowserContext | undefined;
  let closing: Promise<void> | undefined;
  const close = () => (closing ??= context?.close());
  const interrupt = () => void close()?.catch(() => undefined);
  signal?.addEventListener("abort", interrupt, { once: true });
  site.blocked.clear();
  site.unserved.clear();
  const opened = Date.now();
  let film: Film | undefined;
  let shown = opened;
  let cardAt = opened;
  let finished = opened;
  const elapsed = () => (Date.now() - shown) / 1000;
  try {
    context = await browser.newContext({
      viewport,
      isMobile: mobile,
      hasTouch: mobile,
      colorScheme: "light",
      timezoneId,
      serviceWorkers: "block",
      proxy: { server: site.origin },
      recordVideo: { dir: workDir, size: viewport },
    });
    page = await isolate(context, site, failures);
    const current = page;
    film = await watchFrames(current);
    const { firstAfter, lagMs } = film;
    const carded = Date.now();
    await current.setContent(`<body style="margin:0;height:100vh;display:grid;place-content:center;gap:24px;padding:32px;box-sizing:border-box;font:600 24px system-ui;text-align:center">
      <div style="position:fixed;bottom:0;left:0;height:8px;background:black;animation:run ${String(dwellMs * 2)}ms linear infinite"></div><style>@keyframes run { from { width: 0 } to { width: 100% } }</style>
      <div>${sceneId} ${device}</div><div>${title}</div><div>${kindNotes[kind]}</div></body>`);
    await expect.poll(() => firstAfter(carded), { timeout, message: "the first frame is filmed" }).toBeLessThan(Infinity);
    cardAt = firstAfter(carded);
    shown = Date.now();
    await current.waitForTimeout(dwellMs * 2);
    let loads = 0;
    let expectedLoads = 1;
    current.on("request", (sent) => {
      if (sent.isNavigationRequest() && sent.frame() === current.mainFrame()) loads += 1;
    });
    const openedAt = Date.now();
    await current.goto(site.origin, { timeout });
    await prove(current, opens, timeout);
    loading.push({ from: openedAt, to: Date.now() });
    await current.waitForTimeout(dwellMs);
    let proof: Proof = (limit) => prove(current, opens, limit);
    for (const [index, next] of steps.entries()) {
      step = index + 1;
      action = describeStep(next);
      if (signal?.aborted) throw new Error("interrupted");
      const startedAtSeconds = elapsed();
      log.push({ step, action, startedAtSeconds, proved: false, filmed: false });
      if (next.kind === "restart") expectedLoads += 1;
      if (next.kind === "still") {
        await proof(EFFECT_TIMEOUT_MS);
        await captureStill(current, `${base}-${String(step).padStart(2, "0")}-${next.name}`, shots, dwellMs);
      } else {
        const from = Date.now();
        proof = await act(current, next, request, timeout);
        if (next.kind === "restart") loading.push({ from, to: Date.now() });
        await current.waitForTimeout(dwellMs);
      }
      await proof(EFFECT_TIMEOUT_MS);
      await expect(locate(current, alive), "the app is still running").toHaveCount(1, { timeout: EFFECT_TIMEOUT_MS });
      if (hidesTarget(next)) await prove(current, { state: "seen", target: alive }, EFFECT_TIMEOUT_MS);
      if (loads !== expectedLoads) throw new Error("the app was reloaded or left");
      if (next.kind !== "still") await shootTo(current, path.join(workDir, `${path.basename(base)}-${String(step).padStart(2, "0")}-after.png`), shots, false);
      log[index] = { step, action, startedAtSeconds, proved: true, filmed: false };
    }
    await current.waitForTimeout(dwellMs + lagMs());
    action = "end the take";
    await proof(EFFECT_TIMEOUT_MS);
    await shootTo(current, path.join(workDir, `${path.basename(base)}-end.png`), shots, false);
    finished = Date.now();
    await current.waitForTimeout(dwellMs + lagMs());
  } catch (error: unknown) {
    failures.push({ step, action, message: firstLines(error) });
  }
  try {
    await close();
  } catch (error: unknown) {
    failures.push({ step: null, action: "close page", message: firstLines(error) });
  }
  signal?.removeEventListener("abort", interrupt);
  const blocked = [...site.blocked];
  const unserved = [...site.unserved];
  if (blocked.length > 0) failures.push({ step: null, action: "stay on this device", message: `blocked ${blocked.join(", ")}` });
  if (unserved.length > 0) failures.push({ step: null, action: "serve the app", message: `no answer for ${unserved.join(", ")}` });
  for (const { file } of shots) {
    const problem = stillProblem(file, viewport);
    if (problem !== undefined) failures.push({ step: null, action: "save still", message: `${path.basename(file)} ${problem}` });
  }
  const filmed: Filmed = {
    ...viewport,
    atLeast: (finished - shown - (film?.lagMs() ?? 0)) / 1000,
    atMost: (Date.now() - opened) / 1000 + VIDEO_TOLERANCE_SECONDS,
    cardAt,
    shots,
    loads: loading,
  };
  const video = await saveVideo(page, base, request, filmed, failures);
  const stills = shots.filter(({ published }) => published).map((shot) => finalStill(outDir, shot, shown, failures.length > 0));
  return { device, timezoneId, video, stills, steps: log.map((entry) => ({ ...entry, filmed: entry.proved && failures.length === 0 })), failures, blocked, unserved };
}
