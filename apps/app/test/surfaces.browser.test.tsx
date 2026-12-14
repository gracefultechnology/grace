// spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/calling.md, "Story: Keep the call while using the tablet"; spec/shared/calling.md, "Story: Answer a call"; spec/app/calendar.md, "Story: Be reminded at the time and say I did it"; spec/app/files.md, "Story: Find and open something I saved"; spec/app/files.md, "Story: Look at my photos and have my papers read to me"; spec/app/files.md, "Story: Save, share and remove the chosen file"; spec/app/music.md, "Story: Listen to the radio"; spec/app/videos.md, "Story: Watch what my family sent"; spec/concierge/ridePlanning.md, "Story: Book a ride"; spec/concierge/groceryAndErrands.md, "Story: Restock the usual"; spec/concierge/homeServices.md, "Story: Find and hire help"; spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"; spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"; spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"
import { HomeScreen } from "@repo/ui";
import { Effect, ManagedRuntime } from "effect";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { Agent } from "../src/agent.vibe";
import { application } from "../src/app.vibe";
import { CarePlatform } from "../src/carePlatform.vibe";
import { homeTrack, type Shortcut } from "../src/shortcuts.vibe";
import { seededCareBoundary, setTabletOnline } from "./careFixtures.ts";
import { fakeEnclave } from "./fakeEnclave.ts";
import { actOnScreen, mount, signInToGrace } from "./screen.tsx";
import "../src/main.css";

actOnScreen();

async function mountOnline(options?: Parameters<typeof application>[2]) {
  const runtime = ManagedRuntime.make(application(undefined, undefined, options));
  await mount(runtime);
  await setTabletOnline(runtime, true);
  return runtime;
}

async function openHomeApp(pageNumber: number, cardPattern: RegExp, regionName: string) {
  await act(() => userEvent.click(page.getByRole("button", { name: `Page ${pageNumber}`, exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: cardPattern })));
  await expect.element(page.getByRole("region", { name: regionName, exact: true })).toBeVisible();
}

// spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/calling.md, "Story: Keep the call while using the tablet"; spec/shared/calling.md, "Story: Answer a call"; spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"
it("Video calling uses real media elements without Answer preview, sends Bearer auth to enclave, and updates People who help", async () => {
  const enclave = fakeEnclave();
  const runtime = await mountOnline({ native: false, care: seededCareBoundary(enclave.client, { videoCallingEnabled: true }) });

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
  const runtime = await mountOnline({ native: false, care: seededCareBoundary(enclave.client) });

  await openHomeApp(2, /^Reminders\b/, "Reminders");
  expect(document.querySelector('section[aria-label="Medicines"]')).toBeNull();

  await act(() => userEvent.click(page.getByRole("button", { name: "I did it" })));
  await expect.element(page.getByText(/Done just now/).first()).toBeVisible();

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
  const requests = enclave.requests.filter((request) => request.path === "/api/product/enclave/reminders" && request.method === "POST");
  expect(requests.map((request) => (JSON.parse(request.body) as { action: string }).action)).toEqual(["complete", "upsert", "upsert", "remove", "upsert"]);
});

// spec/app/music.md, "Story: Listen to the radio"; spec/app/videos.md, "Story: Watch what my family sent"
it("Music uses real audio element with StreamFailed retry and Videos uses real video element without Finish video button", async () => {
  const enclave = fakeEnclave();
  await mountOnline({ native: false, care: seededCareBoundary(enclave.client, { videoCallingEnabled: true }) });

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 4", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Play", exact: true })));
  const audio = document.querySelector<HTMLAudioElement>('audio[aria-label="Radio audio"][data-station-id]');
  expect(audio).not.toBeNull();
  await act(() => {
    audio?.dispatchEvent(new Event("playing"));
    return Promise.resolve();
  });
  await expect.element(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: /^Music\b/ })));
  await expect.element(page.getByRole("region", { name: "Music", exact: true })).toBeVisible();
  expect(page.getByRole("button", { name: "More stations" }).query()).toBeNull();
  await act(() => {
    audio?.dispatchEvent(new Event("error"));
    return Promise.resolve();
  });
  await expect.element(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Music" })));

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 4", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: /^Videos\b/ })));
  await expect.element(page.getByRole("region", { name: "Videos", exact: true })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Watch" }).first()));
  expect(page.getByRole("button", { name: "Finish video" }).query()).toBeNull();

  const video = document.querySelector<HTMLVideoElement>('video[aria-label="Leo’s piano recital"][data-video-id]');
  expect(video).not.toBeNull();
  await act(() => {
    video?.dispatchEvent(new Event("playing"));
    return Promise.resolve();
  });
  await expect.element(page.getByRole("button", { name: "Captions on" })).toHaveAttribute("aria-pressed", "true");
  await act(() => userEvent.click(page.getByRole("button", { name: "Captions on" })));
  await expect.element(page.getByRole("button", { name: "Captions off" })).toHaveAttribute("aria-pressed", "false");

  await act(() => {
    video?.dispatchEvent(new Event("ended"));
    return Promise.resolve();
  });
  await expect.element(page.getByRole("button", { name: "Watch again" })).toBeVisible();
  await expect.element(page.getByRole("button", { name: /^Next:/ })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Video call Susan" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Video call Susan" })));
  await expect.element(page.getByRole("region", { name: "Video calling", exact: true })).toBeVisible();
  await expect.element(page.getByText(/Calling Susan|Ringing Susan/)).toBeVisible();
});

