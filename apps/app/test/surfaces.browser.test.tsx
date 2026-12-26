// spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/calling.md, "Story: Keep the call while using the tablet"; spec/shared/calling.md, "Story: Answer a call"; spec/app/calendar.md, "Story: Be reminded at the time and say I did it"; spec/concierge/medicationsAndRefills.md, "Story: Keep the list of medicines and look up labels without identity"; spec/concierge/medicationsAndRefills.md, "Story: Refill a medicine with my own tap"; spec/app/files.md, "Story: Find and open something I saved"; spec/app/files.md, "Story: Look at my photos and have my papers read to me"; spec/app/files.md, "Story: Save, share and remove the chosen file"; spec/app/music.md, "Story: Listen to the radio"; spec/app/videos.md, "Story: Watch what my family sent"; spec/concierge/ridePlanning.md, "Story: Book a ride"; spec/concierge/groceryAndErrands.md, "Story: Set up stores and the spending limit"; spec/concierge/groceryAndErrands.md, "Story: Restock the usual"; spec/concierge/groceryAndErrands.md, "Story: Check delivery status"; spec/concierge/homeServices.md, "Story: Find and hire help"; spec/concierge/homeServices.md, "Story: Margaret sets up Services"; spec/concierge/homeServices.md, "Story: Visit day"; spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"; spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"; spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"; spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"
import { groceryInitial, homeServicesInitial, medicationsInitial, type Services } from "@repo/concierge";
import type { LiveKitClientOptions } from "@repo/shared";
import { HomeScreen } from "@repo/ui";
import { Effect, ManagedRuntime } from "effect";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, onTestFinished, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { detailAt, nameKey } from "../gen/app__savedDetails.effect.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import { Agent } from "../src/agent.vibe";
import { application } from "../src/app.vibe";
import { createLiveCall } from "../src/care/liveCall.ts";
import type { TabletReminder } from "../src/care/reminders.ts";
import { CarePlatform } from "../src/carePlatform.vibe";
import { FileLibrary } from "../src/fileLibrary.vibe";
import { Library } from "../src/files.vibe";
import { NoticeHost } from "../src/notices.vibe";
import { careStep } from "../src/replyControls.vibe";
import { SavedDetailsService } from "../src/savedDetails.vibe";
import { homeTrack, type Shortcut } from "../src/shortcuts.vibe";
import { deviceAgent } from "./appBrowserHelpers.tsx";
import { seededCareBoundary, setTabletOnline, testCircleFixture, testClipsMetaFixture, testMedicinesFixture, testRemindersFixture } from "./careFixtures.ts";
import { fakeEnclave } from "./fakeEnclave.ts";
import { actOnScreen, mount, signInToGrace, storedFiles } from "./screen.tsx";
import "../src/main.css";

actOnScreen();

async function mountOnline(options?: Parameters<typeof application>[2]) {
  const runtime = ManagedRuntime.make(application(undefined, undefined, options));
  await mount(runtime);
  await setTabletOnline(runtime, true);
  return runtime;
}

// spec/app/shell.md, "Story: Reach everyday tasks from Home"
async function expectHomeWithoutServiceButtons() {
  await act(() => userEvent.click(page.getByRole("button", { name: "Page 7", exact: true })));
  await expect.element(page.getByRole("button", { name: /^Passwords\b/ })).toBeVisible();
  expect(page.getByRole("button", { name: /^(Delivery|Services)\b/ }).query()).toBeNull();
}

async function openWithGrace(runtime: Awaited<ReturnType<typeof mountOnline>>, surface: "Delivery" | "Services") {
  await act(() => runtime.runPromise(Effect.gen(function* () {
    const { assistant } = yield* (yield* Workspaces).get();
    const result = yield* (yield* Agent).apply([{ kind: "open", surface }], {
      origin: "Typed", generation: assistant.conversation.generation, workVersion: assistant.workVersion,
    });
    expect(result[0]?.outcome).toBe("Applied");
  })));
  await expect.element(page.getByRole("region", { name: surface, exact: true })).toBeVisible();
}

async function openHomeApp(pageNumber: number, cardPattern: RegExp, regionName: string) {
  await act(() => userEvent.click(page.getByRole("button", { name: `Page ${pageNumber}`, exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: cardPattern })));
  await expect.element(page.getByRole("region", { name: regionName, exact: true })).toBeVisible();
}

// spec/shared/calling.md, "A missed call from someone stays until she calls them back or they reach her"; spec/app/shell.md, "Offline, a card fed by the internet keeps what it last showed and never shows something happening now"
it("Every missed call from the same person shows its own notice, and offline Home keeps the faces and the missed call", async () => {
  let server: Record<string, unknown> = {};
  const enclave = fakeEnclave(undefined, { calling: () => server });
  const runtime = await mountOnline({ native: false, care: seededCareBoundary(enclave.client, { videoCallingEnabled: true, pollIntervalMs: 100 }) });
  const missed = page.getByRole("status").filter({ hasText: "Missed call from Susan" });
  const ringing = page.getByRole("dialog", { name: "Susan" });
  const missOneAndCloseItsNotice = async () => {
    server = { phase: "Ringing", caller: "primary" };
    await expect.element(ringing).toBeVisible();
    server = { phase: "Ended", endReason: "Missed" };
    await expect.element(ringing).not.toBeInTheDocument();
    await expect.element(missed).toBeVisible();
    await act(() => userEvent.click(missed.getByRole("button", { name: "Close" })));
    await expect.element(missed).not.toBeInTheDocument();
  };
  const card = (status: string) => page.getByRole("button", { name: `Video calling ${status}` });
  await expect.element(card("Susan & David · ready")).toBeVisible();
  await setTabletOnline(runtime, false);
  const offline = card("Last updated a few minutes ago");
  await expect.element(offline.getByText("Susan", { exact: true })).toBeVisible();
  await expect.element(offline.getByText("David", { exact: true })).toBeVisible();
  await setTabletOnline(runtime, true);
  await missOneAndCloseItsNotice();
  await missOneAndCloseItsNotice();
  await setTabletOnline(runtime, false);
  await expect.element(card("Missed call from Susan")).toBeVisible();
}, 30_000);

// spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/calling.md, "Story: Keep the call while using the tablet"; spec/shared/calling.md, "Story: Answer a call"; spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"
it("Video calling uses real media elements without Answer preview, sends Bearer auth to enclave, and updates People who help", async () => {
  const enclave = fakeEnclave();
  let showTrack: LiveKitClientOptions["onRemoteParticipantTrack"];
  const liveCall = createLiveCall((options) => {
    showTrack = options.onRemoteParticipantTrack;
    return {
      url: options.connection.url,
      wsUrl: options.connection.url,
      roomName: options.connection.roomName,
      state: () => "connected",
      attachElements: () => undefined,
      setScreenShareEnabled: () => Promise.resolve(),
      publishControlData: () => Promise.resolve(true),
      getRemoteTracks: () => [],
      disconnect: () => undefined,
    };
  });
  const runtime = await mountOnline({ native: false, care: seededCareBoundary(enclave.client, { videoCallingEnabled: true, remoteControlEnabled: true, liveCall }) });

  await openHomeApp(2, /^Video calling\b/, "Video calling");

  await act(() => userEvent.click(page.getByRole("button", { name: "Call Susan" })));
  await expect.element(page.getByText(/Calling Susan|Ringing Susan/)).toBeVisible();
  expect(page.getByRole("button", { name: "Answer preview" }).query()).toBeNull();

  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) =>
    Effect.andThen(care.observeSfuJoined("senior"), care.observeSfuJoined("primary")),
  )));
  await expect.element(page.getByRole("button", { name: "End call" })).toBeVisible();
  expect(document.querySelector('video[aria-label="Video from Susan"]')).not.toBeNull();
  expect(document.querySelector('video[aria-label="Your camera preview"]')).not.toBeNull();
  expect(document.querySelector('audio[aria-label="Audio from Susan"]')).not.toBeNull();

  await act(() => userEvent.click(page.getByRole("button", { name: "Mute" })));
  await expect.element(page.getByRole("button", { name: "Unmute" })).toBeVisible();
  await expect.element(page.getByText(/Susan can’t hear you/)).toBeVisible();

  const rail = page.getByRole("navigation", { name: "Rail" });
  await act(() => userEvent.click(rail.getByRole("button", { name: "Home", exact: true })));
  const callTile = rail.getByRole("button", { name: "Return to call with Susan" });
  await expect.element(callTile).toBeVisible();
  await act(() => userEvent.click(callTile));
  await expect.element(page.getByRole("button", { name: "End call" })).toBeVisible();

  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) =>
    Effect.andThen(care.inviteToCall("david"), care.observeSfuJoined("david")),
  )));
  const track = document.createElement("canvas").captureStream().getVideoTracks()[0];
  if (track === undefined) throw new Error("The test camera has no picture");
  const davidsCamera = new MediaStream([track]);
  await act(async () => {
    showTrack?.({ participantIdentity: "david", trackSid: "david-camera", kind: "video", source: "camera", track, stream: davidsCamera });
    await expect.poll(() => document.querySelector<HTMLVideoElement>('video[aria-label="Video from David"]')?.srcObject).toBe(davidsCamera);
  });
  expect(document.querySelector<HTMLVideoElement>('video[aria-label="Video from Susan"]')?.srcObject).toBeNull();
  const susansTile = page.elementLocator(document.querySelector('[data-participant-tile="primary"]') ?? document.body);
  await expect.element(susansTile.getByText("Susan").first()).toBeVisible();
  expect(susansTile.getByText("Susan").elements()).toHaveLength(2);

  await act(() => userEvent.click(page.getByRole("button", { name: "End call" })));

  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.receiveIncomingCall("primary"))));
  await expect.element(page.getByRole("button", { name: "Just talk" })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Share my screen" })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Let Susan help" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Not now" })));

  await act(() => userEvent.click(rail.getByRole("button", { name: "Settings", exact: true })));
  await act(() => userEvent.click(page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "People who help" })));
  await expect.element(page.getByText("Susan").first()).toBeVisible();
  await expect.element(page.getByText("David")).toBeVisible();
  await expect.element(page.getByText("Can see my screen").first()).toBeVisible();
  await expect.element(page.getByText("Can control my screen").first()).toBeVisible();
  const callingPost = enclave.requests.find((r) => r.path === "/api/product/enclave/calling" && r.method === "POST");
  expect(callingPost).toBeDefined();
  expect(callingPost?.authorization).toBe("Bearer test-enclave-session-token");
  expect(JSON.parse(callingPost?.body ?? "{}")).toHaveProperty("event");
});

