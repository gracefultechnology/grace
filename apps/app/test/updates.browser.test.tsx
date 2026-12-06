// spec/app/updates.md, "Story: Keep Grace and Grace OS up to date safely"
import { Effect, ManagedRuntime } from "effect";
import { act } from "react";
import { expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import { application } from "../src/app.vibe";
import type { GraceUpdaterPlugin, GraceUpdaterSnapshot } from "../src/updaterPlugin.ts";
import type { Runtime } from "../src/useApp.ts";
import { actOnScreen, mount } from "./screen.tsx";
import "../src/main.css";

actOnScreen();

const PIN = "b89e0e36e36e753e9e951ceaa63bae853fab76935df7a4153bcfc2ccebc7d3d7";

function fakeUpdater(initial: GraceUpdaterSnapshot) {
  let current = initial;
  const listeners = new Set<(snapshot: unknown) => void>();
  const busyChanges: boolean[] = [];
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
    setBusy: ({ busy }) => {
      busyChanges.push(busy);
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
) {
  const updater = fakeUpdater(initial);
  if (handlers) updater.setHandlers(handlers);
  const runtime: Runtime = ManagedRuntime.make(application(undefined, undefined, { native: true, updater: updater.plugin }));
  await mount(runtime);
  await tap("Settings");
  await tap("About this tablet");
  return { updater, runtime };
}

it('Managed tablet installs update silently (spec/app/updates.md, "Story: Keep Grace and Grace OS up to date safely")', async () => {
  const base: GraceUpdaterSnapshot = {
    authority: "managed-device-owner",
    osImage: false,
    installPermissionGranted: false,
    installedVersionCode: 1000,
    installedVersionName: "0.1.0",
    expectedSignerSha256: PIN,
    status: "up-to-date",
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
  await expect.element(page.getByText(/Everything is up to date\./)).toBeVisible();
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
    authority: "managed-device-owner",
    osImage: false,
    installPermissionGranted: false,
    installedVersionCode: 1005,
    installedVersionName: "0.1.5",
    expectedSignerSha256: PIN,
    status: "up-to-date",
    osStatus: "unavailable",
  };
  const { updater } = await openAbout(base);
  const rejectedOffers: readonly GraceUpdaterSnapshot[] = [
    { ...base, status: "ready-to-install", candidateVersionCode: 1006, candidateVersionName: "0.1.6", candidateSignerSha256: "0".repeat(64) },
    { ...base, status: "ready-to-install", candidateVersionCode: 1004, candidateVersionName: "0.1.4", candidateSignerSha256: PIN },
  ];
  for (const offer of rejectedOffers) {
    updater.setHandlers({ check: () => offer });
    await tapMatch(/^Check for updates/);
    await expect.element(page.getByText(/Everything is up to date\./)).toBeVisible();
    await expect.element(page.getByRole("button", { name: /^Install update/ })).not.toBeInTheDocument();
  }
});

it('Defers install while Grace is busy (spec/app/updates.md, "Busy activity defers installation and system updates appear only on Grace OS")', async () => {
  const base: GraceUpdaterSnapshot = {
    authority: "managed-device-owner",
    osImage: false,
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

it('Standard APK prompts for install permission (spec/app/updates.md, "Silent install requires Grace OS, managed device-owner or granted install permission")', async () => {
  const base: GraceUpdaterSnapshot = {
    authority: "standard-apk",
    osImage: false,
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
    authority: "os-privileged",
    osImage: true,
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
