// spec/app/preferences.md, "Night dimming and sound samples use the current preference without rewriting it"; spec/app/files.md, "Story: Find and open something I saved"; spec/app/setup.md, "Story: Approve a password backup in my browser"; spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
import { sentBy } from "../src/actors.auth.vibe";
import { Effect, Latch, Layer, ManagedRuntime, Option, Schema } from "effect";
import { TestClock } from "effect/testing";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, inject, it, onTestFinished, vi } from "vitest";
import { cdp, page, userEvent } from "vitest/browser";
import { allowedUse, chooseProvider, initial as initialAccounts, sheetResult } from "../gen/app__accounts.ts";
import { defaults, effectiveBrightness } from "../gen/app__preferences.ts";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { PasswordsClientError } from "@elizaos/os-bridges";
import { App } from "../src/App.tsx";
import { createAppRuntime } from "../src/runtime.ts";
import { PasswordBackupConsent } from "../src/PasswordBackupConsent.tsx";
import { application } from "../src/app.vibe";
import { Agent } from "../src/agent.vibe";
import { Conversation } from "../src/conversation.vibe";
import { AccountActions, apiOrigin } from "../src/graceAccount.vibe";
import type { PasswordVault } from "../src/passwords.vibe";
import { client, modelTurns, otherPassword, outage, reply, script, signIn } from "./cloud.vibe";
import { actOnScreen, browserAccountResponse, browserBillingSnapshot, mount, signInToGrace, tapHomeCalendar, tabletView } from "./screen.tsx";
import { askForPasswords, cloudReadPlan, deviceAgent, fakePlugin, foregroundVault, hello, revealAndEditPassword, routedControls, sentTurn, tabletReturnHarness, visitExampleSite } from "./appBrowserHelpers.tsx";
import "../src/main.css";

actOnScreen();

it('Read back brightness and mute (spec/app/preferences.md, "Night dimming and sound samples use the current preference without rewriting it")', async () => {
  const daylight = new Date(2026, 10, 20, 12);
  const clock = Layer.effectDiscard(TestClock.setTime(daylight.getTime())).pipe(Layer.provideMerge(TestClock.layer()));
  const audio = { step: 0, min: 0, max: 15, muted: false };
  let brightness = 20;
  let denyBrightness = false;
  const readback: { brightness: number; muted: boolean; step: number }[] = [];
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    display: {
      getDevice: () => {
        readback.push({ brightness, muted: audio.muted, step: audio.step });
        return Promise.resolve({ volume: { ...audio }, brightness: { percent: brightness } });
      },
      setBrightness: ({ percent }) => { if (!denyBrightness) brightness = percent; return Promise.resolve(); },
      setVolume: ({ step, muted }) => { Object.assign(audio, { step, muted }); return Promise.resolve(); },
    },
  }).pipe(Layer.provideMerge(clock)));
  const tap = (name: string) => act(() => userEvent.click(page.getByRole("button", { name, exact: true })));
  await mount(runtime);
  const shown = effectiveBrightness(defaults, daylight.getHours());
  await expect.poll(() => readback.at(-1)).toEqual({ brightness: shown, muted: false, step: 9 });
  await tap("Volume");
  await tap("Mute");
  await expect.poll(() => readback.at(-1)).toEqual({ brightness: shown, muted: true, step: 9 });
  await tap("Unmute");
  await expect.poll(() => readback.at(-1)).toEqual({ brightness: shown, muted: false, step: 9 });
  await tap("Volume");
  await tap("Settings");
  await tap("Brightness");
  await tap("Dimmer");
  await expect.poll(() => readback.at(-1)?.brightness).toBeLessThan(shown);
  const applied = brightness;
  denyBrightness = true;
  await tap("Dimmer");
  await expect.element(page.getByText("The tablet couldn’t apply that setting.")).toBeVisible();
  expect(brightness).toBe(applied);
  denyBrightness = false;
  await tap("Close Settings");
  await tap("Volume");
  await tap("Mute");
  await expect.poll(() => readback.at(-1)?.muted).toBe(true);
  expect(brightness).toBeLessThan(applied);
});

it('Restore saved text size (spec/app/preferences.md, "Restart restores confirmed preferences and invalidates pending acknowledgements")', async () => {
  let stored: { revision: number; value?: string } = { revision: 0 };
  let rejectNextWrite = true;
  const options = {
    native: true,
    preferences: {
      read: () => Promise.resolve(stored),
      write: ({ revision, value }: { revision: number; value: string }) => {
        expect(revision).toBe(stored.revision);
        if (rejectNextWrite) {
          rejectNextWrite = false;
          return Promise.reject(new Error("Device storage unavailable"));
        }
        stored = { revision: revision + 1, value };
        return Promise.resolve({ revision: stored.revision });
      },
    },
  };
  const host = document.body.appendChild(document.createElement("div"));
  let runtime = ManagedRuntime.make(application(undefined, undefined, options));
  let root = createRoot(host);
  onTestFinished(async () => {
    await act(() => Promise.resolve(root.unmount()));
    await runtime.dispose();
    host.remove();
  });
  const mountSettings = async () => {
    await act(() => Promise.resolve(root.render(<App runtime={runtime} />)));
    await act(() => userEvent.click(page.getByRole("button", { name: "Settings", exact: true })));
  };
  const larger = page.getByRole("radio", { name: "Larger", exact: true });
  await mountSettings();
  await act(() => userEvent.click(larger));
  await expect.element(larger).toHaveAttribute("aria-checked", "true");
  await expect.element(page.getByRole("button", { name: "Try again", exact: true })).toBeVisible();
  expect(stored.revision).toBe(0);
  await act(() => userEvent.click(page.getByRole("button", { name: "Try again", exact: true })));
  await expect.poll(() => stored.revision).toBe(1);
  await act(() => Promise.resolve(root.unmount()));
  await runtime.dispose();
  root = createRoot(host);
  runtime = ManagedRuntime.make(application(undefined, undefined, options));
  await mountSettings();
  await expect.element(larger).toHaveAttribute("aria-checked", "true");
  expect(stored.revision).toBe(1);
});

