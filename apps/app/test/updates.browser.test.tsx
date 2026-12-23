// spec/app/updates.md, "Story: Keep Grace and Grace OS up to date safely"
import { Effect, ManagedRuntime } from "effect";
import { act } from "react";
import { expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import type { DeviceFacts } from "../gen/app__deviceEdition.ts";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import { application } from "../src/app.vibe";
import { CarePlatform, type CareBoundary } from "../src/carePlatform.vibe";
import type { GraceUpdaterPlugin, GraceUpdaterSnapshot } from "../src/updaterPlugin.ts";
import type { Runtime } from "../src/useApp.ts";
import { setTabletOnline } from "./careFixtures.ts";
import { liveCallWithAnna } from "./liveCall.ts";
import { actOnScreen, mount, signInToGrace } from "./screen.tsx";
import "../src/main.css";

actOnScreen();

const ordinaryTablet: DeviceFacts = { osImage: false, managed: false, selfUpdates: false, otherAppAccess: false, screenCapture: false };
const managedTablet: DeviceFacts = { ...ordinaryTablet, managed: true };
const graceOs: DeviceFacts = { ...ordinaryTablet, osImage: true, selfUpdates: true };
const checkedAt = new Date().setHours(9, 2, 0, 0);
const PIN = "b89e0e36e36e753e9e951ceaa63bae853fab76935df7a4153bcfc2ccebc7d3d7";

function fakeUpdater(initial: GraceUpdaterSnapshot) {
  let current = initial;
  const listeners = new Set<(snapshot: unknown) => void>();
  const busyChanges: boolean[] = [];
  const callChanges: boolean[] = [];
  let openedSettings = 0;
  let installCalls = 0;
  let onCheck: (() => GraceUpdaterSnapshot) | undefined;
  let onInstall: (() => GraceUpdaterSnapshot) | undefined;
  let onOsCheck: (() => GraceUpdaterSnapshot) | undefined;

  const emit = (next: GraceUpdaterSnapshot) => {
    current = next;
    for (const listener of listeners) listener(next);
  };

  const plugin: GraceUpdaterPlugin = {
    getStatus: () => Promise.resolve(current),
    checkNow: () => {
      if (onCheck) current = onCheck();
      return Promise.resolve(current);
    },
    installNow: () => {
      installCalls += 1;
      if (onInstall) current = onInstall();
      return Promise.resolve(current);
    },
    openInstallPermissionSettings: () => {
      openedSettings += 1;
      return Promise.resolve();
    },
    checkOsUpdate: () => {
      if (onOsCheck) current = onOsCheck();
      return Promise.resolve(current);
    },
    setBusy: ({ busy, inCall }) => {
      busyChanges.push(busy);
      callChanges.push(inCall);
      return Promise.resolve();
    },
    addListener: (_event, listener) => {
      listeners.add(listener);
      return Promise.resolve({
        remove: () => {
          listeners.delete(listener);
          return Promise.resolve();
        },
      });
    },
  };

  return {
    plugin,
    emit,
    busyChanges,
    callChanges,
    openedSettings: () => openedSettings,
    installCalls: () => installCalls,
    setHandlers: (handlers: {
      check?: () => GraceUpdaterSnapshot;
      install?: () => GraceUpdaterSnapshot;
      osCheck?: () => GraceUpdaterSnapshot;
    }) => {
      onCheck = handlers.check;
      onInstall = handlers.install;
      onOsCheck = handlers.osCheck;
    },
  };
}

const tap = (name: string) => act(() => userEvent.click(page.getByRole("button", { name, exact: true })));
const tapMatch = (name: RegExp) => act(() => userEvent.click(page.getByRole("button", { name })));
const pushSnapshot = (updater: ReturnType<typeof fakeUpdater>, next: GraceUpdaterSnapshot) =>
  act(() => { updater.emit(next); return Promise.resolve(); });

async function openAbout(
  initial: GraceUpdaterSnapshot,
  handlers?: Parameters<ReturnType<typeof fakeUpdater>["setHandlers"]>[0],
  care?: CareBoundary,
) {
  const updater = fakeUpdater(initial);
  if (handlers) updater.setHandlers(handlers);
  const runtime: Runtime = ManagedRuntime.make(application(undefined, undefined, { native: true, updater: updater.plugin, care }));
  await mount(runtime);
  await tap("Settings");
  await tap("About this tablet");
  return { updater, runtime };
}

it('Managed tablet installs update silently (spec/app/updates.md, "Story: Keep Grace and Grace OS up to date safely")', async () => {
  const base: GraceUpdaterSnapshot = {
    ...managedTablet,
    installPermissionGranted: false,
    installedVersionCode: 1000,
    installedVersionName: "0.1.0",
    expectedSignerSha256: PIN,
    status: "up-to-date",
    lastCheckedAt: checkedAt,
    osStatus: "unavailable",
  };
  const { updater } = await openAbout(base, {
    check: () => ({
      ...base,
      status: "available",
      candidateVersionCode: 1001,
      candidateVersionName: "0.1.1",
      candidateSignerSha256: PIN,
    }),
    install: () => ({
      ...base,
      installedVersionCode: 1001,
      installedVersionName: "0.1.1",
      status: "up-to-date",
    }),
  });

  await expect.element(page.getByText("Grace tablet · 0.1.0 · Managed tablet")).toBeVisible();
  await expect.element(page.getByText("Everything is up to date. Last checked for updates today at 9:02 am.")).toBeVisible();
  await expect.element(page.getByText("System updates")).not.toBeInTheDocument();

  await tapMatch(/^Check for updates/);
  await expect.element(page.getByText("Update 0.1.1 is available.")).toBeVisible();

  await pushSnapshot(updater, {
    ...base,
    status: "downloading",
    candidateVersionCode: 1001,
    candidateVersionName: "0.1.1",
    candidateSignerSha256: PIN,
    downloadProgressPercent: 45,
  });
  await expect.element(page.getByText("Downloading update (45%)…")).toBeVisible();

  await pushSnapshot(updater, {
    ...base,
    status: "ready-to-install",
    candidateVersionCode: 1001,
    candidateVersionName: "0.1.1",
    candidateSignerSha256: PIN,
  });
  await expect.element(page.getByRole("button", { name: /^Install update/ })).toBeVisible();

  await tapMatch(/^Install update/);
  await expect.element(page.getByText("Grace tablet · 0.1.1 · Managed tablet")).toBeVisible();
  await expect.element(page.getByText(/Everything is up to date\./)).toBeVisible();
  expect(updater.installCalls()).toBe(1);
});

it('Rejects bad signer and downgrade (spec/app/updates.md, "Only a newer candidate signed by the pinned certificate is admitted")', async () => {
  const base: GraceUpdaterSnapshot = {
    ...managedTablet,
    installPermissionGranted: false,
    installedVersionCode: 1005,
    installedVersionName: "0.1.5",
    expectedSignerSha256: PIN,
    status: "up-to-date",
    osStatus: "unavailable",
  };
  const { updater } = await openAbout(base);
  const upToDate = page.getByText(/Everything is up to date\./);
  const failed = page.getByText("Couldn't check for updates right now.");
  const rejectedOffers: readonly { offer: GraceUpdaterSnapshot; shown: typeof failed; hidden: typeof failed }[] = [
    { offer: { ...base, status: "ready-to-install", candidateVersionCode: 1006, candidateVersionName: "0.1.6", candidateSignerSha256: "0".repeat(64) }, shown: failed, hidden: upToDate },
    { offer: { ...base, status: "ready-to-install", candidateVersionCode: 1004, candidateVersionName: "0.1.4", candidateSignerSha256: PIN }, shown: upToDate, hidden: failed },
  ];
  for (const { offer, shown, hidden } of rejectedOffers) {
    updater.setHandlers({ check: () => offer });
    await tapMatch(/^Check for updates/);
    await expect.element(shown).toBeVisible();
    await expect.element(hidden).not.toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: /^Install update/ })).not.toBeInTheDocument();
  }
});

