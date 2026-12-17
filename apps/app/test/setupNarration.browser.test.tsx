// spec/app/setup.md, "Story: Set up my tablet"; spec/app/setup.md, "Set-up is written, and spoken once she is connected and cloud speech is available"
import { ManagedRuntime } from "effect";
import { act } from "react";
import { expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { application } from "../src/app.vibe";
import "../src/main.css";
import { actOnScreen, mockNetworkReach, mount } from "./screen.tsx";

actOnScreen();

it("says the first lines in Grace’s recorded voice and stops when her voice is turned off", async () => {
  await mockNetworkReach()(false);
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, onboarding: true }));
  await mount(runtime);
  const audio = () => document.querySelector("audio");
  await expect.element(page.getByText("Hello.")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("progressbar", { name: "Set-up progress" })));
  await expect.poll(() => audio()?.currentSrc.startsWith("blob:")).toBe(true);
  await expect.poll(() => audio()?.currentTime ?? 0).toBeGreaterThan(0);
  await act(() => userEvent.click(page.getByRole("button", { name: "Voice on" })));
  await expect.poll(() => audio()?.paused).toBe(true);
});

it("holds her words on screen from “Hello.” on, keeps them in place, and shows the answers as she asks", async () => {
  await mockNetworkReach()(false);
  const seen: { heading: string; top: number; answers: boolean }[] = [];
  const note = () => {
    const heading = document.querySelector(".fixed.inset-0.z-25 h1");
    if (!heading) return;
    const answers = [...document.querySelectorAll("button")].some((button) => button.textContent === "Yes");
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
  const spoken = seen.findIndex((entry) => entry.heading !== "");
  const tops = firstScreen.filter((entry) => entry.heading !== "").map((entry) => entry.top);
  expect({
    first: seen[spoken]?.heading,
    blankAfter: seen.slice(spoken).filter((entry) => entry.heading === "").length,
    answersFrom: firstScreen.find((entry) => entry.answers)?.heading,
    drift: Math.max(...tops) - Math.min(...tops),
  }).toEqual({ first: "Hello.", blankAfter: 0, answersFrom: "First, can you hear me all right?", drift: 0 });
}, 120000);
