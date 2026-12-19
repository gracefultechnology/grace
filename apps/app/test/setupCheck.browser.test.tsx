// spec/app/setup.md, "Story: Set up my tablet"; spec/app/setup.md, "Inside a step, Grace follows the voice onboarding script"
import { registerPlugin } from "@capacitor/core";
import type { WiFiNetwork, WiFiPlugin } from "@elizaos/os-bridges";
import { ManagedRuntime, Schema } from "effect";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { commands, page, userEvent } from "vitest/browser";
import "../src/main.css";

const home: WiFiNetwork = { ssid: "Synthetic Home", bssid: "02:11:22:33:44:66", rssi: -50, frequency: 2412, capabilities: "", secured: true, security: "wpa2" };
const nearby: WiFiNetwork[] = [home, ...["Cafe", "Library", "Garden", "Studio"].map((place, at) => ({ ...home, ssid: `Synthetic ${place}`, bssid: `02:11:22:33:44:8${String(at)}`, rssi: -60 - at * 5 }))];
const tablet = { ssid: null as string | null, listening: 0, hears: true };
const wifi: WiFiPlugin = {
  checkPermissions: () => Promise.resolve({ location: "granted" }),
  requestPermissions: () => Promise.resolve({ location: "granted" }),
  getCapabilities: () => Promise.resolve({ sdk: 34, approvedJoin: true, internetPanel: true }),
  openInternetPanel: () => Promise.resolve(),
  getWifiState: () => Promise.resolve({ enabled: true, connected: tablet.ssid !== null, rssi: null }),
  getConnectedNetwork: () => Promise.resolve({ network: tablet.ssid === null ? null : home }),
  listAvailableNetworks: () => Promise.resolve({ networks: nearby }),
  connectToNetwork: () => Promise.resolve({ success: false }),
  disconnectFromNetwork: () => Promise.resolve({ success: true }),
  getConnectivity: () => Promise.resolve({ online: tablet.ssid !== null, validated: tablet.ssid !== null, captivePortal: false, ssid: tablet.ssid }),
  addNetworkWithApproval: () => Promise.reject(new Error("Grace joins networks herself")),
};
const device = {
  getDevice: () => Promise.reject(new Error("no display on a browser test")),
  setBrightness: () => Promise.resolve({}),
  setVolume: () => Promise.resolve({}),
  getWifiSignIn: () => Promise.resolve({ required: false, validated: tablet.ssid !== null, access: tablet.ssid === null ? [] : [home] }),
  joinWifi: (options: { ssid: string; password?: string }) => {
    if (options.password?.toLowerCase() !== "synthetic24") return Promise.resolve({ status: "wrongPassword" });
    tablet.ssid = options.ssid;
    return Promise.resolve({ status: "connected" });
  },
  turnOnWifi: () => Promise.resolve(),
  forgetWifi: () => Promise.resolve(),
  voiceStatus: () => Promise.resolve({ speaks: true, hears: tablet.hears }),
  speak: () => Promise.resolve({ done: true }),
  stopSpeaking: () => Promise.resolve(),
  listen: () => { tablet.listening += 1; return Promise.resolve(); },
  stopListening: () => Promise.resolve(),
  clearSpelled: () => Promise.resolve(),
  noteTap: () => Promise.resolve(),
  addListener: () => Promise.resolve({ remove: () => Promise.resolve() }),
};
const realPlay = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "play")?.value as (this: HTMLMediaElement) => Promise<void>;
afterEach(() => {
  vi.restoreAllMocks();
  tablet.hears = true;
});
registerPlugin("ElizaWiFi", { web: () => wifi });
registerPlugin("GraceDevice", { web: () => device });

const rule = { centre: 4, wordsAt: 200, listeningToAnswers: 16, tolerance: 3, minButton: 64, still: 2, navBottom: 752, bar: 440, above: [16, 24] as const };
const places: { line?: number } = {};
const typedOrList = new Set(["wifi", "password", "phone", "name"]);
type Result = { readonly step: string; readonly rule: string; readonly ok: boolean; readonly seen: string };

const overlay = () => document.querySelector(".fixed.inset-0.z-25");
const heading = () => overlay()?.querySelector("h1")?.textContent ?? "";
const shown = (element: Element) => {
  const style = getComputedStyle(element);
  return element.getBoundingClientRect().height > 0 && style.visibility !== "hidden" && Number(style.opacity) > 0.05;
};
const placeOf = (element: Element | null | undefined) => {
  let top = 0;
  for (let at = element instanceof HTMLElement ? element : null; at; at = at.offsetParent instanceof HTMLElement ? at.offsetParent : null) top += at.offsetTop;
  return top;
};
const listeningLine = () => [...(overlay()?.querySelectorAll("[role=status]") ?? [])].find((line) => /listening|Voice is off/u.test(line.textContent) && shown(line));
const lineText = () => listeningLine()?.textContent.trim() ?? "";
const probe = (className: string) => getComputedStyle(document.body.appendChild(Object.assign(document.createElement("div"), { className }))).backgroundColor;
const strokeOf = (className: string) => {
  const svg = document.body.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "svg"));
  const path = svg.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "path"));
  path.setAttribute("class", className);
  return getComputedStyle(path).stroke;
};

