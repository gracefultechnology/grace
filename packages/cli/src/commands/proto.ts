import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Browser, Page } from "playwright";
import { defineCommand, type CommandResult } from "../runner.ts";
import { protoMeta } from "./descriptors.ts";

export const CAMILLA_SHA256 = "4b3a080c8a8683fdc65edc22095a7dce73d2c36f5f0ce26c649b86e0cc0124c2";
export const CAMILLA_CHANGED = "Camilla's prototype changed: review her change, then re-pin.";

export const protoPaths = {
  camilla: "prototype/Grace Prototype.html",
  layer: "prototype/layer",
  out: "prototype/Grace Redesign Prototype.html",
  tokens: "packages/design-system/tokens.json",
} as const;

const CLOSURE_END = "})();";
const PAGE_END = "</body></html>";
const STYLE_OPEN = '<style id="grace-layer">';
const SCRIPT_CLOSE = "</script>\n";

export interface LayerModule {
  readonly name: string;
  readonly source: string;
}

export interface LayerSources {
  readonly exportLine: string;
  readonly css: string;
  readonly core: string;
  readonly modules: readonly LayerModule[];
  readonly tokens: unknown;
}

export interface ByteDifference {
  readonly offset: number;
  readonly line: number;
  readonly column: number;
  readonly expected: string;
  readonly actual: string;
}

export interface CheckOutcome {
  readonly name: string;
  readonly ok: boolean;
  readonly detail: string;
}

export interface BuildReport {
  readonly camillaSha: string;
  readonly layerBytes: number;
  readonly modules: readonly string[];
  readonly out: string;
}

export interface CheckReport {
  readonly camillaSha: string;
  readonly out: string;
  readonly checks: readonly CheckOutcome[];
  readonly shots: readonly string[];
}

type Subcommand = "build" | "check";

export function parseProtoArgs(positionals: readonly string[]): Subcommand | undefined {
  const [first, ...rest] = positionals;
  return rest.length === 0 && (first === "build" || first === "check") ? first : undefined;
}

const sha256 = (bytes: Uint8Array): string => crypto.createHash("sha256").update(bytes).digest("hex");

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cssVariables(prefix: string, group: unknown): readonly string[] {
  if (!isRecord(group)) return [];
  return Object.entries(group).flatMap(([name, value]) => (typeof value === "string" ? [`--gx-${prefix}${name}:${value}`] : []));
}

export function layerStyle(tokens: unknown, css: string): string {
  const root = isRecord(tokens) ? tokens : {};
  const lightColor = isRecord(root.color) ? root.color.light : undefined;
  const darkColor = isRecord(root.color) ? root.color.dark : undefined;
  const motion = isRecord(root.motion) ? root.motion : {};
  const variables = [
    ...cssVariables("", lightColor),
    ...cssVariables("r-", root.rounded),
    ...cssVariables("font-", root.font),
    ...cssVariables("duration-", motion.duration),
    ...cssVariables("ease-", motion.ease),
    ...(typeof root.radius === "string" ? [`--gx-radius:${root.radius}`] : []),
  ];
  const darkVariables = cssVariables("", darkColor);
  const darkBlocks = darkVariables.length > 0
    ? [
        `.dark,[data-theme="dark"]{${darkVariables.join(";")}}`,
        `@media (prefers-color-scheme:dark){:root:not(.light):not([data-theme="light"]){${darkVariables.join(";")}}}`,
      ]
    : [];
  return [`:root{${variables.join(";")}}`, ...darkBlocks, css.trim()].join("\n");
}