// spec/app/calendar.md, "Story: Be reminded at the time and say I did it"
it("Generic reminders support due actions, adding with weekday picker, editing, and delete-confirm/Undo without hardcoded medicines", async () => {
  const enclave = fakeEnclave();
  const plants: TabletReminder = { ...testRemindersFixture[0], id: "rem-plants", planId: "plan-plants", title: "Water the plants", outcome: "Done" };
  const runtime = await mountOnline({ native: false, care: seededCareBoundary(enclave.client, { reminders: [...testRemindersFixture, plants] }) });

  await openHomeApp(2, /^Reminders\b/, "Reminders");
  expect(document.querySelector('section[aria-label="Medicines"]')).toBeNull();
  await expect.element(page.getByRole("region", { name: "Reminders", exact: true }).getByText("Done", { exact: true })).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: "I did it" })));
  await expect.element(page.getByText(/Done \d{1,2}:\d{2} [ap]m/).first()).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: "Add" })));
  expect(page.getByRole("radiogroup", { name: "Kind of reminder" }).query()).toBeNull();
  await act(() => userEvent.type(page.getByLabelText("What"), "Afternoon stretch"));
  await act(() => userEvent.click(page.getByRole("radio", { name: "Some days" })));
  const save = page.getByRole("button", { name: "Save reminder" });
  await expect.element(save).toHaveAttribute("data-story", 'spec/app/calendar.md, "Story: Be reminded at the time and say I did it"');
  await expect.element(save).toHaveAttribute("data-quint", "validReminder");
  await act(() => userEvent.fill(page.getByLabelText("Time", { exact: true }), "25:00"));
  await expect.element(save).toBeDisabled();
  await act(() => userEvent.fill(page.getByLabelText("Time", { exact: true }), "3:15 pm"));
  await act(() => userEvent.click(save));
  await expect.element(page.getByText("Afternoon stretch")).toBeVisible();

  const snap = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  const added = snap.reminders.find((r) => r.title === "Afternoon stretch");
  expect(added?.tellFamily).toBe(false);
  expect(added?.days).toEqual([1, 3, 5]);
  const tap = (name: string | RegExp) => act(() => userEvent.click(page.getByRole("button", { name, exact: true })));
  await tap(/^Afternoon stretch/);
  await tap("Edit");
  await act(() => userEvent.fill(page.getByLabelText("What"), "Read on the porch"));
  await act(() => userEvent.fill(page.getByLabelText("Notes"), "Bring the library book"));
  await tap("Save changes");
  await expect.element(page.getByText("Bring the library book")).toBeVisible();
  const read = () => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  const edited = (await read()).reminders.find((r) => r.id === added?.id);
  expect(edited).toMatchObject({ title: "Read on the porch", notes: "Bring the library book", timeLabel: "3:15 pm" });
  await tap("Delete");
  await tap("Keep reminder");
  expect((await read()).reminders).toContainEqual(edited);
  await tap("Delete");
  await tap("Delete reminder");
  await expect.element(page.getByText("Deleted Read on the porch")).toBeVisible();
  expect((await read()).reminders).not.toContainEqual(edited);
  await tap("Undo");
  await expect.element(page.getByRole("button", { name: /^Read on the porch/ })).toBeVisible();
  expect((await read()).reminders).toContainEqual(edited);
  // spec/app/notices.md, "A notice stays its whole lifetime unless the person closes it or acts"
  await tap(/^Read on the porch/);
  await tap("Delete");
  await tap("Delete reminder");
  await expect.element(page.getByText("Deleted Read on the porch")).toBeVisible();
  await runtime.runPromise(Effect.flatMap(NoticeHost, (host) => host.remindAppointment("Library visit today at 3 pm", "")));
  const visit = page.getByRole("status").filter({ hasText: "Library visit" });
  expect(visit.query()).toBeNull();
  await expect.element(visit, { timeout: 15_000 }).toBeVisible();
  await expect.element(page.getByText("Deleted Read on the porch")).not.toBeInTheDocument();
  const requests = enclave.requests.filter((request) => request.path === "/api/product/enclave/reminders" && request.method === "POST");
  expect(requests.map((request) => (JSON.parse(request.body) as { action: string }).action)).toEqual(["complete", "upsert", "upsert", "remove", "upsert", "remove"]);
}, 40_000);

// spec/concierge/medicationsAndRefills.md, "Story: Keep the list of medicines and look up labels without identity"; spec/concierge/medicationsAndRefills.md, "The household takes a medicine off the list"; spec/concierge/medicationsAndRefills.md, "Every scheduled day that passes lowers the supply, the household can correct it, and the refill offer shows at 7 days or less"
it("Margaret hydrates her medicines from the enclave and adds, corrects, removes, and sets pharmacy delivery", async () => {
  const enclave = fakeEnclave(undefined, { medicines: testMedicinesFixture() });
  const runtime = await mountOnline({ native: false, care: seededCareBoundary(enclave.client, { medicines: medicationsInitial }) });

  await openWithGrace(runtime, "Delivery");
  await act(() => userEvent.click(page.getByRole("radio", { name: "Medicine refills" })));
  await expect.element(page.getByText("Call your pharmacy to refill")).toBeVisible();
  expect(page.getByRole("button", { name: "Refill" }).query()).toBeNull();
  const medicinePosts = () => enclave.requests
    .filter((r) => r.path === "/api/product/enclave/concierge/medications" && r.method === "POST")
    .map((r) => JSON.parse(r.body) as Record<string, unknown>);

  await act(() => userEvent.click(page.getByRole("button", { name: "Add a medicine" })));
  await act(() => userEvent.type(page.getByLabelText("Name on the bottle"), "metformin 500"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Find it" })));
  await act(() => userEvent.click(page.getByRole("radio", { name: "metformin hydrochloride 500 MG Oral Tablet" })));
  await act(() => userEvent.clear(page.getByLabelText("How many days of pills do you have?")));
  await act(() => userEvent.type(page.getByLabelText("How many days of pills do you have?"), "5"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Add metformin hydrochloride 500 MG Oral Tablet" })));
  await expect.element(page.getByText("metformin hydrochloride 500 MG Oral Tablet")).toBeVisible();
  expect(medicinePosts()).toContainEqual({
    action: "addMedicine",
    medId: "med-860975",
    name: "metformin hydrochloride 500 MG Oral Tablet",
    rxCui: "860975",
    daysSupply: 5,
    refillsLeft: 0,
    controlled: false,
    expectedCopay: 0,
  });

  await act(() => userEvent.click(page.getByRole("button", { name: "Change Lisinopril 10mg" })));
  await act(() => userEvent.clear(page.getByLabelText("Days of pills left")));
  await act(() => userEvent.type(page.getByLabelText("Days of pills left"), "20"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Save days left" })));
  await expect.element(page.getByText("20 days left · 2 refills left")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Take off my list" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Take it off" })));
  await expect.element(page.getByRole("button", { name: "Add a medicine" })).toBeVisible();
  expect(page.getByText("Lisinopril 10mg").query()).toBeNull();

  await act(() => userEvent.click(page.getByText("My pharmacy delivers")));
  const snap = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(snap.medicines.pharmacyDelivers).toBe(true);
  expect(snap.medicines.meds.map((m) => m.medId)).toEqual(["atorvastatin-20mg", "med-860975"]);
  expect(medicinePosts()).toEqual(expect.arrayContaining([
    { action: "correctSupply", medId: "lisinopril-10mg", daysSupply: 20 },
    { action: "removeMedicine", medId: "lisinopril-10mg" },
    { action: "setPharmacyDelivers", delivers: true },
  ]));
});

// spec/concierge/medicationsAndRefills.md, "Story: Refill a medicine with my own tap"
it("Refill shows only where Grace can reach the pharmacy, follows the enclave when it refuses, and asks how the refill arrived", async () => {
  let refuseRefill = true;
  const enclave = fakeEnclave((request) => (refuseRefill && request.body.includes('"requestPharmacyRefill"') ? 503 : 200), { refillChannel: true });
  const runtime = await mountOnline({ native: false, care: seededCareBoundary(enclave.client) });
  const snapshot = () => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));

  await openWithGrace(runtime, "Delivery");
  await act(() => userEvent.click(page.getByRole("radio", { name: "Medicine refills" })));
  const refill = page.getByRole("button", { name: "Refill" });
  await expect.element(refill).toBeVisible();
  expect(page.getByRole("radiogroup", { name: "How to get Lisinopril 10mg" }).query()).toBeNull();

  await act(() => userEvent.click(refill));
  await expect.element(page.getByText("Couldn’t ask the pharmacy for that refill")).toBeVisible();
  expect((await snapshot()).medicines.meds[0]?.refillStatus).toBe("RefillIdle");

  refuseRefill = false;
  await act(() => userEvent.click(refill));
  await expect.element(page.getByText("Refill asked")).toBeVisible();
  expect(page.getByText("Refill requested").query()).toBeNull();

  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.observePharmacyResponse("lisinopril-10mg", 1000, "rx-ready-1"))));
  await act(() => userEvent.click(page.getByRole("button", { name: "I picked it up" })));
  const after = (await snapshot()).medicines.meds[0];
  expect([after?.refillStatus, after?.daysSupplyRemaining, after?.refillsRemaining]).toEqual(["RefillCompleted", 35, 1]);

  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) =>
    Effect.andThen(care.correctMedicineSupply("lisinopril-10mg", 4), care.setPharmacyDelivers(true)),
  )));
  const howToGet = page.getByRole("radiogroup", { name: "How to get Lisinopril 10mg" });
  await expect.element(howToGet.getByRole("radio", { name: "Bring it to me" })).toHaveAttribute("aria-checked", "true");
  await expect.element(howToGet.getByRole("radio", { name: "I’ll pick it up" })).toHaveAttribute("aria-checked", "false");
});

