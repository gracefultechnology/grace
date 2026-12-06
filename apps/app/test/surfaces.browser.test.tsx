// spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/calling.md, "Story: Keep the call while using the tablet"; spec/app/calendar.md, "Story: Be reminded at the time and say I did it"; spec/concierge/medicationsAndRefills.md, "Story: Refill a medicine with my own tap"; spec/app/files.md, "Story: Find and open something I saved"; spec/app/music.md, "Story: Listen to the radio"; spec/app/videos.md, "Story: Watch what my family sent"; spec/shared/benefits.md, "Story: Find help I may qualify for"; spec/concierge/ridePlanning.md, "Story: Book a ride"; spec/concierge/groceryAndErrands.md, "Story: Restock the usual"; spec/concierge/homeServices.md, "Story: Find and hire help"; spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"; spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"; spec/shared/careCircle.md, "Story: Choose who can call me and see my screen"
import "../src/main.css";
import { CarePlatform } from "../src/carePlatform.vibe";
import { fakeEnclave } from "./fakeEnclave.ts";
import { actOnScreen, mount } from "./screen.tsx";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import { application } from "../src/app.vibe";
import { Effect, ManagedRuntime } from "effect";
import { act } from "react";
import { expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

actOnScreen();

async function setOnline(runtime: ManagedRuntime.ManagedRuntime<Workspaces, never>) {
  await act(() =>
    runtime.runPromise(
      Effect.gen(function* () {
        const ws = yield* Workspaces;
        const current = yield* ws.get();
        yield* ws.send(
          {
            type: "setAvailability",
            availability: {
              connection: "Online",
              reasoning: true,
              microphone: current.device.microphoneAllowed,
              observation: current.device.observationAllowed,
            },
          },
          sentBy("Host"),
        );
      }),
    ),
  );
}

async function mountOnline(options?: Parameters<typeof application>[2]) {
  const runtime = ManagedRuntime.make(application(undefined, undefined, options));
  await mount(runtime);
  await setOnline(runtime);
  return runtime;
}

async function openHomeApp(pageNumber: number, cardPattern: RegExp, regionName: string) {
  await act(() => userEvent.click(page.getByRole("button", { name: `Page ${pageNumber}`, exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: cardPattern })));
  await expect.element(page.getByRole("region", { name: regionName, exact: true })).toBeVisible();
}

async function mountEnclaveOnline() {
  const enclave = fakeEnclave();
  const runtime = await mountOnline({ native: false, care: { enclave: enclave.client } });
  const health = await runtime.runPromise(enclave.client.checkHealth());
  expect(health?.status).toBe("ok");
  return { enclave, runtime };
}

// spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/calling.md, "Story: Keep the call while using the tablet"; spec/shared/careCircle.md, "Story: Choose who can call me and see my screen"
it("Video calling lifecycle, RailCallTile on Home, and People who help Settings", async () => {
  const { enclave, runtime } = await mountEnclaveOnline();

  await openHomeApp(2, /^Video calling\b/, "Video calling");

  await act(() => userEvent.click(page.getByRole("button", { name: "Call Susan" })));
  await expect.element(page.getByText(/Calling Susan|Ringing Susan/)).toBeVisible();
  expect(page.getByRole("button", { name: "Answer preview" }).query()).toBeNull();

  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) =>
    Effect.andThen(care.observeSfuJoined("senior"), care.observeSfuJoined("primary")),
  )));
  await expect.element(page.getByRole("button", { name: "End call" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Mute" })));
  await expect.element(page.getByRole("button", { name: "Unmute" })).toBeVisible();

  const rail = page.getByRole("navigation", { name: "Rail" });
  await act(() => userEvent.click(rail.getByRole("button", { name: "Home", exact: true })));
  const callTile = rail.getByRole("button", { name: "Return to call with Susan" });
  await expect.element(callTile).toBeVisible();
  await act(() => userEvent.click(callTile));
  await expect.element(page.getByRole("button", { name: "End call" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "End call" })));

  await act(() => userEvent.click(rail.getByRole("button", { name: "Settings", exact: true })));
  await act(() => userEvent.click(page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "People who help" })));
  await expect.element(page.getByText("Susan").first()).toBeVisible();
  await expect.element(page.getByText("David")).toBeVisible();
  expect(enclave.requests.map((r) => r.path)).toContain("/api/product/enclave/calling");
});

// spec/app/calendar.md, "Story: Be reminded at the time and say I did it"; spec/concierge/medicationsAndRefills.md, "Story: Refill a medicine with my own tap"
it("Reminders due actions, adding a reminder, and Medicine refills", async () => {
  const { runtime } = await mountEnclaveOnline();

  await openHomeApp(2, /^Reminders\b/, "Reminders");

  await act(() => userEvent.click(page.getByRole("button", { name: "I did it" })));
  await expect.element(page.getByText(/Done just now/).first()).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: "Add" })));
  await act(() => userEvent.type(page.getByLabelText("What"), "Afternoon stretch"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Save reminder" })));
  await expect.element(page.getByText("Afternoon stretch")).toBeVisible();

  const refillButtons = page.getByRole("button", { name: "Refill" });
  await act(() => userEvent.click(refillButtons.first()));
  await expect.element(page.getByText("Refill requested")).toBeVisible();
  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.observePharmacyResponse("lisinopril-10mg", 1000, "rx-101"))));
  await expect.element(page.getByRole("button", { name: "It came" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "It came" })));
  const snap = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(snap.medicines.meds[0]?.daysSupplyRemaining).toBeGreaterThan(5);
});