function browserDomainLibrary(): string {
  const license = fs.readFileSync(new URL(import.meta.resolve("tldts/LICENSE")), "utf8");
  const code = fs.readFileSync(new URL(import.meta.resolve("tldts/dist/index.cjs.min.js")), "utf8").replace(/^\/\/# sourceMappingURL=.*$/m, "");
  return `/*! tldts\n${license} */\nconst {getDomain} = (function(exports){\n${code}\nreturn exports;\n})({});\n`;
}

export function layerScript(core: string, modules: readonly LayerModule[]): string {
  const wrapped = modules.map(
    ({ name, source }) =>
      `if(window.LAYER){try{(function(LAYER,G){\n${name === "shortcuts" ? browserDomainLibrary() : ""}${source.trim()}\n})(window.LAYER,window.GraceCore);}catch(error){window.LAYER.problems.push(${JSON.stringify(`module ${name}: `)}+error.message);console.error(error);}}`,
  );
  return [core.trim(), ...wrapped, "if(window.LAYER)window.LAYER.start();"].join("\n");
}

function closureEndIndex(camilla: string): number {
  const lines = camilla.split("\n");
  const ends = lines.flatMap((line, index) => (line === CLOSURE_END ? [index] : []));
  const [end] = ends;
  if (ends.length !== 1 || end === undefined || lines[end - 1] !== "render();" || lines[end + 1] !== "</script>") {
    throw new Error(`${CAMILLA_CHANGED} Expected one line "${CLOSURE_END}" between "render();" and "</script>"; found ${ends.length}.`);
  }
  return lines.slice(0, end).reduce((offset, line) => offset + line.length + 1, 0);
}

export function assemble(camilla: string, parts: { readonly exportLine: string; readonly style: string; readonly script: string }): string {
  const exportLine = parts.exportLine.trim();
  if (exportLine.includes("\n")) throw new Error("prototype/layer/export.js must be one line.");
  for (const [name, text] of [["layer.css", parts.style], ["the layer script", parts.script]] as const) {
    if (/<\/(style|script)/i.test(text)) throw new Error(`${name} contains a closing </style> or </script> tag.`);
  }
  if (!camilla.endsWith(PAGE_END)) throw new Error(`${CAMILLA_CHANGED} Expected the file to end with ${PAGE_END}.`);
  const at = closureEndIndex(camilla);
  const withExport = `${camilla.slice(0, at)}${exportLine}\n${camilla.slice(at)}`;
  const body = withExport.slice(0, withExport.length - PAGE_END.length);
  const pager = `<nav id="gx-home-pages" aria-label="Home pages" data-story='spec/app/shell.md, "Story: Reach everyday tasks from Home"' data-quint="chooseHomePage"></nav>`;
  return `${body}${STYLE_OPEN}\n${parts.style}\n</style>\n${pager}\n<script id="grace-layer">\n${parts.script}\n${SCRIPT_CLOSE}${PAGE_END}`;
}

export function reduceToCamilla(built: string, exportLine: string): string {
  const line = `${exportLine.trim()}\n`;
  const exportAt = built.indexOf(line);
  const withoutExport = exportAt < 0 ? built : built.slice(0, exportAt) + built.slice(exportAt + line.length);
  const styleAt = withoutExport.lastIndexOf(STYLE_OPEN);
  const tail = `${SCRIPT_CLOSE}${PAGE_END}`;
  if (styleAt < 0 || !withoutExport.endsWith(tail)) return withoutExport;
  return withoutExport.slice(0, styleAt) + PAGE_END;
}

export function firstDifference(expected: Uint8Array, actual: Uint8Array): ByteDifference | null {
  const length = Math.min(expected.length, actual.length);
  let offset = 0;
  while (offset < length && expected[offset] === actual[offset]) offset += 1;
  if (offset === length && expected.length === actual.length) return null;
  const before = Buffer.from(expected.subarray(0, offset)).toString("utf8");
  const lines = before.split("\n");
  const snippet = (bytes: Uint8Array) => Buffer.from(bytes.subarray(offset, offset + 60)).toString("utf8");
  return { offset, line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1, expected: snippet(expected), actual: snippet(actual) };
}

export function readLayerSources(rootDir: string): LayerSources {
  const layer = path.join(rootDir, protoPaths.layer);
  const moduleDir = path.join(layer, "modules");
  const modules = fs.existsSync(moduleDir)
    ? fs
        .readdirSync(moduleDir)
        .filter((file) => file.endsWith(".js"))
        .sort()
        .map((file) => ({ name: file.replace(/\.js$/, ""), source: fs.readFileSync(path.join(moduleDir, file), "utf8") }))
    : [];
  return {
    exportLine: fs.readFileSync(path.join(layer, "export.js"), "utf8"),
    css: fs.readFileSync(path.join(layer, "layer.css"), "utf8"),
    core: fs.readFileSync(path.join(layer, "core.js"), "utf8"),
    modules,
    tokens: JSON.parse(fs.readFileSync(path.join(rootDir, protoPaths.tokens), "utf8")) as unknown,
  };
}

export function readCamilla(rootDir: string): string {
  const file = path.join(rootDir, protoPaths.camilla);
  if (!fs.existsSync(file)) throw new Error(`${protoPaths.camilla} is missing.`);
  const bytes = fs.readFileSync(file);
  if (sha256(bytes) !== CAMILLA_SHA256) throw new Error(CAMILLA_CHANGED);
  const text = bytes.toString("utf8");
  if (!Buffer.from(text, "utf8").equals(bytes)) throw new Error(`${protoPaths.camilla} is not valid UTF-8.`);
  return text;
}

export function buildPrototype(camilla: string, sources: LayerSources): string {
  return assemble(camilla, {
    exportLine: sources.exportLine,
    style: layerStyle(sources.tokens, sources.css),
    script: layerScript(sources.core, sources.modules),
  });
}

function build(rootDir: string): CommandResult<BuildReport> {
  const camilla = readCamilla(rootDir);
  const sources = readLayerSources(rootDir);
  const built = buildPrototype(camilla, sources);
  const out = path.join(rootDir, protoPaths.out);
  fs.writeFileSync(out, built);
  const report: BuildReport = {
    camillaSha: CAMILLA_SHA256,
    layerBytes: Buffer.byteLength(built) - Buffer.byteLength(camilla),
    modules: sources.modules.map(({ name }) => name),
    out,
  };
  return { ok: true, data: report, lines: [`Built ${out} (${report.layerBytes} layer bytes; modules: ${report.modules.join(", ") || "none"})`] };
}

export function checkBytes(camilla: string, built: string, sources: LayerSources): readonly CheckOutcome[] {
  const reduced = reduceToCamilla(built, sources.exportLine);
  const difference = firstDifference(Buffer.from(camilla, "utf8"), Buffer.from(reduced, "utf8"));
  const fresh = buildPrototype(camilla, sources) === built;
  const forbidden = [sources.core, sources.css, ...sources.modules.map(({ source }) => source)].join("\n").match(/\b911\b|\bSOS\b|emergenc/i);
  const fixedName = hardCodedHerName(sources);
  return [
    {
      name: "byteEquality",
      ok: difference === null,
      detail:
        difference === null
          ? "Removing the export line and the appended layer gives Camilla's file byte for byte."
          : `Differs from Camilla's file at byte ${difference.offset} (line ${difference.line}, column ${difference.column}): expected ${JSON.stringify(difference.expected)}, found ${JSON.stringify(difference.actual)}.`,
    },
    { name: "fresh", ok: fresh, detail: fresh ? "The built file matches the current layer sources." : "The built file is stale: run pnpm cli proto build." },
    { name: "ownerWordsInSources", ok: forbidden === null, detail: forbidden === null ? "No 911, SOS or emergency in the layer sources." : `The layer sources contain "${forbidden[0]}".` },
    { name: "herNameFromPairing", ok: fixedName === null, detail: fixedName === null ? "Every Companion line names her through LAYER.her(), the name Susan chose at pairing." : `${fixedName} hard-codes "Mom": build it from LAYER.her() or LAYER.herPossessive().` },
  ];
}

const PAIRING_NAME_DEFAULT = /callsHer: 'Mom'|NAME_CHOICES = /;
const FAMILY_VIDEO_CAPTIONS = /captions: \[/;

function hardCodedHerName(sources: LayerSources): string | null {
  const files = [{ name: "core", source: sources.core }, ...sources.modules];
  for (const { name, source } of files) {
    const index = source.split("\n").findIndex((line) => /\bMom\b/.test(line) && !FAMILY_VIDEO_CAPTIONS.test(line) && !(name === "companion" && PAIRING_NAME_DEFAULT.test(line)));
    if (index >= 0) return `${name}.js:${index + 1}`;
  }
  return null;
}

const VIEWPORT = { width: 1700, height: 1100 };
const SETTLE_MS = 450;
const CARD_CORNER = { x: 40, y: 40 };
const STRAY_TOAST = /isn.t part of this prototype/;

interface ProbePage {
  readonly page: Page;
  readonly errors: string[];
}

async function openPage(browser: Browser, url: string, fixedTime?: Date): Promise<ProbePage> {
  const page = await browser.newPage({ viewport: VIEWPORT });
  if (fixedTime) await page.clock.install({ time: fixedTime });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    let turn = 0;
    const answers = [
      { working: null, action: "open_site", fill: null, say: "", guide: null, chips: [] },
      { working: null, action: "open_site", fill: null, say: "", guide: null, chips: [] },
      { working: null, action: "none", fill: null, say: "Okay.", guide: null, chips: [] },
    ];
    Object.defineProperty(window, "claude", {
      value: { use: () => Promise.resolve({ json: () => Promise.resolve(answers[Math.min(turn++, answers.length - 1)]) }) },
    });
  });
  await page.goto(url);
  await page.waitForTimeout(900);
  return { page, errors };
}

