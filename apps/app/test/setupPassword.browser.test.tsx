// spec/app/setup.md, "Story: Set up my tablet"; spec/app/setup.md, "Get connected says what went wrong with the Wi-Fi in Grace's words"; spec/app/setup.md, "Leaving mid-way resumes at the same step"; spec/app/network.md, "The password goes from Grace's field to Android only, and Show never shares it with Grace"
import { Effect } from "effect";
import { act } from "react";
import { expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import "../src/main.css";
import { mountSetupTablet, registerSetupPlugins } from "./setupFixtures.ts";

const tablet = registerSetupPlugins({ speaks: false, bssidDigit: "7" });
const tap = (name: string) => act(() => userEvent.click(page.getByRole("button", { name, exact: true })));

async function openWifiStep() {
  const runtime = await mountSetupTablet(false);
  await tap("Yes");
  await expect.element(page.getByText("Is this easy to read?").first(), { timeout: 30000 }).toBeVisible();
  await tap("That’s good");
  await expect.element(page.getByText("Which one is your Wi‑Fi?").first(), { timeout: 60000 }).toBeVisible();
  return runtime;
}

it("shows the Wi-Fi password as she types it, hides it on Hide, keeps spoken passwords as dots in native memory, and keeps the keyboard", async () => {
  await openWifiStep();
  const unsure = page.getByRole("button", { name: "I don’t know", exact: true });
  await expect.element(unsure, { timeout: 30000 }).toBeVisible();
  const overlay = document.querySelector(".fixed.inset-0.z-25");
  const rows = () => [...(overlay?.querySelectorAll("[role=listitem]") ?? [])].map((row) => row.getBoundingClientRect());
  const rect = (element: Element | null | undefined) => element?.getBoundingClientRect() ?? new DOMRect();
  const probe = (className: string) => getComputedStyle(document.body.appendChild(Object.assign(document.createElement("div"), { className })));
  const [white, clear, ink, words, flat] = [probe("bg-card").backgroundColor, probe("bg-transparent").backgroundColor, probe("text-primary").color, probe("text-foreground").color, probe("shadow-none").boxShadow];
  const looks = (element: Element | null | undefined) => (element ? [getComputedStyle(element).backgroundColor, getComputedStyle(element).color, getComputedStyle(element).borderTopWidth, getComputedStyle(element).boxShadow === flat ? "flat" : "raised", String(Math.round(rect(element).height))].join(" ") : "");
  const listening = [...(overlay?.querySelectorAll("[role=status]") ?? [])].find((line) => line.textContent.includes("listening"));
  const turn = (words: string) => [...(overlay?.querySelectorAll("button") ?? [])].find((button) => button.textContent.trim() === words) ?? null;
  const [previous, next] = [turn("Previous"), turn("Next")];
  const count = page.getByText("Page 1 of 2", { exact: true }).element();
  const skip = page.getByRole("button", { name: "Skip", exact: true }).element();
  const lineTop = rect(next).top;
  expect({
    listening: [Math.round((rows()[0]?.top ?? 0) - rect(listening).bottom), Math.abs(Math.round(rect(listening).left + rect(listening).width / 2 - innerWidth / 2)) <= 1],
    icons: unsure.element().querySelectorAll("svg").length,
    shown: rows().length,
    line: Math.round(rect(next).top - (rows()[2]?.bottom ?? 0)),
    centred: Math.abs(Math.round(rect(count).left + rect(count).width / 2 - ((rows()[0]?.left ?? 0) + (rows()[0]?.right ?? 0)) / 2)),
    sides: [Math.round(rect(previous).left - (rows()[0]?.left ?? 0)), Math.round(rect(next).right - (rows()[0]?.right ?? 0))],
    turns: [previous && getComputedStyle(previous).visibility, next && getComputedStyle(next).visibility],
    pages: looks(next),
    arrows: overlay?.querySelectorAll("[aria-label='Show more networks below'], [aria-label='Show the networks above']").length,
    corner: [Math.round(innerWidth - rect(skip).right), Math.round(innerHeight - rect(skip).bottom), Math.round(rect(skip).left - rect(unsure.element()).right)],
    outlined: [unsure.element(), skip, page.getByRole("button", { name: "Back", exact: true }).element(), page.getByRole("switch", { name: "Grace’s voice" }).element().closest("label")].map(looks),
    answers: [...(overlay?.querySelectorAll("[data-label]") ?? [])].map((answer) => answer.getAttribute("data-label")),
  }).toEqual({
    listening: [16, true],
    icons: 0,
    shown: 3,
    line: 16,
    centred: 0,
    sides: [0, 0],
    turns: ["hidden", "visible"],
    pages: `${white} ${words} 0px raised 64`,
    arrows: 0,
    corner: [64, 48, 16],
    outlined: [0, 1, 2, 3].map(() => `${clear} ${ink} 2px flat 64`),
    answers: ["I don’t know"],
  });
  await act(() => userEvent.click(page.getByRole("button", { name: "Next", exact: true })));
  await expect.element(page.getByText("Page 2 of 2", { exact: true })).toBeVisible();
  expect({ shown: rows().length, turns: [previous && getComputedStyle(previous).visibility, next && getComputedStyle(next).visibility], still: Math.abs(Math.round(rect(next).top - lineTop)) }).toEqual({ shown: 2, turns: ["visible", "hidden"], still: 0 });
  await act(() => userEvent.click(page.getByRole("button", { name: "Previous", exact: true })));
  await expect.element(page.getByText("Page 1 of 2", { exact: true })).toBeVisible();
  await act(() => userEvent.click(unsure));
  await expect.element(page.getByText("Is it one of these?").first(), { timeout: 30000 }).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: /Synthetic Home/u })));
  const box = page.getByRole("textbox", { name: "Wi‑Fi password" });
  await expect.element(box, { timeout: 30000 }).toBeVisible();
  const input = () => document.querySelector<HTMLInputElement>("form input");
  const done = page.getByRole("button", { name: "Done", exact: true });
  const hide = page.getByRole("button", { name: "Hide", exact: true }).element();
  const hint = [...(overlay?.querySelectorAll("[role=status]") ?? [])].find((line) => line.textContent.includes("listening"));
  const way = page.getByRole("button", { name: "I don’t know it", exact: true }).element();
  const field = rect(input());
  const placed = (element: Element | null | undefined, bottom = false) => {
    let top = bottom && element instanceof HTMLElement ? element.offsetHeight : 0;
    for (let at = element instanceof HTMLElement ? element : null; at; at = at.offsetParent instanceof HTMLElement ? at.offsetParent : null) top += at.offsetTop;
    return top;
  };
  expect({
    order: [placed(hint, true) <= placed(box.element().closest("form")), placed(box.element().closest("form")) > placed(overlay?.querySelector("h1"), true)],
    hide: [looks(hide), field.right < rect(hide).left && rect(hide).right < rect(done.element()).left, Math.round(field.height)],
    corner: [looks(way), way.querySelectorAll("svg").length, Math.round(rect(page.getByRole("button", { name: "Skip", exact: true }).element()).left - rect(way).right)],
  }).toEqual({
    order: [true, true],
    hide: [`${clear} ${ink} 2px flat 64`, true, 64],
    corner: [`${clear} ${ink} 2px flat 64`, 0, 16],
  });
  const solid = probe("bg-primary").backgroundColor;
  expect([done.element().hasAttribute("disabled"), getComputedStyle(done.element()).backgroundColor]).toEqual([false, solid]);
  input()?.blur();
  await act(() => userEvent.click(done));
  await expect.element(page.getByText("Type it in the box first, then tap Done.").first(), { timeout: 30000 }).toBeVisible();
  expect([document.activeElement, tablet.joins]).toEqual([input(), []]);
  await expect.element(page.getByRole("heading", { name: "The password for Synthetic Home" }), { timeout: 30000 }).toBeVisible();
  await act(() => userEvent.type(box, "Syn"));
  expect(input()?.type).toBe("text");
  expect(input()?.value).toBe("Syn");
  await expect.element(page.getByRole("button", { name: "Hide" })).toHaveAttribute("aria-pressed", "false");
  await tap("Hide");
  expect(input()?.type).toBe("password");
  expect(document.activeElement).toBe(input());
  await tap("Show");
  expect(input()?.type).toBe("text");
  expect(document.activeElement).toBe(input());
  await act(() => userEvent.clear(box));
  await expect.poll(() => tablet.spelled !== undefined && tablet.listening > 0, { timeout: 30000 }).toBe(true);
  await act(() => Promise.resolve(tablet.spelled?.({ count: 5, kind: "ADDED" })));
  await expect.poll(() => input()?.value, { timeout: 5000 }).toBe("•••••");
  expect(input()?.type).toBe("password");
  await act(() => Promise.resolve(tablet.spelled?.({ count: 5, kind: "DONE" })));
  await expect.poll(() => tablet.joins, { timeout: 30000 }).toEqual([{ password: undefined, spoken: true }]);
  await expect.poll(() => tablet.cleared > 0, { timeout: 10000 }).toBe(true);
}, 120000);

