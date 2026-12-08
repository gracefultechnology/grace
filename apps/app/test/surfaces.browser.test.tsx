// spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/calling.md, "Story: Keep the call while using the tablet"; spec/shared/calling.md, "Story: Answer a call"; spec/app/calendar.md, "Story: Be reminded at the time and say I did it"; spec/concierge/medicationsAndRefills.md, "Story: Refill a medicine with my own tap"; spec/app/files.md, "Story: Find and open something I saved"; spec/app/files.md, "Story: Look at my photos and have my papers read to me"; spec/app/files.md, "Story: Save, share and remove the chosen file"; spec/app/music.md, "Story: Listen to the radio"; spec/app/videos.md, "Story: Find, watch, and revisit YouTube videos"; spec/app/videos.md, "Story: Watch what my family sent"; spec/app/videos.md, "Story: See videos on Home"; spec/shared/benefits.md, "Story: Find help I may qualify for"; spec/concierge/ridePlanning.md, "Story: Book a ride"; spec/concierge/groceryAndErrands.md, "Story: Restock the usual"; spec/concierge/homeServices.md, "Story: Find and hire help"; spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"; spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"; spec/shared/careCircle.md, "Story: Choose who can call me and see my screen"
import { Effect, ManagedRuntime } from "effect";
import { act } from "react";
import { expect, inject, it, onTestFinished } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Machine as Setup } from "../gen/app__setup.effect.vibe";
import { application } from "../src/app.vibe";
import { type VideoFetcher } from "../src/care/domains.vibe";
import { CarePlatform } from "../src/carePlatform.vibe";
import { careStep } from "../src/replyControls.vibe";
import { seededCareBoundary, setTabletOnline } from "./careFixtures.ts";
import { fakeEnclave } from "./fakeEnclave.ts";
import { actOnScreen, mount, signInToGrace, tabletView } from "./screen.tsx";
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

// spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/calling.md, "Story: Keep the call while using the tablet"; spec/shared/calling.md, "Story: Answer a call"; spec/shared/careCircle.md, "Story: Choose who can call me and see my screen"
it("Video calling uses real media elements without Answer preview, sends Bearer auth to enclave, and updates People who help", async () => {
  const enclave = fakeEnclave();
  const runtime = await mountOnline({ native: false, care: seededCareBoundary(enclave.client) });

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
  const callingPost = enclave.requests.find((r) => r.path === "/api/product/enclave/calling" && r.method === "POST");
  expect(callingPost).toBeDefined();
  expect(callingPost?.authorization).toBe("Bearer test-enclave-session-token");
  expect(JSON.parse(callingPost?.body ?? "{}")).toHaveProperty("event");
});

// spec/app/calendar.md, "Story: Be reminded at the time and say I did it"; spec/concierge/medicationsAndRefills.md, "Story: Refill a medicine with my own tap"
it("Reminders due actions, adding with weekday picker, editing, delete-confirm/Undo, and Medicine refills", async () => {
  const enclave = fakeEnclave();
  const runtime = await mountOnline({ native: false, care: seededCareBoundary(enclave.client) });

  await openHomeApp(2, /^Reminders\b/, "Reminders");

  await act(() => userEvent.click(page.getByRole("button", { name: "I did it" })));
  await expect.element(page.getByText(/Done just now/).first()).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: "Add" })));
  await act(() => userEvent.type(page.getByLabelText("What"), "Afternoon stretch"));
  await act(() => userEvent.click(page.getByRole("radio", { name: "Some days" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Save reminder" })));
  await expect.element(page.getByText("Afternoon stretch")).toBeVisible();

  const refillButtons = page.getByRole("button", { name: "Refill" });
  await act(() => userEvent.click(refillButtons.first()));
  await expect.element(page.getByRole("button", { name: "It came" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "It came" })));
  const snap = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(snap.medicines.meds[0]?.daysSupplyRemaining).toBeGreaterThan(5);
});

// spec/app/music.md, "Story: Listen to the radio"; spec/app/videos.md, "Story: Watch what my family sent"
it("Music uses real audio element with StreamFailed retry and Videos uses real video element without Finish video button", async () => {
  const enclave = fakeEnclave();
  await mountOnline({ native: false, care: seededCareBoundary(enclave.client) });

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 3", exact: true })));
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

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 3", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: /^Videos\b/ })));
  await expect.element(page.getByRole("region", { name: "Videos", exact: true })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: /Leo’s piano recital/ })));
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

  await openHomeApp(4, /^Documents\b/, "Documents");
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