const aboveIt = (line: Element) => {
  const under = [...(overlay()?.querySelectorAll("form, [role=listitem]") ?? [])].find(shown);
  return under === undefined ? undefined : Math.round(under.getBoundingClientRect().top - line.getBoundingClientRect().bottom);
};

function measure() {
  const screen = overlay();
  const column = screen?.querySelector("[data-column]");
  const title = screen?.querySelector("h1");
  if (!screen || !column || !title) return undefined;
  const listening = listeningLine();
  const answers = [...column.querySelectorAll("input, [role=list] > *, [data-label], button")].filter(shown);
  const answerTops = answers.map((answer) => answer.getBoundingClientRect().top);
  const [primary, white] = [probe("bg-primary"), probe("bg-card")];
  const edge = strokeOf("stroke-primary/25");
  const listed = column.querySelector("input, [role=list]") !== null;
  const buttons = [...screen.querySelectorAll("button, label")].filter(shown).filter((element) => !(element.tagName === "BUTTON" && element.closest("label")));
  const cornerBottom = Math.max(0, ...buttons.filter((element) => element.textContent.trim() === "Skip").map((element) => element.getBoundingClientRect().bottom));
  return {
    wordsAt: Math.round(title.getBoundingClientRect().top),
    lineAt: listening && !listed ? Math.round(listening.getBoundingClientRect().top) : undefined,
    lineAbove: listening && listed ? aboveIt(listening) : undefined,
    listeningToAnswers: listening && answerTops.length > 0 && !listed ? Math.round(Math.min(...answerTops) - listening.getBoundingClientRect().bottom) : undefined,
    bar: Math.round(screen.querySelector("[aria-label='Set-up progress']")?.getBoundingClientRect().width ?? 0),
    bubbles: [...column.querySelectorAll("[data-label] svg path")].filter((path) => path.closest("[data-label]") !== null && shown(path.closest("[data-label]") ?? path)).map((path) => { const style = getComputedStyle(path); return { label: path.closest("[data-label]")?.getAttribute("data-label") ?? "", edged: style.stroke === edge && parseFloat(style.strokeWidth) === 2 && (style.strokeDasharray === "none" || style.strokeDasharray === "") }; }),
    cornerBottom: cornerBottom > 0 ? Math.round(cornerBottom) : undefined,
    buttons: buttons.map((element) => {
      const style = getComputedStyle(element);
      const box = element.getBoundingClientRect();
      const alpha = /\/\s*([\d.]+)\)|rgba\([^)]*,\s*([\d.]+)\)/u.exec(style.backgroundColor);
      const filled = !(alpha && Number(alpha[1] ?? alpha[2]) < 0.05);
      return {
        label: (element.textContent.trim() || element.getAttribute("aria-label") || "").slice(0, 30),
        height: Math.round(box.height),
        filled,
        primary: filled && style.backgroundColor === primary,
        white: filled && style.backgroundColor === white,
        edge: parseFloat(style.borderTopWidth),
        bubble: element.querySelector("svg path") !== null && element.querySelector("svg.lucide") === null,
        inColumn: column.contains(element),
        submit: element instanceof HTMLButtonElement && element.type === "submit",
        disabled: element instanceof HTMLButtonElement && element.disabled,
        bottom: Math.round(box.bottom),
        row: element.closest("[role=list]") !== null,
      };
    }),
  };
}