it('Find a saved file and replace the request before Files loads (spec/app/files.md, "Story: Find and open something I saved")', async () => {
  const { agent, requests, answer } = deviceAgent();
  const lease = "6809777f-9d01-4857-8b5f-5ed6d7376f62";
  const previous = { id: "5860d0a8-b810-4c0e-ad5f-efeaf0d19f7f", kind: "pdf", name: "Lunch notes.pdf", savedAt: 1, pages: 1 };
  const current = { id: "85b46188-fb54-4a7e-a7b8-1f706e7a3b86", kind: "pdf", name: "Garden notes.pdf", savedAt: 2, pages: 1 };
  type Catalog = { entries: (typeof current & { from?: string; subject?: string })[] };
  const kept: { catalog?: Catalog } = {};
  const reads: Array<{ promise: Promise<Catalog>; resolve: (catalog: Catalog) => void }> = [];
  const releases: string[] = [];
  let ownerScope = "a".repeat(64);
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    agent,
    account: {
      status: () => Promise.resolve({ kind: "signedIn", voiceDisclosureScope: ownerScope }),
      beginSignIn: () => Promise.resolve(),
      signOut: () => Promise.resolve(),
      cleanupLegacySignIn: () => Promise.resolve(),
      addListener: () => Promise.resolve({ remove: () => Promise.resolve() }),
    },
    files: {
      saveAttachments: () => Promise.reject(new Error("No attachment is saved during this find")),
      open: () => Promise.resolve({ lease }),
      close: () => Promise.resolve(),
      list: (request) => {
        expect(request).toEqual({ lease });
        if (kept.catalog) return Promise.resolve(kept.catalog);
        let resolve!: (catalog: Catalog) => void;
        const promise = new Promise<Catalog>((resolveCatalog) => { resolve = resolveCatalog; });
        reads.push({ promise, resolve });
        return promise;
      },
      preview: ({ id, page }) => {
        releases.push(id);
        return Promise.resolve({ id, page, image: "data:image/jpeg;base64,/9j/2Q==" });
      },
      content: () => Promise.reject(new Error("Search does not read file bytes")),
      remove: () => Promise.reject(new Error("Search does not remove files")),
      restore: () => Promise.reject(new Error("Search does not restore files")),
      forget: () => Promise.reject(new Error("Search does not remove files")),
    },
  }));
  await mount(runtime);
  await expect.poll(() => reads.length).toBe(1);
  await act(async () => {
    reads[0].resolve({ entries: [previous] });
    await reads[0].promise;
  });
  const workspace = await runtime.runPromise(Workspaces);
  await expect.poll(() => runtime.runSync(workspace.get()).device.reasoningAvailable).toBe(true);
  const tap = (name: string) => act(() => userEvent.click(page.getByRole("button", { name, exact: true })));
  await tap("Ask Grace");
  const request = 'Find the file "Lunch notes".';
  const lunchNotes = { kind: "findFile", tab: "Documents", query: "Lunch notes" };
  const offer = async (index: number, actions: (typeof lunchNotes & { person?: string })[]) => {
    await act(() => userEvent.fill(page.getByRole("textbox", { name: "Message to Grace" }), request));
    await tap("Send");
    await expect.poll(() => sentTurn(requests[index]?.body).said).toBe(request);
    await answer(index, { text: "You can find it in Files.", isQuestion: false, answers: [],
      actions });
    await expect.element(page.getByRole("button", { name: "Find in Files", exact: true })).toBeVisible();
  };
  await offer(0, [lunchNotes]);
  ownerScope = "b".repeat(64);
  await tap("Find in Files");
  await expect.element(page.getByRole("button", { name: "Find in Files", exact: true })).not.toBeInTheDocument();
  expect(runtime.runSync(workspace.get()).device.surface).toBe("Home");
  expect(reads).toHaveLength(1);
  ownerScope = "a".repeat(64);
  // spec/app/files.md, "Grace's file search reply action binds only the person-admitted search step"
  await offer(1, [lunchNotes, { ...lunchNotes, query: "Tax return" }, { ...lunchNotes, person: "David" }]);
  expect(reads).toHaveLength(1);
  await tap("Find in Files");
  await expect.poll(() => reads.length).toBe(3);
  await act(() => userEvent.fill(page.getByRole("textbox", { name: "Find a file" }), "Garden notes"));
  await tap("Find");
  await expect.poll(() => reads.length).toBe(4);
  await act(async () => {
    reads[3].resolve({ entries: [current] });
    await reads[3].promise;
  });
  const result = page.getByRole("button", { name: /Garden notes/ });
  const resultIsSelected = () => Boolean(result.query()?.closest('[aria-current="true"]'));
  await expect.poll(resultIsSelected).toBe(true);
  await act(async () => {
    reads[1].resolve({ entries: [previous] });
    reads[2].resolve({ entries: [previous] });
    await Promise.all(reads.map((read) => read.promise));
  });
  await expect.poll(resultIsSelected).toBe(true);
  expect(page.getByRole("button", { name: /Lunch notes/ }).query()).toBeNull();
  expect(releases).toEqual([]);

  const now = new Date();
  const wednesday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay() - 4, 12);
  const longAgo = now.getTime() - 500 * 24 * 60 * 60 * 1000;
  const saved = (number: number, kind: "photo" | "pdf", name: string, savedAt: number, from: string, subject?: string) => ({
    id: `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`, kind, name, savedAt, pages: kind === "pdf" ? 1 : 0, from, ...(subject ? { subject } : {}),
  });
  kept.catalog = { entries: [
    ...Array.from({ length: 8 }, (_, index) => saved(index + 1, "pdf", `Church letter ${index + 1}.pdf`, now.getTime() - index * 1000, "Church")),
    saved(9, "pdf", "PSEG_bill_2026.pdf", now.getTime() - 60_000, "PSEG", "Your electric statement"),
    saved(10, "photo", "IMG_2042.jpg", wednesday.getTime() + 2000, "David"),
    saved(11, "photo", "IMG_2041.jpg", wednesday.getTime() + 1000, "Susan"),
    saved(12, "pdf", "Recipe card.pdf", wednesday.getTime(), "Susan"),
    saved(13, "photo", "IMG_1007.jpg", longAgo + 1000, "Susan"),
    saved(14, "pdf", "TaxReturn2025.pdf", longAgo, "Main St Accounting"),
  ] };
  const file = (name: string) => page.getByRole("button", { name: new RegExp(name) });
  const isFound = (name: string) => () => Boolean(file(name).query()?.closest('[aria-current="true"]'));
  const find = async (words: string) => {
    await act(() => userEvent.fill(page.getByRole("textbox", { name: "Find a file" }), words));
    await tap("Find");
  };
  await tap("Close Documents");
  // spec/app/files.md, "Grace's file search reply action binds only the person-admitted search step"
  const lastWednesday = wednesday.toLocaleDateString("en-CA");
  await act(() => runtime.runPromise(Effect.gen(function* () {
    const { assistant } = yield* (yield* Workspaces).get();
    const [found] = yield* (yield* Agent).apply([{ kind: "findFile", tab: "Documents", query: "last Wednesday", person: "Susan",
      since: lastWednesday, until: lastWednesday, fileKind: "Photo" }], {
      origin: "Typed", generation: assistant.conversation.generation, workVersion: assistant.workVersion,
    });
    expect(found?.outcome).toBe("Applied");
  })));
  await expect.element(page.getByRole("region", { name: "Photos", exact: true })).toBeVisible();
  await expect.poll(isFound("IMG_2041")).toBe(true);
  expect(isFound("IMG_2042")()).toBe(false);
  expect(isFound("IMG_1007")()).toBe(false);

  // spec/app/files.md, "Find help distinguishes one match, multiple matches and no match"
  await find("letters");
  await expect.element(page.getByRole("region", { name: "Documents", exact: true })).toBeVisible();
  await expect.element(page.getByRole("region", { name: "Which one?" })).toBeVisible();
  await expect.element(page.getByText("2 more matched. Add a word to find them.")).toBeVisible();
  const taxReturn = file("TaxReturn2025");
  await expect.element(taxReturn).not.toBeInViewport();
  await find("taxes");
  await expect.poll(isFound("TaxReturn2025")).toBe(true);
  await expect.element(taxReturn).toBeInViewport();

  // spec/app/files.md, "She can narrow the list on screen by who sent it, when it was saved and what it is"
  const filters = page.getByRole("group", { name: "Show only" });
  await expect.element(filters).toHaveAttribute("data-story", 'spec/app/files.md, "Story: Find and open something I saved"');
  await expect.element(filters).toHaveAttribute("data-quint", "narrowedTo");
  await tap("Saved: All dates");
  await act(() => userEvent.click(page.getByRole("menuitemradio", { name: "This week", exact: true })));
  await expect.element(taxReturn).not.toBeInTheDocument();
  await tap("Find");
  await expect.poll(isFound("TaxReturn2025")).toBe(true);
  await expect.element(taxReturn).toBeInViewport();
  await expect.element(page.getByRole("button", { name: "Saved: All dates" })).toBeVisible();

  // spec/app/files.md, "Ordinary words find a file by its name, who sent it, what it was about, its kind and when it was saved"
  await find("electric bill");
  await expect.poll(isFound("PSEG_bill_2026")).toBe(true);
  await find("the photo from Susan last week");
  await expect.element(page.getByRole("region", { name: "Photos", exact: true })).toBeVisible();
  await expect.poll(isFound("IMG_2041")).toBe(true);
  expect(isFound("IMG_2042")()).toBe(false);
}, 30_000);

