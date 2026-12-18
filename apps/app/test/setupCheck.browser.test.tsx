// spec/app/setup.md, "Story: Set up my tablet"; spec/app/setup.md, "Inside a step, Grace follows the voice onboarding script"
import { registerPlugin } from "@capacitor/core";
import type { WiFiNetwork, WiFiPlugin } from "@elizaos/os-bridges";
import { ManagedRuntime, Schema } from "effect";
import { act } from "react";
import { expect, it, vi } from "vitest";
import { commands, page, userEvent } from "vitest/browser";
import "../src/main.css";

const home: WiFiNetwork = { ssid: "Synthetic Home", bssid: "02:11:22:33:44:66", rssi: -50, frequency: 2412, capabilities: "", secured: true, security: "wpa2" };
const nearby: WiFiNetwork[] = [home, ...["Cafe", "Library", "Garden", "Studio"].map((place, at) => ({ ...home, ssid: `Synthetic ${place}`, bssid: `02:11:22:33:44:8${String(at)}`, rssi: -60 - at * 5 }))];
const tablet = { ssid: null as string | null, listening: 0 };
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
  voiceStatus: () => Promise.resolve({ speaks: true, hears: true }),
  speak: () => Promise.resolve({ done: true }),
  stopSpeaking: () => Promise.resolve(),
  listen: () => { tablet.listening += 1; return Promise.resolve(); },
  stopListening: () => Promise.resolve(),
  clearSpelled: () => Promise.resolve(),
  noteTap: () => Promise.resolve(),
  addListener: () => Promise.resolve({ remove: () => Promise.resolve() }),
};
registerPlugin("ElizaWiFi", { web: () => wifi });
registerPlugin("GraceDevice", { web: () => device });

const rule = { centre: 4, questionToListening: 24, listeningToAnswers: 16, tolerance: 3, minButton: 64, still: 2, hole: 80 };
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
const listeningLine = () => [...(overlay()?.querySelectorAll("[role=status]") ?? [])].find((line) => /Listening|Tap |Type /u.test(line.textContent) && shown(line));
const probe = (className: string) => getComputedStyle(document.body.appendChild(Object.assign(document.createElement("div"), { className }))).backgroundColor;