function iconsNow() {
  return [...(overlay()?.querySelectorAll("button, label") ?? [])].filter((element) => shown(element) && element.querySelector("svg.lucide") && !element.closest("[role=list]")).flatMap((element) => {
    const svg = element.querySelector<SVGSVGElement>("svg.lucide");
    const text = [element, ...element.querySelectorAll("*")].flatMap((node) => [...node.childNodes]).find((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
    if (!svg || !text) return [];
    const range = document.createRange();
    range.selectNodeContents(text);
    const [words, box] = [range.getBoundingClientRect(), svg.getBoundingClientRect()];
    const scale = box.width / 24;
    const stroke = parseFloat(svg.getAttribute("stroke-width") ?? "2") / 2;
    const ink = [...svg.children].filter((part) => part instanceof SVGGraphicsElement).map((part) => part.getBBox());
    const left = box.left + (Math.min(...ink.map((part) => part.x)) - stroke) * scale;
    const right = box.left + (Math.max(...ink.map((part) => part.x + part.width)) + stroke) * scale;
    return [{ label: text.textContent?.trim() ?? "", size: Math.round(box.width), gap: Math.round(box.left < words.left ? words.left - right : left - words.right) }];
  });
}

function judge(step: string, { moved, moments }: { moved: number; moments: readonly Moment[] }, check: (rule: string, ok: boolean, seen: string) => void) {
  const m = measure();
  if (!m) return check("screen found", false, "no set-up screen");
  check(`nothing moves (≤${String(rule.still)}px)`, moved <= rule.still, `${String(moved)}px`);
  const asks = moments.findIndex((moment) => moment.heading.trim().endsWith("?"));
  const early = [...new Set(moments.slice(0, asks >= 0 ? asks : moments.length - 1).filter((moment) => moment.answers).map((moment) => moment.heading))];
  check("answers come with the question, not before", early.length === 0, early.join(" | ") || "with the question");
  const arrives = moments.findIndex((moment) => moment.answers);
  if (arrives >= 0 && moments.some((moment) => moment.listening)) check("answers and listening line arrive together", moments[arrives]?.listening === true && !moments.some((moment) => moment.listening && !moment.answers), `${moments[arrives]?.heading ?? ""} (${moments[arrives]?.listening === true ? "with" : "without"} the line)`);
  const shows = moments.findIndex((moment) => moment.heading.startsWith("Here’s how writing looks"));
  if (step === "reading") check("the reading card comes with “Here’s how writing looks…” and stays", shows >= 0 && moments.every((moment, at) => moment.sample === at >= shows), moments.filter((moment, at) => moment.sample !== at >= shows).map((moment) => `${moment.heading} card=${String(moment.sample)}`).join(" | ") || "from “Here’s how” on");
  const icons = iconsNow();
  const offIcons = icons.filter((icon) => icon.size !== 28 || Math.abs(icon.gap - 12) > 1);
  if (icons.length > 0) check("button icons 28px, 12px from their word", offIcons.length === 0, (offIcons.length ? offIcons : icons).map((icon) => `${icon.label} ${String(icon.size)}px/${String(icon.gap)}px`).join(", "));
  check(`Grace’s words in their one place (${String(rule.wordsAt)}px from the top)`, Math.abs(m.wordsAt - rule.wordsAt) <= rule.centre, `${String(m.wordsAt)}px on “${heading()}”`);
  if (m.lineAbove !== undefined) check("the listening line right above the list or box", m.lineAbove >= rule.above[0] - rule.tolerance && m.lineAbove <= rule.above[1] + rule.tolerance, `${String(m.lineAbove)}px`);
  if (m.lineAt !== undefined) {
    places.line ??= m.lineAt;
    check(`the listening line in its one place (${String(places.line)}px)`, Math.abs(m.lineAt - places.line) <= rule.centre, `${String(m.lineAt)}px`);
  }
  check(`progress bar ${String(rule.bar)}px`, m.bar === rule.bar, `${String(m.bar)}px`);
  if (m.cornerBottom !== undefined) check(`lower nav ${String(800 - rule.navBottom)}px from the bottom`, m.cornerBottom === rule.navBottom, `${String(m.cornerBottom)}px`);
  const unedged = m.bubbles.filter((bubble) => !bubble.edged);
  if (m.bubbles.length > 0) check("answer bubbles edged like Back: primary 25%, 2px, no dashes", unedged.length === 0, unedged.map((bubble) => bubble.label).join(", ") || "all");
  if (m.listeningToAnswers !== undefined) check(`${String(rule.listeningToAnswers)}px listening → answers`, Math.abs(m.listeningToAnswers - rule.listeningToAnswers) <= rule.tolerance + 1, `${String(m.listeningToAnswers)}px`);
  const small = m.buttons.filter((button) => button.height < rule.minButton && !button.row);
  check(`every button ≥${String(rule.minButton)}px`, small.length === 0, small.map((button) => `${button.label} ${String(button.height)}px`).join(", ") || "all");
  const bare = m.buttons.filter((button) => !button.filled && !button.edge && !button.bubble && !button.row);
  check("every button bounded", bare.length === 0, bare.map((button) => button.label).join(", ") || "all");
  const wrongPrimary = m.buttons.filter((button) => button.primary && !button.submit);
  check("solid primary only for the step forward", wrongPrimary.length === 0, wrongPrimary.map((button) => button.label).join(", ") || "ok");
  const done = m.buttons.filter((button) => button.label === "Done");
  if (done.length > 0) check("Done solid, never off", done.every((button) => button.primary && !button.disabled), done.map((button) => `${button.primary ? "solid" : "pale"}${button.disabled ? " disabled" : ""}`).join());
  const frame = m.buttons.filter((button) => !button.inColumn && !button.bubble);
  const notOutlined = frame.filter((button) => button.filled || button.edge < 2);
  check("frame buttons outlined", notOutlined.length === 0, notOutlined.map((button) => button.label).join(", ") || "ok");
  const pages = m.buttons.filter((button) => /^(Previous|Next)$/u.test(button.label));
  if (pages.length > 0) check("page buttons white", pages.every((button) => button.white), pages.map((button) => button.label).join());
  if (typedOrList.has(step)) {
    const bubbles = m.buttons.filter((button) => button.bubble && button.inColumn);
    check("ways out in the corner, not the middle", bubbles.length === 0, bubbles.map((button) => button.label).join(", ") || "corner");
  }
  const cornerOff = m.buttons.filter((button) => !button.inColumn && m.cornerBottom !== undefined && button.bottom > 600 && button.bottom !== m.cornerBottom);
  check("corner buttons on one line", cornerOff.length === 0, cornerOff.map((button) => button.label).join(", ") || "ok");
  if (m.buttons.some((button) => button.label === "Skip")) check("no “Not now” beside Skip", !m.buttons.some((button) => button.label === "Not now"), "ok");
}

const pause = async (ms: number) => {
  const until = Date.now() + ms;
  await expect.poll(() => Date.now() >= until, { timeout: ms + 5000, interval: Math.min(ms, 50) }).toBe(true);
};

const answersNow = () => [...(overlay()?.querySelectorAll("[data-label], [role=listitem], form, h1 + * button") ?? [])].map((answer) => answer.getAttribute("data-label") ?? answer.tagName).join("|");
async function settle(from: string, ready: () => boolean) {
  let screenOf = "";
  const places: number[] = [];
  let listeningSince = 0;
  let quietOn = "";
  let quietSince = Date.now();
  const moments: Moment[] = [];
  for (const started = Date.now(); Date.now() - started < 90000; await pause(100)) {
    const words = heading();
    if (answersNow() === from || words === "") continue;
    if (answersNow() !== screenOf) [screenOf, places.length, moments.length] = [answersNow(), 0, 0];
    places.push(placeOf(overlay()?.querySelector("h1")));
    const answering = [...(overlay()?.querySelectorAll("[data-label]:not([data-label=Skip]), [role=list], form input") ?? [])].filter(placed);
    const sample = overlay()?.querySelector("[aria-label='Sample writing']");
    moments.push({ heading: words, answers: answering.length > 0, sample: sample !== null && sample !== undefined && placed(sample), listening: listeningLine() !== undefined });
    const audio = document.querySelector("audio");
    const now = `${words}|${String(audio?.paused ?? true)}`;
    if (now !== quietOn) [quietOn, quietSince] = [now, Date.now()];
    if (!ready()) continue;
    if (listeningLine() && listeningSince === 0) listeningSince = Date.now();
    if (listeningSince > 0 && Date.now() - listeningSince > 900) break;
    const answers = [...(overlay()?.querySelectorAll("[data-label], [role=listitem], form, button") ?? [])].some((element) => shown(element) && !element.closest("header") && /^(?!Back$)/u.test(element.textContent.trim()) && element.closest("[data-lifts], .absolute.right-16") !== null);
    if (listeningSince === 0 && (audio?.paused ?? true) && (answers || words === "Just say, “Hey Grace.”") && Date.now() - quietSince > 2500) break;
  }
  return { moved: places.length > 0 ? Math.max(...places) - Math.min(...places) : 0, moments };
}

const placed = (element: Element) => element.getBoundingClientRect().height > 0 && getComputedStyle(element).visibility !== "hidden";
type Moment = { readonly heading: string; readonly answers: boolean; readonly sample: boolean; readonly listening: boolean };
type Traced = { readonly heading: string; readonly place: number; readonly card: boolean; readonly list: boolean };
async function traceUntil(done: () => boolean) {
  const trace: Traced[] = [];
  for (const started = Date.now(); Date.now() - started < 30000 && !done(); await pause(40)) {
    const card = overlay()?.querySelector("[aria-label='Sample writing']");
    const moment = { heading: heading(), place: placeOf(overlay()?.querySelector("h1")), card: card !== null && card !== undefined && placed(card), list: overlay()?.querySelector("[role=list]") !== null };
    if (JSON.stringify(trace.at(-1)) !== JSON.stringify(moment)) trace.push(moment);
  }
  return trace;
}
async function breathing() {
  const dots = [...(listeningLine()?.querySelector("[aria-hidden]")?.children ?? [])];
  const shapes = new Set<string>();
  for (let at = 0; at < 12; at += 1) {
    shapes.add(dots.map((dot) => Math.round(dot.getBoundingClientRect().height * 2)).join(","));
    await pause(90);
  }
  return { dots: dots.length, shapes: shapes.size };
}

async function walk(online: boolean, journey: (step: Step, tools: Tools) => Promise<void>) {
  const { application } = await import("../src/app.vibe");
  const { mockNetworkReach, mount } = await import("./screen.tsx");
  await page.viewport(1280, 800);
  await mockNetworkReach()(online);
  let plays = 0;
  const slow = vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function playLate(this: HTMLMediaElement) {
    plays += 1;
    return pause(plays === 1 ? 1200 : 400).then(() => realPlay.call(this));
  });
  const results: Result[] = [];
  places.line = undefined;
  const script: Record<string, string[]> = {};
  const openings: string[] = [];
  const watch = new MutationObserver(() => {
    const words = heading();
    if (words && openings.at(-1) !== words && openings.length < 12) openings.push(words);
  });
  watch.observe(document.body, { subtree: true, childList: true, characterData: true });
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, onboarding: true }));
  await mount(runtime);
  const tap = (name: string | RegExp) => act(() => userEvent.click(page.getByRole("button", { name, exact: typeof name === "string" }), { timeout: 20000 }));
  const type = async (words: string) => {
    await act(() => userEvent.fill(page.getByRole("textbox"), words, { timeout: 10000 }));
    await tap("Done");
  };
  const seen = (name: string) => [...(overlay()?.querySelectorAll("button") ?? [])].some((button) => button.textContent.trim() === name && shown(button));
  const boxed = (words: string) => heading().toLowerCase().includes(words) && [...(overlay()?.querySelectorAll("form") ?? [])].some(shown);
  let last = "";
  const step: Step = async (name, ready, then) => {
    const settled = await settle(last, ready);
    await pause(600);
    judge(name, settled, (rule, ok, said) => results.push({ step: name, rule, ok, seen: said }));
    const statuses = [...(overlay()?.querySelectorAll("[role=status]") ?? [])].map((line) => line.textContent.trim()).filter(Boolean);
    const labels = [...(overlay()?.querySelectorAll("button, label") ?? [])].filter(shown).filter((element) => !(element.tagName === "BUTTON" && element.closest("label"))).map((element) => element.textContent.trim()).filter(Boolean);
    script[name] = [...new Set([...settled.moments.map((moment) => moment.heading), ...statuses, ...labels])];
    last = answersNow();
    await then();
  };
  await step("meet", () => seen("Yes"), async () => {
    results.push({ step: "meet", rule: "the first question teaches the line in full", ok: lineText() === "I’m listening. Say an answer, or tap one.", seen: lineText() || "no line" });
    const dots = await breathing();
    results.push({ step: "meet", rule: "the listening dots breathe while she is quiet", ok: dots.dots === 5 && dots.shapes > 3, seen: `${String(dots.dots)} dots, ${String(dots.shapes)} shapes` });
    const before = placeOf(overlay()?.querySelector("h1"));
    await tap("Yes");
    const trace = await traceUntil(() => heading().startsWith("Here’s how writing looks"));
    const good = trace.filter((moment) => moment.heading === "Good.");
    const firstGood = trace.findIndex((moment) => moment.heading === "Good.");
    const between = trace.slice(0, Math.max(0, firstGood)).filter((moment) => moment.heading !== "Can you hear me all right?" || Math.abs(moment.place - before) > rule.still);
    results.push({ step: "meet", rule: "“Good.” stays on “Can you hear me all right?”", ok: good.length > 0 && good.every((moment) => !moment.card), seen: good.length > 0 ? good.map((moment) => (moment.card ? "with the card" : "on the hearing screen"))[0] ?? "" : trace.map((moment) => moment.heading).join(" → ") });
    results.push({ step: "meet", rule: "after her tap the question stays put until “Good.” replaces it", ok: firstGood > 0 && between.length === 0, seen: between.map((moment) => `${moment.heading} ${String(moment.place)}px`).join(" | ") || "put" });
    results.push({ step: "meet", rule: "“Good.” takes the question’s place", ok: good.every((moment) => Math.abs(moment.place - before) <= rule.centre), seen: good.map((moment) => `${String(moment.place)}px vs ${String(before)}px`)[0] ?? "no Good." });
  });
  watch.disconnect();
  const question = openings.findIndex((words) => words.endsWith("?"));
  const intro = openings.findIndex((words) => words.includes("Grace"));
  results.push({ step: "opening", rule: "Grace says hello before any question", ok: openings[0] === "Hello.", seen: openings.join(" → ") });
  results.push({ step: "opening", rule: "she says who she is before she asks", ok: intro >= 0 && intro < question, seen: openings.join(" → ") });
  await step("reading", () => seen("That’s good") && heading().includes("easy to read"), async () => {
    await tap("That’s good");
    const trace = await traceUntil(() => overlay()?.querySelector("[role=list]") !== null && overlay()?.querySelector("[role=list]") !== undefined);
    const anyTime = trace.filter((moment) => moment.heading.startsWith("Any time"));
    results.push({ step: "reading", rule: "“Any time…” stays on the reading check, without the card", ok: anyTime.length > 0 && anyTime.every((moment) => !moment.card && !moment.list), seen: anyTime.length > 0 ? `${String(anyTime.filter((moment) => moment.card).length)} with the card` : trace.map((moment) => moment.heading).join(" → ") });
  });
  await journey(step, { tap, type, seen, boxed, results, script });
  results.push({ step: "voice", rule: "her recorded voice played, every sentence late", ok: plays > 0, seen: `${String(plays)} clips` });
  slow.mockRestore();
  return { results, script };
}