it('Remove the chosen saved photo (spec/app/files.md, "Story: Save, share and remove the chosen file")', async () => {
  const lease = "6809777f-9d01-4857-8b5f-5ed6d7376f62";
  const photo = { id: "5860d0a8-b810-4c0e-ad5f-efeaf0d19f7f", kind: "photo", name: "Garden.jpg", savedAt: 3, pages: 0 };
  const attachment = { id: "85b46188-fb54-4a7e-a7b8-1f706e7a3b86", kind: "pdf", name: "Original.pdf", savedAt: 4, pages: 2,
    attachmentSource: "a".repeat(64), attachmentSha256: "b".repeat(64) };
  const request = "1be3319a-dcea-4235-8c56-69632ebc222d";
  let incoming: string | undefined;
  let notify: () => void = () => undefined;
  let entries: (typeof photo | typeof attachment)[] = [photo];
  const transfers: string[] = [];
  const removals: string[] = [];
  const forgotten: string[] = [];
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    files: {
      saveAttachments: () => Promise.reject(new Error("No mail attachments in this journey")),
      open: () => Promise.resolve({ lease }),
      close: () => Promise.resolve(),
      list: () => Promise.resolve({ entries }),
      preview: ({ id, page }) => Promise.resolve({ id, page, image: "data:image/jpeg;base64,/9j/2Q==" }),
      content: ({ id }) => Promise.resolve({ id, mimeType: "image/jpeg", data: "/9j/2Q==" }),
      pick: () => Promise.resolve(),
      capture: () => Promise.resolve(),
      addListener: (_event, listener) => {
        notify = listener;
        return Promise.resolve({ remove: () => { notify = () => undefined; return Promise.resolve(); } });
      },
      attachmentImport: () => Promise.resolve({ id: incoming }),
      cancelAttachmentImport: (input) => {
        expect(input.request).toBe(incoming);
        incoming = undefined;
        return Promise.resolve();
      },
      stageAttachmentImport: (input) => {
        expect(input).toEqual({ lease, request: incoming });
        transfers.push(input.request);
        return Promise.resolve(attachment);
      },
      commit: (input) => {
        expect(input).toEqual({ lease, id: attachment.id });
        if (transfers.length === 1) return Promise.reject(new Error("Device storage unavailable"));
        if (!entries.includes(attachment)) entries.unshift(attachment);
        incoming = undefined;
        return Promise.resolve({ id: attachment.id });
      },
      remove: (request) => {
        expect(request).toEqual({ lease, id: photo.id });
        removals.push(request.id);
        if (removals.length === 1) return Promise.reject(new Error("Device storage unavailable"));
        entries = [];
        return Promise.resolve();
      },
      restore: () => Promise.reject(new Error("No photo is restored in this journey")),
      forget: (request) => {
        expect(request).toEqual({ lease, id: photo.id });
        forgotten.push(request.id);
        return Promise.resolve();
      },
    },
  }));
  await mount(runtime);
  await signInToGrace(runtime);
  await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (workspace) =>
    workspace.send({ type: "chooseHomePage", page: "PhotosAndMusic" }, sentBy("Person")))));
  await expect.poll(() => document.querySelector(`img[alt="${photo.name}"]`)).not.toBeNull();
  await act(() => userEvent.click(page.getByRole("button", { name: /^Photos\b/ })));
  const tap = (name: string) => act(() => userEvent.click(page.getByRole("button", { name, exact: true })));
  await tap("Garden.jpg");
  await tap("Delete");
  await tap("Delete photo");
  await expect.element(page.getByText("This photo wasn’t deleted.")).toBeVisible();
  await expect.element(page.getByRole("img", { name: photo.name })).toBeVisible();
  await tap("Try again");
  await expect.poll(() => removals).toEqual([photo.id, photo.id]);
  await expect.element(page.getByRole("button", { name: "Add a photo" })).toBeVisible();
  expect(page.getByRole("button", { name: photo.name }).query()).toBeNull();
  // spec/app/files.md, "Delete takes the photo or paper away at once, with Undo, and does not delete its source email"
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  await expect.element(undo).toBeVisible();
  expect(forgotten).toEqual([]);
  await expect.poll(() => forgotten, { timeout: 15_000 }).toEqual([photo.id]);
  await expect.element(undo).not.toBeInTheDocument();

  const handoff = () => act(() => { incoming = request; notify(); return Promise.resolve(); });
  await tap("Close Photos");
  await tap("Page 3");
  await expect.element(page.getByText("No photos yet")).toBeVisible();
  await handoff();
  await tap("Cancel");
  expect(transfers).toEqual([]);
  await handoff();
  await tap("Save attachment");
  await expect.element(page.getByRole("status").filter({ hasText: "The attachment couldn’t be saved." })).toBeVisible();
  expect(entries).toEqual([]);
  await tap("Save attachment");
  await expect.element(page.getByRole("button", { name: "Add a file" })).toBeVisible();
  await handoff();
  await tap("Save attachment");
  await expect.element(page.getByRole("button", { name: "Add a file" })).toBeVisible();
  expect(entries).toEqual([attachment]);
  expect(transfers).toEqual([request, request, request]);
  // spec/app/notices.md, "A notice stays its whole lifetime unless the person closes it or acts"
  const savedNote = page.getByText(/^Saved in (Files|Photos|Documents)\.$/);
  await expect.element(savedNote).toBeVisible();
  await expect.element(savedNote, { timeout: 15_000 }).not.toBeInTheDocument();
}, 45_000);

it('Use a standalone vault and private typed guidance (spec/app/index.md, "Story: Manage my saved passwords privately")', async () => {
  let lockRequests = 0;
  let needsMigration = true;
  let lostKey = false;
  let saved = { id: "first-login", revision: 4, updatedAt: 1, label: "Utility account", username: "Pat", bindings: [] };
  let shown = false;
  const vault: PasswordVault = {
    status: () => Promise.resolve(needsMigration
      ? { ...foregroundVault, locked: true, reason: "key-authorization-required" }
      : lostKey
        ? { ...foregroundVault, locked: true, reason: "stored-key-unavailable" }
        : foregroundVault),
    lock: () => { lockRequests += 1; return Promise.resolve(); },
    unlock: () => {
      if (!needsMigration) return Promise.reject(new Error("The existing sign-in was already migrated"));
      needsMigration = false;
      return Promise.resolve({ unlockRemainingMs: null });
    },
    anySaved: () => needsMigration ? Promise.reject(new Error("The vault is locked")) : Promise.resolve(true),
    list: () => Promise.resolve([saved]),
    openEditor: (input) => {
      expect(input).toEqual({ entryId: "first-login", expectedRevision: 4 });
      saved = { ...saved, username: "New account", revision: 5 };
      return Promise.resolve({ status: "saved", id: "first-login", revision: 5 });
    },
    remove: () => Promise.resolve(),
    reveal: () => { shown = true; return Promise.resolve({ hidesAfterMs: 30_000 }); },
    copy: (_id, revision) => {
      if (revision === undefined) return Promise.reject(new PasswordsClientError({ code: "unavailable", message: "No displayed revision" }));
      return revision === saved.revision
        ? Promise.resolve({ clearsAfterMs: 45_000 })
        : Promise.reject(new PasswordsClientError({ code: "conflict", message: "The record changed" }));
    },
    openAutofillSettings: () => Promise.resolve({ destination: "autofill-picker" }),
  };
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, vault }));
  await mount(runtime);
  await askForPasswords();
  const migrate = page.getByRole("button", { name: "Open saved passwords" });
  await expect.element(migrate).toBeEnabled();
  await expect.element(page.getByRole("button", { name: /Utility account/ })).not.toBeInTheDocument();
  await act(() => userEvent.click(migrate));
  await act(() => userEvent.click(page.getByRole("button", { name: /Utility account/ })));
  await revealAndEditPassword(() => shown);
  saved = { ...saved, username: "Updated on this tablet", revision: 6 };
  await act(() => userEvent.click(page.getByRole("button", { name: "Copy password" })));
  await expect.element(page.getByText("Updated on this tablet", { exact: true })).toBeVisible();
  const locksBeforeClose = lockRequests;
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Passwords" })));
  await expect.poll(() => lockRequests).toBeGreaterThan(locksBeforeClose);
  await expect.element(page.getByText("Updated on this tablet", { exact: true })).not.toBeInTheDocument();
  const filesPage = page.getByRole("button", { name: "Page 2", exact: true });
  await expect.element(filesPage).toBeVisible();
  const swipe = (direction: "left" | "right", cancel = false) => act(async () => {
    const session = cdp();
    const cards = filesPage.element().parentElement!.getBoundingClientRect();
    const [from, to] = direction === "left" ? [0.85, 0.2] : [0.2, 0.85];
    const point = (across: number) => [{ x: cards.left + cards.width * across, y: innerHeight * 0.4 }];
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(from) });
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(to) });
    await session.send("Input.dispatchTouchEvent", { type: cancel ? "touchCancel" : "touchEnd", touchPoints: [] });
  });
  await swipe("left", true);
  await expect.element(page.getByRole("button", { name: "Page 1", exact: true })).toHaveAttribute("aria-current", "true");
  await swipe("left");
  await expect.element(filesPage).toHaveAttribute("aria-current", "true");
  await expect.element(page.getByRole("button", { name: /^Passwords\b/ })).not.toBeInTheDocument();
  await swipe("left");
  await expect.element(page.getByRole("button", { name: "Page 3", exact: true })).toHaveAttribute("aria-current", "true");
  await expect.element(page.getByRole("button", { name: /^Photos\b/ })).toBeVisible();
  await swipe("left");
  await expect.element(page.getByRole("button", { name: "Page 4", exact: true })).toHaveAttribute("aria-current", "true");
  await swipe("left");
  await expect.element(page.getByRole("button", { name: "Page 5", exact: true })).toHaveAttribute("aria-current", "true");
  await swipe("left");
  await expect.element(page.getByRole("button", { name: "Page 6", exact: true })).toHaveAttribute("aria-current", "true");
  await expect.element(page.getByRole("button", { name: /^Passwords\b/ })).not.toBeInTheDocument();
  await swipe("left");
  await expect.element(page.getByRole("button", { name: "Page 7", exact: true })).toHaveAttribute("aria-current", "true");
  await expect.element(page.getByRole("button", { name: /^Passwords\b/ })).toBeVisible();
  await swipe("right");
  await expect.element(page.getByRole("button", { name: "Page 6", exact: true })).toHaveAttribute("aria-current", "true");
  await act(() => userEvent.click(page.getByRole("button", { name: "More apps" })));
  await act(() => userEvent.click(page.getByRole("button", { name: /^Passwords\b/ })));
  await expect.element(page.getByRole("button", { name: "Add password" })).toBeEnabled();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Passwords" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Ask Grace" })));
  const draft = page.getByRole("textbox", { name: "Message to Grace" });
  await act(() => userEvent.type(draft, "Open passwords"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Send", exact: true })));
  await expect.element(page.getByRole("button", { name: "Add password" })).toBeEnabled();
  lostKey = true;
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Passwords" })));
  await askForPasswords();
  await expect.element(page.getByText("This tablet can no longer open these saved passwords. Use each website’s password recovery.")).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Add password" })).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Open saved passwords" })).not.toBeInTheDocument();
});

const passwordBackupApproval = {
  clientId: "technology.graceful.grace", environment: "staging", purpose: "save",
  redirectUri: "https://app.graceforseniors.com/android/auth/callback", state: "s".repeat(43),
  codeChallenge: "c".repeat(43), codeChallengeMethod: "S256",
} as const;

function approvedBackupReturn() {
  const returned = new URL(passwordBackupApproval.redirectUri);
  returned.searchParams.set("code", "pbackup_" + "k".repeat(43));
  returned.searchParams.set("state", passwordBackupApproval.state);
  return returned;
}

