// spec/app/setup.md, "Story: Set up my tablet"; spec/app/setup.md, "Set-up reads its recorded lines offline and Talk practice needs cloud speech"
import { ManagedRuntime } from "effect";
import { act } from "react";
import { expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import { application } from "../src/app.vibe";
import setupPrompts from "../src/setupPrompts.json" with { type: "json" };
import "../src/main.css";
import { actOnScreen, mockNetworkReach, mount } from "./screen.tsx";

actOnScreen();

it('reads the new tablet’s Wi-Fi and account steps before sign-in, and stops on mute or close', async () => {
  await mockNetworkReach()(false);
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, onboarding: true }));
  await mount(runtime);
  const setup = page.getByRole("region", { name: "Setting up" });
  const read = setup.getByRole("button", { name: "Read aloud" });
  const audio = () => setup.element().querySelector("audio");
  await expect.element(setup.getByText(setupPrompts.WifiStep)).toBeVisible();
  await expect.poll(() => audio()?.currentSrc.startsWith("blob:")).toBe(true);
  await act(() => userEvent.click(read));
  await expect.poll(() => audio()?.currentTime ?? 0).toBeGreaterThan(0);
  const firstSource = audio()?.currentSrc;
  await act(() => userEvent.click(setup.getByRole("button", { name: "Not now" })));
  await expect.element(setup.getByText(setupPrompts.AccountStep)).toBeVisible();
  await expect.poll(() => audio()?.currentSrc).toMatch(/^blob:/);
  await expect.poll(() => audio()?.currentSrc !== firstSource && (audio()?.currentTime ?? 0) > 0).toBe(true);
  const machine = await runtime.runPromise(Workspaces);
  const { preferences } = await runtime.runPromise(machine.get());
  const configure = (muted: boolean) => act(() => runtime.runPromise(machine.send({
    type: "changePreferences", settings: { ...preferences.session, muted, pace: "Faster", volume: 40 },
  }, sentBy("Person"))).then(() => undefined));
  const accountAudio = audio();
  await configure(true);
  await expect.element(read).not.toBeInTheDocument();
  expect(accountAudio?.paused).toBe(true);
  await configure(false);
  await expect.poll(() => [audio()?.volume, audio()?.playbackRate]).toEqual([0.4, 1.15]);
  await act(() => userEvent.click(read));
  await expect.poll(() => audio()?.currentTime ?? 0).toBeGreaterThan(0);
  const last = audio();
  await act(() => userEvent.click(setup.getByRole("button", { name: "Close", exact: true })));
  await expect.element(setup).not.toBeInTheDocument();
  expect(last?.paused).toBe(true);
  expect(last?.getAttribute("src")).toBeNull();
});