type Tools = { readonly tap: (name: string | RegExp) => Promise<void>; readonly type: (words: string) => Promise<void>; readonly seen: (name: string) => boolean; readonly boxed: (words: string) => boolean; readonly results: Result[]; readonly script: Readonly<Record<string, readonly string[]>> };
type Step = (name: string, ready: () => boolean, then: () => Promise<unknown>) => Promise<void>;
const Approved = Schema.Struct({ walks: Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Array(Schema.String))), written: Schema.Array(Schema.String) });
const approvedFile = "test/setupScript.approved.json";
const candidateFile = ".cache/setup-script.candidate.json";
const parsed = (text: string) => Schema.decodeUnknownSync(Approved)(JSON.parse(text));

async function writtenLines() {
  const source = await commands.readFile("src/setupScript.ts");
  const start = source.indexOf("export const nodes: Record<NodeId, Node> = {");
  const block = source.slice(start, source.indexOf("\n};\n", start));
  const inNodes = [...block.matchAll(/"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`/gu)].map((found) => found[1] ?? found[2] ?? "").filter((text) => /[A-Za-z]/u.test(text) && /[A-Z’'?.!,]/u.test(text) && /\s/u.test(text));
  const elsewhere = [...source.matchAll(/\bsay: "((?:[^"\\]|\\.)*)"/gu)].map((found) => found[1] ?? "");
  return [...new Set([...inNodes, ...elsewhere])].sort();
}

async function holdScript(walked: string, script: Readonly<Record<string, readonly string[]>>, results: Result[]) {
  const written = await writtenLines();
  const candidate = await commands.readFile(candidateFile).then(parsed, () => ({ walks: {}, written: [] }));
  await commands.writeFile(candidateFile, `${JSON.stringify({ walks: { ...candidate.walks, [walked]: script }, written }, null, 2)}\n`);
  const approved = await commands.readFile(approvedFile).then(parsed, () => undefined);
  if (!approved) {
    results.push({ step: "script", rule: "an approved script exists", ok: false, seen: "none yet: .cache/setup-script.candidate.json holds this walk; copy it to test/setupScript.approved.json only on the user’s sign-off" });
    return;
  }
  const linesOf = (walk: Readonly<Record<string, readonly string[]>>, lines: readonly string[]) => new Set([...Object.entries(walk).flatMap(([screen, shownThere]) => shownThere.map((line) => `${screen} shows: ${line}`)), ...lines.map((line) => `written: ${line}`)]);
  const was = linesOf(approved.walks[walked] ?? {}, approved.written);
  const is = linesOf(script, written);
  for (const line of was) if (!is.has(line)) results.push({ step: "script", rule: "line removed or changed", ok: false, seen: line });
  for (const line of is) if (!was.has(line)) results.push({ step: "script", rule: "line added or changed", ok: false, seen: line });
  results.push({ step: "script", rule: "every line matches the approved script", ok: true, seen: `${String(is.size)} lines` });
}

const failures = (results: readonly Result[]) => ({ failed: results.filter((result) => !result.ok).map((result) => `${result.step}: ${result.rule} (${result.seen})`), steps: [...new Set(results.map((result) => result.step))] });

it("holds the Wi‑Fi steps to the layout rules, with a slow voice and an open microphone", async () => {
  const { results, script } = await walk(false, async (step, { tap, type, seen, boxed, results: out, script: shownSoFar }) => {
    await step("wifi", () => seen("Next"), async () => {
      out.push({ step: "wifi", rule: "Wi‑Fi opens with its own words", ok: shownSoFar.wifi?.[0] === "Next, let’s get you online.", seen: shownSoFar.wifi?.[0] ?? "" });
      out.push({ step: "wifi", rule: "after the first question the line is “I’m listening.” alone", ok: lineText() === "I’m listening.", seen: lineText() || "no line" });
      const line = () => [...(overlay()?.querySelectorAll("button, span") ?? [])].filter((element) => /^(Previous|Next)$|^Page \d of \d$/u.test(element.textContent.trim())).map((element) => Math.round(element.getBoundingClientRect().left)).join("/");
      const rows = [...(overlay()?.querySelectorAll("[role=listitem]") ?? [])];
      out.push({ step: "wifi", rule: "network rows without a chevron, names semibold", ok: rows.length > 0 && rows.every((row) => row.querySelector(".lucide-chevron-right") === null && getComputedStyle(row.querySelector(".text-lead") ?? row).fontWeight === "600"), seen: rows.map((row) => `${row.textContent.trim()} ${row.querySelector(".lucide-chevron-right") ? "chevron" : ""} ${getComputedStyle(row.querySelector(".text-lead") ?? row).fontWeight}`).join(", ") });
      const count = [...(overlay()?.querySelectorAll("span") ?? [])].find((element) => /^Page \d of \d$/u.test(element.textContent.trim()));
      const voiceLine = listeningLine();
      const styled = (element: Element | undefined) => (element ? ((style) => `${style.fontSize} ${style.fontWeight} ${style.color}`)(getComputedStyle(element)) : "none");
      out.push({ step: "wifi", rule: "the page line in the listening line's style", ok: count !== undefined && styled(count) === styled(voiceLine), seen: `${styled(count)} vs ${styled(voiceLine)}` });
      const before = line();
      await tap("Next");
      await pause(400);
      out.push({ step: "wifi page 2", rule: "page line keeps its places", ok: before === line(), seen: `${before} → ${line()}` });
      await tap("Previous");
      await tap(/Synthetic Home/u);
    });
    await step("password", () => boxed("password"), async () => {
      out.push({ step: "password", rule: "the box says how to spell it", ok: lineText() === "I’m listening. Say each letter or number. Say “capital A” for a capital A.", seen: lineText() || "no line" });
      await type("synthetic9");
    });
    await step("wifiFar", () => seen("Choose another network"), () => tap("Choose another network"));
    await step("wifi again", () => seen("Next"), () => Promise.resolve());
  });
  await holdScript("wifi", script, results);
  expect(failures(results)).toEqual({ failed: [], steps: ["meet", "opening", "reading", "wifi", "wifi page 2", "password", "wifiFar", "wifi again", "voice", "script"] });
}, 600000);

it("holds the account steps to the layout rules, with a slow voice and an open microphone", async () => {
  const { results, script } = await walk(true, async (step, { tap, type, seen, boxed, results: out }) => {
    await step("account", () => seen("Something else"), () => tap("Something else"));
    await step("phone", () => boxed("phone"), () => type("5551234567"));
    await step("name", () => boxed("call you"), async () => {
      await type("Margaret");
      const trace: string[] = [];
      for (const started = Date.now(); Date.now() - started < 4000; await pause(50)) if (heading().startsWith("Nice to meet you") && [...(overlay()?.querySelectorAll("form") ?? [])].some(shown)) trace.push(heading());
      out.push({ step: "name", rule: "the box leaves once she has answered", ok: trace.length === 0, seen: trace.length > 0 ? "box with “Nice to meet you”" : "ok" });
    });
    await step("together", () => heading() === "Say “Hey Grace”", () => Promise.resolve());
  });
  await holdScript("account", script, results);
  expect(failures(results)).toEqual({ failed: [], steps: ["meet", "opening", "reading", "account", "phone", "name", "together", "voice", "script"] });
}, 600000);

const stepNow = () => {
  const bar = overlay()?.querySelector("[aria-label='Set-up progress']");
  const [, at, of] = /step (\d+) of (\d+)/u.exec(bar?.getAttribute("aria-valuetext") ?? "") ?? [];
  return at !== undefined && of !== undefined && Number(at) <= Number(of) ? Number(at) : Number.POSITIVE_INFINITY;
};
const seenNow = (name: string) => [...(overlay()?.querySelectorAll("button") ?? [])].some((button) => button.textContent.trim() === name && shown(button));
const skipShown = () => [...(overlay()?.querySelectorAll("button") ?? [])].some((button) => button.textContent.trim() === "Skip" && shown(button));

async function skipThrough(online: boolean, before: readonly ((tap: (name: string | RegExp) => Promise<void>) => Promise<void>)[]) {
  const { application } = await import("../src/app.vibe");
  const { mockNetworkReach, mount } = await import("./screen.tsx");
  await page.viewport(1280, 800);
  await mockNetworkReach()(online);
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, onboarding: true }));
  await mount(runtime);
  const tap = (name: string | RegExp) => act(() => userEvent.click(page.getByRole("button", { name, exact: typeof name === "string" }), { timeout: 30000 }));
  const moves: string[] = [];
  for (let at = 0; at < 12 && stepNow() !== Number.POSITIVE_INFINITY; at += 1) {
    await before[at]?.(tap);
    await expect.poll(skipShown, { timeout: 30000, message: `no Skip on “${heading()}” after ${moves.join("; ")}` }).toBe(true);
    const [from, words] = [stepNow(), heading()];
    await tap("Skip");
    await expect.poll(stepNow, { timeout: 20000 }).toBeGreaterThan(from);
    moves.push(`${words}: step ${String(from)} → ${stepNow() === Number.POSITIVE_INFINITY ? "Home" : String(stepNow())}`);
  }
  return moves;
}