type JourneyView = "exact" | "camillaParts";

async function journeySnapshot(page: Page, view: JourneyView): Promise<string> {
  return page.evaluate((onlyCamillaParts) => {
    const visible = (id: string) => {
      const element = document.getElementById(id);
      return !!element && !element.hidden;
    };
    const words = (element: Element | null) => element?.textContent?.replace(/\s+/g, " ").trim() ?? "";
    const camillaPart = (selector: string) => {
      const element = document.querySelector(selector);
      if (!element) return "";
      const copy = element.cloneNode(true) as Element;
      copy.querySelectorAll('[class*="gx-"], [data-ax^="gx-"], [id^="gx"], [data-gx-ride]').forEach((part) => part.remove());
      return words(copy);
    };
    const text = (selector: string) => (onlyCamillaParts ? camillaPart(selector) : words(document.querySelector(selector)));
    return JSON.stringify({
      home: visible("home"),
      browser: visible("bwin"),
      app: visible("awin"),
      header: text("#ahdr"),
      appPage: onlyCamillaParts ? camillaPart("#apg") : (document.getElementById("apg")?.innerHTML ?? ""),
      site: text("#pg"),
      notice: text("#axBan"),
      cards: onlyCamillaParts ? "" : [...document.querySelectorAll("#home .lc")].map((card) => card.getAttribute("aria-label")).join("|"),
    });
  }, view === "camillaParts");
}

async function camillaJourney(page: Page, view: JourneyView): Promise<readonly string[]> {
  const snapshots: string[] = [await journeySnapshot(page, view)];
  const step = async (run: () => Promise<void>) => {
    await run();
    await page.waitForTimeout(SETTLE_MS);
    snapshots.push(await journeySnapshot(page, view));
  };
  await step(() => page.click('#home .lc[data-app="Calendar"]', { position: CARD_CORNER }));
  await step(() => page.click('#ahdr [data-ax="caladd"]'));
  await step(async () => {
    await page.fill('[data-axin="title"]', "Tea with Joan");
  });
  await step(() => page.click('#ahdr [data-ax="formsave"]'));
  await step(() => page.click('#ahdr [data-ax="close"]'));
  await step(() => page.click("#askB"));
  await step(async () => {
    await page.fill("#field", "Help me pay my Chase bill");
    await page.press("#field", "Enter");
    await page.getByText("Yes, open chase.com").click({ timeout: 20_000 });
    await page.waitForSelector('#pg [data-f="password"]', { timeout: 60_000 });
  });
  await step(async () => {
    await page.click('[data-f="password"]');
    for (const key of ["s", "e", "c", "r", "e", "t"]) await page.click(`#kb [data-k="${key}"]`);
  });
  for (const target of ['[data-act="signin"]', '[data-act="paycard"]', '[data-amt="statement"]']) await step(() => page.click(`#pg ${target}`));
  await step(async () => {
    await page.click('#pg [data-f="date"]');
    for (const key of ["123", "1", "2", "/", "1", "/", "2", "0", "2", "6", "GO"]) await page.click(`#kb [data-k="${key}"]`);
  });
  await step(() => page.click('#pg [data-act="continue"]'));
  await step(() => page.click('#pg [data-act="submit"]'));
  await step(() => page.click("#nbDown"));
  await step(() => page.click("#nbDown"));
  return snapshots;
}