// spec/app/music.md, "Story: Listen to the radio"; spec/app/videos.md, "Story: Watch what my family sent"
it("Music uses real audio element with StreamFailed retry, lets her reorder and remove her stations, and Videos uses real video element without Finish video button", async () => {
  let call: Record<string, unknown> = {};
  const enclave = fakeEnclave(undefined, {
    calling: () => call,
    stations: [
      { id: "npr-news", name: "NPR News", genre: "news", streamUrl: "https://npr-ice.streamguys1.com/live.mp3", addedBy: "" },
      { id: "station-wfmt", name: "WFMT Chicago", genre: "", streamUrl: "https://wfmt.example/live", addedBy: "Susan" },
      { id: "wbgo", name: "WBGO Jazz 88.3", genre: "jazz", streamUrl: "https://ais-sa8.cdnstream1.com/3630_128.mp3", addedBy: "" },
    ],
    shows: [{ id: "show-garden", title: "Gardening Hour", url: "https://youtu.be/garden1", addedBy: "Susan" }],
  });
  const clipsMeta = { ...testClipsMetaFixture, "clip-garden-tour": { title: "Backyard roses", sender: "David", senderId: "david", duration: "1 min", url: "https://clips.example/roses.mp4" } };
  const runtime = await mountOnline({ native: false, care: seededCareBoundary(enclave.client, { videoCallingEnabled: true, remoteControlEnabled: true, clipsMeta }) });
  const care = <A,>(use: (platform: CarePlatform["Service"]) => Effect.Effect<A>) => act(() => runtime.runPromise(Effect.flatMap(CarePlatform, use)));
  const say = (media: HTMLMediaElement | null, event: "playing" | "ended" | "error") => act(() => {
    media?.dispatchEvent(new Event(event));
    return Promise.resolve();
  });
  const failures = (media: HTMLMediaElement | null) => {
    let count = 0;
    media?.addEventListener("error", () => { count++; });
    return () => count;
  };
  await expect.poll(() => enclave.savedStations.data.onTablet).toEqual(["npr-news", "station-wfmt", "wbgo"]);

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 4", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Play", exact: true })));
  const audio = document.querySelector<HTMLAudioElement>('audio[aria-label="Radio audio"][data-station-id]');
  expect(audio).not.toBeNull();
  await say(audio, "playing");
  await expect.element(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: /^Music\b/ })));
  await expect.element(page.getByRole("region", { name: "Music", exact: true })).toBeVisible();
  expect(page.getByRole("button", { name: "More stations" }).query()).toBeNull();

  // spec/app/music.md, "A ringing call turns the music down, a call pauses it, and its end plays it again"
  expect(audio?.volume).toBe(1);
  await care((platform) => platform.receiveIncomingCall("primary"));
  await expect.poll(() => audio?.volume).toBeCloseTo(0.3);
  await care((platform) => platform.declineCall());
  await expect.poll(() => audio?.volume).toBe(1);

  // spec/app/music.md, "Music shows Playing only once the player says sound is playing"
  await say(audio, "ended");
  await expect.element(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Play", exact: true }).nth(1)));
  await expect.poll(() => document.querySelector<HTMLAudioElement>('audio[data-station-id="station-wfmt"]')?.error ?? null, { timeout: 10_000 }).not.toBeNull();
  const unreachable = document.querySelector<HTMLAudioElement>('audio[data-station-id="station-wfmt"]');
  const stationFailures = failures(unreachable);
  await act(() => userEvent.click(page.getByRole("button", { name: "Try again" })));
  await expect.poll(stationFailures).toBe(1);
  await expect.element(page.getByRole("button", { name: "Try again" })).toBeVisible();

  await expect.element(page.getByText("Added by Susan")).toBeVisible();
  expect(page.getByText(/Chosen by/).query()).toBeNull();
  await act(() => userEvent.click(page.getByRole("button", { name: "Move to top: WBGO Jazz 88.3", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Remove WFMT Chicago", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Remove WFMT Chicago now", exact: true })));
  await expect.element(page.getByText("WFMT Chicago")).not.toBeInTheDocument();
  expect(enclave.savedStations.data).toEqual({
    stations: [
      { id: "wbgo", name: "WBGO Jazz 88.3", genre: "jazz", streamUrl: "https://ais-sa8.cdnstream1.com/3630_128.mp3", addedBy: "" },
      { id: "npr-news", name: "NPR News", genre: "news", streamUrl: "https://npr-ice.streamguys1.com/live.mp3", addedBy: "" },
    ],
    onTablet: ["wbgo", "npr-news"],
  });

  const spoken = careStep({ kind: "removeStation", station: "jazz" }, await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot())), Date.now());
  expect([spoken.title, spoken.available]).toEqual(["Remove WBGO Jazz 88.3", true]);
  const afterSpoken = await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => spoken.run(care))));
  expect(afterSpoken.music.stations.map((s) => s.id)).toEqual(["npr-news"]);
  expect(careStep({ kind: "removeStation", station: "NPR" }, afterSpoken, Date.now()).available).toBe(false);
  await expect.element(page.getByRole("button", { name: "Remove NPR News", exact: true })).not.toBeInTheDocument();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Music" })));

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 4", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: /^Videos\b/ })));
  await expect.element(page.getByRole("region", { name: "Videos", exact: true })).toBeVisible();
  // spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"
  await expect.element(page.getByText("Gardening Hour")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Watch" }).last()));
  const websites = () => runtime.runPromise(Effect.flatMap(Workspaces, (machine) => Effect.map(machine.get(), ({ browser }) => browser.tabs.map((tab) => tab.history[tab.cursor]))));
  await expect.poll(websites).toContain("https://youtu.be/garden1");
  await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (machine) => machine.send({ type: "visit", destination: "Videos" }, sentBy("Person")))));
  await act(() => userEvent.click(page.getByRole("button", { name: "Watch" }).first()));
  expect(page.getByRole("button", { name: "Finish video" }).query()).toBeNull();

  const recital = () => document.querySelector<HTMLVideoElement>('video[aria-label="Leo’s piano recital"][data-video-id]');
  expect(recital()?.controls).toBe(false);
  await say(recital(), "playing");
  await act(() => userEvent.click(page.getByRole("button", { name: "Pause", exact: true })));
  await expect.element(page.getByText("Paused", { exact: true })).toBeVisible();
  expect(recital()?.paused).toBe(true);
  await act(() => userEvent.click(page.getByRole("button", { name: "Play", exact: true })));
  await say(recital(), "playing");
  await expect.element(page.getByText("Playing now")).toBeVisible();

  // spec/app/videos.md, "A video plays only once the player says so, and the end screen only after it ended"
  const goHome = () => act(() => userEvent.click(page.getByRole("navigation", { name: "Rail" }).getByRole("button", { name: "Home", exact: true })));
  const openVideos = () => openHomeApp(4, /^Videos\b/, "Videos");
  const playStation = async () => {
    await openHomeApp(4, /^Music\b/, "Music");
    await act(() => userEvent.click(page.getByRole("region", { name: "Stations" }).getByRole("button", { name: "Play", exact: true })));
    await expect.poll(async () => (await care((platform) => platform.snapshot())).music.playback).toMatch(/^(Loading|Playing)$/);
  };
  await goHome();
  await act(() => userEvent.click(page.getByRole("button", { name: "Page 4", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: /^Videos\b/ })));
  await expect.element(page.getByText("Paused", { exact: true })).toBeVisible();
  await goHome();
  await playStation();
  await say(document.querySelector<HTMLAudioElement>('audio[aria-label="Radio audio"]'), "playing");
  await goHome();

  await openVideos();
  await act(() => userEvent.click(page.getByRole("button", { name: "Watch" }).first()));
  await say(recital(), "playing");
  await expect.element(page.getByText("Playing now")).toBeVisible();
  await care((platform) => platform.receiveIncomingCall("primary"));
  call = { phase: "Live", joined: ["senior", "primary"] };
  await act(() => userEvent.click(page.getByRole("button", { name: "Just talk" })));
  await expect.element(page.getByRole("region", { name: "Video calling", exact: true })).toBeVisible();
  await expect.poll(async () => (await care((platform) => platform.snapshot())).videos.playback).toBe("VideoPaused");
  await expect.element(page.getByRole("button", { name: "End call" })).toBeVisible();
  expect((await care((platform) => platform.snapshot())).lastNotice).toBeNull();
  call = {};
  await act(() => userEvent.click(page.getByRole("button", { name: "End call" })));
  await goHome();
  await playStation();
  await goHome();
  await openVideos();
  await act(() => userEvent.click(page.getByRole("button", { name: "Watch" }).nth(1)));
  await expect.element(page.getByText("This video couldn’t play.")).toBeVisible();
  const roses = document.querySelector<HTMLVideoElement>('video[data-video-id="clip-garden-tour"]');
  expect(roses?.error).not.toBeNull();
  const videoFailures = failures(roses);
  await act(() => userEvent.click(page.getByRole("button", { name: "Try again" })));
  await expect.poll(videoFailures).toBe(1);
  await expect.element(page.getByText("This video couldn’t play.")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close video" })));

  await act(() => userEvent.click(page.getByRole("button", { name: "Watch" }).first()));
  await say(recital(), "playing");
  await expect.element(page.getByRole("button", { name: "Captions on" })).toHaveAttribute("aria-pressed", "true");
  await act(() => userEvent.click(page.getByRole("button", { name: "Captions on" })));
  await expect.element(page.getByRole("button", { name: "Captions off" })).toHaveAttribute("aria-pressed", "false");

  await say(recital(), "ended");
  await expect.element(page.getByRole("button", { name: "Watch again" })).toBeVisible();
  await expect.element(page.getByRole("button", { name: /^Next:/ })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Video call Susan" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Video call Susan" })));
  await expect.element(page.getByRole("region", { name: "Video calling", exact: true })).toBeVisible();
  await expect.element(page.getByText(/Calling Susan|Ringing Susan/)).toBeVisible();
});

// spec/app/files.md, "Reading aloud ends with the page, and says plainly when it cannot be done"
it('Stop reading ends the voice and gives back Read it to me (spec/app/files.md, "Story: Look at my photos and have my papers read to me")', async () => {
  const id = "33333333-3333-4333-8333-333333333333";
  const unused = () => Promise.reject(new Error("unused"));
  const network = window.fetch.bind(window);
  const connecting = Promise.withResolvers<Response>();
  const voice = { asked: 0, ended: false };
  const request = vi.spyOn(window, "fetch").mockImplementation((input, init) => {
    if (!new URL(input instanceof Request ? input.url : input, location.href).pathname.endsWith("/voice/speech/session")) return network(input, init);
    voice.asked += 1;
    init?.signal?.addEventListener("abort", () => { voice.ended = true; });
    return connecting.promise;
  });
  onTestFinished(() => request.mockRestore());
  const runtime = await mountOnline({
    native: false,
    files: {
      open: () => Promise.resolve({ lease: "7a1d88d0-0a4a-4cf8-91c2-51e2b7000001" }), close: () => Promise.resolve(),
      list: () => Promise.resolve({ entries: [{ id, kind: "pdf", name: "Letter.pdf", savedAt: 30, pages: 1 }], damaged: 0 }),
      preview: ({ page: at }) => Promise.resolve({ id, page: at, image: "data:image/jpeg;base64,/9j/4Q==" }),
      pageText: ({ page: at }) => Promise.resolve({ id, page: at, text: "The garden club meets on Tuesday." }),
      content: unused, saveAttachments: unused, remove: unused, restore: unused, forget: unused,
    },
  });
  await signInToGrace(runtime);
  await openHomeApp(6, /^Documents\b/, "Documents");
  await act(() => userEvent.click(page.getByRole("button", { name: /Letter\.pdf/ })));
  const read = page.getByRole("button", { name: "Read it to me" });
  const stop = page.getByRole("button", { name: "Stop reading" });
  await act(() => userEvent.click(read));
  await expect.element(stop).toHaveAttribute("aria-pressed", "true");
  await expect.element(stop).toHaveAttribute("data-story", 'spec/app/files.md, "Story: Look at my photos and have my papers read to me"');
  await expect.element(stop).toHaveAttribute("data-quint", "readAloudPage");
  await expect.poll(() => voice.asked).toBe(1);
  await act(() => userEvent.click(stop));
  await expect.element(read).toHaveAttribute("aria-pressed", "false");
  expect(voice).toEqual({ asked: 1, ended: false });
  connecting.resolve(new Response(null, { status: 503 }));
});

