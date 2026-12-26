import { sentBy } from "../src/actors.auth.vibe";
import { Effect, Layer, ManagedRuntime } from "effect";
import { TestClock } from "effect/testing";
import { act } from "react";
import { expect, it, onTestFinished, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { privateNotice } from "../gen/app__conversation.ts";
import { defaults } from "../gen/app__preferences.ts";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { application } from "../src/app.vibe";
import { CarePlatform, type CareBoundary } from "../src/carePlatform.vibe";
import setupPrompts from "../src/setupPrompts.json" with { type: "json" };
import type { WakePort } from "../src/graceSpeechPlatform.ts";
import type { LocalPiiPort } from "../src/localPii.vibe";
import { createKnownSecretRedactor, KNOWN_SECRET_PLACEHOLDER } from "../src/localPiiSession.ts";
import type { PasswordVaultClient } from "../src/surfacePlugin.ts";
import { deviceAgent, pressBack, sentTurn } from "./appBrowserHelpers.tsx";
import { liveCallWithAnna } from "./liveCall.ts";
import { actOnScreen, mockNetworkReach, mount, tabletView, wakeBoundary } from "./screen.tsx";
import "../src/main.css";

actOnScreen();

const tap = (button: Element) => button.dispatchEvent(new MouseEvent("click", { bubbles: true }));

it('Dim the tablet at night (spec/app/preferences.md, "Night dimming and sound samples use the current preference without rewriting it")', async () => {
  const clock = Layer.effectDiscard(TestClock.setTime(new Date(2026, 10, 20, 6, 58).getTime())).pipe(Layer.provideMerge(TestClock.layer()));
  const audio = { step: 9, min: 0, max: 15, muted: false };
  let brightness = 100;
  let nightLevel = 0;
  let acceptsBrightness = true;
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    display: {
      getDevice: () => Promise.resolve({ volume: { ...audio }, brightness: { percent: brightness } }),
      setBrightness: ({ percent, night }) => { if (acceptsBrightness) { brightness = percent; nightLevel = night; } return Promise.resolve(); },
      setVolume: ({ step, muted }) => { Object.assign(audio, { step, muted }); return Promise.resolve(); },
    },
  }).pipe(Layer.provideMerge(clock)));
  await mount(runtime);
  await expect.poll(() => brightness).toBe(50);
  await act(() => userEvent.click(page.getByRole("button", { name: "Settings", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Brightness", exact: true })));
  const toggle = page.getByRole("switch", { name: "Dim the screen at night" });
  acceptsBrightness = false;
  await act(() => userEvent.click(toggle));
  await expect.element(page.getByText("The tablet couldn’t apply that setting.")).toBeVisible();
  expect(brightness).toBe(50);
  acceptsBrightness = true;
  await act(() => runtime.runPromise(TestClock.adjust("1 minute")));
  await expect.poll(() => brightness).toBe(100);
  // spec/app/wake.md, "A due reminder, a ringing call or the car at the door wakes the sleeping screen, dimmed at night for a reminder"
  expect(nightLevel).toBe(50);
  await act(() => userEvent.click(toggle));
  await expect.poll(() => brightness).toBe(50);
  for (let taps = 0; taps < 8; taps++) await act(() => userEvent.click(page.getByRole("button", { name: "Dimmer", exact: true })));
  await expect.poll(() => brightness).toBe(20);
  for (let taps = 0; taps < 4; taps++) await act(() => userEvent.click(page.getByRole("button", { name: "Brighter", exact: true })));
  await expect.poll(() => brightness).toBe(30);
  await act(() => runtime.runPromise(TestClock.adjust("1 minute")));
  await expect.poll(() => brightness).toBe(60);
  const dimmer = page.getByRole("button", { name: "Dimmer", exact: true }).element();
  await act(async () => {
    tap(dimmer);
    tap(dimmer);
    await expect.poll(() => brightness).toBe(40);
    tap(dimmer);
  });
  await expect.poll(() => brightness).toBe(30);
  const workspace = await runtime.runPromise(Workspaces);
  await act(async () => {
    await runtime.runPromise(workspace.send({ type: "undoPreferences" }, sentBy("Person")));
    await expect.poll(() => brightness).toBe(40);
    tap(dimmer);
  });
  await expect.poll(() => brightness).toBe(30);
});

async function openOfflineSetup() {
  localStorage.clear();
  onTestFinished(() => localStorage.clear());
  await mockNetworkReach()(false);
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, onboarding: true }));
  await mount(runtime);
  return { runtime, setup: page.getByRole("region", { name: "Setting up" }) };
}