const JOURNEY_RUNS = {
  layerOff: {
    query: "?layer=off",
    view: "exact",
    matches: (steps: number) => `With ?layer=off, ${steps} steps of her journey (Calendar, a new appointment, Chase to Payment scheduled, Wi-Fi off and on) match her file.`,
  },
  layerOn: {
    query: "",
    view: "camillaParts",
    matches: (steps: number) => `With the layer on, her parts of the same ${steps} steps (Calendar, a new appointment, Chase to Payment scheduled, Wi-Fi off and on) match her file.`,
  },
} as const satisfies Record<string, { readonly query: string; readonly view: JourneyView; readonly matches: (steps: number) => string }>;

async function journeyCheck(browser: Browser, camillaUrl: string, builtUrl: string, name: keyof typeof JOURNEY_RUNS): Promise<CheckOutcome> {
  const run = JOURNEY_RUNS[name];
  const camilla = await openPage(browser, camillaUrl);
  const built = await openPage(browser, `${builtUrl}${run.query}`);
  try {
    const [expected, actual] = await Promise.all([camillaJourney(camilla.page, run.view), camillaJourney(built.page, run.view)]);
    const paid = expected.some((snapshot) => snapshot.includes("Payment scheduled"));
    const differs = expected.findIndex((snapshot, index) => snapshot !== actual[index]);
    const errors = [...camilla.errors, ...built.errors];
    const ok = differs < 0 && paid && errors.length === 0;
    return {
      name,
      ok,
      detail: ok
        ? run.matches(expected.length)
        : differs >= 0
          ? `Step ${differs} differs from her file: expected ${expected[differs]}, found ${actual[differs]}.`
          : !paid
            ? "Her Chase journey never reached Payment scheduled."
            : `Page errors: ${errors.join("; ")}`,
    };
  } finally {
    await camilla.page.close();
    await built.page.close();
  }
}

interface HomeState {
  readonly shift: number;
  readonly page: number;
  readonly shifts: readonly number[];
  readonly compact: boolean;
  readonly view: string;
}

type HomeWindow = { GraceCore: { HM: { shift: number; cmp: boolean }; hmp: () => number[]; S: { view: string } } };

async function homeState(page: Page): Promise<HomeState> {
  return page.evaluate(() => {
    const core = (window as unknown as HomeWindow).GraceCore;
    const shifts = core.hmp();
    const shift = core.HM.shift;
    const pageIndex = shifts.reduce((best, at, index) => (Math.abs(at - shift) < Math.abs((shifts[best] ?? 0) - shift) ? index : best), 0);
    return { shift, page: pageIndex, shifts, compact: core.HM.cmp, view: core.S.view };
  });
}

async function waitForHomePage(page: Page, index: number): Promise<void> {
  await page.waitForFunction((target) => {
    const core = (window as unknown as HomeWindow).GraceCore;
    return core.HM.shift === core.hmp()[target];
  }, index, { timeout: 8000 });
}

async function goToPage(page: Page, index: number): Promise<void> {
  await page.evaluate((target) => (window as unknown as { GraceCore: { hmGo: (page: number) => void } }).GraceCore.hmGo(target), index);
  await waitForHomePage(page, index);
}