it('Defers install while Grace is busy (spec/app/updates.md, "Busy activity defers installation and system updates appear only on Grace OS")', async () => {
  const base: GraceUpdaterSnapshot = {
    ...managedTablet,
    installPermissionGranted: false,
    installedVersionCode: 1000,
    installedVersionName: "0.1.0",
    expectedSignerSha256: PIN,
    status: "ready-to-install",
    candidateVersionCode: 1002,
    candidateVersionName: "0.1.2",
    candidateSignerSha256: PIN,
    osStatus: "unavailable",
  };
  const { updater, runtime } = await openAbout(base);

  await expect.element(page.getByRole("button", { name: /^Install update/ })).toBeVisible();

  await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (machine) =>
    Effect.gen(function* () {
      yield* machine.send({ type: "setAvailability", availability: { connection: "Online", reasoning: true, microphone: false, observation: false } }, sentBy("Host"));
      yield* machine.send({ type: "openGrace" }, sentBy("Person"));
      yield* machine.send({ type: "interact", input: { tag: "Resize", expanded: false } }, sentBy("Person"));
      yield* machine.send({ type: "interact", input: { tag: "TypeIntoChat" } }, sentBy("Person"));
      const edited = yield* machine.send({ type: "interact", input: { tag: "EditDraft", text: "Check my bills" } }, sentBy("Person"));
      yield* machine.send({ type: "interact", input: { tag: "SendDraft", revision: edited.state.assistant.conversation.draftRevision } }, sentBy("Person"));
    }),
  )));

  await expect.element(page.getByText("Update waiting")).toBeVisible();
  await expect.element(page.getByRole("button", { name: /^Install update/ })).not.toBeInTheDocument();
  expect(updater.busyChanges).toContain(true);

  await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (machine) =>
    Effect.gen(function* () {
      const cur = yield* machine.get();
      yield* machine.send({ type: "interact", input: { tag: "Respond", token: cur.assistant.conversation.generation, text: "Done.", isQuestion: false, answers: [], audible: false } }, sentBy("Host"));
    }),
  )));
  await expect.element(page.getByRole("button", { name: /^Install update/ })).toBeVisible();
  expect(updater.busyChanges).toContain(false);
});