function measure() {
  const screen = overlay();
  const column = screen?.querySelector("[data-lifts]");
  const title = screen?.querySelector("h1");
  if (!screen || !column || !title) return undefined;
  const words = document.createRange();
  words.selectNodeContents(title);
  const text = words.getBoundingClientRect();
  const sample = screen.querySelector("[aria-label='Sample writing']");
  const above = Math.max(text.bottom, sample && shown(sample) ? sample.getBoundingClientRect().bottom : 0);
  const listening = listeningLine();
  const answers = [...column.querySelectorAll("input, [role=list] > *, [data-label], button")].filter(shown);
  const answerTops = answers.map((answer) => answer.getBoundingClientRect().top);
  const content = [title, sample, listening, ...answers].filter((part): part is Element => part instanceof Element && shown(part)).map((part) => part.getBoundingClientRect());
  const bottom = Math.max(...content.map((part) => part.bottom));
  const room = column.getBoundingClientRect();
  const [primary, white] = [probe("bg-primary"), probe("bg-card")];
  const buttons = [...screen.querySelectorAll("button, label")].filter(shown).filter((element) => !(element.tagName === "BUTTON" && element.closest("label")));
  const cornerBottom = Math.max(0, ...buttons.filter((element) => element.textContent.trim() === "Skip").map((element) => element.getBoundingClientRect().bottom));
  return {
    centre: Math.round((text.top + bottom) / 2 - (room.top + 24 + room.bottom) / 2),
    questionToListening: listening ? Math.round(listening.getBoundingClientRect().top - above) : undefined,
    listeningToAnswers: listening && answerTops.length > 0 ? Math.round(Math.min(...answerTops) - listening.getBoundingClientRect().bottom) : undefined,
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

function judge(step: string, { moved, hole, moments }: { moved: number; hole: number; moments: readonly Moment[] }, check: (rule: string, ok: boolean, seen: string) => void) {
  const m = measure();
  if (!m) return check("screen found", false, "no set-up screen");
  check(`nothing moves (≤${String(rule.still)}px)`, moved <= rule.still, `${String(moved)}px`);
  const asks = moments.findIndex((moment) => moment.heading.trim().endsWith("?"));
  const early = [...new Set(moments.slice(0, asks >= 0 ? asks : moments.length - 1).filter((moment) => moment.answers).map((moment) => moment.heading))];
  check("answers come with the question, not before", early.length === 0, early.join(" | ") || "with the question");
  if (moments.some((moment) => moment.sample)) check("the reading card keeps its room before it shows", moments.every((moment) => moment.room), moments.filter((moment) => !moment.room).map((moment) => moment.heading).join(" | ") || "kept");
  const shows = moments.findIndex((moment) => moment.heading.startsWith("Here’s how writing looks"));
  if (step === "reading") check("the reading card comes with “Here’s how writing looks…” and stays", shows >= 0 && moments.every((moment, at) => moment.sample === at >= shows), moments.filter((moment, at) => moment.sample !== at >= shows).map((moment) => `${moment.heading} card=${String(moment.sample)}`).join(" | ") || "from “Here’s how” on");
  if (step === "reading") check("no card with “Good.”", moments.some((moment) => moment.heading === "Good.") && !moments.some((moment) => moment.heading === "Good." && moment.sample), "none");
  const icons = iconsNow();
  const offIcons = icons.filter((icon) => icon.size !== 28 || Math.abs(icon.gap - 12) > 1);
  if (icons.length > 0) check("button icons 28px, 12px from their word", offIcons.length === 0, (offIcons.length ? offIcons : icons).map((icon) => `${icon.label} ${String(icon.size)}px/${String(icon.gap)}px`).join(", "));
  check(`no hole over ${String(rule.hole)}px while she talks`, hole <= rule.hole, `${String(hole)}px`);
  check(`group centred (±${String(rule.centre)}px)`, Math.abs(m.centre) <= rule.centre, `${String(m.centre)}px on “${heading()}”`);
  if (m.questionToListening !== undefined) check(`${String(rule.questionToListening)}px question → listening`, Math.abs(m.questionToListening - rule.questionToListening) <= rule.tolerance, `${String(m.questionToListening)}px`);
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
  const pages = m.buttons.filter((button) => /page$/u.test(button.label));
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
  let hole = 0;
  for (const started = Date.now(); Date.now() - started < 90000; await pause(100)) {
    const words = heading();
    if (answersNow() === from || words === "") continue;
    if (answersNow() !== screenOf) [screenOf, places.length, moments.length, hole] = [answersNow(), 0, 0, 0];
    places.push(placeOf(overlay()?.querySelector("h1")));
    const answering = [...(overlay()?.querySelectorAll("[data-label]:not([data-label=Skip]), [role=list], form input") ?? [])].filter(placed);
    const sample = overlay()?.querySelector("[aria-label='Sample writing']");
    moments.push({ heading: words, answers: answering.length > 0, sample: sample !== null && sample !== undefined && placed(sample), room: (sample?.getBoundingClientRect().height ?? 0) > 0 });

    if (!listeningLine()) hole = Math.max(hole, gapNow());
    const audio = document.querySelector("audio");
    const now = `${words}|${String(audio?.paused ?? true)}`;
    if (now !== quietOn) [quietOn, quietSince] = [now, Date.now()];
    if (!ready()) continue;
    if (listeningLine() && listeningSince === 0) listeningSince = Date.now();
    if (listeningSince > 0 && Date.now() - listeningSince > 900) break;
    const answers = [...(overlay()?.querySelectorAll("[data-label], [role=listitem], form, button") ?? [])].some((element) => shown(element) && !element.closest("header") && /^(?!Back$)/u.test(element.textContent.trim()) && element.closest("[data-lifts], .absolute.right-16") !== null);
    if (listeningSince === 0 && (audio?.paused ?? true) && (answers || words === "Just say, “Hey Grace.”") && Date.now() - quietSince > 2500) break;
  }
  return { moved: places.length > 0 ? Math.max(...places) - Math.min(...places) : 0, hole, moments };
}

const placed = (element: Element) => element.getBoundingClientRect().height > 0 && getComputedStyle(element).visibility !== "hidden";
type Moment = { readonly heading: string; readonly answers: boolean; readonly sample: boolean; readonly room: boolean };
function gapNow() {
  const column = overlay()?.querySelector("[data-lifts]");
  const parts = [...(column?.querySelectorAll("h1, [aria-label='Sample writing'], [role=status], input, [role=list], [data-label], button") ?? [])];
  const boxes = parts.filter(shown).map((part) => part.getBoundingClientRect()).sort((a, b) => a.top - b.top);
  const kept = parts.filter((part) => (part.getAttribute("role") === "status" || part.getAttribute("aria-label") === "Sample writing") && !shown(part)).map((part) => part.getBoundingClientRect()).filter((room) => room.height > 0);
  let [largest, reach] = [0, boxes[0]?.bottom ?? 0];
  for (const box of boxes.slice(1)) {
    for (const room of kept.filter((one) => one.top >= reach && one.bottom <= box.top).sort((a, b) => a.top - b.top)) [largest, reach] = [Math.max(largest, room.top - reach), room.bottom];
    largest = Math.max(largest, box.top - reach);
    reach = Math.max(reach, box.bottom);
  }
  return Math.round(largest);
}

async function walk(online: boolean, journey: (step: Step, tools: Tools) => Promise<void>) {
  const { application } = await import("../src/app.vibe");
  const { mockNetworkReach, mount } = await import("./screen.tsx");
  await page.viewport(1280, 800);
  await mockNetworkReach()(online);
  const original = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "play")?.value as (this: HTMLMediaElement) => Promise<void>;
  let plays = 0;
  const slow = vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function playLate(this: HTMLMediaElement) {
    plays += 1;
    return pause(plays === 1 ? 1200 : 400).then(() => original.call(this));
  });
  const results: Result[] = [];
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
  await step("meet", () => seen("Yes"), () => tap("Yes"));
  watch.disconnect();
  const question = openings.findIndex((words) => words.endsWith("?"));
  const intro = openings.findIndex((words) => words.includes("Grace"));
  results.push({ step: "opening", rule: "Grace says hello before any question", ok: openings[0] === "Hello.", seen: openings.join(" → ") });
  results.push({ step: "opening", rule: "she says who she is before she asks", ok: intro >= 0 && intro < question, seen: openings.join(" → ") });
  await step("reading", () => seen("Yes") && heading().includes("easy to read"), () => tap("Yes"));
  await journey(step, { tap, type, seen, boxed, results });
  results.push({ step: "voice", rule: "her recorded voice played, every sentence late", ok: plays > 0, seen: `${String(plays)} clips` });
  slow.mockRestore();
  return { results, script };
}