async function pageChecks(probe: ProbePage, shotsDir: string | undefined, shots: string[]): Promise<readonly CheckOutcome[]> {
  const { page } = probe;
  const failures: string[] = [];
  const expectPage = async (label: string, expected: number) => {
    await waitForHomePage(page, expected);
    const state = await homeState(page);
    if (state.page !== expected || Math.abs(state.shift - (state.shifts[expected] ?? -1)) > 2) failures.push(`${label}: expected page ${expected + 1}, saw page ${state.page + 1} at shift ${state.shift}`);
  };
  const first = await homeState(page);
  if (first.shifts.join(",") !== "0,495,990,1485,1980,2475,2970") failures.push(`page shifts are ${first.shifts.join(",")}`);
  const checkBinding = async (control: ReturnType<Page["getByRole"]>, action: string) => {
    if ((await control.getAttribute("data-story")) !== 'spec/app/shell.md, "Story: Reach everyday tasks from Home"' ||
      (await control.getAttribute("data-quint")) !== action) failures.push(`Missing Home binding for ${action}`);
  };
  const navigation = page.getByRole("navigation", { name: "Home pages" });
  await checkBinding(navigation, "chooseHomePage");
  const next = navigation.getByRole("button", { name: /^Next page:/ });
  const previous = navigation.getByRole("button", { name: /^(Previous page:|Back to the first page)/ });
  await checkBinding(next, "chooseHomePage");
  for (let index = 1; index < 7; index += 1) {
    await next.click();
    await expectPage(`arrow to page ${index + 1}`, index);
  }
  if (await page.getByRole("button", { name: /^(Delivery|Services)\b/ }).count()) failures.push("Home includes Delivery or Services navigation");
  const passwords = page.locator("#home .hgrid").getByRole("button", { name: /^Passwords\b/ });
  await checkBinding(passwords, "openSurface");
  const passwordBox = await passwords.boundingBox();
  const documentsBox = await page.locator("#home .hgrid").getByRole("button", { name: /^Documents\b/ }).boundingBox();
  if (!passwordBox || !documentsBox || Math.abs(passwordBox.height - documentsBox.height) > 2) failures.push("Passwords needs a full-height card");
  await checkBinding(previous, "chooseHomePage");
  for (let index = 5; index >= 0; index -= 1) {
    await previous.click();
    await expectPage(`back arrow to page ${index + 1}`, index);
  }
  const dot = navigation.getByRole("button", { name: /^Page 4 of 7:/ });
  await checkBinding(dot, "chooseHomePage");
  await dot.click();
  await expectPage("dot 4", 3);
  const grid = await page.locator("#home .hgrid").boundingBox();
  if (grid) {
    const y = grid.y + grid.height / 2;
    await page.mouse.move(grid.x + grid.width * 0.7, y);
    await page.mouse.down();
    await page.mouse.move(grid.x + grid.width * 0.45, y, { steps: 8 });
    await page.mouse.move(grid.x + grid.width * 0.3, y, { steps: 8 });
    await page.mouse.up();
    await expectPage("swipe to page 5", 4);
  }
  await page.click('#rail [data-rail="Home"]');
  await expectPage("rail Home", 0);
  await goToPage(page, 2);
  await page.evaluate(() => {
    const core = (window as unknown as { GraceCore: { openGrace: () => void; setExpanded: (value: boolean) => void } }).GraceCore;
    core.openGrace();
    core.setExpanded(false);
  });
  await page.waitForTimeout(900);
  const compact = await homeState(page);
  if (!compact.compact) failures.push("Grace compact did not make Home compact");
  if (compact.page !== 2) failures.push(`compact Home moved to page ${compact.page + 1}`);
  if (compact.shifts.join(",") !== "0,531,1062,1593,2124,2655,3186") failures.push(`compact page shifts are ${compact.shifts.join(",")}`);
  await page.evaluate(() => (window as unknown as { GraceCore: { hideGrace: () => void } }).GraceCore.hideGrace());
  await page.waitForTimeout(900);
  const back = await homeState(page);
  if (back.compact || back.page !== 2) failures.push(`closing Grace left page ${back.page + 1} (compact ${String(back.compact)})`);
  const peeks: string[] = [];
  for (let index = 0; index < 6; index += 1) {
    await goToPage(page, index);
    const peek = await page.evaluate((pageIndex) => {
      const layer = (window as unknown as { LAYER: { pages: readonly { cards: readonly string[] }[] } }).LAYER;
      const next = layer.pages[pageIndex + 1]?.cards.at(-1);
      const element = document.querySelector(`#home .hgrid > .lc[data-app="${next === "photos" ? "Files" : next}"]`);
      const view = document.querySelector("#home .hgrid");
      if (!element || !view) return 0;
      const scale = view.getBoundingClientRect().width / (view as HTMLElement).offsetWidth;
      return Math.round((view.getBoundingClientRect().right - element.getBoundingClientRect().left) / scale);
    }, index);
    peeks.push(String(peek));
    if (peek < 30 || peek > 90) failures.push(`page ${index + 1} peek is ${peek}px`);
    if (shotsDir) {
      const file = path.join(shotsDir, `home-${index + 1}.png`);
      await page.locator("#device").screenshot({ path: file });
      shots.push(file);
    }
  }
  if (shotsDir) {
    await goToPage(page, 6);
    const file = path.join(shotsDir, "home-7.png");
    await page.locator("#device").screenshot({ path: file });
    shots.push(file);
    await goToPage(page, 0);
  }
  return [
    {
      name: "homeStops",
      ok: failures.length === 0,
      detail: failures.length === 0 ? `Arrows, dots, swipe and rail Home reach stops 1 to 7 (8 with ?calling=1). Compact mode keeps the position. Peeks measure ${peeks.join(", ")}px.` : failures.join("; "),
    },
  ];
}