it('A tablet sign-in always goes through Google, never Grace\'s Settings (spec/app/setup.md, "Story: Sign in to Grace and manage my subscription")', async () => {
  const authorized: unknown[] = [];
  let webSignedIn = true;
  let loggedOut = 0;
  const googleStart = new URL(`${apiOrigin}/api/auth/google/start`, location.href).href;
  const { original, went, runtimes, root } = await tabletReturnHarness(
    ["*/api/auth/google/start*", "https://app.graceforseniors.com/android/auth/callback*"],
    async (path, input, init, network) => {
      if (path === "/api/auth/session") return Response.json({ account: webSignedIn ? { id: "tablet-owner", email: "tablet-owner@example.test" } : null });
      if (path === "/api/auth/providers") return Response.json({ google: true, email: false, sms: false });
      if (path === "/api/auth/refresh") return Response.json({ error: "authentication_required" }, { status: 401 });
      if (path === "/api/auth/logout") { loggedOut += 1; webSignedIn = false; return new Response(null, { status: 204 }); }
      if (path === "/api/auth/device/authorize") {
        authorized.push(await new Response(init?.body).json());
        return Response.json({ redirectUrl: "https://example.test/elsewhere" });
      }
      return network(input, init);
    },
  );
  const destination = new URL(original);
  destination.searchParams.set("device_challenge", "a".repeat(43));
  destination.searchParams.set("device_state", "b".repeat(43));
  destination.hash = "account";
  history.replaceState(null, "", destination);

  const visit = async (key: string) => {
    const runtime = ManagedRuntime.make(application(undefined));
    runtimes.push(runtime);
    await act(() => Promise.resolve(root.render(<App key={key} runtime={runtime} />)));
  };
  await visit("asked");
  await expect.poll(() => went).toEqual([googleStart]);
  await expect.element(page.getByRole("button", { name: "Sign in on tablet" })).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Cancel tablet sign-in" })).not.toBeInTheDocument();
  await expect.element(page.getByRole("navigation", { name: "Settings" })).not.toBeInTheDocument();

  await visit("returned");
  await expect.poll(() => authorized).toEqual([expect.objectContaining({ state: "b".repeat(43), expectedAccountId: "tablet-owner" })]);
  await expect.poll(() => went.length).toBe(2);
  expect(went[1]).toContain("/android/auth/callback");
  expect([loggedOut, webSignedIn]).toEqual([1, false]);
  await expect.element(page.getByRole("button", { name: "Sign in on tablet" })).not.toBeInTheDocument();

  const signedOutAgain = new URL(original);
  signedOutAgain.searchParams.set("device_challenge", "c".repeat(43));
  signedOutAgain.searchParams.set("device_state", "d".repeat(43));
  signedOutAgain.hash = "account";
  history.replaceState(null, "", signedOutAgain);
  await visit("again");
  await expect.poll(() => went).toEqual([googleStart, went[1], googleStart]);
  await expect.element(page.getByRole("button", { name: "Continue with Google" })).not.toBeInTheDocument();

  sessionStorage.removeItem("grace-device-sign-in");
  sessionStorage.removeItem("grace-tablet-visit");
  const connect = new URL(original);
  connect.searchParams.set("connect", "google");
  connect.hash = "account";
  history.replaceState(null, "", connect);
  await visit("connect");
  await expect.poll(() => went.slice(3)).toEqual([googleStart]);
});

it('Approve the shown account before returning to the tablet (spec/app/setup.md, "Story: Approve a password backup in my browser")', async () => {
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  const approval = passwordBackupApproval;
  const returned = approvedBackupReturn();
  const requests: unknown[] = [];
  const network = window.fetch.bind(window);
  const fetch = vi.spyOn(window, "fetch").mockImplementation(async (input, init) => {
    if (typeof input !== "string" || !input.endsWith("/api/v1/app-auth/mobile/password-backup")) return network(input, init);
    requests.push(await new Response(init?.body).json());
    return Response.json({ redirectUrl: returned.href });
  });
  onTestFinished(async () => {
    fetch.mockRestore();
    await act(() => Promise.resolve(root.unmount()));
    element.remove();
  });
  await act(() => Promise.resolve(root.render(<PasswordBackupConsent approval={approval} account={{ id: "owner", email: "owner@example.test" }} />)));
  expect(requests).toEqual([]);
  await act(async () => { await page.getByRole("button", { name: "Approve" }).click(); });
  await expect.element(page.getByRole("link", { name: "Return to Grace" })).toHaveAttribute("href", returned.href);
  expect(requests).toEqual([{ approval, expectedOwnerId: "owner" }]);
});

it('Refresh an email-only sign-in before approving a password backup (spec/app/setup.md, "Story: Approve a password backup in my browser")', async () => {
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  const approval = passwordBackupApproval;
  const calls: string[] = [];
  const network = window.fetch.bind(window);
  const returned = approvedBackupReturn();
  let approves = 0;
  const mock = vi.spyOn(window, "fetch").mockImplementation(async (input, init) => {
    if (typeof input !== "string") return network(input, init);
    const pathname = new URL(input, window.location.href).pathname;
    if (pathname.startsWith("/api/auth/email/")) {
      calls.push(pathname);
      return Response.json({});
    }
    if (pathname === "/api/auth/session") return Response.json({ account: { id: "owner", email: "owner@example.test" } });
    if (pathname !== "/api/v1/app-auth/mobile/password-backup") return network(input, init);
    calls.push(pathname);
    if (++approves === 1) return new Response(null, { status: 401 });
    expect(await new Response(init?.body).json()).toEqual({ approval, expectedOwnerId: "owner" });
    return Response.json({ redirectUrl: returned.href });
  });
  onTestFinished(async () => {
    mock.mockRestore();
    await act(() => Promise.resolve(root.unmount()));
    element.remove();
  });
  await act(() => Promise.resolve(root.render(<PasswordBackupConsent approval={approval} account={{ id: "owner", email: "owner@example.test" }}
    providers={{ google: false, email: true, sms: false }} />)));
  await act(async () => { await page.getByRole("button", { name: "Approve" }).click(); });
  await act(async () => { await page.getByRole("button", { name: "Use email" }).click(); });
  await act(async () => { await page.getByLabelText("Email address").fill("owner@example.test"); });
  await act(async () => { await page.getByRole("button", { name: "Send code" }).click(); });
  await act(async () => { await page.getByLabelText("Sign-in code").fill("123456"); });
  await act(async () => { await page.getByRole("button", { name: "Sign in", exact: true }).click(); });
  expect(approves).toBe(1);
  await act(async () => { await page.getByRole("button", { name: "Approve" }).click(); });
  await expect.element(page.getByRole("link", { name: "Return to Grace" })).toHaveAttribute("href", returned.href);
  expect(calls).toEqual([
    "/api/v1/app-auth/mobile/password-backup", "/api/auth/email/send", "/api/auth/email/verify", "/api/v1/app-auth/mobile/password-backup",
  ]);
});