// spec/app/music.md, "Story: Listen to the radio"; spec/app/videos.md, "Story: Watch what my family sent"
it("Music inline Home control via real audio element, no tile editing, and Videos real playback events", async () => {
  const runtime = await mountOnline();
  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.reportRadioList(true))));

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 3", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Play", exact: true })));
  await expect.poll(() => document.querySelector<HTMLAudioElement>("audio[data-station-id]")).not.toBeNull();
  const audioEl = document.querySelector<HTMLAudioElement>("audio[data-station-id]");
  await act(() => {
    audioEl?.dispatchEvent(new Event("playing"));
    return Promise.resolve();
  });
  await expect.element(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await expect.element(page.getByRole("region", { name: "Music", exact: true })).not.toBeInTheDocument();

  await act(() => userEvent.click(page.getByRole("button", { name: /^Music\b/ })));
  await expect.element(page.getByRole("region", { name: "Music", exact: true })).toBeVisible();
  expect(page.getByRole("button", { name: "More stations" }).query()).toBeNull();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Music" })));

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 3", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: /^Videos\b/ })));
  await expect.element(page.getByRole("region", { name: "Videos", exact: true })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Watch" }).first()));
  expect(page.getByRole("button", { name: "Finish video" }).query()).toBeNull();
  await expect.poll(() => document.querySelector<HTMLVideoElement>("video[data-video-id]")).not.toBeNull();
  const videoEl = document.querySelector<HTMLVideoElement>("video[data-video-id]");
  await act(() => {
    videoEl?.dispatchEvent(new Event("playing"));
    return Promise.resolve();
  });
  await expect.element(page.getByRole("button", { name: "Captions on" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Captions on" })));
  await expect.element(page.getByRole("button", { name: "Captions off" })).toBeVisible();
  await act(() => {
    videoEl?.dispatchEvent(new Event("ended"));
    return Promise.resolve();
  });
  await expect.element(page.getByRole("button", { name: "Watch again" })).toBeVisible();
  await expect.element(page.getByRole("button", { name: /^Next:/ })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Video call Susan" })).toBeVisible();
});

// spec/shared/benefits.md, "Story: Find help I may qualify for"; spec/app/files.md, "Story: Find and open something I saved"; spec/concierge/ridePlanning.md, "Story: Book a ride"; spec/concierge/groceryAndErrands.md, "Story: Restock the usual"; spec/concierge/homeServices.md, "Story: Find and hire help"; spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"; spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"
it("Benefits, Documents, Rides, Delivery, Services, and Home hazard sheet with real enclave receipts", async () => {
  const { runtime } = await mountEnclaveOnline();

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 4", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: /^Documents\b/ })));
  await expect.element(page.getByRole("region", { name: "Documents", exact: true })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Documents" })));

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 4", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: /^Benefits\b/ })));
  await expect.element(page.getByRole("region", { name: "Benefits", exact: true })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Start the questions" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "What counts?" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Benefits" })));

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 4", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: /^Rides\b/ })));
  await expect.element(page.getByRole("region", { name: "Rides", exact: true })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Check price" }).first()));
  await expect.element(page.getByRole("button", { name: "Book ride" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Book ride" })));
  await expect.element(page.getByText("Booked")).toBeVisible();
  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) =>
    Effect.flatMap(care.snapshot(), (snap) => {
      const rideId = snap.rides.rides[0]?.id ?? "ride-clinic-1";
      return care.observeRideDriver({ id: rideId, firstName: "Elena", carModel: "Silver Toyota Camry", plate: "4GR-908", etaMin: 6 });
    }),
  )));
  await expect.element(page.getByText(/Driver: Elena/)).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Rides" })));

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 5", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: /^Delivery\b/ })));
  await expect.element(page.getByRole("region", { name: "Delivery", exact: true })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Check out" })));
  await expect.element(page.getByText("Your orders")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Delivery" })));

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 5", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: /^Services\b/ })));
  await expect.element(page.getByRole("region", { name: "Services", exact: true })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Check prices" })));
  await expect.poll(async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).services.asks.length).toBeGreaterThan(0);
  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) =>
    Effect.flatMap(care.snapshot(), (snap) => {
      const jobId = snap.services.jobs[0]?.id ?? "job-1";
      return care.observeVendorQuote({ jobId, proId: "plumber-1", priceKind: "FixedPrice", priceCents: 4500, priceHiCents: 4500, slot: 120 });
    }),
  )));
  await expect.element(page.getByRole("button", { name: "Hire" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Hire" })));
  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) =>
    Effect.flatMap(care.snapshot(), (snap) => {
      const jobId = snap.services.jobs[0]?.id ?? "job-1";
      return care.observeServiceBooked(jobId, "svc-101");
    }),
  )));
  await expect.element(page.getByText("Booked")).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: /Report a problem at home/ })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Water won’t stop" })));
  await expect.element(page.getByText("Safety steps")).toBeVisible();
  await expect.element(page.getByText(/letting Susan know/i)).toBeVisible();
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