async function deadCardCheck(probe: ProbePage): Promise<CheckOutcome> {
  const { page } = probe;
  const ids = await page.evaluate(() => [...new Set((window as unknown as { LAYER: { pages: readonly { cards: readonly string[] }[] } }).LAYER.pages.slice(1).flatMap((entry) => entry.cards))]);
  const dead: string[] = [];
  const defaults = [
    ["YouTube: Videos", "Spotify: Music", "Instacart: Delivery", "Uber: Rides"],
    ["TaskRabbit: Home Services", "Facebook: Social", "Instagram: Social", "Wikipedia: Encyclopedia"],
  ];
  for (const [index] of defaults.entries()) {
    if (!ids.includes(`shortcuts-${index}`)) dead.push(`shortcuts-${index}`);
  }
  for (const id of ids) {
    const index = await page.evaluate((cardId) => (window as unknown as { LAYER: { pages: readonly { cards: readonly string[] }[] } }).LAYER.pages.findIndex((entry) => entry.cards.includes(cardId)), id);
    const card = page.locator(`#home .hgrid > .lc[data-app="${id === "photos" ? "Files" : id}"]`);
    if (id.startsWith("shortcuts-")) {
      await goToPage(page, index);
      const shortcuts = card.locator('[data-quint="openShortcut"]:not([inert] *)');
      const names = defaults[Number(id.slice("shortcuts-".length))];
      if (!names || await shortcuts.count() !== names.length) {
        dead.push(id);
        continue;
      }
      for (const [position, name] of names.entries()) {
        await goToPage(page, index);
        const tile = card.getByRole("button", { name, exact: true }).and(shortcuts.nth(position));
        const target = name.slice(0, name.indexOf(":")).toLowerCase();
        if (await tile.count() !== 1 || await tile.getAttribute("data-story") !== 'spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"') {
          dead.push(name);
          continue;
        }
        await tile.click();
        if ((await homeState(page)).view !== "browser" || await page.locator("#pg [data-gx-site]").getAttribute("data-gx-site") !== target) dead.push(name);
        await page.click('#rail [data-rail="Home"]');
      }
      continue;
    }
    await goToPage(page, index);
    await card.click({ position: CARD_CORNER });
    await page.waitForTimeout(250);
    const state = await homeState(page);
    const toast = (await page.locator("#toast").textContent()) ?? "";
    if (state.view === "home" || STRAY_TOAST.test(toast)) dead.push(id);
    await page.click('#rail [data-rail="Home"]');
    await page.waitForTimeout(250);
  }
  return { name: "noDeadCards", ok: dead.length === 0, detail: dead.length === 0 ? `Each of ${ids.length} new cards opens its app.` : `These cards open nothing: ${dead.join(", ")}` };
}

async function ownerRulesCheck(probe: ProbePage): Promise<CheckOutcome> {
  const found = await probe.page.evaluate(() => {
    const visible = document.body.innerText.match(/\b911\b|\bSOS\b|emergenc/i);
    const unmarked = document.querySelectorAll("[data-final]:not([data-t])").length;
    const problems = (window as unknown as { LAYER: { problems: readonly string[] } }).LAYER.problems;
    return { visible: visible ? visible[0] : null, unmarked, problems: [...problems] };
  });
  const issues = [
    ...(await probe.page.locator('#home [data-app="video"], .gx-cp [data-ax="gx-cp-call"], .gx-cp [data-ax="gx-cp-see"]').count() > 0 ? ["Calling controls visible before opt-in"] : []),
    ...(found.visible ? [`visible text contains "${found.visible}"`] : []),
    ...(found.unmarked ? [`${found.unmarked} final-action buttons have no data-t`] : []),
    ...found.problems.map((problem) => `layer problem: ${problem}`),
    ...probe.errors.map((error) => `page error: ${error}`),
  ];
  return { name: "ownerRules", ok: issues.length === 0, detail: issues.length === 0 ? "No 911, SOS or emergency on screen; final buttons carry data-t; no layer problems or page errors." : issues.join("; ") };
}

async function mirrorCheck(browser: Browser, url: string): Promise<CheckOutcome> {
  const enabled = new URL(url);
  enabled.searchParams.set("calling", "1");
  enabled.searchParams.set("remoteControl", "1");
  const probe = await openPage(browser, enabled.href);
  const { page } = probe;
  const see = page.getByRole("switch", { name: /^Can see my screen/ });
  const control = page.getByRole("switch", { name: /^Can control my screen/ });
  await page.click('#rail [data-rail="Settings"]');
  await page.click('#apg [data-ax="spage:People who help"]');
  await page.click('#apg [data-ax="gx-people-open:Susan"]');
  if (await see.getAttribute("aria-checked") !== "false" || await control.getAttribute("aria-checked") !== "false") {
    throw new Error("Screen sharing permissions must start off");
  }
  await see.click();
  await page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true }).click();
  if (await see.getAttribute("aria-checked") !== "true" || await control.getAttribute("aria-checked") !== "false") {
    throw new Error("Susan needs viewing permission without control");
  }
  const notice = page.locator("#screen").getByRole("status").filter({ hasText: "Susan can see your screen" });
  await notice.getByRole("button", { name: "Close", exact: true }).click();
  await notice.waitFor({ state: "hidden" });
  await page.click('#rail [data-rail="Home"]');
  for (const selector of ['.gx-cp [data-ax="gx-cp-call"]', '[data-ax="gx-call-answer"]', '.gx-cp [data-ax="gx-cp-see"]', '[data-ax="gx-share-yes"]']) {
    await probe.page.locator(selector).first().click();
    await probe.page.waitForTimeout(SETTLE_MS * 2);
  }
  await page.locator("#gxCpMirror").waitFor({ state: "visible" });
  if (await page.locator('.gx-cp [data-ax="gx-cp-take"]').count() !== 0) throw new Error("View-only access unexpectedly offered control");
  const { onlyTablet, onlyMirror } = await probe.page.evaluate(() => {
    const shown = (root: Node) => {
      const found = new Set<string>();
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent?.trim() ?? "";
        const box = node.parentElement?.getBoundingClientRect();
        if (text && !/^\d+:\d\d$/.test(text) && box && box.width > 0 && box.height > 0) found.add(text);
      }
      return found;
    };
    const mirror = document.getElementById("gxCpMirror")?.shadowRoot;
    const screenEl = document.getElementById("screen");
    if (!mirror || !screenEl) throw new Error("Sharing did not open both the tablet and its mirror");
    const tablet = shown(screenEl);
    const copy = shown(mirror);
    if (copy.size === 0 || tablet.size === 0) throw new Error("An empty screen cannot verify sharing");
    return { onlyTablet: [...tablet].filter((text) => !copy.has(text)), onlyMirror: [...copy].filter((text) => !tablet.has(text)) };
  });
  await probe.page.close();
  const ok = onlyTablet.length === 0 && onlyMirror.length === 0 && probe.errors.length === 0;
  return { name: "mirror", ok, detail: ok ? "With a share on, Susan's mirror shows the same text as Margaret's screen." : `Only on the tablet: ${onlyTablet.join(" / ") || "none"}; only in the mirror: ${onlyMirror.join(" / ") || "none"}` };
}