// spec/app/files.md, "Story: Find and open something I saved"; spec/app/files.md, "Story: Look at my photos and have my papers read to me"; spec/app/files.md, "Story: Show Grace a photo or a paper"; spec/app/files.md, "Story: Save, share and remove the chosen file"
it("Photos slideshow/counter/share/delete-undo and Documents read-aloud/share/delete-undo work end to end", async () => {
  const enclave = fakeEnclave();
  const lease = "7a1d88d0-0a4a-4cf8-91c2-51e2b7000001";
  const photo1 = { id: "11111111-1111-4111-8111-111111111111", kind: "photo" as const, name: "Roses.jpg", savedAt: 25, pages: 0, from: "Susan" };
  const photo2 = { id: "22222222-2222-4222-8222-222222222222", kind: "photo" as const, name: "Recital.jpg", savedAt: 20, pages: 0, from: "David" };
  const photo3 = { id: "99999999-9999-4999-8999-999999999999", kind: "photo" as const, name: "Lake.jpg", savedAt: 10, pages: 0, from: "Ann" };
  const doc1 = { id: "33333333-3333-4333-8333-333333333333", kind: "pdf" as const, name: "Clinic Summary.pdf", savedAt: 30, pages: 2, from: "Clinic" };
  const paper = { id: "44444444-4444-4444-8444-444444444444", kind: "scan" as const, name: "Scan December 22, 2026 at 9.05 AM.pdf", savedAt: 40, pages: 2 };
  const library = [doc1, photo1, photo2, photo3];
  const bytes = new Map([[photo1.id, "/9j/2Q=="], [photo2.id, "/9j/3Q=="], [photo3.id, "/9j/7Q=="], [doc1.id, "/9j/4Q=="], [paper.id, "/9j/5Q=="]]);
  let entries: (typeof photo1 | typeof doc1 | typeof paper)[] = library;
  let photographed: string[] = [];
  let finished: readonly string[] = [];
  let paperKept = false;
  let held: string | undefined;
  let restoreRefused = true;
  let removeRefused = false;
  let intake = "too_large";
  const refuse = () => Promise.reject(Object.assign(new Error("The file was refused"), { code: intake }));
  const widths: (number | undefined)[] = [];
  const stored = (id: string) => entries.some((entry) => entry.id === id) ? Promise.resolve(bytes.get(id) ?? "") : Promise.reject(new Error("No such file on the device"));

  const runtime = await mountOnline({
    native: true,
    care: seededCareBoundary(enclave.client),
    agent: deviceAgent().agent,
    files: {
      saveAttachments: () => Promise.reject(new Error("unused")),
      open: () => Promise.resolve({ lease }),
      close: () => {
        held = undefined;
        return Promise.resolve();
      },
      list: () => Promise.resolve({ entries, damaged: 1 }),
      pick: refuse,
      capture: refuse,
      scanPage: () => {
        if (intake !== "") return refuse();
        const id = `55555555-5555-4555-8555-${String(photographed.length + 1).padStart(12, "0")}`;
        photographed = [...photographed, id];
        return Promise.resolve({ id, cut: photographed.length !== 2, image: "data:image/jpeg;base64,/9j/6Q==" });
      },
      finishScan: ({ pages }) => {
        finished = pages;
        return Promise.resolve(paper);
      },
      cancelScan: () => {
        photographed = [];
        return Promise.resolve();
      },
      commit: ({ id }) => {
        if (!paperKept || id !== paper.id) return Promise.reject(new Error("A refused file is never kept"));
        entries = [...entries, paper];
        return Promise.resolve({ id });
      },
      preview: async ({ id, page: pageNo, small, width }) => {
        if (small !== true) widths.push(width);
        return { id, page: pageNo, image: `data:image/jpeg;base64,${await stored(id)}` };
      },
      content: async ({ id }) => ({ id, mimeType: "image/jpeg", data: await stored(id) }),
      pageText: ({ id, page: pageNo }) => Promise.resolve({ id, page: pageNo, text: pageNo === 1 ? "Main Street Clinic. Amount due $40.00. Due January 5." : "" }),
      remove: ({ id }) => {
        if (removeRefused) return Promise.reject(new Error("Device storage unavailable"));
        held = id;
        entries = entries.filter((e) => e.id !== id);
        return Promise.resolve();
      },
      restore: ({ id }) => {
        if (restoreRefused || held !== id) return Promise.reject(new Error("Device storage unavailable"));
        held = undefined;
        entries = library.filter((entry) => entry.id === id || entries.includes(entry));
        return Promise.resolve(library.find((entry) => entry.id === id));
      },
      forget: ({ id }) => {
        if (held === id) held = undefined;
        return Promise.resolve();
      },
    },
  });
  await signInToGrace(runtime);

  await openHomeApp(3, /^Photos\b/, "Photos");
  const press = (name: string) => act(() => userEvent.click(page.getByRole("button", { name, exact: true })));
  const choose = (name: string) => act(() => userEvent.click(page.getByRole("menuitemradio", { name, exact: true })));
  const roses = page.getByRole("button", { name: "Roses.jpg" });
  // spec/app/files.md, "Opening and retrying load the authoritative local library"
  await expect.element(page.getByText("One saved file is damaged and can’t be shown.")).toBeVisible();
  await expect.element(roses).toBeVisible();

  // spec/app/files.md, "She can narrow the list on screen by who sent it, when it was saved and what it is"
  await press("Sent by: From anyone");
  await choose("From David");
  await expect.element(page.getByRole("button", { name: "Recital.jpg" })).toBeVisible();
  expect(roses.query()).toBeNull();
  await press("Saved: All dates");
  await choose("This week");
  await expect.element(page.getByText("Nothing here fits that.")).toBeVisible();
  await press("Show all");
  await expect.element(roses).toBeVisible();

  // spec/app/files.md, "A file that cannot be added says why in one plain line"
  const line = (text: string) => page.getByRole("status").filter({ hasText: text });
  const tooLarge = line("This file can’t be added because it is over 20 MB.");
  const noCameraYet = line("Grace can’t use the camera yet. Turn on Camera for Grace in the tablet’s settings.");
  await press("Add a photo");
  await expect.element(tooLarge).toBeVisible();
  const dismiss = tooLarge.getByRole("button", { name: "Close" });
  await expect.element(dismiss).toHaveAttribute("data-story", 'spec/app/files.md, "Story: Save, share and remove the chosen file"');
  await expect.element(dismiss).toHaveAttribute("data-quint", "dismissRefusal");
  await act(() => userEvent.click(dismiss));
  await expect.element(tooLarge).not.toBeInTheDocument();
  intake = "camera_refused";
  await press("Take photo");
  await expect.element(noCameraYet).toBeVisible();
  intake = "cancelled";
  await press("Take photo");
  await expect.element(noCameraYet).not.toBeInTheDocument();

  await act(() => userEvent.click(roses));
  await expect.element(page.getByText("Photo 1 of 3")).toBeVisible();
  // spec/app/files.md, "A page can be made larger and stays sharp"
  const bigger = page.getByRole("button", { name: "Bigger" });
  const smaller = page.getByRole("button", { name: "Smaller" });
  await expect.element(bigger).toHaveAttribute("data-story", 'spec/app/files.md, "Story: Look at my photos and have my papers read to me"');
  await expect.element(bigger).toHaveAttribute("data-quint", "sizeWithin");
  await expect.element(smaller).toBeDisabled();
  widths.length = 0;
  const shownAt = () => {
    const sized = page.getByRole("img", { name: "Roses.jpg" }).element().parentElement;
    return Math.round((100 * (sized?.offsetWidth ?? 0)) / (sized?.parentElement?.clientWidth ?? 1));
  };
  for (const size of [150, 200, 250, 300]) {
    await press("Bigger");
    await expect.poll(shownAt).toBe(size);
  }
  await expect.element(bigger).toBeDisabled();
  expect(widths).toEqual([1950, 2600]);
  await act(() => userEvent.click(page.getByRole("button", { name: "Next photo" })));
  await expect.element(page.getByText("Photo 2 of 3")).toBeVisible();
  await expect.element(smaller).toBeDisabled();

  await act(() => userEvent.click(page.getByRole("button", { name: "Slideshow" })));
  await expect.element(page.getByRole("button", { name: "Stop slideshow" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Stop slideshow" })));

  await act(() => userEvent.click(page.getByRole("button", { name: "Recital.jpg" })));
  // spec/app/files.md, "Sending a photo or a paper to family says Sent only once their phone has it"
  const notYet = page.getByText("Grace can’t send photos or papers to a family phone yet.");
  const sendTo = page.getByRole("button", { name: /^Send to / });
  await press("Share");
  await expect.element(notYet).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Email it to someone else" })).toBeVisible();
  expect(sendTo.query()).toBeNull();
  await press("Cancel");

  await act(() => userEvent.click(page.getByRole("button", { name: "Delete" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Delete photo" })));
  // spec/app/files.md, "Delete takes the photo or paper away at once, with Undo, and does not delete its source email"
  const undo = page.getByRole("button", { name: "Undo" });
  await expect.element(page.getByText("Photo deleted.")).toBeVisible();
  await expect.element(undo).toHaveAttribute("data-story", 'spec/app/files.md, "Story: Save, share and remove the chosen file"');
  await expect.element(undo).toHaveAttribute("data-quint", "undoDelete");
  await act(() => userEvent.click(undo));
  await expect.element(page.getByText("This photo couldn’t be brought back.")).toBeVisible();
  expect(page.getByText("Restored.").query()).toBeNull();
  expect(page.getByRole("button", { name: "Recital.jpg" }).query()).toBeNull();
  restoreRefused = false;
  await act(() => userEvent.click(undo));
  await expect.element(page.getByText("Restored.")).toBeVisible();
  const recital = page.getByRole("button", { name: "Recital.jpg" });
  await act(() => userEvent.click(recital));
  await expect.element(page.getByRole("img", { name: "Recital.jpg" })).toHaveAttribute("src", "data:image/jpeg;base64,/9j/3Q==");
  await expect.element(page.getByText("Photo 2 of 3")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Photos" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Photos" })));
  await openHomeApp(3, /^Photos\b/, "Photos");
  await expect.element(recital).toBeVisible();
  // spec/app/files.md, "Ordinary words find a file by its name, who sent it, what it was about, its kind and when it was saved"
  const find = async (words: string) => {
    await act(() => userEvent.fill(page.getByRole("textbox", { name: "Find a file" }), words));
    await press("Find");
  };
  await find("passport");
  await expect.element(page.getByText("Nothing matched ‘passport’. Try fewer words, or the name of who sent it.")).toBeVisible();
  await find("the photo from Susan");
  await expect.element(roses).toHaveAttribute("aria-current", "true");
  await expect.element(recital).not.toHaveAttribute("aria-current");
  await find("summary from the clinic");
  await expect.element(page.getByRole("button", { name: /Clinic Summary\.pdf/ })).toBeVisible();
  intake = "locked_paper";
  await press("Add a file");
  await expect.element(line("This paper can’t be added because it is locked with a password.")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Documents" })));

  // spec/app/files.md, "Read it to me reads the page on screen, never a paper set aside or kept for Susan only"
  await openHomeApp(6, /^Documents\b/, "Documents");
  await act(() => userEvent.click(page.getByRole("button", { name: /Clinic Summary\.pdf/ })));
  await expect.element(page.getByRole("img", { name: "Page 1 of Clinic Summary.pdf" })).toBeVisible();
  await press("Bigger");
  await press("Next page");
  await expect.element(page.getByRole("img", { name: "Page 2 of Clinic Summary.pdf" })).toBeVisible();
  await press("Smaller");
  await expect.element(smaller).toBeDisabled();
  await press("Previous page");
  await expect.poll(() => widths.slice(-5)).toEqual([1300, 1950, 1950, 1300, 1300]);
  const lookStory = 'spec/app/files.md, "Story: Look at my photos and have my papers read to me"';
  const read = page.getByRole("button", { name: "Read it to me" });
  const pay = page.getByRole("button", { name: "Help me pay this bill" });
  await expect.element(read).toHaveAttribute("aria-pressed", "false");
  await expect.element(read).toHaveAttribute("data-story", lookStory);
  await expect.element(read).toHaveAttribute("data-quint", "readAloudPage");
  // spec/app/files.md, "Help me pay this bill is offered only when the page she is looking at says an amount to pay"
  await expect.element(page.getByText("Amount due $40.00 · Due January 5")).toHaveAttribute("data-quint", "showsGist");
  await expect.element(pay).toHaveAttribute("data-quint", "offersToPay");
  // spec/app/files.md, "Reading aloud ends with the page, and says plainly when it cannot be done"
  await act(() => userEvent.click(read));
  await expect.element(page.getByText("I couldn’t read this page out loud just now. Please try again.")).toBeVisible();
  await press("Next page");
  await expect.element(pay).not.toBeInTheDocument();
  await act(() => userEvent.click(read));
  await expect.element(page.getByText("I can’t find words on this page to read out loud.")).toBeVisible();
  await press("Previous page");
  await expect.element(pay).toBeVisible();

  // spec/app/files.md, "Only what she attached and can still see in Grace's window is sent, and removing it takes it out"
  const showStory = 'spec/app/files.md, "Story: Show Grace a photo or a paper"';
  const ask = page.getByRole("button", { name: "Not sure what this says? Ask Grace." });
  await expect.element(ask).toHaveAttribute("data-story", showStory);
  await expect.element(ask).toHaveAttribute("data-quint", "attach");
  await act(() => userEvent.click(ask));
  const attached = page.getByRole("button", { name: "Take out Clinic Summary.pdf, Page 1 of 2" });
  await expect.element(attached).toHaveAttribute("data-story", showStory);
  await expect.element(attached).toHaveAttribute("data-quint", "detach");
  await expect.element(page.getByRole("textbox", { name: "Message to Grace" })).toHaveValue("What does Clinic Summary.pdf say?");
  await act(() => userEvent.click(attached));
  await expect.element(attached).not.toBeInTheDocument();
  await act(() => userEvent.click(page.getByRole("button", { name: "Attach", exact: true })));
  const choosePhoto = page.getByRole("menuitem", { name: "Choose a photo" });
  await expect.element(choosePhoto).toHaveAttribute("data-story", showStory);
  await expect.element(choosePhoto).toHaveAttribute("data-quint", "leavingAs");
  // spec/shared/calling.md, "A helper's tap on a button only Margaret may press shows as a point and is never dispatched"
  await expect.element(choosePhoto).toHaveAttribute("data-tablet-only", "true");
  await act(() => userEvent.click(choosePhoto));
  await expect.element(page.getByText("I can’t look at pictures yet. Your photos stay on your tablet.")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Grace" })));

  await press("Share with family");
  await expect.element(notYet).toBeVisible();
  expect(sendTo.query()).toBeNull();
  await press("Cancel");

  const notDeleted = page.getByText("This document wasn’t deleted.");
  removeRefused = true;
  await act(() => userEvent.click(page.getByRole("button", { name: "Delete" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Delete document" })));
  await expect.element(notDeleted).toBeVisible();
  removeRefused = false;
  await press("Try again");
  await expect.element(page.getByText("Document deleted.")).toBeVisible();
  expect(notDeleted.query()).toBeNull();
  await act(() => userEvent.click(undo));
  const clinicSummary = page.getByRole("button", { name: /Clinic Summary\.pdf/ });
  await expect.element(clinicSummary).toBeVisible();
  const vaultDeletes = () => enclave.requests.filter((r) => r.path === "/api/product/enclave/documents" && r.method === "DELETE").length;
  await act(() => userEvent.click(clinicSummary));
  await expect.element(page.getByRole("img", { name: "Page 1 of Clinic Summary.pdf" })).toHaveAttribute("src", "data:image/jpeg;base64,/9j/4Q==");
  await act(() => userEvent.click(page.getByRole("button", { name: "Delete" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Delete document" })));
  const deleted = page.getByRole("status").filter({ hasText: "Document deleted." });
  await expect.element(deleted).toBeVisible();
  expect(held).toBe(doc1.id);
  expect(vaultDeletes()).toBe(0);
  await act(() => userEvent.click(deleted.getByRole("button", { name: "Close" })));
  await expect.element(undo).not.toBeInTheDocument();
  await expect.poll(vaultDeletes).toBe(1);
  expect(held).toBeUndefined();
  expect(clinicSummary.query()).toBeNull();

  // spec/app/files.md, "A scan is one paper made of the pages she photographed, in order"
  const scanStart = page.getByRole("button", { name: "Scan a paper", exact: true });
  await expect.element(scanStart).toHaveAttribute("data-story", 'spec/app/files.md, "Story: Save, share and remove the chosen file"');
  await expect.element(scanStart).toHaveAttribute("data-quint", "pagePhotographed");
  intake = "no_camera";
  await press("Scan a paper");
  await expect.element(page.getByRole("status").filter({ hasText: /camera/ })).toBeVisible();
  intake = "";
  await press("Scan a paper");
  await expect.element(line("This is page 1. Can you read it?")).toBeVisible();
  expect(page.getByRole("button", { name: "Save the paper" }).query()).toBeNull();
  await expect.element(smaller).toBeDisabled();
  await press("Bigger");
  await expect.poll(() => {
    const sized = page.getByRole("img", { name: "Page 1 of the paper" }).element().parentElement;
    return Math.round((100 * (sized?.offsetWidth ?? 0)) / (sized?.parentElement?.clientWidth ?? 1));
  }).toBe(150);
  const visit = (destination: "Photos" | "Documents") => act(() => runtime.runPromise(Effect.flatMap(Workspaces, (machine) =>
    machine.send({ type: "visit", destination }, sentBy("Person")))));
  await visit("Photos");
  await expect.element(page.getByRole("region", { name: "Photos", exact: true })).toBeVisible();
  await expect.element(roses).toBeVisible();
  expect(page.getByRole("img", { name: "Page 1 of the paper" }).query()).toBeNull();
  await visit("Documents");
  await expect.element(line("This is page 1. Can you read it?")).toBeVisible();
  await press("Cancel");
  await expect.element(scanStart).toBeVisible();
  expect(photographed).toEqual([]);
  expect(finished).toEqual([]);
  await press("Scan a paper");
  await press("Take it again");
  await expect.element(line("The edges of the paper weren’t clear, so the whole photo is here.")).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Keep this page" })).toHaveAttribute("data-quint", "pageKept");
  await press("Keep this page");
  await expect.element(line("1 page kept.")).toBeVisible();
  intake = "cancelled";
  await press("Add another page");
  await expect.element(line("1 page kept.")).toBeVisible();
  intake = "";
  await press("Add another page");
  await press("Keep this page");
  await expect.element(line("2 pages kept.")).toBeVisible();
  const savePaper = page.getByRole("button", { name: "Save the paper" });
  await expect.element(savePaper).toHaveAttribute("data-quint", "savesScan");
  const order = photographed.slice(1);
  await press("Save the paper");
  await expect.element(line("The paper wasn’t saved. Its pages are still here.")).toBeVisible();
  expect(finished).toEqual(order);
  paperKept = true;
  await press("Save the paper");
  await expect.element(line("Saved in Documents.")).toBeVisible();
  expect(photographed).toEqual([]);
  await act(() => userEvent.click(page.getByRole("button", { name: "Open Scan December 22, 2026 at 9.05 AM.pdf" })));
  await expect.element(page.getByRole("img", { name: "Page 1 of Scan December 22, 2026 at 9.05 AM.pdf" })).toHaveAttribute("src", "data:image/jpeg;base64,/9j/5Q==");
});

// spec/app/files.md, "Story: Look at my photos and have my papers read to me"; spec/app/files.md, "Story: Save, share and remove the chosen file"
it("Photos and Documents never claim an unreceived share, keep what she opened after a restart, and offer a call only to a photo's sender", async () => {
  const lease = "7a1d88d0-0a4a-4cf8-91c2-51e2b7000002";
  const letter = { id: "66666666-6666-4666-8666-666666666666", kind: "pdf" as const, name: "Clinic letter.pdf", savedAt: 30, pages: 1, from: "Clinic" };
  const emailed = { id: "77777777-7777-4777-8777-777777777777", kind: "photo" as const, name: "Garden.jpg", savedAt: 20, pages: 0, from: "Joanne Smith" };
  const shared = { id: "88888888-8888-4888-8888-888888888888", kind: "photo" as const, name: "Birthday.jpg", savedAt: 10, pages: 0, source: {
    id: "88888888-8888-4888-8888-888888888888", kind: "Photo" as const, name: "Birthday.jpg", origin: "companion", account: "member-2",
    container: "share", sourceRef: "share-birthday", contentRef: "blob-birthday", group: "", savedAt: 10, pages: 0,
  } };
  const recipe = { id: "55555555-5555-4555-8555-555555555555", kind: "pdf" as const, name: "Soup recipe.pdf", savedAt: 5, pages: 1, source: {
    id: "55555555-5555-4555-8555-555555555555", kind: "Pdf" as const, name: "Soup recipe.pdf", origin: "companion", account: "member-2",
    container: "share", sourceRef: "share-recipe", contentRef: "blob-recipe", group: "", savedAt: 5, pages: 1,
  } };
  const lake = { id: "mail-lake", kind: "Photo" as const, name: "Lake.jpg", origin: "google", account: "margaret@grace.test",
    container: "message-lake", sourceRef: "part-lake", contentRef: "blob-lake", group: "", savedAt: 40, pages: 0 };
  const savedLake = { id: "99999999-9999-4999-8999-999999999999", kind: "photo" as const, name: lake.name, savedAt: 40, pages: 0, source: lake, version: "1", from: "Ruth", subject: "The lake" };
  let entries: (typeof letter | typeof emailed | typeof shared | typeof recipe | typeof savedLake)[] = [letter, emailed, shared];
  const unused = () => Promise.reject(new Error("unused"));
  const enclave = fakeEnclave();
  const circle = testCircleFixture();
  const start = async () => {
    const runtime = ManagedRuntime.make(application(undefined, undefined, {
      native: true,
      care: seededCareBoundary(enclave.client, {
        videoCallingEnabled: true,
        circle: {
          ...circle,
          knownIds: [...circle.knownIds, "member-2"],
          roles: { ...circle.roles, "member-2": "FamilyMember" },
          statuses: { ...circle.statuses, "member-2": "ActiveMember" },
          people: { ...circle.people, "member-2": { name: "Ann", photo: { tag: "NoPhoto" }, hasCompanion: true, canViewScreen: false, canControlScreen: false, callsHer: "" } },
        },
      }),
      files: {
        ...storedFiles(lease, () => entries, "data:image/jpeg;base64,/9j/2Q=="),
        saveAttachments: () => {
          entries = [savedLake, ...entries];
          return Promise.resolve({ entries: [savedLake] });
        },
        remove: ({ id }) => {
          entries = entries.filter((entry) => entry.id !== id);
          return Promise.resolve();
        },
        forget: () => Promise.resolve(),
        content: unused, restore: unused,
      },
    }));
    const view = await mount(runtime);
    await setTabletOnline(runtime, true);
    await signInToGrace(runtime);
    const visit = (destination: "Home" | "Photos" | "Documents") => act(() => runtime.runPromise(Effect.flatMap(Workspaces, (machine) =>
      machine.send({ type: "visit", destination }, sentBy("Person")))));
    return { runtime, view, visit };
  };
  const press = (name: string) => act(() => userEvent.click(page.getByRole("button", { name, exact: true })));
  const letterRow = page.getByRole("button", { name: /Clinic letter\.pdf/ });
  const unread = page.getByRole("region", { name: "Documents", exact: true }).getByRole("img", { name: "Unread" });

  const first = await start();
  await first.visit("Documents");
  await expect.element(letterRow).toBeVisible();
  await expect.element(unread).toBeInTheDocument();
  await act(() => userEvent.click(letterRow));
  await expect.element(page.getByRole("img", { name: "Page 1 of Clinic letter.pdf" })).toBeVisible();

  // spec/app/files.md, "Sending a photo or a paper to family says Sent only once their phone has it"
  const sent = await act(() => first.runtime.runPromise(Effect.flatMap(FileLibrary, (files) => Effect.flatMap(files.get(), (snapshot) =>
    snapshot.kind === "ready"
      ? files.run({ kind: "sendToFamily", id: letter.id, lease, generation: snapshot.model.generation, member: "primary" })
      : Effect.die(new Error("The library is not open"))))));
  expect(sent).toBe(false);
  await expect.element(page.getByText("Couldn’t send to Susan.")).toBeVisible();
  expect(page.getByText(/primary|Sent to/).query()).toBeNull();
  expect(enclave.requests.filter((r) => r.method === "POST" && /\/(documents|companion\/media)$/u.test(r.path))).toEqual([]);

  // spec/app/files.md, "Close and restart stop previews without inventing a storage result"
  await first.visit("Home");
  await first.visit("Documents");
  await expect.element(letterRow).toBeVisible();
  expect(unread.query()).toBeNull();

  // spec/app/files.md, "A slideshow shows her photos newest first, one each tick, and a tap or a call stops it"
  await first.visit("Home");
  await first.visit("Photos");
  await expect.element(page.getByRole("button", { name: "Garden.jpg" })).toBeVisible();
  await press("Slideshow");
  await press("Stop slideshow");

  // spec/app/files.md, "A photo offers Video call only to the family member who sent it, while she can call them"
  const family = await first.runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(["Joanne Smith", "Ann"].map((who) => careStep({ kind: "callFamily", who }, family, Date.now()).available)).toEqual([false, true]);
  await press("Garden.jpg");
  await expect.element(page.getByText("From Joanne Smith")).toBeVisible();
  expect(page.getByRole("button", { name: /^Video call / }).query()).toBeNull();
  await press("Next photo");
  await expect.element(page.getByText("From Ann")).toBeVisible();
  await press("Video call Ann");
  await expect.element(page.getByText(/Calling Ann|Ringing Ann/)).toBeVisible();
  await first.view.dispose();

  const second = await start();
  await second.visit("Documents");
  await expect.element(letterRow).toBeVisible();
  expect(unread.query()).toBeNull();

  // spec/app/files.md, "Saving one attachment or all selected photos is one acknowledged local transaction"
  const mailLibrary = await second.runtime.runPromise(Library);
  const isSaved = () => second.runtime.runPromise(Effect.map(mailLibrary.get(), (files) => files.loaded && files.entries.some((file) => file.id === lake.id)));
  await second.visit("Home");
  expect(await act(() => second.runtime.runPromise(mailLibrary.save([lake], () => Effect.succeed({ mimeType: "image/jpeg", data: "/9j/2Q==" }), "save-choice", "1", { from: "Ruth", subject: "The lake" })))).toBe("FilesSaved");
  expect(await isSaved()).toBe(true);
  await second.visit("Photos");
  await expect.element(page.getByRole("button", { name: "Lake.jpg" })).toBeVisible();
  expect(await isSaved()).toBe(true);
  await press("Lake.jpg");
  await press("Delete");
  await press("Delete photo");
  await expect.element(page.getByText("Photo deleted.")).toBeVisible();
  await expect.poll(isSaved).toBe(false);

  // spec/app/files.md, "Story: Find and open something I saved"
  await act(() => userEvent.fill(page.getByRole("textbox", { name: "Find a file" }), "photo"));
  await press("Find");
  await expect.element(page.getByRole("button", { name: "Birthday.jpg · From Ann", exact: true })).toBeVisible();
  await press("Sent by: From anyone");
  await act(() => userEvent.click(page.getByRole("menuitemradio", { name: "From Ann", exact: true })));
  await expect.element(page.getByRole("button", { name: "Sent by: From Ann", exact: true })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Birthday.jpg", exact: true })).toBeVisible();
  expect(page.getByRole("button", { name: "Garden.jpg", exact: true }).query()).toBeNull();
  entries = [...entries, recipe];
  await second.visit("Home");
  await second.visit("Documents");
  await expect.element(page.getByText(/^From Ann · Saved in /)).toBeVisible();
  expect(page.getByText(/member-2/).query()).toBeNull();
});

// spec/concierge/groceryAndErrands.md, "Story: Restock the usual"; spec/concierge/groceryAndErrands.md, "Story: Check delivery status"
it("Delivery starts from the household's grocery record in the enclave", async () => {
  const enclave = fakeEnclave(undefined, {
    grocery: {
      ...groceryInitial,
      storesSetUp: ["Groceries"],
      storeChannels: ["InstacartList"],
      staples: [{ name: "Eggs", everyDays: 7, lastDelivered: 0 }, { name: "Oat milk", everyDays: 14, lastDelivered: 0 }],
      clock: 10080,
    },
  });
  const runtime = await mountOnline({ native: false, care: seededCareBoundary(enclave.client) });

  await expectHomeWithoutServiceButtons();
  await openWithGrace(runtime, "Delivery");
  await expect.element(page.getByText("From Instacart. The store shows the prices when you check out.")).toBeVisible();
  await expect.element(page.getByText("Eggs", { exact: true })).toBeVisible();
  await expect.element(page.getByText("Oat milk", { exact: true })).toBeVisible();
  expect(page.getByRole("region", { name: "Set up groceries" }).query()).toBeNull();
});

// spec/concierge/homeServices.md, "Story: Find and hire help"
it("Services starts from the household's requests and prices in the enclave, and asking again makes a request of its own", async () => {
  const priced = {
    id: "job-electrician-1", category: "Electrician", summary: "Hall light flickers", phase: "PricesReady", legwork: "GraceCalls", urgent: false,
    trustedChecked: true, searchedPlaces: false, pickedPro: "", pickedSlot: 0, pickedRevision: 0, pickedPriceCents: 0, coSignNeeded: false,
    coSignedBy: "NoTap", coSignedPro: "", coSignedRevision: 0, caregiverDeclined: false, tappedBy: "NoTap", hireTaps: 0, addressReleased: false,
    bookedEvidence: "", completedBy: "NoTap", invoiceRef: "", cancelling: false,
  } satisfies Services["jobs"][number];
  const enclave = fakeEnclave(undefined, {
    homeServices: {
      ...homeServicesInitial,
      setUp: true,
      serviceCapCents: 20000,
      trustedPros: ["Bright Electric", "Mike's Plumbing"],
      proPhones: [{ proId: "Bright Electric", phone: "+15135550111" }, { proId: "Mike's Plumbing", phone: "+15135550112" }],
      homeAddress: "412 Maple Grove Lane",
      jobs: [priced, { ...priced, id: "job-plumber-3", category: "Plumber", summary: "Kitchen tap drips", phase: "Cancelled" }],
      asks: [{
        jobId: "job-electrician-1", proId: "Bright Electric", businessName: "Bright Electric", source: "TrustedPro", status: "Priced",
        priceKind: "FixedPrice", priceCents: 14500, priceHiCents: 14500, slot: 600, revision: 1, evidenceRef: "transcript-1",
      }],
    } satisfies Omit<Services, "homeAddress"> & { readonly homeAddress: string },
  });
  const runtime = await mountOnline({ native: false, care: seededCareBoundary(enclave.client, { services: homeServicesInitial }) });

  await openWithGrace(runtime, "Services");
  await expect.element(page.getByText("Hall light flickers")).toBeVisible();
  await expect.element(page.getByText("$145 total · On your trusted list")).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Hire" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Check prices" })));
  await expect.element(page.getByText("Grace is asking around.")).toBeVisible();
  await expect.element(page.getByText("Hall light flickers")).toBeVisible();
  const { services } = await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot())));
  expect(new Set(services.jobs.map((job) => job.id)).size).toBe(3);
  expect(services.homeAddress).toBe("");
});

// spec/concierge/ridePlanning.md, "Story: Book a ride"; spec/concierge/groceryAndErrands.md, "Story: Set up stores and the spending limit"; spec/concierge/groceryAndErrands.md, "Story: Restock the usual"; spec/concierge/groceryAndErrands.md, "Story: Check delivery status"; spec/concierge/homeServices.md, "Story: Find and hire help"; spec/concierge/homeServices.md, "Story: Margaret sets up Services"; spec/concierge/homeServices.md, "Story: Visit day"; spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"; spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"
it("Rides booking, Delivery item edit/checkout, Services visit-day, HazardSheet, and Remembered", async () => {
  const enclave = fakeEnclave();
  const runtime = await mountOnline({ native: false, care: seededCareBoundary(enclave.client) });

  await openHomeApp(6, /^Rides\b/, "Rides");
  await act(() => userEvent.click(page.getByRole("button", { name: "Check price" }).first()));
  await expect.element(page.getByRole("button", { name: "Book ride" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Book ride" })));
  await expect.element(page.getByText(/Driver: Elena/)).toBeVisible();
  expect(enclave.requests.some((r) => r.path === "/api/product/enclave/concierge/rides" && r.body.includes('"bookRide"'))).toBe(true);
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Rides" })));

  await expectHomeWithoutServiceButtons();
  const groceryPosts = () => enclave.requests
    .filter((r) => r.path === "/api/product/enclave/concierge/grocery" && r.method === "POST")
    .map((r) => JSON.parse(r.body) as Record<string, unknown>);
  await openWithGrace(runtime, "Delivery");
  await expect.element(page.getByRole("region", { name: "Set up groceries" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("radio", { name: "Kroger" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Set up groceries" })));
  await expect.element(page.getByText("From Kroger. The store shows the prices when you check out.")).toBeVisible();
  expect(groceryPosts()).toEqual(expect.arrayContaining([
    expect.objectContaining({ action: "setUpStore", kind: "Groceries", channel: "KrogerCart" }),
    expect.objectContaining({ action: "configureGroceryPolicy", spendCapCents: 12000, askEveryTime: false }),
  ]));
  await act(() => userEvent.fill(page.getByLabelText("Add to your usual list"), "Milk"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Add to list" })));
  await act(() => userEvent.fill(page.getByLabelText("Add to your usual list"), "Bread"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Add to list" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Take Bread off your usual list" })));
  await expect.element(page.getByText("Milk", { exact: true })).toBeVisible();
  expect(page.getByText("Bread", { exact: true }).query()).toBeNull();
  await act(() => userEvent.fill(page.getByLabelText("Add something just this once"), "Apples"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Add item" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "One more Apples" })));
  await expect.element(page.getByText("3 items")).toBeVisible();
  expect(page.getByRole("region", { name: "Your usual list" }).getByText(/\$/).query()).toBeNull();
  await act(() => userEvent.fill(page.getByLabelText("Note for the driver"), "Leave it by the side door"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Check out" })));
  await expect.element(page.getByText(/Ordering isn’t connected yet/)).toBeVisible();
  await expect.element(page.getByText("Ready to check out")).toBeVisible();
  expect(groceryPosts()).toEqual(expect.arrayContaining([
    expect.objectContaining({ action: "setStaple", stapleName: "Milk", everyDays: 7 }),
    expect.objectContaining({ action: "removeStaple", stapleName: "Bread" }),
    expect.objectContaining({ action: "buildReviewableCart", channel: "KrogerCart", itemCount: 3, totalCents: 0, totalKnown: false, deliveryNote: "Leave it by the side door" }),
  ]));
  expect(groceryPosts().some((body) => body.action === "submitGroceryCart" || "deliveryAddress" in body)).toBe(false);
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Delivery" })));
  await expectHomeWithoutServiceButtons();
  await openWithGrace(runtime, "Delivery");
  await expect.element(page.getByText("Ready to check out")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Cancel order" })));
  await expect.element(page.getByText("Nothing has been sent to the store, so this only clears the cart.")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("dialog").getByRole("button", { name: "Cancel order" })));
  await expect.element(page.getByText("Cancelled")).toBeVisible();
  expect(page.getByRole("button", { name: "Cancel order" }).query()).toBeNull();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Delivery" })));
  await expectHomeWithoutServiceButtons();
  await openWithGrace(runtime, "Delivery");
  await expect.element(page.getByText("Cancelled")).toBeVisible();
  expect(page.getByText("Ready to check out").query()).toBeNull();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Delivery" })));

  await openWithGrace(runtime, "Services");
  await act(() => userEvent.click(page.getByRole("radio", { name: "Electrician" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Check prices" })));
  await expect.element(page.getByText(/^Not connected yet/)).toBeVisible();
  expect(enclave.requests.some((r) => r.body.includes('"requestQuotes"') && r.body.includes("priceCents"))).toBe(false);
  await act(() => userEvent.click(page.getByRole("radio", { name: "Plumber" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Check prices" })));
  await expect.element(page.getByText("Grace is asking around.")).toBeVisible();
  expect(page.getByRole("button", { name: "Hire" }).query()).toBeNull();
  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) =>
    Effect.flatMap(care.snapshot(), (snap) => {
      const job = snap.services.jobs.find((j) => j.category === "Plumber");
      return care.observeVendorQuote({
        jobId: job?.id ?? "",
        proId: "Mike's Plumbing",
        priceKind: "FixedPrice",
        priceCents: 14500,
        priceHiCents: 14500,
        slot: 600,
        evidenceRef: "transcript-1",
      });
    }),
  )));
  await expect.element(page.getByText("$145 total · On your trusted list")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Hire" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Confirm hire" })));
  await expect.element(page.getByText("Booking…")).toBeVisible();
  await expect.element(page.getByText("Nothing is booked until Mike's Plumbing says yes.")).toBeVisible();
  expect(page.getByText("Booked", { exact: true }).query()).toBeNull();
  await act(() => userEvent.click(page.getByRole("button", { name: "Cancel" }).last()));
  await act(() => userEvent.click(page.getByRole("button", { name: "Cancel request" })));
  await expect.element(page.getByText("Mike's Plumbing hasn’t heard that you cancelled yet. Call them to be sure.")).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: /Report a problem at home/ })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Water won’t stop" })));
  await expect.element(page.getByText("Safety steps")).toBeVisible();
  await expect.element(page.getByRole("status").filter({ hasText: /letting Susan know/i })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Find a plumber now" })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Close" })).toBeVisible();
  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) =>
    Effect.flatMap(care.snapshot(), (snap) => {
      const alert = snap.circle.alerts.HomeProblem;
      const num = alert.tag === "AlertSent" ? alert.number : 1;
      return care.observeSusanAlertConfirmed("HomeProblem", num);
    }),
  )));
  await expect.element(page.getByText("Susan’s phone got your message.")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Everything is okay now" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Services" })));

  const rail = page.getByRole("navigation", { name: "Rail" });
  await act(() => userEvent.click(rail.getByRole("button", { name: "Settings", exact: true })));
  await act(() => userEvent.click(page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "What Grace remembers" })));
  await act(() => userEvent.type(page.getByLabelText("What should Grace call you?"), "Eleanor"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Save name" })));
  await expect.element(page.getByText("Eleanor")).toBeVisible();

  // spec/app/savedDetails.md, "A detail saved while nobody was signed in joins her account only on her yes"
  const ask = (value: string) => act(() => runtime.runPromise(Effect.flatMap(SavedDetailsService, (svc) =>
    Effect.flatMap(svc.get(), (details) => svc.propose({ factKey: nameKey, kind: "Name", scope: "", value, source: "FreshUserChoice", version: detailAt(details, nameKey).revision })))));
  const waiting = page.getByRole("region", { name: "Waiting for your OK" });
  const row = page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "What Grace remembers" });
  await expect.element(row).not.toHaveAccessibleDescription("Needs you");
  await ask("Nell");
  await expect.element(waiting.getByText("Nell", { exact: true })).toBeVisible();
  await expect.element(waiting.getByText("Saved now: Eleanor", { exact: true })).toBeVisible();
  await expect.element(row).toHaveAccessibleDescription("Needs you");
  const notNow = waiting.getByRole("button", { name: "Not now" });
  await expect.element(notNow).toHaveAttribute("data-quint", "declineDetail");
  await act(() => userEvent.click(notNow));
  await expect.element(waiting).not.toBeInTheDocument();
  await expect.element(row).not.toHaveAccessibleDescription("Needs you");
  await ask("Ellie");
  const keep = waiting.getByRole("button", { name: "Keep" });
  await expect.element(keep).toHaveAttribute("data-quint", "rememberDetail");
  // spec/shared/calling.md, "A helper's tap on a button only Margaret may press shows as a point and is never dispatched"
  await expect.element(keep).toHaveAttribute("data-tablet-only", "true");
  await act(() => userEvent.click(keep));
  await expect.element(page.getByRole("region", { name: "Saved details" }).getByText("Ellie")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Settings" })));
  await expect.element(page.getByText(/Good (?:morning|afternoon|evening), Ellie/)).toBeVisible();
});

// spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"
async function expectShortcut(name: string) {
  const tile = page.getByRole("button", { name, exact: true });
  await expect.element(tile).toBeVisible();
  await expect.element(tile).toHaveAttribute("data-story", 'spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"');
  await expect.element(tile).toHaveAttribute("data-quint", "openShortcut");
  return tile;
}

// spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"
it("A refused change to who can see her screen says so and leaves the switch as it was", async () => {
  let refuseChange = true;
  const enclave = fakeEnclave(({ body }) => refuseChange && body.includes('"setScreenView"') ? 503 : 200);
  await mountOnline({ native: false, care: seededCareBoundary(enclave.client, { videoCallingEnabled: true, remoteControlEnabled: true }) });
  const rail = page.getByRole("navigation", { name: "Rail" });
  await act(() => userEvent.click(rail.getByRole("button", { name: "Settings", exact: true })));
  await act(() => userEvent.click(page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "People who help" })));
  const susanSees = page.getByRole("switch", { name: /^Can see my screen/ }).first();
  await act(() => userEvent.click(susanSees));
  await expect.element(page.getByText("Couldn’t update who can see your screen")).toBeVisible();
  await expect.element(susanSees).toBeChecked();
  refuseChange = false;
  await act(() => userEvent.click(susanSees));
  await expect.element(susanSees).not.toBeChecked();
  expect(page.getByText("Couldn’t update who can see your screen").query()).toBeNull();
});

// spec/app/shell.md, "Story: Reach everyday tasks from Home"; spec/shared/calling.md, "Story: See video calling on Home"; spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"; spec/shared/careCircle.md, "Story: Invite and verify members of the senior's care circle"
it("Default-OFF videoCallingEnabled hides Video calling, Benefits, and screen control while exposing tablet parity settings", async () => {
  let refuseInvite = true;
  let refuseChange = true;
  const enclave = fakeEnclave(({ body }) => (refuseInvite && body.includes('"inviteMember"')) || (refuseChange && body.includes('"setServiceCap"')) ? 503 : 200);
  const runtime = await mountOnline({ native: false, care: seededCareBoundary(enclave.client) });

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 2", exact: true })));
  await expect.element(page.getByRole("button", { name: /^Reminders\b/ })).toBeVisible();
  expect(page.getByRole("button", { name: /^Video calling\b/ }).query()).toBeNull();

  // spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"
  await act(() => userEvent.click(page.getByRole("button", { name: "Page 4", exact: true })));
  for (const name of ["YouTube Videos", "Spotify Music", "Instacart Delivery", "Uber Rides"]) await expectShortcut(name);

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 6", exact: true })));
  for (const name of ["TaskRabbit Home Services", "Facebook Social", "Instagram Social", "Wikipedia Encyclopedia"]) await expectShortcut(name);
  await expect.element(page.getByRole("button", { name: /^Documents\b/ })).toBeVisible();
  await expect.element(page.getByRole("button", { name: /^Rides\b/ })).toBeVisible();
  expect(page.getByRole("button", { name: /^Benefits\b/ }).query()).toBeNull();

  const rail = page.getByRole("navigation", { name: "Rail" });
  await act(() => userEvent.click(rail.getByRole("button", { name: "Settings", exact: true })));
  await act(() => userEvent.click(page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "People who help" })));
  expect(page.getByText("Can see my screen").query()).toBeNull();
  expect(page.getByText("Can control my screen").query()).toBeNull();
  await expect.element(page.getByText("Invite someone to help")).toBeVisible();
  await expect.element(page.getByText("Spending limits")).toBeVisible();
  const saveLimits = page.getByRole("button", { name: "Save spending limits" });
  const servicesCap = () => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => Effect.map(care.snapshot(), (snap) => snap.services.serviceCapCents)));
  for (const unreadable of ["abc", "", "0", "1,50", "75.50"]) {
    await act(() => userEvent.fill(page.getByLabelText("Home services ($)"), unreadable));
    await expect.element(saveLimits).toBeDisabled();
  }
  await expect.element(page.getByText("Activity log")).toBeVisible();

  // spec/concierge/ridePlanning.md, "Story: Susan sets up rides"
  const limits = page.getByRole("region", { name: "Spending limits" });
  await expect.element(limits.getByText("Rides: $50. Only Susan can change this, in the Grace Companion app.")).toBeVisible();
  expect(limits.getByRole("textbox").all()).toHaveLength(2);
  await act(() => userEvent.fill(limits.getByLabelText("Home services ($)"), "90"));
  await act(() => userEvent.click(limits.getByRole("button", { name: "Save spending limits" })));
  await expect.element(limits.getByText("Couldn’t update spending limits")).toBeVisible();
  await expect.element(limits.getByLabelText("Home services ($)")).toHaveValue("90");

  refuseChange = false;
  await act(() => userEvent.click(limits.getByRole("button", { name: "Save spending limits" })));
  await expect.element(limits.getByText("Couldn’t update spending limits")).not.toBeInTheDocument();
  await expect.element(limits.getByLabelText("Home services ($)")).toHaveValue("90");
  await act(() => userEvent.fill(page.getByLabelText("Home services ($)"), "1,500"));
  await act(() => userEvent.click(saveLimits));
  await expect.poll(servicesCap).toBe(150000);

  await act(() => userEvent.type(page.getByLabelText("Name"), "Claire"));
  const getCode = page.getByRole("button", { name: "Get an invite code" });
  await act(() => userEvent.click(getCode));
  await expect.element(page.getByText("Couldn’t invite that person. Please try again.")).toBeVisible();
  await expect.element(page.getByLabelText("Name")).toHaveValue("Claire");
  expect(page.getByText("Claire", { exact: true }).query()).toBeNull();
  refuseInvite = false;
  await act(() => userEvent.click(getCode));
  await expect.element(page.getByText(/^Give this code to Claire\./)).toBeVisible();
  await expect.element(page.getByText("code-for-claire")).toBeVisible();
  await expect.element(page.getByLabelText("Name")).toHaveValue("");
  await act(() => userEvent.click(page.getByRole("button", { name: "Done", exact: true })));
  await expect.element(page.getByText("code-for-claire")).not.toBeInTheDocument();
  await expect.element(page.getByText("Claire", { exact: true })).toBeVisible();
  await expect.element(page.getByText(/Remove and invite again to get a new code$/)).toBeVisible();
  await expect.element(page.getByText("circle member invited")).toBeVisible();
  expect(enclave.requests.some((r) => r.path === "/api/product/enclave/calling")).toBe(false);
});

// spec/concierge/homeServices.md, "Story: Margaret sets up Services"
it("Services: Margaret asks before set-up, then saves her address, her limit and a trusted pro on the tablet", async () => {
  const enclave = fakeEnclave(undefined, { homeServices: homeServicesInitial });
  const runtime = await mountOnline({ native: false, care: seededCareBoundary(enclave.client, { services: homeServicesInitial }) });
  await expectHomeWithoutServiceButtons();

  await openWithGrace(runtime, "Services");
  await expect.element(page.getByRole("heading", { name: "Set up Services" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Check prices" })));
  await expect.element(page.getByText(/^Not connected yet/)).toBeVisible();

  await act(() => userEvent.type(page.getByLabelText("Your home address"), "412 Maple Grove Lane"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Save my address" })));
  await expect.element(page.getByRole("heading", { name: "Your Services settings" })).toBeVisible();
  const posted = (action: string) => enclave.requests.filter((r) => r.path === "/api/product/enclave/concierge/home-services" && r.body.includes(`"${action}"`));
  expect(posted("setUpServices").map((r) => JSON.parse(r.body) as unknown)).toEqual([{ action: "setUpServices", homeAddress: "412 Maple Grove Lane" }]);

  await act(() => userEvent.type(page.getByLabelText(/^Ask .* before a job costs more than$/), "250"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Save my limit" })));
  await expect.element(page.getByText("Now $250.")).toBeVisible();

  await act(() => userEvent.type(page.getByLabelText("Business name"), "Mike's Plumbing"));
  await act(() => userEvent.type(page.getByLabelText("Their phone number"), "(513) 555-0111"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Add this business" })));
  await expect.element(page.getByRole("listitem").filter({ hasText: "Mike's Plumbing" })).toBeVisible();
  expect(posted("addTrustedPro").map((r) => JSON.parse(r.body) as unknown)).toEqual([{ action: "addTrustedPro", proId: "Mike's Plumbing", phone: "+15135550111" }]);
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Services" })));
  await expectHomeWithoutServiceButtons();
});

// spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"
it("HomeScreen without Passwords reflows cleanly across N=0, 7, and 16 shortcuts with and without video calling", async () => {
  const host = document.createElement("div");
  host.style.width = "1280px";
  host.style.height = "800px";
  document.body.append(host);
  const root = createRoot(host);
  const makeShortcuts = (count: number): Shortcut[] =>
    Array.from({ length: count }, (_, idx) => ({
      id: `s-${idx + 1}`,
      title: `App ${idx + 1}`,
      kind: "CustomShortcut",
      subtitle: "Website",
      domain: `app-${idx + 1}.example`,
      previewDataUrl: "",
      faviconDataUrl: "",
      url: `https://app-${idx + 1}.example/`,
    }));
  const renderCount = async (count: number, videoCallingEnabled: boolean) => {
    await act(async () => {
      root.render(
        <HomeScreen
          greeting="Good afternoon"
          calendar={{ weekday: "FRI", day: 11, events: [] }}
          email={{ messages: [] }}
          internet={{}}
          videoCalling={videoCallingEnabled ? { title: "Video calling" } : undefined}
          reminders={{ title: "Reminders" }}
          photos={{ title: "Photos", photos: [] }}
          page="DocumentsAndRides"
          panels={homeTrack(makeShortcuts(count), false, videoCallingEnabled)}
          music={{ status: "Paused" }}
          videos={{ title: "Videos" }}
          rides={{ title: "Rides" }}
          documents={{ title: "Documents" }}
        />,
      );
      await Promise.resolve();
    });
    expect(host.querySelector('[data-home-card="passwords"]')).toBeNull();
    expect(host.textContent).not.toMatch(/Delivery|Services/);
    expect(host.querySelector('[data-home-card="videoCalling"]') !== null).toBe(videoCallingEnabled);
    return host.querySelectorAll('[data-home-pager] button[aria-label^="Page "]').length;
  };
  try {
    for (let count = 0; count <= 16; count += 1) {
      const groups = Math.ceil(count / 4);
      expect(await renderCount(count, false)).toBe(4 + groups);
      expect(await renderCount(count, true)).toBe(5 + groups);
    }
  } finally {
    await act(async () => {
      root.unmount();
      await Promise.resolve();
    });
    host.remove();
  }
});