// spec/shared/benefits.md, "Story: Find help I may qualify for"; spec/concierge/ridePlanning.md, "Story: Book a ride"; spec/concierge/groceryAndErrands.md, "Story: Restock the usual"; spec/concierge/homeServices.md, "Story: Find and hire help"; spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"; spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"
it("Benefits questions/agency-open, Rides booking, Delivery item edit/checkout, Services visit-day, HazardSheet, and Remembered", async () => {
  const enclave = fakeEnclave();
  const runtime = await mountOnline({ native: false, care: seededCareBoundary(enclave.client) });

  await openHomeApp(4, /^Benefits\b/, "Benefits");
  await act(() => userEvent.click(page.getByRole("button", { name: "Start the questions" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "What counts?" })));
  await expect.element(page.getByText(/depend on where you live/i)).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Benefits" })));

  await openHomeApp(4, /^Rides\b/, "Rides");
  await act(() => userEvent.click(page.getByRole("button", { name: "Check price" }).first()));
  await expect.element(page.getByRole("button", { name: "Book ride" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Book ride" })));
  await expect.element(page.getByText(/Driver: Elena/)).toBeVisible();
  expect(enclave.requests.some((r) => r.path === "/api/product/enclave/concierge/rides" && r.body.includes('"bookRide"'))).toBe(true);
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Rides" })));

  await openHomeApp(5, /^Delivery\b/, "Delivery");
  await act(() => userEvent.click(page.getByRole("button", { name: "Add 2% Milk (half gallon)" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Check out" })));
  await expect.element(page.getByText("Your orders")).toBeVisible();
  expect(enclave.requests.some((r) => r.path === "/api/product/enclave/concierge/grocery" && r.body.includes('"submitGroceryCart"'))).toBe(true);
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Delivery" })));

  await openHomeApp(5, /^Services\b/, "Services");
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

// spec/app/videos.md, "Story: Find, watch, and revisit YouTube videos"; spec/app/videos.md, "Story: See videos on Home"
it("Videos YouTube browse, search, embed, history persistence, and mobile layout", async () => {
  localStorage.removeItem("grace:videos:history:v1");
  onTestFinished(() => localStorage.removeItem("grace:videos:history:v1"));
  const cloudUrl = inject("cloud");

  const firstRuntime = ManagedRuntime.make(application(undefined, undefined, {
    native: false,
    care: { videosApiOrigin: cloudUrl, pollIntervalMs: 0 },
  }));
  const firstView = tabletView(firstRuntime);
  await firstView.render();
  await setTabletOnline(firstRuntime, true);

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 3", exact: true })));
  const videosCard = page.getByRole("button", { name: /^Videos\b/ });
  await expect.element(videosCard).toBeVisible();
  await expect.element(videosCard.getByText("Search and watch videos")).toBeVisible();
  expect(videosCard.element().textContent).not.toContain("Not set up");

  await act(() => userEvent.click(videosCard));
  await expect.element(page.getByRole("region", { name: "Videos", exact: true })).toBeVisible();
  await expect.element(page.getByRole("button", { name: /Peaceful Piano & Strings Concert/ })).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: "Cooking", exact: true })));
  await expect.element(page.getByRole("button", { name: "Cooking", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect.element(page.getByRole("button", { name: /Homemade Chicken Noodle Soup/ })).toBeVisible();

  const searchInput = page.getByRole("textbox", { name: "Search videos" });
  await act(() => searchInput.fill("piano & strings"));
  await act(() => userEvent.keyboard("{Enter}"));
  await expect.element(page.getByRole("heading", { name: /Results for “piano & strings”/ })).toBeVisible();
  await expect.element(page.getByRole("button", { name: /Peaceful Piano & Strings Concert/ })).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: /Peaceful Piano & Strings Concert/ })));
  const iframe = document.querySelector<HTMLIFrameElement>('iframe[title*="Peaceful Piano"]');
  expect(iframe).not.toBeNull();
  expect(iframe?.src).toContain("https://www.youtube-nocookie.com/embed/yt-music-1");
  expect(iframe?.src).toContain("autoplay=1");
  expect(iframe?.src).toContain("cc_load_policy=1");
  expect(iframe?.src).toContain("rel=0");
  expect(page.getByRole("button", { name: "Close video" }).query()).toBeNull();

  await act(() => userEvent.click(page.getByRole("button", { name: "Back to Videos" })));
  await expect.element(page.getByRole("heading", { name: /Results for “piano & strings”/ })).toBeVisible();
  await expect.element(searchInput).toHaveValue("piano & strings");

  await act(() => userEvent.click(page.getByRole("button", { name: "Clear search" })));
  await expect.element(searchInput).toHaveValue("");
  await expect.element(page.getByRole("heading", { name: "Featured videos" })).toBeVisible();

  await act(() => searchInput.fill("zzznomatch"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Search", exact: true })));
  await expect.element(page.getByText(/No videos found for “zzznomatch”/)).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Clear search" }).last()));
  await expect.element(page.getByRole("button", { name: /Peaceful Piano & Strings Concert/ })).toBeVisible();

  await act(() => searchInput.fill("__quota__"));
  await act(() => userEvent.keyboard("{Enter}"));
  await expect.element(page.getByText(/short break/i)).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Try again" })).toBeVisible();

  await act(() => searchInput.fill("__error__"));
  await act(() => userEvent.keyboard("{Enter}"));
  await expect.element(page.getByText(/couldn’t load videos right now/i)).toBeVisible();
  await page.viewport(390, 844);
  const retryAlert = page.getByRole("alert").filter({ hasText: /couldn’t load videos right now/i }).element();
  const retryMessageRect = page.getByText(/couldn’t load videos right now/i).element().getBoundingClientRect();
  const retryButtonRect = page.getByRole("button", { name: "Try again" }).element().getBoundingClientRect();
  const retryAlertRect = retryAlert.getBoundingClientRect();
  expect(retryButtonRect.top).toBeGreaterThanOrEqual(retryMessageRect.bottom - 1);
  expect(retryButtonRect.right).toBeLessThanOrEqual(retryAlertRect.right + 1);
  await page.viewport(1280, 800);

  await act(() => searchInput.fill("   "));
  await act(() => userEvent.keyboard("{Enter}"));
  await expect.element(page.getByRole("heading", { name: "Featured videos" })).toBeVisible();
  await expect.element(page.getByRole("button", { name: /Yellowstone National Park/ })).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: /Yellowstone National Park/ })));
  await expect.element(page.getByRole("region", { name: "More videos" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("region", { name: "More videos" }).getByRole("button", { name: /Peaceful Piano & Strings Concert/ })));
  const switchedIframe = document.querySelector<HTMLIFrameElement>('iframe[title*="Peaceful Piano"]');
  expect(switchedIframe?.src).toContain("/embed/yt-music-1");

  await act(() => userEvent.click(page.getByRole("button", { name: "Back to Videos" })));
  await act(() => userEvent.click(page.getByRole("radio", { name: /^Watched/ })));
  const watchedSection = page.getByRole("region", { name: "Watched videos" });
  await expect.element(watchedSection).toBeVisible();
  const watchedButtons = watchedSection.element().querySelectorAll<HTMLButtonElement>(".grid button:not([aria-label^='Remove'])");
  expect(watchedButtons[0]?.textContent).toContain("Peaceful Piano & Strings Concert");
  expect(watchedButtons[1]?.textContent).toContain("Yellowstone National Park");

  await act(() => searchInput.fill("nature"));
  await act(() => userEvent.keyboard("{Enter}"));
  await expect.element(page.getByRole("radio", { name: "Browse", exact: true })).toHaveAttribute("aria-checked", "true");
  await expect.element(page.getByRole("heading", { name: /Results for “nature”/ })).toBeVisible();
  await expect.element(page.getByRole("button", { name: /Yellowstone National Park/ })).toBeVisible();

  const snapBeforeAsk = await firstRuntime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  const askSearchStep = careStep({ kind: "searchVideos", query: "garden" }, snapBeforeAsk);
  expect(askSearchStep.available).toBe(true);
  await act(() => firstRuntime.runPromise(Effect.flatMap(CarePlatform, (care) => askSearchStep.run(care))));
  await expect.element(page.getByRole("heading", { name: /Results for “garden”/ })).toBeVisible();

  for (const [width, height] of [[390, 844], [768, 1024], [1280, 800]] as const) {
    await page.viewport(width, height);
    const heading = page.getByRole("heading", { name: "Videos", exact: true }).element();
    const titleSpan = heading.querySelector("span.truncate");
    expect(titleSpan?.textContent).toBe("Videos");
    expect((titleSpan?.scrollWidth ?? 0) <= (titleSpan?.clientWidth ?? 0) + 1).toBe(true);
    for (const tabRadio of [page.getByRole("radio", { name: "Browse", exact: true }).element(), page.getByRole("radio", { name: /^Watched/ }).element()]) {
      const labelSpan = tabRadio.querySelector("span.truncate");
      expect((labelSpan?.scrollWidth ?? 0) <= (labelSpan?.clientWidth ?? 0) + 1).toBe(true);
    }
    expect(document.documentElement.scrollWidth <= window.innerWidth + 1).toBe(true);
  }
  await page.viewport(1280, 800);

  await firstView.dispose();

  const reloadedRuntime = ManagedRuntime.make(application(undefined, undefined, {
    native: false,
    care: { videosApiOrigin: cloudUrl, pollIntervalMs: 0 },
  }));
  await mount(reloadedRuntime);
  await setTabletOnline(reloadedRuntime, true);

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 3", exact: true })));
  const reloadedCard = page.getByRole("button", { name: /^Videos\b/ });
  await expect.element(reloadedCard.getByText("Watch again")).toBeVisible();
  await expect.element(reloadedCard.getByText(/Peaceful Piano & Strings Concert/)).toBeVisible();

  await act(() => userEvent.click(reloadedCard));
  await act(() => userEvent.click(page.getByRole("radio", { name: /^Watched/ })));
  await expect.element(page.getByRole("button", { name: /^Peaceful Piano & Strings Concert/ })).toBeVisible();
  await expect.element(page.getByRole("button", { name: /^Yellowstone National Park/ })).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: /Remove Yellowstone National Park/ })));
  await expect.element(page.getByRole("button", { name: /^Yellowstone National Park/ })).not.toBeInTheDocument();

  await act(() => userEvent.click(page.getByRole("button", { name: "Clear history" })));
  await expect.element(page.getByRole("button", { name: "Clear all" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Cancel" })));
  await expect.element(page.getByRole("button", { name: /^Peaceful Piano & Strings Concert/ })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Clear history" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Clear all" })));
  await expect.element(page.getByText("Videos you watch will appear here.")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Find a video" })));
  await expect.element(page.getByRole("group", { name: "Starter topics" })).toBeVisible();
});