function deferred() {
  let resolve = () => {};
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve: () => resolve() };
}

function tablet(stored: { revision: number; value: string | null }, wake?: WakePort) {
  const demands: { agent: boolean; idle: boolean }[] = [];
  const store = { readable: true, acceptsWrites: true, refused: 0 };
  const audio = { step: 9, min: 0, max: 15, muted: false };
  const screen = { brightness: 100 };
  const device = () => ({ volume: { ...audio }, brightness: { percent: screen.brightness } });
  const listening = deferred();
  let report = () => {};
  let nextRead: (() => Promise<ReturnType<typeof device>>) | undefined;
  const clock = Layer.effectDiscard(TestClock.setTime(new Date(2026, 10, 20, 12).getTime())).pipe(Layer.provideMerge(TestClock.layer()));
  const start = (agent?: ReturnType<typeof deviceAgent>["agent"], care?: CareBoundary) => ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    wake,
    agent,
    care,
    display: {
      setPowerDemand: (demand) => { demands.push(demand); return Promise.resolve(); },
      getDevice: () => {
        const pending = nextRead;
        nextRead = undefined;
        return pending ? pending() : Promise.resolve(device());
      },
      setBrightness: ({ percent }) => { screen.brightness = percent; return Promise.resolve(); },
      setVolume: (choice) => { Object.assign(audio, choice); return Promise.resolve(); },
      addListener: (_, listener) => {
        report = listener;
        listening.resolve();
        return Promise.resolve({ remove: () => Promise.resolve() });
      },
    },
    preferences: {
      read: () => store.readable ? Promise.resolve({ ...stored }) : Promise.reject(new Error("unreadable")),
      write: ({ revision, value }) => {
        if (!store.acceptsWrites || revision !== stored.revision) return Promise.reject(new Error(`refused ${++store.refused}`));
        Object.assign(stored, { revision: revision + 1, value });
        return Promise.resolve({ revision: stored.revision });
      },
    },
  }).pipe(Layer.provideMerge(clock)));
  const holdRead = (reading: ReturnType<typeof device>) => {
    const taken = deferred();
    const released = deferred();
    nextRead = () => { taken.resolve(); return released.promise.then(() => reading); };
    onTestFinished(() => released.resolve());
    return { taken: taken.promise, release: () => released.resolve() };
  };
  const saved = (): unknown => JSON.parse(stored.value ?? "{}");
  return { store, audio, screen, device, listening: listening.promise, report: () => report(), holdRead, start, saved, demand: () => demands.at(-1) };
}

it('Keep mute after a failed save and restart (spec/app/preferences.md, "Only the current storage acknowledgement confirms persistence")', async () => {
  const stored: { revision: number; value: string | null } = { revision: 0, value: null };
  const { store, audio, start, saved } = tablet(stored);
  store.acceptsWrites = false;
  const runtime = start();
  const first = tabletView(runtime);
  try {
    await first.render();
    await act(() => userEvent.click(page.getByRole("button", { name: "Volume", exact: true })));
    await act(() => userEvent.click(page.getByRole("button", { name: "Mute", exact: true })));
    await expect.element(page.getByText("Muted")).toBeVisible();
    await expect.poll(() => store.refused).toBe(1);
    store.acceptsWrites = true;
    await act(() => runtime.runPromise(TestClock.adjust("1 minute")));
    await expect.poll(() => stored.revision).toBe(1);
  } finally {
    await first.dispose();
  }
  await mount(start());
  await act(() => userEvent.click(page.getByRole("button", { name: "Volume", exact: true })));
  await expect.element(page.getByText("Muted")).toBeVisible();
  const louder = page.getByRole("button", { name: "Louder", exact: true }).element();
  await act(() => Promise.resolve().then(() => { tap(louder); tap(louder); }));
  await expect.element(page.getByRole("slider", { name: "Volume" })).toHaveAttribute("aria-valuenow", "20");
  await expect.poll(saved).toMatchObject({ muted: false, volume: 20 });
  await expect.poll(() => audio.step).toBe(3);
});