// spec/app/files.md, "Story: Find and open something I saved"; spec/app/files.md, "Story: Look at my photos and have my papers read to me"; spec/app/files.md, "Story: Save, share and remove the chosen file"
it("Photos slideshow/counter/share/delete-undo and Documents read-aloud/share/delete-undo work end to end", async () => {
  const enclave = fakeEnclave();
  const lease = "7a1d88d0-0a4a-4cf8-91c2-51e2b7000001";
  const photo1 = { id: "11111111-1111-4111-8111-111111111111", kind: "photo" as const, name: "Roses.jpg", savedAt: 10, pages: 0, from: "Susan" };
  const photo2 = { id: "22222222-2222-4222-8222-222222222222", kind: "photo" as const, name: "Recital.jpg", savedAt: 20, pages: 0, from: "David" };
  const doc1 = { id: "33333333-3333-4333-8333-333333333333", kind: "pdf" as const, name: "Clinic Summary.pdf", savedAt: 30, pages: 2, from: "Clinic" };
  let entries: Array<typeof photo1 | typeof photo2 | typeof doc1> = [photo1, photo2, doc1];

  const runtime = await mountOnline({
    native: true,
    care: seededCareBoundary(enclave.client),
    files: {
      saveAttachments: () => Promise.reject(new Error("unused")),
      open: () => Promise.resolve({ lease }),
      close: () => Promise.resolve(),
      list: () => Promise.resolve({ entries }),
      preview: ({ id, page: pageNo }) => Promise.resolve({ id, page: pageNo, image: "data:image/jpeg;base64,/9j/2Q==" }),
      content: ({ id }) => Promise.resolve({ id, mimeType: "image/jpeg", data: "/9j/2Q==" }),
      remove: ({ id }) => {
        entries = entries.filter((e) => e.id !== id);
        return Promise.resolve();
      },
    },
  });
  await signInToGrace(runtime);

  await openHomeApp(3, /^Photos\b/, "Photos");
  await act(() => userEvent.click(page.getByRole("button", { name: "Roses.jpg" })));
  await expect.element(page.getByText("Photo 1 of 2")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Next photo" })));
  await expect.element(page.getByText("Photo 2 of 2")).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: "Slideshow" })));
  await expect.element(page.getByRole("button", { name: "Stop slideshow" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Stop slideshow" })));

  await act(() => userEvent.click(page.getByRole("button", { name: "Recital.jpg" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Share" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Send to Susan" })));
  await expect.poll(() => enclave.requests.some((r) => r.path === "/api/product/enclave/companion/media" && r.method === "POST")).toBe(true);

  await act(() => userEvent.click(page.getByRole("button", { name: "Delete" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Delete photo" })));
  await expect.element(page.getByRole("button", { name: "Undo" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Undo" })));
  await expect.element(page.getByRole("button", { name: "Recital.jpg" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Photos" })));

  await openHomeApp(6, /^Documents\b/, "Documents");
  await act(() => userEvent.click(page.getByRole("button", { name: /Clinic Summary\.pdf/ })));
  await expect.element(page.getByRole("button", { name: "Read it to me" })).toHaveAttribute("aria-pressed", "false");
  await act(() => userEvent.click(page.getByRole("button", { name: "Read it to me" })));
  await expect.element(page.getByRole("button", { name: "Stop reading" })).toHaveAttribute("aria-pressed", "true");
  await act(() => userEvent.click(page.getByRole("button", { name: "Stop reading" })));

  await act(() => userEvent.click(page.getByRole("button", { name: "Share with family" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Send to Susan" })));
  await expect.poll(() => enclave.requests.some((r) => r.path === "/api/product/enclave/documents" && r.method === "POST")).toBe(true);

  await act(() => userEvent.click(page.getByRole("button", { name: "Delete" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Delete document" })));
  await expect.element(page.getByRole("button", { name: "Undo" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Undo" })));
  await expect.element(page.getByText("Clinic Summary.pdf")).toBeVisible();
});

// spec/concierge/ridePlanning.md, "Story: Book a ride"; spec/concierge/groceryAndErrands.md, "Story: Restock the usual"; spec/concierge/homeServices.md, "Story: Find and hire help"; spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"; spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"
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

  // spec/app/shell.md, "Story: Reach everyday tasks from Home"
  await act(() => userEvent.click(page.getByRole("button", { name: "Page 7", exact: true })));
  await expect.element(page.getByRole("button", { name: /^Passwords\b/ })).toBeVisible();
  expect(page.getByRole("button", { name: /^(Delivery|Services)\b/ }).query()).toBeNull();
  const openWithGrace = async (surface: "Delivery" | "Services") => {
    await act(() => runtime.runPromise(Effect.gen(function* () {
      const { assistant } = yield* (yield* Workspaces).get();
      const result = yield* (yield* Agent).apply([{ kind: "open", surface }], {
        origin: "Typed", generation: assistant.conversation.generation, workVersion: assistant.workVersion,
      });
      expect(result[0]?.outcome).toBe("Applied");
    })));
    await expect.element(page.getByRole("region", { name: surface, exact: true })).toBeVisible();
  };
  await openWithGrace("Delivery");
  await act(() => userEvent.click(page.getByRole("button", { name: "Add 2% Milk (half gallon)" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Check out" })));
  await expect.element(page.getByText("Your orders")).toBeVisible();
  expect(enclave.requests.some((r) => r.path === "/api/product/enclave/concierge/grocery" && r.body.includes('"submitGroceryCart"'))).toBe(true);
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Delivery" })));

  await openWithGrace("Services");
  await act(() => userEvent.click(page.getByRole("button", { name: "Check prices" })));
  await expect.element(page.getByRole("button", { name: "Hire" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Hire" })));
  const confirmHire = page.getByRole("button", { name: "Confirm hire" }).query();
  if (confirmHire) await act(() => userEvent.click(confirmHire));
  await expect.element(page.getByText("Booked")).toBeVisible();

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
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Settings" })));
  await expect.element(page.getByText(/Good (?:morning|afternoon|evening), Eleanor/)).toBeVisible();
});

// spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"
async function expectShortcut(name: string) {
  const tile = page.getByRole("button", { name, exact: true });
  await expect.element(tile).toBeVisible();
  await expect.element(tile).toHaveAttribute("data-story", 'spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"');
  await expect.element(tile).toHaveAttribute("data-quint", "openShortcut");
  return tile;
}

// spec/app/shell.md, "Story: Reach everyday tasks from Home"; spec/shared/calling.md, "Story: See video calling on Home"; spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"
it("Default-OFF videoCallingEnabled hides Video calling, Benefits, and screen control while exposing tablet parity settings", async () => {
  const enclave = fakeEnclave();
  await mountOnline({ native: false, care: seededCareBoundary(enclave.client) });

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
  await expect.element(page.getByText("Can see my screen").first()).toBeVisible();
  expect(page.getByText("Can control my screen").query()).toBeNull();
  await expect.element(page.getByText("Invite someone to help")).toBeVisible();
  await expect.element(page.getByText("Spending limits")).toBeVisible();
  await expect.element(page.getByText("Activity log")).toBeVisible();

  await act(() => userEvent.type(page.getByLabelText("Name"), "Claire"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Send invite" })));
  await expect.element(page.getByText("Claire")).toBeVisible();
  await expect.element(page.getByText("circle member invited")).toBeVisible();
  expect(enclave.requests.some((r) => r.path === "/api/product/enclave/calling")).toBe(false);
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