async function medicineTimesCheck(browser: Browser, url: string): Promise<CheckOutcome> {
  const probe = await openPage(browser, url, new Date(2026, 11, 14, 7, 5, 0));
  const scenario = probe.page.getByRole("button", { name: /^(?:Pills are due|Reminder is due)$/ });
  const legacy = (await scenario.textContent())?.trim() === "Pills are due";
  const read = () => probe.page.evaluate(() => {
    type Plan = { id: string; title: string; kind?: string; times: readonly number[]; medIds?: readonly string[] };
    type Source = { plans: () => readonly Plan[]; today: () => readonly { id: string; state: string }[] };
    const reminders = (window as unknown as { LAYER: { need: (name: string) => Source } }).LAYER.need("reminders");
    const all = reminders.plans();
    const medicine = all.filter((plan) => plan.kind === "Medicine");
    const clashes = medicine.flatMap((plan, i) => medicine.slice(i + 1).filter((other) =>
      other.medIds?.some((id) => plan.medIds?.includes(id)) &&
      other.times.some((at) => plan.times.some((time) => Math.abs(at - time) < 120))
    ).map((other) => `${plan.title} and ${other.title}`));
    return {
      medicine: medicine.length,
      clashes,
      ids: all.map((plan) => plan.id),
      occurrences: reminders.today().map((row) => row.id),
    };
  });
  await scenario.click();
  const first = await read();
  const sheet = probe.page.locator("#gxSheet");
  await sheet.getByRole("heading").first().waitFor();
  await scenario.click();
  const second = await read();
  const issues = [
    ...first.clashes, ...second.clashes,
    ...(legacy && second.medicine === 0 ? ["No medicine plans were exercised"] : []),
    ...(first.ids.length === 0 || first.occurrences.length === 0 ? ["No reminder was exercised"] : []),
    ...(new Set(second.ids).size !== second.ids.length || new Set(second.occurrences).size !== second.occurrences.length ||
      first.ids.join("|") !== second.ids.join("|") || first.occurrences.join("|") !== second.occurrences.join("|") ? ["Repeated delivery changed the scheduled reminders"] : []),
    ...probe.errors,
  ];
  await probe.page.close();
  return { name: "medicineTimes", ok: issues.length === 0, detail: issues.length ? issues.join(", ") : legacy
    ? "Two alerts leave no overlapping medicine times."
    : "Two alerts leave the same general reminder plans and occurrences. No medicine-specific scenario was available." };
}

async function nextStepsCheck(probe: ProbePage): Promise<CheckOutcome> {
  const views = await probe.page.evaluate(() => {
    const layer = (window as unknown as { LAYER: { nextStepViews: () => readonly string[] } }).LAYER;
    return [...layer.nextStepViews()];
  });
  const missing: string[] = [];
  for (const id of views) {
    if (id === "Files") continue;
    await probe.page.evaluate((viewId) => {
      const layer = (window as unknown as { LAYER: { open: (id: string) => void } }).LAYER;
      const core = (window as unknown as { GraceCore: { S: { view: string }; render: () => void } }).GraceCore;
      core.S.view = viewId;
      core.render();
      layer.open(viewId);
    }, id);
    await probe.page.waitForTimeout(250);
    const { step, shown } = await probe.page.evaluate(() => {
      const layer = (window as unknown as { LAYER: { nextStepHere: () => string } }).LAYER;
      const visible = [...document.querySelectorAll<HTMLElement>("#screen button, #screen [data-t], #screen [data-ax], #screen [data-b]")]
        .filter((element) => element.getClientRects().length)
        .flatMap((element) => [element.textContent ?? "", element.getAttribute("aria-label") ?? ""])
        .map((label) => label.replace(/\s+/g, " ").trim())
        .filter((label) => label.length > 1);
      return { step: layer.nextStepHere(), shown: visible };
    });
    for (const [, named] of step.matchAll(/\b[Tt]ap ([A-Z][^,.;]*)/g)) {
      if (!shown.some((label) => named === label || named.startsWith(`${label} `))) missing.push(`${id}: "Tap ${named}"`);
    }
  }
  await probe.page.evaluate(() => {
    const core = (window as unknown as { GraceCore: { S: { view: string }; render: () => void } }).GraceCore;
    core.S.view = "home";
    core.render();
  });
  return { name: "nextSteps", ok: missing.length === 0, detail: missing.length === 0 ? "Every button Grace names in a next step is on that screen." : `Named but not on screen: ${missing.join("; ")}` };
}

const POINTED_ASKS = ["Pay my Chase bill", "Scan a paper", "Refill my pills", "Book a ride to the doctor", "Order groceries", "Show my Chase password"] as const;