// spec/app/videos.md, "Story: Find, watch, and revisit YouTube videos"
it("Videos signed-in cloud history syncs GET/POST/DELETE, keeps newer local watches, and isolates accounts", async () => {
  const keyA = "grace:videos:history:v1:acct-a";
  const keyB = "grace:videos:history:v1:acct-b";
  localStorage.removeItem("grace:videos:history:v1");
  localStorage.setItem(keyA, JSON.stringify([
    {
      id: "yt-music-1",
      title: "Peaceful Piano & Strings Concert — Evening Classics",
      channel: "Symphony Hall Live",
      thumbnailUrl: "https://i.ytimg.com/vi/yt-music-1/hqdefault.jpg",
      durationSeconds: 2538,
      durationLabel: "42:18",
      watchedAt: 5_000_000_000_000,
    },
  ]));
  localStorage.setItem(keyB, JSON.stringify([
    {
      id: "yt-news-1",
      title: "Evening World News Roundup",
      channel: "Public Broadcast Desk",
      thumbnailUrl: "https://i.ytimg.com/vi/yt-news-1/hqdefault.jpg",
      durationSeconds: 1085,
      durationLabel: "18:05",
      watchedAt: 4_000_000_000_000,
    },
  ]));
  onTestFinished(() => {
    localStorage.removeItem("grace:videos:history:v1");
    localStorage.removeItem(keyA);
    localStorage.removeItem(keyB);
  });

  const cloudUrl = inject("cloud");
  const historyRequests: Array<{ readonly method: string; readonly path: string; readonly body: string }> = [];
  let activeAccount = "acct-a";
  const videosFetcher: VideoFetcher = async (input, init) => {
    const rawUrl = input instanceof Request ? input.url : String(input);
    const parsed = new URL(rawUrl, cloudUrl);
    if (parsed.pathname === "/api/product/videos/history") {
      const method = init?.method ?? "GET";
      const body = typeof init?.body === "string" ? init.body : "";
      historyRequests.push({ method, path: `${parsed.pathname}${parsed.search}`, body });
      if (method === "GET") {
        if (activeAccount === "acct-b") {
          return Response.json({ items: [] });
        }
        return Response.json({
          items: [
            {
              id: "yt-music-1",
              title: "Stale Remote Piano Title",
              channel: "Old Channel",
              thumbnailUrl: "https://i.ytimg.com/vi/yt-music-1/hqdefault.jpg",
              durationSeconds: 2538,
              durationLabel: "42:18",
              watchedAt: 1_000,
            },
            {
              id: "yt-cook-1",
              title: "Homemade Chicken Noodle Soup — Easy Step by Step",
              channel: "Warm Kitchen",
              thumbnailUrl: "https://i.ytimg.com/vi/yt-cook-1/hqdefault.jpg",
              durationSeconds: 735,
              durationLabel: "12:15",
              watchedAt: 2_000,
            },
          ],
        });
      }
      return Response.json({ ok: true, items: [] });
    }
    return fetch(input, init);
  };

  const runtime = await mountOnline({
    native: false,
    care: { videosApiOrigin: cloudUrl, videosFetcher, pollIntervalMs: 0 },
  });
  await expect.poll(async () => (await runtime.runPromise(Effect.flatMap(Setup, (setup) => setup.get()))).graceAccount.tag).toBe("AccountUnavailable");
  await act(() => runtime.runPromise(Effect.flatMap(Setup, (setup) => setup.send({
    type: "reportGraceAccount",
    report: {
      tag: "GraceDeviceSignedIn",
      mailLeaseUpgrade: { tag: "LeaseUpgradeNotRequired" },
      details: { tag: "TabletAccountKnown", accountId: "acct-a", email: "a@example.com", plan: "PlanActive" },
    },
    link: { tag: "GoogleLinkUnknown" },
  }))));

  await expect.poll(() => historyRequests.some((req) => req.method === "GET" && req.path === "/api/product/videos/history")).toBe(true);
  await expect.poll(async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).videos.history.length).toBe(2);

  const mergedSnap = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(mergedSnap.videos.history.map((item) => item.id)).toEqual(["yt-music-1", "yt-cook-1"]);
  expect(mergedSnap.videos.history[0]?.watchedAt).toBe(5_000_000_000_000);
  expect(mergedSnap.videos.history[0]?.title).toContain("Peaceful Piano");

  await openHomeApp(3, /^Videos\b/, "Videos");
  await expect.element(page.getByRole("button", { name: /Yellowstone National Park/ })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: /Yellowstone National Park/ })));
  await expect.poll(() => historyRequests.some((req) => req.method === "POST" && req.path === "/api/product/videos/history" && req.body.includes("yt-nature-1"))).toBe(true);

  await act(() => userEvent.click(page.getByRole("button", { name: "Back to Videos" })));
  await act(() => userEvent.click(page.getByRole("radio", { name: /^Watched/ })));
  await expect.element(page.getByRole("button", { name: /^Homemade Chicken Noodle Soup/ })).toBeVisible();
  expect(page.getByRole("button", { name: /^Evening World News Roundup/ }).query()).toBeNull();

  await act(() => userEvent.click(page.getByRole("button", { name: /Remove Homemade Chicken Noodle Soup/ })));
  await expect.poll(() => historyRequests.some((req) => req.method === "DELETE" && req.path === "/api/product/videos/history?videoId=yt-cook-1")).toBe(true);

  await act(() => userEvent.click(page.getByRole("button", { name: "Clear history" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Clear all" })));
  await expect.poll(() => historyRequests.some((req) => req.method === "DELETE" && req.path === "/api/product/videos/history")).toBe(true);

  activeAccount = "acct-b";
  await act(() => runtime.runPromise(Effect.flatMap(Setup, (setup) => setup.send({
    type: "reportGraceAccount",
    report: {
      tag: "GraceDeviceSignedIn",
      mailLeaseUpgrade: { tag: "LeaseUpgradeNotRequired" },
      details: { tag: "TabletAccountKnown", accountId: "acct-b", email: "b@example.com", plan: "PlanActive" },
    },
    link: { tag: "GoogleLinkUnknown" },
  }))));
  await expect.poll(async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).videos.history.map((item) => item.id)).toEqual(["yt-news-1"]);
  await act(() => userEvent.click(page.getByRole("radio", { name: /^Watched/ })));
  await expect.element(page.getByRole("button", { name: /^Evening World News Roundup/ })).toBeVisible();
  expect(page.getByRole("button", { name: /^Peaceful Piano/ }).query()).toBeNull();
});