it("leaves the whole step on Skip from each step's first screen, to Home after the last", async () => {
  const moves = await skipThrough(false, []);
  expect(moves.at(-1)).toMatch(/→ Home$/u);
  expect(moves[0]).toMatch(/: step 1 → 3$/u);
}, 300000);

it("leaves the whole step on Skip from screens inside a step", async () => {
  const moves = await skipThrough(false, [
    async (tap) => { await expect.poll(() => seenNow("Yes"), { timeout: 30000 }).toBe(true); await tap("Yes"); await expect.poll(() => heading().includes("easy to read"), { timeout: 30000 }).toBe(true); },
    async (tap) => { await tap(/Synthetic Home/u); await expect.poll(() => heading().toLowerCase().includes("password"), { timeout: 30000 }).toBe(true); },
  ]);
  expect(moves.slice(0, 2)).toEqual([expect.stringMatching(/easy to read\?: step 2 → 3$/u), expect.stringMatching(/password.*: step 3 → [4-6]$/u)]);
  expect(moves.at(-1)).toMatch(/→ Home$/u);
}, 300000);

async function voiceOff(online: boolean, screens: readonly { readonly name: string; readonly ready: () => boolean; readonly then: (tap: (name: string | RegExp) => Promise<void>) => Promise<void> }[]) {
  const { application } = await import("../src/app.vibe");
  const { mockNetworkReach, mount } = await import("./screen.tsx");
  await page.viewport(1280, 800);
  await mockNetworkReach()(online);
  let plays = 0;
  const counted = vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function playCounted(this: HTMLMediaElement) {
    plays += 1;
    return realPlay.call(this);
  });
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, onboarding: true }));
  await mount(runtime);
  const tap = (name: string | RegExp) => act(() => userEvent.click(page.getByRole("button", { name, exact: typeof name === "string" }), { timeout: 30000 }));
  const flip = () => act(() => userEvent.click(page.getByRole("switch", { name: "Grace’s voice" })));
  await expect.poll(() => seenNow("Yes"), { timeout: 30000 }).toBe(true);
  await tap("Yes");
  await expect.poll(() => heading().includes("easy to read") && seenNow("That’s good") && listeningLine() !== undefined, { timeout: 30000 }).toBe(true);
  const place = Math.round(listeningLine()?.getBoundingClientRect().top ?? 0);
  await tap("That’s good");
  const seenThere: string[] = [];
  await expect.poll(() => screens[0]?.ready() ?? false, { timeout: 40000 }).toBe(true);
  await flip();
  for (const screen of screens) {
    await expect.poll(() => screen.ready() && lineText().startsWith("Voice is off"), { timeout: 40000, message: `${screen.name}: no voice-off line under “${heading()}”` }).toBe(true);
    await pause(600);
    const at = Math.round(listeningLine()?.getBoundingClientRect().top ?? 0);
    const listed = overlay()?.querySelector("[role=list]") !== null;
    const line = listeningLine();
    const above = line && overlay()?.querySelector("form") ? aboveIt(line) : undefined;
    seenThere.push(`${screen.name}: ${lineText()}${listed ? "" : above !== undefined ? (above >= 0 && above <= rule.above[1] + rule.tolerance ? " above its box" : ` ${String(above)}px above its box`) : Math.abs(at - place) <= rule.centre ? " in its place" : ` at ${String(at)}px, not ${String(place)}px`}`);
    if (screen.name === "wifi") {
      const before = plays;
      const lines: string[] = [];
      for (let at = 0; at < 6; at += 1) {
        await flip();
        await pause(300);
        lines.push(lineText().split(".")[0] ?? "none");
      }
      seenThere.push(`flips: ${lines.join(" → ")}`, `aloud on flipping: ${String(plays - before)}`);
    }
    await screen.then(tap);
  }
  counted.mockRestore();
  return seenThere;
}

