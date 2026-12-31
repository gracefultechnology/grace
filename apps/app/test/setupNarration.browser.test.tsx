// spec/app/setup.md, "Story: Set up my tablet"; spec/app/setup.md, "Set-up is written, and spoken once she is connected and cloud speech is available"
import { ManagedRuntime } from "effect";
import { act } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { application } from "../src/app.vibe";
import "../src/main.css";
import { actOnScreen, mockNetworkReach, mount } from "./screen.tsx";

actOnScreen();
beforeEach(() => localStorage.clear());
afterEach(() => localStorage.clear());

it("says the first lines in Grace’s recorded voice and stops when her voice is turned off", async () => {
  await mockNetworkReach()(false);
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, onboarding: true }));
  await mount(runtime);
  const audio = () => document.querySelector("audio");
  await expect.element(page.getByText("Hello.")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("progressbar", { name: "Set-up progress" })));
  await expect.poll(() => audio()?.currentSrc.startsWith("blob:")).toBe(true);
  await expect.poll(() => audio()?.currentTime ?? 0).toBeGreaterThan(0);
  await act(() => userEvent.click(page.getByRole("switch", { name: "Grace’s voice" })));
  await expect.poll(() => audio()?.paused).toBe(true);
});

it("holds her words on screen from “Hello.” on, keeps them in place, and shows the answers as she asks", async () => {
  await mockNetworkReach()(false);
  const seen: { heading: string; top: number; answers: boolean }[] = [];
  const note = () => {
    const heading = document.querySelector(".fixed.inset-0.z-25 h1");
    if (!heading) return;
    const answers = [...document.querySelectorAll("button")].some((button) => button.textContent === "Yes" && button.checkVisibility({ visibilityProperty: true }));
    let top = 0;
    for (let at = heading instanceof HTMLElement ? heading : null; at; at = at.offsetParent instanceof HTMLElement ? at.offsetParent : null) top += at.offsetTop;
    const now = { heading: heading.textContent ?? "", top, answers };
    const last = seen.at(-1);
    if (!last || last.heading !== now.heading || last.answers !== now.answers || last.top !== now.top) seen.push(now);
  };
  const watch = new MutationObserver(note);
  watch.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, onboarding: true }));
  await mount(runtime);
  await expect.element(page.getByRole("button", { name: "Yes", exact: true }), { timeout: 60000 }).toBeVisible();
  const firstScreen = [...seen];
  await act(() => userEvent.click(page.getByRole("button", { name: "Yes", exact: true })));
  await expect.element(page.getByRole("button", { name: "Bigger", exact: true }), { timeout: 60000 }).toBeVisible();
  watch.disconnect();
  const sizeOf = (selector: string) => Number.parseFloat(getComputedStyle(document.querySelector(selector) ?? document.body).fontSize);
  const [wordsBefore, barBefore] = [sizeOf(".fixed.inset-0.z-25 h1"), sizeOf(".fixed.inset-0.z-25 [role=switch]")];
  const tapped = Date.now();
  await act(() => userEvent.click(page.getByRole("button", { name: "Bigger", exact: true })));
  await expect.poll(() => sizeOf(".fixed.inset-0.z-25 h1") > wordsBefore && sizeOf(".fixed.inset-0.z-25 [role=switch]") >= barBefore, { timeout: 5000 }).toBe(true);
  const biggerAfterMs = Date.now() - tapped;
  const spoken = seen.findIndex((entry) => entry.heading !== "");
  const tops = firstScreen.filter((entry) => entry.heading !== "").map((entry) => entry.top);
  expect({
    first: seen[spoken]?.heading,
    blankAfter: seen.slice(spoken).filter((entry) => entry.heading === "").length,
    answersFrom: firstScreen.find((entry) => entry.answers)?.heading,
    drift: Math.max(...tops) - Math.min(...tops),
    biggerAtTap: biggerAfterMs < 900,
  }).toEqual({ first: "Hello.", blankAfter: 0, answersFrom: "Can you hear me all right?", drift: 0, biggerAtTap: true });
}, 120000);

it("keeps each screen’s words and answers in one place from her first word until she listens", async () => {
  await mockNetworkReach()(false);
  const topOf = (element: Element | null | undefined) => {
    let top = 0;
    for (let at = element instanceof HTMLElement ? element : null; at; at = at.offsetParent instanceof HTMLElement ? at.offsetParent : null) top += at.offsetTop;
    return element ? top : -1;
  };
  const overlay = () => document.querySelector(".fixed.inset-0.z-25");
  let shown = "";
  let places = new Set<string>();
  const note = () => {
    const words = overlay()?.querySelector("h1")?.textContent ?? "";
    if (words === "" && shown === "") return;
    if (shown === "") shown = words;
    places.add(`${String(topOf(overlay()?.querySelector("h1")))}/${String(topOf(overlay()?.querySelector("[data-label]")))}`);
  };
  const watch = new MutationObserver(note);
  watch.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
  let quietSince = 0;
  let quietOn = "";
  const settled = () => {
    const chip = overlay()?.querySelector("[data-label]")?.parentElement?.parentElement;
    const answers = chip instanceof HTMLElement && getComputedStyle(chip).visibility !== "hidden";
    const now = `${overlay()?.querySelector("h1")?.textContent ?? ""}|${String(answers)}|${String(document.querySelector("audio")?.paused ?? true)}`;
    if (now !== quietOn) [quietOn, quietSince] = [now, Date.now()];
    return answers && now.endsWith("|true|true") && Date.now() - quietSince > 2500;
  };
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, onboarding: true }));
  await mount(runtime);
  const walked: [string, string[]][] = [];
  const corners: string[] = [];
  const order: string[] = [];
  const wordsAt: number[] = [];
  for (const answer of ["Yes", "That’s good", undefined]) {
    await expect.poll(settled, { timeout: 60000, interval: 100 }).toBe(true);
    note();
    const skip = page.getByRole("button", { name: "Skip", exact: true }).element().getBoundingClientRect();
    corners.push(`${String(Math.round(innerWidth - skip.right))}/${String(Math.round(innerHeight - skip.bottom))}/${String(Math.round(skip.height))}`);
    const top = (element: Element | null | undefined) => element?.getBoundingClientRect() ?? new DOMRect();
    order.push(String(Math.round(top(overlay()?.querySelector("[data-label]")).top - top(overlay()?.querySelector("[role=status]")).bottom)));
    wordsAt.push(Math.round(top(overlay()?.querySelector("h1")).top));
    walked.push([shown, [...places]]);
    if (!answer) break;
    const labels = () => [...(overlay()?.querySelectorAll("[data-label]") ?? [])].map((chip) => chip.getAttribute("data-label")).join("|");
    const asked = labels();
    await act(() => userEvent.click(page.getByRole("button", { name: answer, exact: true })));
    await expect.poll(() => labels() !== asked && labels() !== "", { timeout: 30000 }).toBe(true);
    const before = overlay()?.querySelector("h1")?.textContent ?? "";
    await expect.poll(() => overlay()?.querySelector("h1")?.textContent !== before, { timeout: 30000 }).toBe(true);
    [shown, places] = ["", new Set()];
    note();
  }
  watch.disconnect();
  expect(walked.map(([words, at]) => [words, at])).toEqual(walked.map(([words, at]) => [words, at.slice(0, 1)]));
  expect(corners).toEqual(walked.map(() => "64/48/64"));
  expect(order).toEqual(walked.map(() => "16"));
  expect(wordsAt).toEqual(walked.map(() => 200));
}, 180000);
