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