it("says voice is off in the listening line's place, on tap, list and box steps, and follows every flip", async () => {
  const offline = await voiceOff(false, [
    { name: "wifi", ready: () => seenNow("Next"), then: (tap) => tap(/Synthetic Home/u) },
    { name: "password", ready: () => heading().toLowerCase().includes("password"), then: () => Promise.resolve() },
  ]);
  expect(offline).toEqual(["wifi: Voice is off. Tap your answers.", "flips: I’m listening → Voice is off → I’m listening → Voice is off → I’m listening → Voice is off", "aloud on flipping: 0", "password: Voice is off. Type your answer. above its box"]);
}, 300000);

it("says voice is off on the account and name steps", async () => {
  const online = await voiceOff(true, [
    { name: "email", ready: () => seenNow("Something else"), then: (tap) => tap("Something else") },
    { name: "phone", ready: () => heading().toLowerCase().includes("phone"), then: async () => { await act(() => userEvent.fill(page.getByRole("textbox"), "5551234567")); await act(() => userEvent.click(page.getByRole("button", { name: "Done", exact: true }))); } },
    { name: "name", ready: () => heading().toLowerCase().includes("call you"), then: async () => { await act(() => userEvent.fill(page.getByRole("textbox"), "Margaret")); await act(() => userEvent.click(page.getByRole("button", { name: "Done", exact: true }))); } },
  ]);
  expect(online).toEqual(["email: Voice is off. Tap your answers. in its place", "phone: Voice is off. Type your answer. above its box", "name: Voice is off. Type your answer. above its box"]);
  await expect.poll(heading, { timeout: 40000 }).toBe("Say “Hey Grace” whenever you want to talk to me");
  await expect.poll(stepNow, { timeout: 40000, message: `still on “${heading()}”` }).toBe(Number.POSITIVE_INFINITY);
}, 300000);