it('Open hosted chat and switch accounts (spec/app/conversation.md, "Story: Talk or type without losing the conversation"; spec/app/conversation.md, "Each turn sends a bounded window of the transcript")', async () => {
  let owner: string | undefined;
  const posts: { account: string | null; key: string | null; credentials: RequestCredentials; authorization: string | null; body: unknown }[] = [];
  const interrupted = Promise.withResolvers<void>();
  const discovery = Promise.withResolvers<Response>();
  const loggedOut = Promise.withResolvers<void>();
  const billingStarted = Promise.withResolvers<void>();
  const billingReleased = Promise.withResolvers<void>();
  let signInDiscoveryUnavailable = false;
  const originalFetch = window.fetch.bind(window);
  const network = vi.spyOn(window, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input, location.href);
    if (url.pathname === "/api/auth/logout") {
      owner = undefined;
      signInDiscoveryUnavailable = true;
      loggedOut.resolve();
      return new Response(null, { status: 204 });
    }
    if (url.pathname === "/api/auth/providers" && signInDiscoveryUnavailable) return discovery.promise;
    if (url.pathname === "/api/v1/billing/limits" && owner === "hosted-account-c") {
      billingStarted.resolve();
      await billingReleased.promise;
    }
    const accountResponse = browserAccountResponse(url, owner);
    if (accountResponse) return accountResponse;
    if (url.pathname === "/api/v1/billing/limits") return Response.json(browserBillingSnapshot({
      id: "pilot", planKey: "plus_monthly", effectiveFrom: Date.now() - 60000, effectiveUntil: null,
    }));
    if (url.pathname === "/api/v1/subscriptions/plans") return Response.json({ plans: [{ key: "plus_monthly" }] });
    if (url.pathname === "/api/v1/chat/completions") {
      const request = new Request(input instanceof Request ? input : url, init);
      const body: unknown = await request.json();
      posts.push({ account: request.headers.get("x-eliza-account-id"), key: request.headers.get("idempotency-key"),
        credentials: request.credentials, authorization: request.headers.get("authorization"), body });
      const warming = { status: 503, headers: { "x-eliza-admission": "warming", "retry-after": "1" } };
      if (posts.length === 1) return new Response(null, warming);
      if (posts.length === 2) return Response.json({ error: { code: "service_unavailable" } }, warming);
      if (posts.length === 3) {
        const content = JSON.stringify({ text: "I can hear you here.", isQuestion: false, answers: [], actions: [] });
        const delta = JSON.stringify({ choices: [{ delta: { content } }] });
        return new Response(`data: ${delta}\n\ndata: [DONE]\n\n`, { headers: { "content-type": "text/event-stream" } });
      }
      return new Promise<Response>((_, reject) => {
        request.signal.addEventListener("abort", () => { interrupted.resolve(); reject(new DOMException("Chat request aborted", "AbortError")); }, { once: true });
      });
    }
    if (url.pathname.startsWith("/api/")) return new Response(null, { status: 404 });
    return originalFetch(input, init);
  });
  onTestFinished(() => network.mockRestore());
  const runtime = createAppRuntime(false);
  await mount(runtime);
  const workspace = () => runtime.runSync(Effect.flatMap(Workspaces, (machine) => machine.get()));
  const refresh = () => act(async () => { await runtime.runPromise(Effect.flatMap(AccountActions, (account) => account.run({ kind: "refresh" }))); });
  const send = (words: string) => act(() => userEvent.type(page.getByRole("textbox", { name: "Message to Grace" }), `${words}{Enter}`));
  await refresh();
  await act(() => userEvent.click(page.getByRole("button", { name: "Ask Grace", exact: true })));
  await expect.element(page.getByRole("region", { name: "Grace", exact: true }).getByText(hello())).toBeVisible();
  expect([workspace().device.reasoningAvailable, posts.length]).toEqual([false, 0]);
  owner = "hosted-account-a";
  await refresh();
  await expect.poll(() => workspace().device.reasoningAvailable).toBe(true);
  await send("Can you hear me?");
  await expect.poll(() => posts.length, { timeout: 15000 }).toBe(3);
  await expect.element(page.getByText("I can hear you here.", { exact: true })).toBeVisible();

  const [first] = posts;
  expect([first.account, first.credentials, first.authorization]).toEqual([owner, "include", null]);
  expect(first.key).toMatch(/^[0-9a-f-]{36}$/);
  expect(first.body).not.toHaveProperty("max_tokens");
  expect(first.body).not.toHaveProperty("max_completion_tokens");
  expect(posts.slice(1)).toEqual([first, first]);
  await send("A private second question.");
  await expect.poll(() => posts.length).toBe(4);
  expect(posts[3].key).not.toBe(first.key);
  await act(async () => {
    const signingOut = runtime.runPromise(Effect.flatMap(AccountActions, (account) => account.run({ kind: "signOut" })));
    await loggedOut.promise;
    try {
      await expect.poll(() => [workspace().device.reasoningAvailable, workspace().assistant.conversation.messages]).toEqual([false, []]);
      await interrupted.promise;
    } finally {
      discovery.resolve(new Response(null, { status: 503 }));
    }
    expect(await signingOut).toBe(true);
  });
  owner = "hosted-account-b";
  await refresh();
  await expect.poll(() => workspace().device.reasoningAvailable).toBe(true);
  expect(workspace().assistant.conversation.messages).toEqual([]);
  await act(() => userEvent.click(page.getByRole("button", { name: "Ask Grace", exact: true })));
  await send("Private to account B.");
  await expect.poll(() => posts.length).toBe(5);
  owner = "hosted-account-c";
  await act(async () => {
    const switching = runtime.runPromise(Effect.flatMap(AccountActions, (account) => account.run({ kind: "refresh" })));
    await billingStarted.promise;
    try {
      await expect.poll(() => workspace().assistant.conversation.messages).toEqual([]);
    } finally {
      billingReleased.resolve();
    }
    expect(await switching).toBe(true);
  });
}, 60000);