it("clears spoken Wi-Fi password and stops listening on Close, then restarts cleanly on Carry on and Run set-up again", async () => {
  tablet.ssid = null;
  tablet.joins.length = 0;
  const runtime = await openWifiStep();
  await act(() => userEvent.click(page.getByRole("button", { name: /Synthetic Home/u })));
  const box = page.getByRole("textbox", { name: "Wi‑Fi password" });
  await expect.element(box, { timeout: 30000 }).toBeVisible();
  await expect.poll(() => tablet.spelled !== undefined && tablet.listening > 0, { timeout: 30000 }).toBe(true);
  await act(() => Promise.resolve(tablet.spelled?.({ count: 4, kind: "ADDED" })));
  await expect.poll(() => document.querySelector<HTMLInputElement>("form input")?.value, { timeout: 5000 }).toBe("••••");
  const clearedBefore = tablet.cleared;
  const stoppedBefore = tablet.stopped;
  await tap("Close");
  await expect.element(page.getByRole("region", { name: "Setting up" })).not.toBeInTheDocument();
  await expect.poll(() => tablet.cleared, { timeout: 10000 }).toBeGreaterThan(clearedBefore);
  await expect.poll(() => tablet.stopped, { timeout: 10000 }).toBeGreaterThan(stoppedBefore);
  await act(() => userEvent.click(page.getByRole("button", { name: "Carry on setting up" })));
  await expect.element(page.getByRole("region", { name: "Setting up" })).toBeVisible();
  await expect.element(page.getByText("Which one is your Wi‑Fi?").first(), { timeout: 60000 }).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: /Synthetic Home/u })));
  await expect.element(box, { timeout: 30000 }).toBeVisible();
  expect(document.querySelector<HTMLInputElement>("form input")?.value).toBe("");
  const { SetupOnboarding } = await import("../src/setupOnboarding.vibe");
  const { Machine: Setup } = await import("../gen/app__setup.effect.vibe");
  await act(() => runtime.runPromise(Effect.gen(function* () {
    const setup = yield* Setup;
    const onboarding = yield* SetupOnboarding;
    yield* setup.send({ type: "connectivityChanged", online: true });
    yield* setup.send({ type: "cloudChanged", usable: true });
    yield* setup.send({ type: "accountChanged", connected: true });
    yield* setup.send({ type: "nameChanged", named: true });
    yield* onboarding.skip("TogetherStep");
  })));
  await expect.element(page.getByRole("region", { name: "Setting up" })).not.toBeInTheDocument();
  await act(() => runtime.runPromise(Effect.flatMap(SetupOnboarding, (s) => s.runAgain())));
  await expect.element(page.getByRole("region", { name: "Setting up" })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Yes", exact: true }), { timeout: 30000 }).toBeVisible();
}, 120000);
