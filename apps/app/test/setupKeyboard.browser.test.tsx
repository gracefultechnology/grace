// spec/app/setup.md, "Story: Set up my tablet"
import { act } from "react";
import { expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import "../src/main.css";
import { actOnScreen } from "./screen.tsx";
import { mountSetupTablet } from "./setupFixtures.ts";

actOnScreen();

it("lifts a typed box once above the keyboard and holds it there", async () => {
  await mountSetupTablet(true, 740);
  await act(() => userEvent.click(page.getByRole("switch", { name: "Grace’s voice" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Keep it off for now" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "That’s good" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Something else" })));
  await expect.poll(() => document.querySelector("form")?.checkVisibility() === true, { timeout: 30000 }).toBe(true);
  const words = () => Math.round(document.querySelector(".fixed.inset-0.z-25 h1")?.getBoundingClientRect().top ?? -1);
  const wordsBefore = words();
  const keyboard = 356;
  await act(() => Promise.resolve(Object.assign(document.documentElement.dataset, { ime: String(keyboard) })).then(() => { window.dispatchEvent(new Event("graceime")); }));
  const lift = () => document.querySelector<HTMLElement>("[data-lifts]")?.style.transform ?? "";
  await expect.poll(lift, { timeout: 5000 }).toMatch(/translateY\(-\d+px\)/u);
  const held = lift();
  const seen = new Set<string>();
  await expect.poll(() => seen.add(lift()).size === 1 ? seen.size : 0, { timeout: 3000, interval: 100 }).toBe(1);
  let samples = 0;
  await expect.poll(() => { seen.add(lift()); samples += 1; return samples >= 20 || seen.size > 1; }, { timeout: 5000, interval: 100 }).toBe(true);
  expect(JSON.stringify([...seen])).toBe(JSON.stringify([held]));
  const bottom = document.querySelector("form")?.getBoundingClientRect().bottom ?? Infinity;
  expect(window.innerHeight - keyboard - bottom).toBeGreaterThanOrEqual(37);
  expect(words()).toBe(wordsBefore);
}, 120000);