type Tools = { readonly tap: (name: string | RegExp) => Promise<void>; readonly type: (words: string) => Promise<void>; readonly seen: (name: string) => boolean; readonly boxed: (words: string) => boolean; readonly results: Result[] };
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
  const { results, script } = await walk(false, async (step, { tap, type, seen, boxed, results: out }) => {
    await step("wifi", () => seen("Next page"), async () => {
      const line = () => [...(overlay()?.querySelectorAll("button, span") ?? [])].filter((element) => /page$|^Page \d of \d$/u.test(element.textContent.trim())).map((element) => Math.round(element.getBoundingClientRect().left)).join("/");
      const before = line();
      await tap("Next page");
      await pause(400);
      out.push({ step: "wifi page 2", rule: "page line keeps its places", ok: before === line(), seen: `${before} → ${line()}` });
      await tap("Previous page");
      await tap(/Synthetic Home/u);
    });
    await step("password", () => boxed("password"), () => type("synthetic9"));
    await step("wifiFar", () => seen("Choose another network"), () => tap("Choose another network"));
    await step("wifi again", () => seen("Next page"), () => Promise.resolve());
  });
  await holdScript("wifi", script, results);
  expect(failures(results)).toEqual({ failed: [], steps: ["meet", "opening", "reading", "wifi", "wifi page 2", "password", "wifiFar", "wifi again", "voice", "script"] });
}, 600000);