it('Use signed-in selections in a reviewed plan (spec/app/workspace.md, "Story: Follow one reviewed plan across apps")', async () => {
  // spec/app/setup.md, "Story: Read the Google mail and calendar I connected"
  const cloud = inject("cloud");
  const { secret } = await Effect.runPromise(Effect.provide(signIn(cloud), client));
  const ask = "Check my two open emails and one calendar appointment.";
  const save = "Read this email and save its appointment.";
  const browserAsk = "Check the website I have open.";
  const newAppointment = "Check the open appointment on this account.";
  const subject = "Managed appointment details";
  const body = "Riverview Clinic message body about your appointment.";
  const confidentialQuestion = "What does this message say?";
  const confidential = {
    from: "Managed sender marker",
    fromEmail: "confidential-provider@grace.test",
    subject: "Managed subject marker",
    snippet: "Sign-in preview marker",
    body: "Managed body marker",
  };
  const withoutConfidentialMail = (text: string) =>
    expect(Object.values(confidential).some((value) => text.includes(value))).toBe(false);
  await Effect.runPromise(Effect.provide(script(cloud, secret, [
    { said: ask, context: {
      includes: ["Selected email subject: " + subject],
      excludes: [body, "appointment with Dr. Patel", "Main St Clinic", "Eye check with Dr. Patel"],
    }, answer: JSON.stringify({ text: "Review the plan.", isQuestion: false, answers: [],
      actions: [{ kind: "proposeReadPlan", steps: ["ReadMail", "ReadMail", "ReadCalendar"] }] }) },
    { said: newAppointment, context: { includes: ["Selected calendar appointment: Account B appointment"], excludes: ["Managed appointment details"] },
      answer: JSON.stringify({ text: "Review the plan.", isQuestion: false, answers: [], actions: [{ kind: "proposeReadPlan", steps: ["ReadCalendar"] }] }) },
    { said: browserAsk, answer: JSON.stringify({ text: "Review the plan.", isQuestion: false, answers: [],
      actions: [{ kind: "proposeReadPlan", steps: ["ReadBrowser"] }] }) },
    { said: save, answer: JSON.stringify({ text: "Review the plan.", isQuestion: false, answers: [],
      actions: [{ kind: "proposeReadPlan", steps: ["ReadMail", "SaveMailAppointment"] }] }) },
  ]), client));

  const firstOwner = { id: "managed-plan-owner", email: "managed-a@grace.test" };
  const secondOwner = { id: "managed-plan-owner-b", email: "managed-b@grace.test" };
  let person = firstOwner;
  let organization = "a";
  let browserCookieOwner: typeof firstOwner | undefined;
  let ownerProbes = 0;
  let sessionGeneration = 1;
  let privatePage = false;
  let nextSnapshot: (() => void) | undefined;
  let nextScope: (() => Promise<void>) | undefined;
  let hostedChoices = 0;
  const when = Date.now();
  const receivedAt = new Date(when).toISOString();
  const selected = { externalId: "mail-one", from: "Riverview Clinic", subject, receivedAt,
    isUnread: true, metadata: { historyId: "one" } };
  const second = { ...selected, externalId: "mail-two", from: "Eastwood Clinic" };
  const challenge = { ...selected, externalId: "mail-private", from: confidential.from, fromEmail: confidential.fromEmail,
    subject: confidential.subject, snippet: confidential.snippet };
  const appointment = { externalId: "event-one", title: "Managed calendar appointment", description: "", location: "Riverview",
    startAt: new Date(when + 3_600_000).toISOString(), endAt: new Date(when + 7_200_000).toISOString(), isAllDay: false, etag: "one" };
  const otherAppointment = { ...appointment, externalId: "event-b", title: "Account B appointment" };
  const chosen = chooseProvider(initialAccounts, "Gmail", "AccountPerson");
  const legacy = sheetResult(chosen, { attempt: chosen.signIn.attempt, outcome: "Allowed", address: "owner@grace.test", granted: allowedUse }, "Gmail", "AccountConnector");
  localStorage.clear();
  localStorage.setItem("accounts", JSON.stringify(legacy));

  let signedIn = false;
  let grant = "58b549ef-4b49-4210-a3d1-ec31369a9f06";
  let connected = true;
  let statusAvailable = true;
  let historyId = "one";
  const fetch = window.fetch.bind(window);
  const unserved: string[] = [];
  onTestFinished(() => expect(unserved, "Grace called /api/ routes this Cloud does not serve").toEqual([]));
  const provider = vi.spyOn(window, "fetch").mockImplementation((input, options) => {
    const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url, window.location.href);
    if (url.origin === new URL(cloud).origin) return fetch(input, options);
    const respond = (body: unknown, status = 200) => Promise.resolve(Response.json(body, { status }));
    switch (url.pathname) {
      case "/api/auth/session": return respond({ account: signedIn ? browserCookieOwner ?? person : null });
      case "/api/product/files/scope": {
        if (!signedIn) return respond({}, 401);
        if (browserCookieOwner) ownerProbes++;
        const current = browserCookieOwner ?? person;
        const owner = (current.id === firstOwner.id ? organization : "b").repeat(64);
        const result = { accountId: current.id, owner, session: owner.slice(0, 62) + sessionGeneration.toString(16).padStart(2, "0") };
        const wait = nextScope;
        nextScope = undefined;
        return wait ? wait().then(() => respond(result)) : respond(result);
      }
      case "/api/v1/decisions":
        hostedChoices++;
        expect(new Headers(options?.headers).get("X-Eliza-Account")).toBe(secondOwner.id);
        return respond({ kind: "choice", status: "ok", choice: "1", model: "clef-flash", confidence: 0.91,
          probabilities: { "1": 0.91, none: 0.09 } });
      case "/api/auth/refresh": return respond({}, 401);
      case "/api/auth/providers": return respond({ google: false, email: true, sms: false });
      case "/api/v1/billing/limits": return respond(browserBillingSnapshot());
      case "/api/v1/subscriptions/plans": return respond({ plans: [{ key: "plus_monthly" }] });
      case "/api/v1/voice/speech/consent": return respond({ consented: true });
      case "/api/v1/voice/speech/session": return respond({}, 503);
      case "/api/v1/eliza/google/status": return !statusAvailable ? respond({}, 503) : respond({
        accountId: person.id, provider: "google", side: "owner", mode: "cloud_managed", configured: connected, connected,
        identity: connected ? { email: person.email } : null, connectionId: connected ? grant : null,
        grantedCapabilities: connected ? ["google.gmail.triage", "google.calendar.read"] : [],
      });
      case "/api/v1/eliza/google/gmail/triage":
        expect(url.searchParams.get("grantId")).toBe(grant);
        return respond({ accountId: person.id, messages: [selected, second, challenge], nextPageToken: null });
      case "/api/v1/eliza/google/gmail/read": {
        expect(url.searchParams.get("grantId")).toBe(grant);
        const row = [selected, second, challenge].find(({ externalId }) => externalId === url.searchParams.get("messageId")) ?? selected;
        return respond({ accountId: person.id, message: { ...row, metadata: { historyId } }, historyId: null, attachments: [],
          bodyText: row === challenge ? confidential.body : row === selected ? body : row.from + " message body", bodyTextAvailable: true });
      }
      case "/api/v1/eliza/google/calendar/feed":
        expect(url.searchParams.get("grantId")).toBe(grant);
        return respond({ accountId: person.id, events: [person === firstOwner ? appointment : otherAppointment], nextPageToken: null });
      default:
        if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) return fetch(input, options);
        unserved.push(url.pathname);
        return respond({ error: "route_not_found" }, 404);
    }
  });
  const browserHome = "https://example.org/";
  let browserUrl = browserHome;
  let switchOwnerDuringPageRead = false;
  const native = fakePlugin(({ command }) => {
    if (typeof command === "object" && command !== null && "subaction" in command && command.subaction === "snapshot") {
      if (switchOwnerDuringPageRead) {
        browserCookieOwner = firstOwner;
        switchOwnerDuringPageRead = false;
      }
      nextSnapshot?.();
      nextSnapshot = undefined;
      const documentId = browserUrl === browserHome ? "owner-guide-home" : "owner-guide-help";
      return { documentId, frameScope: "main", result: {
        snapshotId: documentId, domRevision: 1, url: browserUrl, title: "Example",
        text: "Example Help center", complete: true, readyState: "complete", blockers: privatePage ? [{ kind: "captcha", covers: "partial" }] : [],
        viewport: { width: 800, height: 600, offsetLeft: 0, offsetTop: 0, scale: 1 },
        elements: [{ id: "help", tag: "a", label: "Help center", href: browserHome + "help", inViewport: true,
          bounds: { x: 100, y: 80, width: 100, height: 32 } }],
      } };
    }
    return { result: { accepted: true } };
  });
  const startRuntime = () => ManagedRuntime.make(application(native.plugin, undefined, { url: cloud, key: secret }));
  let runtime = startRuntime();
  let view = tabletView(runtime);
  const restart = async () => {
    await view.dispose();
    runtime = startRuntime();
    view = tabletView(runtime);
    await view.render();
  };
  const button = (name: string | RegExp) => page.getByRole("button", { name, exact: true });
  const { routeTo, tap } = routedControls(native);
  const send = async (message: string) => {
    const text = page.getByRole("textbox", { name: "Message to Grace" });
    await routeTo(text);
    await act(() => text.fill(message));
    await act(() => userEvent.keyboard("{Enter}"));
  };
  const refresh = () => act(async () => {
    await runtime.runPromise(Effect.flatMap(AccountActions, (account) => account.run({ kind: "refresh" })));
  });
  const check = async () => {
    const result = runtime.runPromise(Effect.flatMap(Conversation, (conversation) => conversation.checkGuidedRead()));
    await act(() => result.then(() => undefined));
    return result;
  };
  const receipts = () => runtime.runPromise(Effect.flatMap(Workspaces, (desk) => Effect.map(desk.get(), (w) => w.plan.receipts.map(({ evidence }) => evidence))));

  try {
    await view.render();
    await tap(button(/^Email/));
    await tap(button(/Main St Clinic/));
    await routeTo(page.getByText(/appointment with Dr\. Patel/));
    signedIn = true;
    await refresh();
    await routeTo(page.getByRole("heading", { name: "Inbox", exact: true }));
    await tap(button(/Managed sender marker/));
    await routeTo(page.getByText(confidential.body, { exact: true }));
    await tap(button("Ask Grace"));
    await send(confidentialQuestion);
    await routeTo(page.getByText(reply(confidentialQuestion), { exact: true }));
    const sent = (await Effect.runPromise(Effect.provide(modelTurns(cloud, secret), client))).at(-1);
    expect(sent?.context.includes("A private sign-in email is open.")).toBe(true);
    withoutConfidentialMail(JSON.stringify(sent?.messages ?? []));
    await tap(button("Close Grace"));
    await tap(button("Back to Inbox"));
    await tap(button(/Riverview Clinic/));
    await routeTo(page.getByRole("heading", { name: subject, exact: true }));
    await routeTo(page.getByText(body, { exact: true }));
    await tap(button("Ask Grace"));
    await send(ask);
    const review = page.getByRole("region", { name: "Review read plan" });
    await routeTo(review);
    const revision = await runtime.runPromise(Effect.flatMap(Workspaces, (desk) => Effect.map(desk.get(), (w) => w.review.revision)));
    person = secondOwner;
    await refresh();
    expect(review.query()).toBeNull();
    const staleStart = runtime.runPromise(Effect.flatMap(Conversation, (conversation) => conversation.startReadReview(revision)));
    await act(() => staleStart.then(() => undefined));
    expect(await staleStart).toBe(false);
    person = firstOwner;
    await refresh();
    await routeTo(review);
    await tap(button("Collapse"));
    const localWrite = localStorage.setItem.bind(localStorage);
    const sessionWrite = sessionStorage.setItem.bind(sessionStorage);
    let delayedCheckpoint: { key: string; value: string } | undefined;
    const unavailable = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
      if (this === localStorage && key.startsWith("grace/guided-task-")) {
        delayedCheckpoint = { key, value };
        throw new DOMException("Storage unavailable", "TimeoutError");
      }
      (this === localStorage ? localWrite : sessionWrite)(key, value);
    });
    try {
      await tap(button("Start read plan"));
      await routeTo(review.getByRole("status"));
      expect(page.getByRole("region", { name: "Task plan" }).query()).toBeNull();
    } finally {
      unavailable.mockRestore();
    }
    if (!delayedCheckpoint) throw new Error("The first attempt must reach durable storage");
    localWrite(delayedCheckpoint.key, delayedCheckpoint.value);
    await tap(button("Start read plan"));

    await routeTo(page.getByRole("heading", { name: "Inbox", exact: true }));
    expect(await check()).not.toBe("Confirmed");
    expect(await receipts()).toEqual([]);
    await tap(button(/Managed sender marker/));
    await routeTo(page.getByText(confidential.body, { exact: true }));
    expect(await check()).not.toBe("Confirmed");
    expect(await receipts()).toEqual([]);
    await tap(button("Back to Inbox"));

    await tap(button(/Riverview Clinic/));
    await routeTo(page.getByText(body, { exact: true }));
    await tap(button("Check email"));
    const mailReceipt = "Open message: " + subject;
    await expect.poll(receipts).toEqual([mailReceipt]);

    organization = "c";
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    await expect.poll(receipts).toEqual([]);
    expect(page.getByRole("region", { name: "Task plan" }).query()).toBeNull();
    organization = "a";
    person = secondOwner;
    await restart();
    await refresh();
    await tap(button("Ask Grace"));
    expect(await receipts()).toEqual([]);
    expect(page.getByRole("region", { name: "Task plan" }).query()).toBeNull();
    expect(button("Resume Grace").query()).toBeNull();
    expect(await check()).toBe("Refused");

    person = firstOwner;
    await restart();
    await refresh();
    await tap(button("Ask Grace"));
    const recoveredPlan = page.getByRole("region", { name: "Task plan" });
    await routeTo(recoveredPlan.getByText("Paused", { exact: true }));
    expect(await receipts()).toEqual([mailReceipt]);
    expect(await check()).toBe("Refused");
    await tap(button("Home"));
    await tap(button(/^Email/));
    await tap(button(/Riverview Clinic/));
    await routeTo(page.getByText(body, { exact: true }));
    await tap(button("Resume Grace"));
    expect(await check()).toBe("Used");
    expect(await receipts()).toEqual([mailReceipt]);

    statusAvailable = false;
    await refresh();
    const unavailableMail = page.getByText("Google mail isn’t available right now", { exact: true });
    await routeTo(unavailableMail);
    expect(await check()).not.toBe("Confirmed");
    statusAvailable = true;
    await tap(button("Try again"));
    await routeTo(button(/Riverview Clinic/));
    connected = false;
    await refresh();
    await routeTo(unavailableMail);
    expect(await check()).not.toBe("Confirmed");
    expect(await receipts()).toEqual([mailReceipt]);
    grant = "a356abb1-f5a0-4d82-8b9b-69e4235a4990";
    historyId = "two";
    connected = true;
    await refresh();
    await tap(button(/Riverview Clinic/));
    await routeTo(page.getByText(body, { exact: true }));
    expect(await check()).not.toBe("Confirmed");
    expect(await receipts()).toEqual([mailReceipt]);

    await tap(button("Back to Inbox"));
    await tap(button(/Eastwood Clinic/));
    await routeTo(page.getByText("Eastwood Clinic message body"));
    await tap(button("Check email"));
    await expect.poll(receipts).toEqual([mailReceipt, mailReceipt]);
    await tap(button("Close Email"));
    await tapHomeCalendar();
    await tap(button(/Managed calendar appointment/));
    await routeTo(page.getByRole("heading", { name: appointment.title, exact: true }));

    person = secondOwner;
    grant = "52c1abb1-6d1d-4ee4-8bd9-70e42a5d4458";
    await refresh();
    await tap(button(/Account B appointment/));
    await routeTo(page.getByRole("heading", { name: otherAppointment.title, exact: true }));
    const resumed = runtime.runPromise(Effect.flatMap(Conversation, (conversation) => conversation.resumeReadPlan()));
    await act(() => resumed.then(() => undefined));
    expect(await resumed).toBe(false);
    expect(await check()).not.toBe("Confirmed");
    expect(await receipts()).toEqual([mailReceipt, mailReceipt]);
    expect(page.getByRole("region", { name: "Task plan" }).query()).toBeNull();
    await tap(button("End previous task"));

    await send(newAppointment);
    await routeTo(page.getByRole("region", { name: "Review read plan" }));
    await tap(button("Start read plan"));
    await tap(button("Check appointment"));
    await routeTo(page.getByText("Read checks complete", { exact: true }));
    expect(await receipts()).toEqual([expect.stringMatching(/^Account B appointment · /)]);

    await send(save);
    await routeTo(page.getByText("I can check your mail and calendar, but I can’t save an appointment from that plan.", { exact: true }));
    expect(page.getByRole("region", { name: "Review read plan" }).query()).toBeNull();

    await tap(button("Close Calendar"));
    await tap(button("Internet"));
    const address = page.getByRole("textbox", { name: "Address" });
    await routeTo(address);
    await act(() => userEvent.type(address, "example.org{Enter}"));
    await expect.poll(async () => { await native.route(); return native.calls("createSurface").at(-1)?.url; }).toBe(browserHome);
    await native.started("tab-1");
    await native.report("tab-1", browserUrl, 100);
    await expect.poll(async () => { await native.route(); return runtime.runSync(Effect.flatMap(Effect.service(Workspaces), (m) => m.get())).browser.tabs[0]; }).toMatchObject({ history: ["", browserUrl], load: "Loaded" });
    await send(browserAsk);
    await routeTo(page.getByRole("region", { name: "Review read plan" }));
    if (button("Collapse").query()) await tap(button("Collapse"));
    await tap(button("Start read plan"));
    await routeTo(page.getByRole("region", { name: "Task plan" }));

    const guide = button("Show me the link");
    await routeTo(guide);
    expect(await receipts()).toEqual([]);
    browserCookieOwner = firstOwner;
    await tap(guide);
    await routeTo(page.getByRole("status", { name: "Link unavailable" }).getByText("The page or task changed. Ask me again on the page you want."));
    expect(ownerProbes).toBeGreaterThan(0);
    expect(hostedChoices).toBe(0);
    await tap(button("Check page"));
    await routeTo(page.getByRole("status", { name: "Page check result" }));
    expect(page.getByText("Open page: " + browserHome).query()).toBeNull();

    browserCookieOwner = undefined;
    nextSnapshot = () => { sessionGeneration++; };
    await tap(guide);
    await routeTo(page.getByRole("status", { name: "Link unavailable" }).getByText("The page or task changed. Ask me again on the page you want."));
    expect(hostedChoices).toBe(0);
    await tap(guide);
    await routeTo(page.getByRole("status", { name: "Link guide result" }));
    expect(hostedChoices).toBe(1);
    browserUrl = browserHome + "help";
    await native.report("tab-1", browserUrl, 100);
    await native.route();
    await tap(button("Resume Grace"));
    switchOwnerDuringPageRead = true;
    expect(await check()).toBe("Refused");
    expect(switchOwnerDuringPageRead).toBe(false);
    expect(await receipts()).toEqual([]);
    browserCookieOwner = undefined;
    nextSnapshot = () => { sessionGeneration++; };
    expect(await check()).toBe("Refused");
    expect(await receipts()).toEqual([]);

    privatePage = true;
    const probing = Latch.makeUnsafe();
    const resumeProbe = Latch.makeUnsafe();
    nextSnapshot = () => { nextScope = () => { probing.openUnsafe(); return Effect.runPromise(resumeProbe.await); }; };
    const pending = runtime.runPromise(Effect.flatMap(Conversation, (conversation) => conversation.checkGuidedRead()));
    try {
      await Effect.runPromise(probing.await);
      await tap(button("Close Grace"));
    } finally {
      resumeProbe.openUnsafe();
    }
    expect(await pending).toBe("Refused");
    expect(await receipts()).toEqual([]);

    privatePage = false;
    await tap(button("Ask Grace"));
    if (button("Collapse").query()) await tap(button("Collapse"));
    await tap(button("Resume Grace"));
    await tap(button("Check page"));
    await expect.poll(receipts).toEqual(["Open page: " + browserUrl]);
  } finally {
    await view.dispose();
    provider.mockRestore();
    localStorage.clear();
  }
});