it('Waits for a live call to end before installing (spec/app/updates.md, "Busy activity defers installation and system updates appear only on Grace OS")', async () => {
  const { updater, runtime } = await openAbout({
    ...managedTablet,
    installPermissionGranted: false,
    installedVersionCode: 1000,
    installedVersionName: "0.1.0",
    expectedSignerSha256: PIN,
    status: "ready-to-install",
    candidateVersionCode: 1002,
    candidateVersionName: "0.1.2",
    candidateSignerSha256: PIN,
    osStatus: "unavailable",
  }, undefined, { videoCallingEnabled: true, call: liveCallWithAnna });

  await expect.element(page.getByText("Update waiting")).toBeVisible();
  await expect.element(page.getByRole("button", { name: /^Install update/ })).not.toBeInTheDocument();
  await expect.poll(() => updater.callChanges.at(-1)).toBe(true);
  expect(updater.busyChanges.at(-1)).toBe(true);

  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.hangUp())));
  await expect.element(page.getByRole("button", { name: /^Install update/ })).toBeVisible();
  await expect.poll(() => updater.callChanges.at(-1)).toBe(false);
  expect(updater.installCalls()).toBe(0);
});

it('Waits for a photo being taken before installing (spec/app/updates.md, "Busy activity defers installation and system updates appear only on Grace OS")', async () => {
  const updater = fakeUpdater({
    ...managedTablet,
    installPermissionGranted: false,
    installedVersionCode: 1000,
    installedVersionName: "0.1.0",
    expectedSignerSha256: PIN,
    status: "ready-to-install",
    candidateVersionCode: 1002,
    candidateVersionName: "0.1.2",
    candidateSignerSha256: PIN,
    osStatus: "unavailable",
  });
  const camera = Promise.withResolvers<unknown>();
  let cameraOpened = 0;
  const unused = () => Promise.reject(new Error("Only the camera is used in this journey"));
  const runtime: Runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    updater: updater.plugin,
    files: {
      open: () => Promise.resolve({ lease: "6809777f-9d01-4857-8b5f-5ed6d7376f62" }),
      close: () => Promise.resolve(),
      list: () => Promise.resolve({ entries: [] }),
      capture: () => {
        cameraOpened += 1;
        return camera.promise;
      },
      preview: unused, content: unused, pick: unused, commit: unused, saveAttachments: unused, remove: unused, restore: unused, forget: unused,
    },
  }));
  await mount(runtime);
  await setTabletOnline(runtime, true);
  await signInToGrace(runtime);
  await tap("Page 3");
  await tapMatch(/^Photos\b/);
  await tap("Take photo");
  await expect.poll(() => cameraOpened).toBe(1);
  await expect.poll(() => updater.busyChanges.at(-1)).toBe(true);
  expect(updater.callChanges.at(-1)).toBe(false);

  await act(() => {
    camera.reject(Object.assign(new Error("She backed out of the camera"), { code: "cancelled" }));
    return Promise.resolve();
  });
  await expect.poll(() => updater.busyChanges.at(-1)).toBe(false);
  await tap("Settings");
  await tap("About this tablet");
  await expect.element(page.getByRole("button", { name: /^Install update/ })).toBeVisible();
  expect(updater.installCalls()).toBe(0);
});