async function pointedTargetsCheck(browser: Browser, url: string): Promise<CheckOutcome> {
  const hidden: string[] = [];
  for (const asked of POINTED_ASKS) {
    const page = await browser.newPage({ viewport: VIEWPORT });
    await page.goto(url);
    await page.waitForTimeout(900);
    await page.click("#askB");
    await page.waitForFunction(() => !(document.getElementById("simGo") as HTMLButtonElement).disabled, null, { timeout: 8000 });
    await page.evaluate((text) => {
      const field = document.getElementById("simText") as HTMLTextAreaElement;
      field.value = text;
      field.dispatchEvent(new Event("input", { bubbles: true }));
      (document.getElementById("simGo") as HTMLButtonElement).click();
    }, asked);
    const ringed = await page.waitForFunction(() => [...document.querySelectorAll(".gring")].some((ring) => ring.getBoundingClientRect().width > 0), null, { timeout: 8000 }).then(() => true, () => false);
    const hit = ringed && await page.waitForFunction(() => {
      const ring = [...document.querySelectorAll(".gring")].find((element) => element.getBoundingClientRect().width > 0);
      if (!ring) return false;
      const box = ring.getBoundingClientRect();
      const under = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      const target = under?.closest<HTMLElement>("[data-t]");
      return Boolean(target?.dataset.t && document.getElementById("apg")?.contains(target));
    }, null, { timeout: 8000 }).then(() => true, (error: unknown) => {
      if (error instanceof Error && error.name === "TimeoutError") return false;
      throw error;
    });
    if (!hit) hidden.push(`"${asked}" ${ringed ? "points at something covered" : "points at nothing"}`);
    await page.close();
  }
  return { name: "pointedTargets", ok: hidden.length === 0, detail: hidden.length === 0 ? `Each of ${POINTED_ASKS.length} pointed targets is on top where Grace points.` : hidden.join("; ") };
}

async function calendarShots(browser: Browser, camillaUrl: string, builtUrl: string, shotsDir: string, shots: string[]): Promise<void> {
  for (const [name, url] of [["camilla", camillaUrl], ["layer", builtUrl], ["layer-off", `${builtUrl}?layer=off`]] as const) {
    const probe = await openPage(browser, url);
    const home = path.join(shotsDir, `home-1-${name}.png`);
    await probe.page.locator("#device").screenshot({ path: home });
    await probe.page.click('#home .lc[data-app="Calendar"]', { position: CARD_CORNER });
    await probe.page.waitForTimeout(SETTLE_MS);
    const calendar = path.join(shotsDir, `calendar-${name}.png`);
    await probe.page.locator("#device").screenshot({ path: calendar });
    shots.push(home, calendar);
    await probe.page.close();
  }
}

async function check(rootDir: string, shotsDir: string | undefined): Promise<CommandResult<CheckReport>> {
  const camilla = readCamilla(rootDir);
  const sources = readLayerSources(rootDir);
  const out = path.join(rootDir, protoPaths.out);
  if (!fs.existsSync(out)) return { ok: false, message: `${protoPaths.out} is missing: run pnpm cli proto build.`, exitCode: 1 };
  const checks: CheckOutcome[] = [...checkBytes(camilla, fs.readFileSync(out, "utf8"), sources)];
  const shots: string[] = [];
  if (checks.every(({ ok }) => ok)) {
    if (shotsDir) fs.mkdirSync(shotsDir, { recursive: true });
    const { chromium } = await import("playwright");
    const browser = await chromium.launch();
    const camillaUrl = pathToFileURL(path.join(rootDir, protoPaths.camilla)).href;
    const builtUrl = pathToFileURL(out).href;
    try {
      checks.push(await journeyCheck(browser, camillaUrl, builtUrl, "layerOff"));
      checks.push(await journeyCheck(browser, camillaUrl, builtUrl, "layerOn"));
      const probe = await openPage(browser, builtUrl);
      checks.push(...(await pageChecks(probe, shotsDir, shots)));
      checks.push(await deadCardCheck(probe));
      checks.push(await ownerRulesCheck(probe));
      checks.push(await nextStepsCheck(probe));
      await probe.page.close();
      checks.push(await pointedTargetsCheck(browser, builtUrl));
      checks.push(await medicineTimesCheck(browser, builtUrl));
      checks.push(await mirrorCheck(browser, builtUrl));
      if (shotsDir) await calendarShots(browser, camillaUrl, builtUrl, shotsDir, shots);
    } finally {
      await browser.close();
    }
  }
  const report: CheckReport = { camillaSha: CAMILLA_SHA256, out, checks, shots };
  const lines = checks.map(({ name, ok, detail }) => `${ok ? "ok  " : "FAIL"} ${name}: ${detail}`);
  if (checks.every(({ ok }) => ok)) return { ok: true, data: report, lines };
  return { ok: false, message: lines.filter((line) => line.startsWith("FAIL")).join("\n"), exitCode: 1, data: report };
}

export const protoCommand = defineCommand({
  ...protoMeta,
  run: async ({ flags, positionals }, ctx) => {
    const subcommand = parseProtoArgs(positionals);
    if (subcommand === undefined) return { ok: false, message: `Usage: ${protoMeta.usage}`, exitCode: 2 };
    if (subcommand === "build") {
      if (flags.shots !== undefined) return { ok: false, message: `--shots belongs to check. Usage: ${protoMeta.usage}`, exitCode: 2 };
      return build(ctx.rootDir);
    }
    return check(ctx.rootDir, flags.shots === undefined ? undefined : path.resolve(ctx.cwd, flags.shots));
  },
});