it.each(["acknowledged", "lost"] as const)('Save a separately approved appointment (%s) (spec/app/workspace.md, "Story: Follow one reviewed plan across apps")', async (responseState) => {
  const cloud = inject("cloud");
  const { secret } = await Effect.runPromise(Effect.provide(signIn(cloud), client));
  const gmail = "owner@grace.test";
  const chosen = chooseProvider(initialAccounts, "Gmail", "AccountPerson");
  const account = sheetResult(chosen, { attempt: chosen.signIn.attempt, outcome: "Allowed", address: gmail, granted: allowedUse }, "Gmail", "AccountConnector");
  const start = "Check this open website and its billing view, read the clinic email I open, and guide me through adding its appointment to my calendar.";
  const prepare = "Prepare the appointment from this email.";
  const approve = "Yes, add it";
  const title = "Retinal scan with Dr. Chen";
  const place = "Riverview Clinic, room 7";
  const time = "14:35";
  const other = "family@comcast.net";
  const when = new Date();
  when.setDate(when.getDate() + 4);
  when.setHours(14, 35, 0, 0);
  const day = [when.getFullYear(), String(when.getMonth() + 1).padStart(2, "0"), String(when.getDate()).padStart(2, "0")].join("-");
  const subject = "Your appointment details";
  const selectedBody = `${title} on ${day} at ${time} in ${place}.`;
  const decoyBody = "Hearing test with Dr. Lewis at 08:20 in Eastwood, room 3.";
  const headers = { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" };
  const deliver = (from: string, fromEmail: string, body: string) => fetch(new URL("/fake/gmail/incoming", cloud), {
    method: "POST", headers, body: JSON.stringify({ to: gmail, from, fromEmail, subject, body }),
  });
  const alternate = await fetch(new URL("/api/v1/eliza/connections/other", cloud), {
    method: "POST", headers, body: JSON.stringify({ address: other, password: otherPassword }),
  });
  expect(alternate.ok).toBe(true);
  expect(await alternate.json()).toMatchObject({ outcome: "allowed", address: other });
  expect((await deliver("Riverview Eye Clinic", "eye@riverview.test", selectedBody)).ok).toBe(true);
  expect((await deliver("Eastwood Hearing Clinic", "hearing@eastwood.test", decoyBody)).ok).toBe(true);
  await Effect.runPromise(Effect.provide(script(cloud, secret, [
    { said: start, answer: JSON.stringify({ text: "Review the plan.", isQuestion: false, answers: [], actions: [{ kind: "proposeReadPlan", steps: ["ReadBrowser", "ReadBrowser", "ReadMail", "SaveMailAppointment"] }] }) },
    { said: prepare, context: { includes: [selectedBody], excludes: [decoyBody] },
      answer: JSON.stringify({ text: `Add ${title} at ${time} in ${place}?`, isQuestion: true, answers: [approve, "No, thanks"], actions: [{ kind: "proposeFromMessage", title, day, time, place }] }) },
    { said: approve, answer: JSON.stringify({ text: "I will ask your calendar to save it.", isQuestion: false, answers: [], actions: [{ kind: "confirmProposal" }] }) },
  ]), client));
  localStorage.clear();
  localStorage.setItem("accounts", JSON.stringify(account));
  let shownAt = "https://example.org/";
  const native = fakePlugin(() => ({ documentId: "example-main", frameScope: "main", result: {
    snapshotId: "example-snapshot", url: shownAt, complete: true, readyState: "complete", blockers: [], elements: [],
  } }));
  let view = await cloudReadPlan(native, cloud, secret);
  const { routeTo, tap } = view;
  const restart = async () => {
    await view.dispose();
    view = await cloudReadPlan(native, cloud, secret);
  };
  const button = (name: string | RegExp) => page.getByRole("button", { name });
  const say = async (text: string) => {
    const field = page.getByRole("textbox", { name: "Message to Grace" });
    await routeTo(field);
    await act(() => field.fill(text));
    await act(() => userEvent.keyboard("{Enter}"));
  };
  const plan = page.getByRole("region", { name: "Task plan" });
  const receipt = page.getByText("Saved appointment: " + title, { exact: true });
  const calendarState = async () => {
    const Kept = Schema.Struct({
      calendarCreateRequests: Schema.Int,
      boxes: Schema.Array(Schema.Struct({ address: Schema.String, calendar: Schema.Array(Schema.Struct({ title: Schema.String, startAt: Schema.String, location: Schema.String })) })),
    });
    const response = await fetch(`${cloud}/fake/account`, { headers: { authorization: `Bearer ${secret}` } });
    return Schema.decodeUnknownSync(Kept)(await response.json());
  };

  const calendars = async () => (await calendarState()).boxes;
  const resumeFromSelectedEmail = async () => {
    await tap(button("Home"));
    await tap(button(/^Email/));
    await tap(button(/Riverview Eye Clinic/));
    await routeTo(page.getByText(selectedBody, { exact: true }));
    await tap(button("Resume Grace"));
  };

  try {
    await tap(button("Internet"));
    await visitExampleSite(native);
    await tap(button("Ask Grace"));
    await say(start);
    await routeTo(page.getByRole("region", { name: "Review read plan" }).getByText(start, { exact: true }));
    await tap(button("Collapse"));
    await tap(button("Start read plan"));
    expect(plan.getByText(/^Open the email/).query()).toBeNull();
    await tap(button("Check page"));
    shownAt = "https://example.org/#help";
    await native.report("tab-1", shownAt, 100);
    await tap(button("Resume Grace"));
    await tap(button("Check page"));
    await routeTo(page.getByText("You already used this page for an earlier step. Open the next one.", { exact: true }));
    shownAt = "https://example.org/#/billing";
    await native.report("tab-1", shownAt, 100);
    await tap(button("Resume Grace"));
    await tap(button("Check page"));
    await routeTo(plan.getByText(/^Open the email/));

    await resumeFromSelectedEmail();
    await tap(button("Check email"));
    await routeTo(plan.getByText(/^Ask me to prepare the appointment/));
    const previous = await calendars();
    expect(previous.map(({ address }) => address)).toEqual([gmail, other]);
    await restart();
    await tap(button("Ask Grace"));
    await routeTo(plan.getByText("Paused", { exact: true }));
    await resumeFromSelectedEmail();
    await tap(button("Check original email"));
    await routeTo(plan.getByText(/^Ask me to prepare the appointment/));
    await say(prepare);
    const yes = button(approve);
    await routeTo(yes);
    expect(await calendarState()).toEqual({ boxes: previous, calendarCreateRequests: 0 });
    expect(receipt.query()).toBeNull();
    if (responseState === "lost") await Effect.runPromise(Effect.provide(outage(cloud, secret, false, "createResponse"), client));
    await tap(yes);
    await expect.poll(calendars, { timeout: 10000 }).toEqual(previous.map((box) => box.address === gmail
      ? { ...box, calendar: [...box.calendar, { title, startAt: when.toISOString(), location: place }] }
      : box));
    expect((await calendarState()).calendarCreateRequests).toBe(1);
    const savedAttempt = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({
      value: Schema.fromJsonString(Schema.Struct({ checkpoint: Schema.Struct({
        save: Schema.Struct({ tag: Schema.Literal("GuidedSaveReconcile"), occurrence: Schema.String }),
      }) })),
    })));
    const savedOccurrence = () => {
      for (const key of Object.keys(localStorage).filter((key) => key.startsWith("grace/guided-task-"))) {
        const record = savedAttempt(localStorage.getItem(key));
        if (Option.isSome(record)) return record.value.value.checkpoint.save.occurrence;
      }
    };
    await expect.poll(() => {
      const occurrence = savedOccurrence();
      return occurrence !== undefined && Boolean(occurrence) === (responseState === "acknowledged");
    }).toBe(true);
    const changeLocation = async (location: string) => {
      const occurrence = Schema.decodeUnknownSync(Schema.NonEmptyString)(savedOccurrence());
      const { boxes } = await (await fetch(new URL("/fake/account", cloud), { headers })).json() as { boxes: { calendar: { externalId: string; etag: string }[] }[] };
      const etag = boxes.flatMap((b) => b.calendar).find((e) => e.externalId === occurrence)?.etag ?? "";
      const response = await fetch(new URL("/api/v1/eliza/google/calendar/events/" + encodeURIComponent(occurrence), cloud), {
        method: "PATCH", headers: { ...headers, "If-Match": etag }, body: JSON.stringify({ calendarId: "primary", location }),
      });
      expect(response.ok).toBe(true);
    };
    const editedPlace = "North clinic, suite 17";
    if (responseState === "acknowledged") await changeLocation(editedPlace);
    await restart();
    await tap(button("Ask Grace"));
    await routeTo(plan.getByText("Paused", { exact: true }));
    if (responseState === "lost") {
      await routeTo(plan.getByText(/^The save was interrupted/));
      expect(button("Resume Grace").query()).toBeNull();
      expect(button("Check saved appointment").query()).toBeNull();
      await tap(button("Home"));
      await tapHomeCalendar();
      const save = page.getByRole("button", { name: "Save", exact: true });
      await routeTo(save);
      await expect.element(save).toBeDisabled();
      const localRead = localStorage.getItem.bind(localStorage);
      const sessionRead = sessionStorage.getItem.bind(sessionStorage);
      const unavailableFence = vi.spyOn(Storage.prototype, "getItem").mockImplementation(function (this: Storage, key) {
        if (key.startsWith("calendar-guided-create:")) throw new Error("Calendar draft storage is unavailable");
        return (this === localStorage ? localRead : sessionRead)(key);
      });
      try {
        await tap(button("End this task"));
        await routeTo(page.getByRole("status", { name: "End task result" }));
        await expect.element(save).toBeDisabled();
      } finally {
        unavailableFence.mockRestore();
      }
      await tap(page.getByRole("button", { name: "Back to Calendar", exact: true }));
      const today = new Date(when);
      today.setDate(today.getDate() - 4);
      if ((today.getDay() + 6) % 7 + 4 >= 7) await tap(button("Next week"));
      const weekday = when.toLocaleDateString("en-US", { weekday: "short" });
      await tap(button(new RegExp(`^${weekday}\\s*${when.getDate()}(?:\\s*has plans)?$`, "i")));
      await routeTo(page.getByText(title, { exact: true }).first());
      await tap(button("Home"));
      await tap(button("Open Calendar"));
      await routeTo(page.getByRole("heading", { name: "Calendar", exact: true }));
      expect(receipt.query()).toBeNull();
      await tap(button("End this task"));
      await restart();
      await tap(button("Ask Grace"));
      expect(plan.query()).toBeNull();
      expect((await calendarState()).calendarCreateRequests).toBe(1);
      return;
    }
    const checkSelected = async (location: string) => {
      await tap(button("Open Calendar"));
      await tap(page.getByText(title, { exact: true }).first());
      await routeTo(page.getByText(location, { exact: true }).first());
      await tap(button("Resume Grace"));
      await tap(button("Check saved appointment"));
    };
    await checkSelected(editedPlace);
    await routeTo(page.getByText(/I couldn’t verify the saved appointment|Planned checks complete/));
    expect(plan.getByText("Planned checks complete", { exact: true }).query()).toBeNull();
    await expect.element(page.getByRole("status", { name: "Task check result" })).toBeVisible();
    expect(receipt.query()).toBeNull();
    await changeLocation(place);
    await restart();
    await tap(button("Ask Grace"));
    await routeTo(plan.getByText("Paused", { exact: true }));
    await checkSelected(place);
    await routeTo(plan.getByText("Planned checks complete", { exact: true }));
    await routeTo(receipt);
    expect((await calendars()).flatMap((box) => box.calendar).filter((entry) => entry.title === title)).toHaveLength(1);
    await tap(button("Expand"));
    await routeTo(plan.getByText("Open page: https://example.org/", { exact: true }));
    await routeTo(plan.getByText("Open page: https://example.org/#/billing", { exact: true }));
    await routeTo(plan.getByText(`Open message: ${subject}`, { exact: true }));
    expect((await calendarState()).calendarCreateRequests).toBe(1);
  } finally {
    await view.dispose();
    localStorage.clear();
  }
});