// spec/app/updates.md, "Grace says up to date only after a check that finished"; spec/app/shell.md, "About this tablet says when updates were last checked only after the host checked"
it("Says up to date only after a check that finished", async () => {
  const base: GraceUpdaterSnapshot = {
    ...managedTablet,
    installPermissionGranted: false,
    installedVersionCode: 1000,
    installedVersionName: "0.1.0",
    expectedSignerSha256: PIN,
    status: "not-checked",
    osStatus: "unavailable",
  };
  const { updater } = await openAbout(base);
  const notYet = page.getByText("Grace has not checked for updates yet.");
  await expect.element(notYet).toBeVisible();
  await pushSnapshot(updater, base);
  await expect.element(notYet).toBeVisible();
  await expect.element(page.getByText(/is up to date/)).not.toBeInTheDocument();

  const finished: GraceUpdaterSnapshot = { ...base, status: "up-to-date", lastCheckedAt: checkedAt };
  updater.setHandlers({ check: () => finished });
  await tapMatch(/^Check for updates/);
  const upToDate = page.getByText("Everything is up to date. Last checked for updates today at 9:02 am.");
  await expect.element(upToDate).toBeVisible();
  await pushSnapshot(updater, finished);
  await expect.element(upToDate).toBeVisible();

  const failed: GraceUpdaterSnapshot = { ...base, status: "failed", errorMessage: "Update unavailable", lastCheckedAt: checkedAt };
  updater.setHandlers({ check: () => failed });
  await tapMatch(/^Check for updates/);
  const unavailable = page.getByText("Update unavailable. Last checked for updates today at 9:02 am.");
  await expect.element(unavailable).toBeVisible();
  await pushSnapshot(updater, failed);
  await expect.element(unavailable).toBeVisible();
  await expect.element(page.getByText(/is up to date/)).not.toBeInTheDocument();
});

it('Offers no check where updates are not set up (spec/app/updates.md, "Grace says up to date only after a check that finished")', async () => {
  const { updater } = await openAbout({
    ...ordinaryTablet,
    installPermissionGranted: false,
    installedVersionCode: 1000,
    installedVersionName: "0.1.0",
    expectedSignerSha256: PIN,
    status: "not-set-up",
    osStatus: "unavailable",
  });
  await expect.element(page.getByText("Grace tablet · 0.1.0")).toBeVisible();
  await expect.element(page.getByText("Updates are not set up on this tablet.")).toBeVisible();
  await expect.element(page.getByRole("button", { name: /^Check for updates/ })).not.toBeInTheDocument();
  expect(updater.installCalls()).toBe(0);
});