it("holds the account steps to the layout rules, with a slow voice and an open microphone", async () => {
  const { results, script } = await walk(true, async (step, { tap, type, seen, boxed }) => {
    await step("account", () => seen("Something else"), () => tap("Something else"));
    await step("phone", () => boxed("phone"), () => type("5551234567"));
    await step("name", () => boxed("call you"), () => type("Margaret"));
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
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, onboarding: true }));
  await mount(runtime);
  const tap = (name: string | RegExp) => act(() => userEvent.click(page.getByRole("button", { name, exact: typeof name === "string" }), { timeout: 30000 }));
  const quietLine = () => [...(overlay()?.querySelectorAll("[role=status]") ?? [])].find((line) => shown(line) && line.textContent.trim().startsWith("Voice is off"));
  await expect.poll(() => seenNow("Yes"), { timeout: 30000 }).toBe(true);
  await tap("Yes");
  await expect.poll(() => heading().includes("easy to read") && seenNow("Yes"), { timeout: 30000 }).toBe(true);
  await tap("Yes");
  const seenThere: string[] = [];
  await expect.poll(() => screens[0]?.ready() ?? false, { timeout: 40000 }).toBe(true);
  await act(() => userEvent.click(page.getByRole("switch", { name: "Grace’s voice" })));
  for (const screen of screens) {
    await expect.poll(() => screen.ready() && quietLine() !== undefined, { timeout: 40000, message: `${screen.name}: no voice-off line under “${heading()}”` }).toBe(true);
    await pause(600);
    const line = quietLine();
    const question = overlay()?.querySelector("h1")?.getBoundingClientRect();
    const gap = Math.round((line?.getBoundingClientRect().top ?? 0) - (question?.bottom ?? 0));
    seenThere.push(`${screen.name}: ${line?.textContent.trim() ?? ""} ${Math.abs(gap - 24) <= 3 ? "24px" : `${String(gap)}px`}`);
    await screen.then(tap);
  }
  return seenThere;
}

it("says voice is off in the listening line's place, 24px under the question, on tap, list and box steps", async () => {
  const offline = await voiceOff(false, [
    { name: "wifi", ready: () => seenNow("Next page"), then: (tap) => tap(/Synthetic Home/u) },
    { name: "password", ready: () => heading().toLowerCase().includes("password"), then: () => Promise.resolve() },
  ]);
  expect(offline).toEqual(["wifi: Voice is off. Tap your answers. 24px", "password: Voice is off. Type your answer. 24px"]);
}, 300000);

it("says voice is off on the account and name steps", async () => {
  const online = await voiceOff(true, [
    { name: "email", ready: () => seenNow("Something else"), then: (tap) => tap("Something else") },
    { name: "phone", ready: () => heading().toLowerCase().includes("phone"), then: async () => { await act(() => userEvent.fill(page.getByRole("textbox"), "5551234567")); await act(() => userEvent.click(page.getByRole("button", { name: "Done", exact: true }))); } },
    { name: "name", ready: () => heading().toLowerCase().includes("call you"), then: () => Promise.resolve() },
  ]);
  expect(online).toEqual(["email: Voice is off. Tap your answers. 24px", "phone: Voice is off. Type your answer. 24px", "name: Voice is off. Type your answer. 24px"]);
}, 300000);