it("keeps Voice on and the listening line with no microphone", async () => {
  tablet.hears = false;
  const { application } = await import("../src/app.vibe");
  const { mockNetworkReach, mount } = await import("./screen.tsx");
  await page.viewport(1280, 800);
  await mockNetworkReach()(false);
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, onboarding: true }));
  await mount(runtime);
  const tap = (name: string | RegExp) => act(() => userEvent.click(page.getByRole("button", { name, exact: typeof name === "string" }), { timeout: 30000 }));
  const switched = () => page.getByRole("switch", { name: "Grace’s voice" }).element().getAttribute("aria-checked");
  const seenThere: string[] = [];
  await expect.poll(() => seenNow("Yes") && listeningLine() !== undefined, { timeout: 30000 }).toBe(true);
  seenThere.push(`meet: ${lineText()}, Voice ${switched() ?? ""}`);
  await tap("Yes");
  await expect.poll(() => seenNow("That’s good") && listeningLine() !== undefined, { timeout: 30000 }).toBe(true);
  await tap("That’s good");
  await expect.poll(() => seenNow("Next") && listeningLine() !== undefined, { timeout: 40000 }).toBe(true);
  seenThere.push(`wifi: ${lineText()}, Voice ${switched() ?? ""}`);
  await tap(/Synthetic Home/u);
  await expect.poll(() => heading().toLowerCase().includes("password") && listeningLine() !== undefined, { timeout: 40000 }).toBe(true);
  seenThere.push(`password: ${lineText()}, Voice ${switched() ?? ""}`);
  expect(seenThere).toEqual(["meet: I’m listening. Say an answer, or tap one., Voice true", "wifi: I’m listening., Voice true", "password: I’m listening. Say each letter or number. Say “capital A” for a capital A., Voice true"]);
}, 300000);