it('Standard APK prompts for install permission (spec/app/updates.md, "Silent install requires Grace OS, managed device-owner or granted install permission")', async () => {
  const base: GraceUpdaterSnapshot = {
    ...ordinaryTablet,
    installPermissionGranted: false,
    installedVersionCode: 1000,
    installedVersionName: "0.1.0",
    expectedSignerSha256: PIN,
    status: "ready-to-install",
    candidateVersionCode: 1001,
    candidateVersionName: "0.1.1",
    candidateSignerSha256: PIN,
    osStatus: "unavailable",
  };
  const { updater } = await openAbout(base, {
    install: () => ({
      ...base,
      installPermissionGranted: true,
      installedVersionCode: 1001,
      installedVersionName: "0.1.1",
      status: "up-to-date",
      candidateVersionCode: undefined,
      candidateVersionName: undefined,
      candidateSignerSha256: undefined,
    }),
  });

  await tapMatch(/^Install update/);
  await expect.element(page.getByRole("button", { name: /^Allow updates/ })).toBeVisible();
  expect(updater.installCalls()).toBe(0);

  await tapMatch(/^Allow updates/);
  expect(updater.openedSettings()).toBe(1);

  await pushSnapshot(updater, { ...base, installPermissionGranted: true, status: "ready-to-install" });
  await expect.element(page.getByRole("button", { name: /^Install update/ })).toBeVisible();

  await tapMatch(/^Install update/);
  await expect.element(page.getByText("Grace tablet · 0.1.1")).toBeVisible();
  await expect.element(page.getByText(/Everything is up to date\./)).toBeVisible();
  expect(updater.installCalls()).toBe(1);
});

it('Grace OS shows separate system updates (spec/app/updates.md, "Busy activity defers installation and system updates appear only on Grace OS")', async () => {
  const base: GraceUpdaterSnapshot = {
    ...graceOs,
    installPermissionGranted: true,
    installedVersionCode: 1000,
    installedVersionName: "0.1.0",
    expectedSignerSha256: PIN,
    status: "up-to-date",
    osStatus: "up-to-date",
    osCurrentVersion: "17.0-grace-1",
  };
  const { updater } = await openAbout(base, {
    osCheck: () => ({ ...base, osStatus: "available", osTargetVersion: "17.0-grace-2" }),
  });

  await expect.element(page.getByText("Grace OS · 0.1.0")).toBeVisible();
  await expect.element(page.getByText("Grace OS 17.0-grace-1 is up to date.")).toBeVisible();

  await tapMatch(/^System updates/);
  await expect.element(page.getByText("Grace OS 17.0-grace-2 is available.")).toBeVisible();

  await pushSnapshot(updater, { ...base, osStatus: "ready-to-reboot", osTargetVersion: "17.0-grace-2" });
  await expect.element(page.getByText("Restart your tablet to finish the system update.")).toBeVisible();
});

it('Grace OS shows its version until its updater reports a status (spec/app/deviceEdition.md, "Story: Know what Grace can do on this tablet"; spec/app/updates.md, "Grace says up to date only after a check that finished")', async () => {
  const base: GraceUpdaterSnapshot = {
    ...graceOs,
    installPermissionGranted: true,
    installedVersionCode: 1000,
    installedVersionName: "0.1.0",
    expectedSignerSha256: PIN,
    status: "not-checked",
    osStatus: "not-checked",
    osCurrentVersion: "17.0-grace-1",
  };
  let opened = 0;
  const { updater } = await openAbout(base, { osCheck: () => { opened += 1; return base; } });
  const version = page.getByText("Grace OS 17.0-grace-1. Open the system updater to check.");
  await expect.element(page.getByText("Grace OS · 0.1.0")).toBeVisible();
  await expect.element(version).toBeVisible();
  await tapMatch(/^System updates/);
  await expect.poll(() => opened).toBe(1);
  await expect.element(version).toBeVisible();

  await pushSnapshot(updater, { ...base, osStatus: "not-set-up" });
  await expect.element(page.getByText("Grace OS 17.0-grace-1. System updates are not set up on this tablet.")).toBeVisible();
  await expect.element(page.getByRole("button", { name: /^System updates/ })).not.toBeInTheDocument();
});