// spec/app/preferences.md, "Settings that could not be read are never replaced"
it("Keep every setting when the tablet cannot read them at first", async () => {
  const kept = { ...defaults, textSize: "Largest", pace: "Slower", volume: 40 };
  const { store, audio, start, saved } = tablet({ revision: 1, value: JSON.stringify(kept) });
  store.readable = false;
  const runtime = start();
  await mount(runtime);
  await act(() => userEvent.click(page.getByRole("button", { name: "Volume", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Mute", exact: true })));
  await expect.element(page.getByText("Muted")).toBeVisible();
  const workspace = await runtime.runPromise(Workspaces);
  const preferences = async () => (await runtime.runPromise(workspace.get())).preferences;
  await expect.poll(async () => (await preferences()).saving).toBe("SaveFailed");
  expect(saved()).toEqual(kept);
  store.readable = true;
  await act(() => runtime.runPromise(TestClock.adjust("1 minute")));
  await expect.poll(saved).toEqual({ ...kept, muted: true });
  expect((await preferences()).session).toEqual({ ...kept, muted: true });
  await act(() => runtime.runPromise(workspace.send({ type: "undoPreferences" }, sentBy("Person"))));
  await expect.poll(saved).toEqual(kept);
  await expect.poll(() => audio.step).toBe(6);
});

// spec/app/shell.md, "Story: Keep control through interruptions"; spec/app/wake.md, "Settings and the sleep screen say when wake detection is unavailable"
it('Call Grace from any app or while the screen sleeps (spec/app/wake.md, "Story: Call Grace from any app or while the screen sleeps")', async () => {
  const wake = wakeBoundary();
  const click = (name: string) => act(() => userEvent.click(page.getByRole("button", { name, exact: true })));
  const { start, saved, store, demand } = tablet({ revision: 1, value: JSON.stringify({ ...defaults, wakeEnabled: false }) }, wake.port);
  await mount(start());
  const story = 'spec/app/shell.md, "Story: Keep control through interruptions"';
  const rail = page.getByRole("navigation", { name: "Rail" });
  await expect.element(rail).toHaveAttribute("data-story", story);
  await expect.element(rail).toHaveAttribute("data-quint", "conserveBattery");
  await expect.poll(demand).toEqual({ agent: false, idle: true });
  await click("Settings");
  await click("Grace’s voice");
  await expect.poll(demand).toEqual({ agent: false, idle: false });
  const settings = page.getByRole("region", { name: "Grace’s voice" });
  await expect.element(settings).toHaveAttribute("data-story", 'spec/app/wake.md, "Story: Call Grace from any app or while the screen sleeps"');
  await expect.element(settings).toHaveAttribute("data-quint", "mayArmWake");
  const toggle = page.getByRole("switch", { name: "Listen for “Hey Grace”" });
  await expect.element(toggle).toHaveAttribute("data-story", 'spec/app/preferences.md, "Story: Adjust Grace without losing my choices"');
  await expect.element(toggle).toHaveAttribute("data-quint", "preview");
  await expect.element(toggle).toBeEnabled();
  await act(() => userEvent.click(toggle));
  await expect.poll(saved).toMatchObject({ wakeEnabled: true });
  expect([wake.armed(), wake.permitted()]).toEqual([null, false]);
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
  await click("Allow microphone");
  await expect.poll(wake.armed).not.toBeNull();
  const beforeLow = wake.armed();
  if (beforeLow === null) throw new Error("Wake must be armed before the battery drops");
  await wake.report(true);
  await expect.poll(wake.armed).toBeNull();
  await expect.element(page.getByText("Paused to save battery. You can still tap Ask Grace.")).toBeVisible();
  await expect.element(toggle).toBeChecked();
  await expect.element(toggle).toBeEnabled();
  expect(saved()).toMatchObject({ wakeEnabled: true });
  await wake.detect(beforeLow);
  expect(wake.chimes()).toBe(0);
  const showSleep = page.getByRole("button", { name: "Show sleep screen", exact: true });
  await expect.element(showSleep).toHaveAttribute("data-story", story);
  await expect.element(showSleep).toHaveAttribute("data-quint", "sleep");
  await click("Show sleep screen");
  await expect.poll(demand).toEqual({ agent: false, idle: true });
  const sleepScreen = page.getByRole("button", { name: "Wake Grace", exact: true });
  await expect.element(sleepScreen).toHaveAccessibleDescription("Touch the screen to wake it");
  await wake.report(false);
  await expect.poll(wake.armed).not.toBeNull();
  expect(wake.armed()).not.toBe(beforeLow);
  await wake.detect(beforeLow);
  await expect.element(sleepScreen).toHaveAccessibleDescription("Say “Hey Grace”, or touch the screen");
  expect(wake.chimes()).toBe(0);
  await click("Wake Grace");
  await expect.poll(wake.armed).not.toBeNull();
  // spec/app/wake.md, "A busy microphone or a loading detector is temporary, and Grace tries again"
  for (const [waiting, words] of [["loading", "Getting ready…"], ["busy", "Grace can’t use the microphone right now. She’ll try again."]] as const) {
    await wake.wait(waiting);
    await expect.element(settings.getByText(words)).toBeVisible();
    await expect.element(page.getByText("Not available on this device.")).not.toBeInTheDocument();
    await expect.element(toggle).toBeChecked();
    await expect.element(toggle).toBeEnabled();
    await expect.poll(wake.armed).toBeNull();
  }
  await wake.wait();
  await expect.poll(wake.armed).not.toBeNull();
  const earlier = wake.armed();
  if (earlier === null) throw new Error("Wake needs to be armed before it can be disabled");
  store.acceptsWrites = false;
  await act(() => userEvent.click(toggle));
  await expect.poll(wake.armed).toBeNull();
  await expect.poll(() => store.refused).toBe(1);
  expect(saved()).toMatchObject({ wakeEnabled: true });
  store.acceptsWrites = true;
  await click("Try again");
  await expect.poll(saved).toMatchObject({ wakeEnabled: false });
  await wake.report(true);
  await wake.report(false);
  await expect.element(toggle).not.toBeChecked();
  expect(wake.armed()).toBeNull();
  await click("Show sleep screen");
  await expect.element(sleepScreen).toBeVisible();
  await wake.detect(earlier);
  await expect.element(sleepScreen).toBeVisible();
  await click("Wake Grace");
  await expect.element(page.getByRole("button", { name: "Close Grace" })).not.toBeInTheDocument();
  await act(() => userEvent.click(toggle));
  await expect.poll(wake.armed).not.toBeNull();
  const beforeSleep = wake.armed();
  await click("Show sleep screen");
  await expect.element(sleepScreen).toBeVisible();
  await expect.poll(() => {
    const armed = wake.armed();
    return armed !== null && armed !== beforeSleep;
  }).toBe(true);
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  onTestFinished(() => { hidden.mockRestore(); });
  await wake.report();
  await expect.poll(wake.armed).toBeNull();
  hidden.mockReturnValue(false);
  await act(() => Promise.resolve(document.dispatchEvent(new Event("visibilitychange"))));
  await expect.poll(wake.armed).not.toBeNull();
  await wake.detect();
  await expect.element(sleepScreen).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Close Grace" })).toBeVisible();
});

// spec/app/shell.md, "Low battery pauses background work and lets Android sleep"; spec/app/workspace.md, "Device changes and permission changes stop work before the new context is used"
it('“Hey Grace” works out of the box on a tablet that grants the microphone (spec/app/wake.md, "Story: Call Grace from any app or while the screen sleeps")', async () => {
  const wake = wakeBoundary(true);
  const { start, demand } = tablet({ revision: 0, value: null }, wake.port);
  const { agent, warmed, listeners } = deviceAgent();
  const runtime = start(agent);
  await mount(runtime);
  await expect.poll(wake.armed).not.toBeNull();
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
  await wake.report(true);
  await expect.poll(wake.armed).toBeNull();
  await act(() => Promise.resolve(listeners.get("status")?.({ state: "stopped" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Ask Grace", exact: true })));
  await expect.poll(demand).toEqual({ agent: true, idle: false });
  // spec/app/workspace.md, "Opening Grace while her agent starts says she is getting ready, then listens"
  const starting = page.getByText("One moment, I’m getting ready.");
  await expect.element(starting).toBeVisible();
  await act(() => runtime.runPromise(TestClock.adjust("5 seconds")));
  await expect.element(page.getByText(/can’t answer.*use your phone/)).toBeVisible();
  await act(() => Promise.resolve(listeners.get("status")?.({ state: "starting" })));
  await expect.element(starting).toBeVisible();
  await act(() => Promise.resolve(listeners.get("status")?.({ state: "running" })));
  await expect.element(starting).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Close Grace", exact: true })).toBeVisible();
  await expect.element(page.getByRole("switch", { name: "Mic off" })).toBeEnabled();
  expect(warmed).toEqual([]);
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Grace", exact: true })));
  await expect.poll(demand).toEqual({ agent: false, idle: true });
  expect(wake.armed()).toBeNull();
  await wake.report(false);
  await expect.poll(wake.armed).not.toBeNull();
});

// spec/app/shell.md, "Story: Keep control through interruptions"; spec/app/shell.md, "Low battery pauses background work and lets Android sleep"
it("A call on Home prevents forced sleep without starting the idle agent", async () => {
  const wake = wakeBoundary(true);
  const { start, demand } = tablet({ revision: 0, value: null }, wake.port);
  const runtime = start(undefined, { videoCallingEnabled: true, call: liveCallWithAnna });
  await mount(runtime);
  await expect.poll(wake.armed).not.toBeNull();
  await wake.report(true);
  await expect.poll(wake.armed).toBeNull();
  await expect.poll(demand).toEqual({ agent: false, idle: false });
  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.hangUp())));
  await expect.poll(demand).toEqual({ agent: false, idle: true });
});

it('Adjust Grace without losing my choices: follow the tablet\'s volume keys (spec/app/preferences.md, "Story: Adjust Grace without losing my choices")', async () => {
  const value = JSON.stringify({ voiceOutput: true, pace: "Normal", textSize: "StandardText", volume: 20, muted: false, brightness: 100, nightDimming: false, wakeEnabled: true });
  const { audio, screen, device, listening, report, holdRead, start, saved } = tablet({ revision: 1, value });
  await mount(start());
  await act(() => userEvent.click(page.getByRole("button", { name: "Volume", exact: true })));
  const slider = page.getByRole("slider", { name: "Volume" });
  await expect.element(slider).toHaveAttribute("aria-valuenow", "20");
  await expect.poll(() => audio.step).toBe(3);
  await listening;
  audio.step = 6;
  const stale = holdRead(device());
  report();
  await stale.taken;
  await act(() => userEvent.click(page.getByRole("button", { name: "Louder", exact: true })));
  stale.release();
  await expect.poll(() => audio.step).toBe(5);
  await expect.poll(saved).toMatchObject({ muted: false, volume: 30 });
  await act(() => userEvent.click(page.getByRole("dialog", { name: "Volume" }).getByRole("button", { name: "Close", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Settings", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Brightness", exact: true })));
  audio.step = 9;
  const raised = holdRead(device());
  report();
  await raised.taken;
  await act(() => userEvent.click(page.getByRole("button", { name: "Dimmer", exact: true })));
  raised.release();
  await expect.poll(() => screen.brightness).toBe(90);
  await expect.poll(saved).toMatchObject({ muted: false, volume: 60, brightness: 90 });
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Settings", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Volume", exact: true })));
  await expect.element(slider).toHaveAttribute("aria-valuenow", "60");
  holdRead({ ...device(), volume: { ...audio, step: 10 } }).release();
  audio.step = 11;
  report();
  report();
  await expect.element(slider).toHaveAttribute("aria-valuenow", "73");
  await expect.poll(saved).toMatchObject({ muted: false, volume: 73 });
  expect(audio.step).toBe(11);
});

// spec/app/setup.md, "Story: Set up my tablet"; spec/app/setup.md, "Set-up reads its recorded lines offline and Talk practice needs cloud speech"
it('reads the new tablet’s Wi-Fi and account steps before sign-in, and stops on mute or close', async () => {
  const { runtime, setup } = await openOfflineSetup();
  const read = setup.getByRole("button", { name: "Read aloud" });
  const audio = () => setup.element().querySelector("audio");
  const expectPlayback = (previousSource?: string) => expect.poll(() => {
    const player = audio();
    return player?.currentSrc && player.currentSrc !== previousSource ? player.currentTime : 0;
  }, { timeout: 10_000 }).toBeGreaterThan(0);
  await expect.element(setup.getByText(setupPrompts.WifiStep)).toBeVisible();
  await expect.poll(() => audio()?.currentSrc.startsWith("blob:")).toBe(true);
  await act(() => userEvent.click(read));
  await expectPlayback();
  const firstSource = audio()?.currentSrc;
  await act(() => userEvent.click(setup.getByRole("button", { name: "Not now" })));
  await expect.element(setup.getByText(setupPrompts.AccountStep)).toBeVisible();
  await expectPlayback(firstSource);
  expect(audio()?.currentSrc).toMatch(/^blob:/);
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
  await expectPlayback();
  const last = audio();
  await act(() => userEvent.click(setup.getByRole("button", { name: "Close", exact: true })));
  await expect.element(setup).not.toBeInTheDocument();
  expect(last?.paused).toBe(true);
  expect(last?.getAttribute("src")).toBeNull();

  // spec/app/deviceKeys.md, "Back and Home never end a call, answer a sheet or throw away a review"; spec/app/setup.md, "Leaving mid-way resumes at the same step"
  const carryOn = page.getByRole("button", { name: "Carry on setting up" });
  for (const leave of [
    async () => { expect(await pressBack()).toBe(true); },
    () => act(() => { window.dispatchEvent(new Event("launcher-home")); return Promise.resolve(); }),
  ]) {
    await act(() => userEvent.click(carryOn));
    await expect.element(setup.getByText(setupPrompts.AccountStep)).toBeVisible();
    await act(() => userEvent.click(setup.getByRole("button", { name: "Set up Grace account" })));
    await leave();
    await expect.element(setup).not.toBeInTheDocument();
    await expect.element(carryOn).toBeVisible();
  }
  expect(await pressBack()).toBe(false);
});

// spec/app/setup.md, "Every step but the explanation can be put off, at a stated cost, and is offered again in one place"
it('Not now on speaking speed or text size puts back the setting she had before trying others (spec/app/setup.md, "Story: Set up my tablet")', async () => {
  const { runtime, setup } = await openOfflineSetup();
  const press = (name: string) => act(() => userEvent.click(setup.getByRole("button", { name, exact: true })));
  const chosen = () => {
    const { pace, textSize } = runtime.runSync(Effect.flatMap(Workspaces, (machine) => machine.get())).preferences.session;
    return [pace, textSize];
  };
  for (const step of ["WifiStep", "AccountStep", "NameStep"] as const) {
    await expect.element(setup.getByText(setupPrompts[step])).toBeVisible();
    await press("Not now");
  }
  await expect.element(setup.getByText(setupPrompts.PaceStep)).toBeVisible();
  await press("Slower");
  await press("Faster");
  await expect.poll(chosen).toEqual(["Faster", "StandardText"]);
  await press("Not now");
  await expect.element(setup.getByText(setupPrompts.TextSizeStep)).toBeVisible();
  await expect.poll(chosen).toEqual(["Normal", "StandardText"]);
  await press("Largest");
  await expect.poll(chosen).toEqual(["Normal", "Largest"]);
  await press("Not now");
  await expect.element(setup.getByText(setupPrompts.ExplainStep)).toBeVisible();
  await expect.poll(chosen).toEqual(["Normal", "StandardText"]);
});

// spec/app/localPii.md, "Story: Enable or disable local PII redaction and load or unload its model"; spec/app/conversation.md, "Detected private content is removed before the conversation continues"
it('Enable or disable local PII redaction and load or unload its model', async () => {
  const stored: { revision: number; value: string | null } = {
    revision: 1,
    value: JSON.stringify({ ...defaults, localPiiRedaction: false }),
  };
  const saved = (): unknown => JSON.parse(stored.value ?? "{}");
  let warmCalls = 0;
  let unloadCalls = 0;
  const piiPort: LocalPiiPort = {
    warmPii: () => { warmCalls += 1; return Promise.resolve(); },
    unloadPii: () => { unloadCalls += 1; return Promise.resolve(); },
    createSession: () => {
      const mapping = new Map<string, string>();
      const swap = (text: string, value: string, token: string) => {
        if (!text.includes(value)) return text;
        mapping.set(token, value);
        return text.replaceAll(value, token);
      };
      return {
        redact: (text) => swap(swap(text, "Margaret Chen", "[PERSON_1]"), "margaret@example.org", "[EMAIL_1]"),
        restore: (text) => {
          let out = text;
          for (const [token, value] of mapping) out = out.replaceAll(token, value);
          return out;
        },
      };
    },
  };
  const device = deviceAgent((_history, text) => {
    const said = sentTurn({ text }).said ?? text;
    return Promise.resolve(JSON.stringify({ text: `Drafting note for ${said}`, answers: [], actions: [] }));
  });
  const knownVaultRedactor = createKnownSecretRedactor(["Sunburst!42", "884422119900"]);
  const vaultFailures: ("unavailable" | "closed" | "rejected")[] = [];
  let vaultChecks = 0;
  let accountVaultChecks = 0;
  const vault: PasswordVaultClient = {
    status: () => Promise.reject(new Error("not-admitted")),
    unlock: () => Promise.reject(new Error("not-admitted")),
    lock: () => Promise.reject(new Error("not-admitted")),
    list: () => Promise.reject(new Error("not-admitted")),
    anySaved: () => Promise.reject(new Error("not-admitted")),
    openEditor: () => Promise.reject(new Error("not-admitted")),
    remove: () => Promise.reject(new Error("not-admitted")),
    reveal: () => Promise.reject(new Error("not-admitted")),
    copy: () => Promise.reject(new Error("not-admitted")),
    openAutofillSettings: () => Promise.reject(new Error("not-admitted")),
    redactKnownSecrets: () => {
      accountVaultChecks += 1;
      return Promise.reject(new Error("not-admitted"));
    },
  };
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    agent: device.agent,
    localPii: piiPort,
    vault,
    privateView: {
      protect: () => Promise.resolve(),
      redactKnownSecrets: ({ text }) => {
        vaultChecks += 1;
        const failure = vaultFailures.shift();
        if (failure === "rejected") return Promise.reject(new Error("The vault did not answer"));
        return Promise.resolve(failure === undefined ? { ...knownVaultRedactor.redact(text), outcome: "checked" } : { redacted: text, replacementCount: 0, outcome: failure });
      },
    },
    preferences: {
      read: () => Promise.resolve({ ...stored }),
      write: ({ revision, value }) => {
        if (revision !== stored.revision) return Promise.reject(new Error("stale revision"));
        Object.assign(stored, { revision: revision + 1, value });
        return Promise.resolve({ revision: stored.revision });
      },
    },
  }));
  await mount(runtime);
  const click = (name: string) => act(() => userEvent.click(page.getByRole("button", { name, exact: true })));
  await click("Settings");
  await click("What Grace remembers");
  const toggle = page.getByRole("switch", { name: "Local PII redaction" });
  await expect.element(toggle).toHaveAttribute("aria-checked", "false");
  await expect.element(page.getByText("Model unloaded")).toBeVisible();
  expect(warmCalls).toBe(0);
  expect(unloadCalls).toBe(0);
  expect(device.piiToggles).toEqual([]);

  await act(() => userEvent.click(toggle));
  await expect.element(toggle).toHaveAttribute("aria-checked", "true");
  await expect.poll(() => warmCalls).toBe(1);
  await expect.poll(() => device.piiToggles).toEqual([true]);
  await expect.element(page.getByText("Model loaded")).toBeVisible();
  const sendToGraceFromSettings = async (expectedCount: number) => {
    await click("Close Settings");
    await click("Ask Grace");
    await act(() => userEvent.type(page.getByRole("textbox", { name: "Message to Grace" }), "Email Margaret Chen at margaret@example.org"));
    await click("Send");
    await expect.poll(() => device.requests.length).toBe(expectedCount);
  };

  await expect.poll(saved).toMatchObject({ localPiiRedaction: true });
  await sendToGraceFromSettings(1);
  expect(sentTurn(device.requests[0].body).said).toBe("Email [PERSON_1] at [EMAIL_1]");
  await expect.element(page.getByText("Drafting note for Email Margaret Chen at margaret@example.org")).toBeVisible();

  await click("Close Grace");
  await click("Settings");
  await click("What Grace remembers");
  await act(() => userEvent.click(toggle));
  await expect.element(toggle).toHaveAttribute("aria-checked", "false");
  await expect.poll(() => unloadCalls).toBe(1);
  await expect.poll(() => device.piiToggles).toEqual([true, false]);
  await expect.element(page.getByText("Model unloaded")).toBeVisible();
  await expect.poll(saved).toMatchObject({ localPiiRedaction: false });

  await sendToGraceFromSettings(2);
  expect(sentTurn(device.requests[1].body).said).toBe("Email Margaret Chen at margaret@example.org");
  await act(() => userEvent.type(page.getByRole("textbox", { name: "Message to Grace" }), "Use Sunburst!42 and reference 8844 2211 9900"));
  await click("Send");
  await expect.poll(() => device.requests.length).toBe(3);
  expect(sentTurn(device.requests[2].body).said).toBe(`Use ${KNOWN_SECRET_PLACEHOLDER} and reference ${KNOWN_SECRET_PLACEHOLDER}`);
  for (const [at, said] of ["My SSN is 123-45-6789", "My social is 123456789"].entries()) {
    await act(() => userEvent.type(page.getByRole("textbox", { name: "Message to Grace" }), said));
    await click("Send");
    await expect.poll(() => page.getByText(privateNotice).elements().length).toBe(at + 1);
    expect(device.requests.length).toBe(3);
  }

  // spec/app/localPii.md, "A turn that could not be checked for her saved passwords is not sent"
  const ask = async (words: string) => {
    await act(() => userEvent.type(page.getByRole("textbox", { name: "Message to Grace" }), words));
    await click("Send");
  };
  const checksBefore = vaultChecks;
  vaultFailures.push("unavailable", "rejected");
  await ask("Is Sunburst!42 the right one?");
  await expect.element(page.getByText("Grace couldn’t answer just now. Please try again.")).toBeVisible();
  expect(vaultChecks - checksBefore).toBe(2);
  expect(device.requests.length).toBe(3);
  await expect.element(page.getByText("Is Sunburst!42 the right one?")).toBeVisible();
  vaultFailures.push("unavailable");
  await ask("Try Sunburst!42 again");
  await expect.poll(() => device.requests.length).toBe(4);
  expect(sentTurn(device.requests[3].body).said).toContain(`Try ${KNOWN_SECRET_PLACEHOLDER} again`);
  expect(JSON.stringify(device.requests[3].body)).not.toContain("Sunburst!42");
  vaultFailures.push("closed", "closed", "closed");
  await ask("What day is it?");
  await expect.poll(() => device.requests.length).toBe(5);
  vaultFailures.length = 0;
  expect(accountVaultChecks).toBe(0);

  await click("Close Grace");
  await click("Settings");
  await click("What Grace remembers");
  await act(() => userEvent.click(toggle));
  await expect.poll(() => warmCalls).toBe(2);
  await expect.poll(() => device.piiToggles).toEqual([true, false, true]);
  await expect.element(page.getByText("Model loaded")).toBeVisible();
});

// spec/app/localPii.md, "Toggling local PII redaction loads the model when enabled and unloads it when disabled"
it("Say plainly when this tablet has no recognizer to hide names and addresses", async () => {
  const device = deviceAgent(undefined, false);
  await mount(ManagedRuntime.make(application(undefined, undefined, { native: true, agent: device.agent })));
  const click = (name: string) => act(() => userEvent.click(page.getByRole("button", { name, exact: true })));
  await click("Settings");
  await click("What Grace remembers");
  await expect.poll(() => device.piiToggles).toEqual([true]);
  await expect.element(page.getByText("Unavailable on this device")).toBeVisible();
  const toggle = page.getByRole("switch", { name: "Local PII redaction" });
  await expect.element(toggle).toBeDisabled();
  await expect.element(toggle).toHaveAttribute("aria-checked", "false");
  await expect.element(page.getByText("This tablet can’t hide names, emails, and addresses, so Grace Cloud receives them as you say them.")).toBeVisible();
  expect(page.getByText(/Runs a small model on this tablet to hide names/).query()).toBeNull();
  await expect.element(page.getByText("Grace removes the passwords, card numbers, and codes it recognizes before asking Grace Cloud, even when this switch is off.")).toBeVisible();
});
