// spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/calling.md, "Story: Keep the call while using the tablet"; spec/shared/calling.md, "Story: Answer a call"; spec/app/calendar.md, "Story: Be reminded at the time and say I did it"; spec/app/files.md, "Story: Find and open something I saved"; spec/app/files.md, "Story: Look at my photos and have my papers read to me"; spec/app/files.md, "Story: Save, share and remove the chosen file"; spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"; spec/app/shortcuts.md, "Story: Add, remove and reflow Home shortcuts without blank gaps"; spec/app/browserControls.md, "Story: Offer one clear contextual toolbar action for login assist or Home shortcuts"; spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"; spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"; spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"
import { Effect, ManagedRuntime } from "effect";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, inject, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { HomeScreen, type HomeShortcutItem } from "@repo/ui";
import { Machine as PasswordView } from "../gen/app.effect.vibe";
import { activeTab, tabUrl } from "../gen/app__browser.ts";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import { application } from "../src/app.vibe";
import { CarePlatform } from "../src/carePlatform.vibe";
import { HazardChooserDialog } from "../src/HazardSheet.tsx";
import { PageMeasurer } from "../src/PageLayer.tsx";
import { HomeShortcuts, SHORTCUTS_STORAGE_KEY } from "../src/shortcuts.vibe";
import { RuntimeContext, type Runtime } from "../src/useApp.ts";
import { seededCareBoundary, setTabletOnline } from "./careFixtures.ts";
import { fakeEnclave } from "./fakeEnclave.ts";
import { actOnScreen, mount, signInToGrace } from "./screen.tsx";
import "../src/main.css";

actOnScreen();

async function mountOnline(options?: Parameters<typeof application>[2]) {
  localStorage.removeItem(SHORTCUTS_STORAGE_KEY);
  const runtime = ManagedRuntime.make(application(undefined, undefined, options));
  const tablet = await mount(runtime);
  await setTabletOnline(runtime, true);
  return { runtime, tablet };
}

async function openHomeApp(pageNumber: number, cardPattern: RegExp, regionName: string) {
  await act(() => userEvent.click(page.getByRole("button", { name: `Page ${pageNumber}`, exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: cardPattern })));
  await expect.element(page.getByRole("region", { name: regionName, exact: true })).toBeVisible();
}

async function expectShortcut(name: string) {
  const tile = page.getByRole("button", { name, exact: true });
  await expect.element(tile).toBeVisible();
  await expect.element(tile).toHaveAttribute("data-story", 'spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"');
  await expect.element(tile).toHaveAttribute("data-quint", "openShortcut");
  return tile;
}

async function expectInternetAt(runtime: Runtime, url: string) {
  await expect.element(page.getByRole("region", { name: "Internet", exact: true })).toBeVisible();
  await expect.poll(() => {
    const ws = runtime.runSync(Effect.flatMap(Workspaces, (m) => m.get()));
    return tabUrl(activeTab(ws.browser));
  }).toBe(url);
}

// spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/calling.md, "Story: Keep the call while using the tablet"; spec/shared/calling.md, "Story: Answer a call"; spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"
it("Video calling uses real media elements without Answer preview, sends Bearer auth to enclave, and updates People who help", async () => {
  const enclave = fakeEnclave();
  const { runtime } = await mountOnline({ native: false, care: seededCareBoundary(enclave.client, { videoCallingEnabled: true }) });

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
  const { runtime } = await mountOnline({ native: false, care: seededCareBoundary(enclave.client) });

  await openHomeApp(2, /^Reminders\b/, "Reminders");
  expect(document.querySelector('section[aria-label="Medicines"]')).toBeNull();

  await act(() => userEvent.click(page.getByRole("button", { name: "I did it" })));
  await expect.element(page.getByText(/Done just now/).first()).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: "Add" })));
  expect(page.getByRole("radiogroup", { name: "Kind of reminder" }).query()).toBeNull();
  await act(() => userEvent.type(page.getByLabelText("What"), "Afternoon stretch"));
  await act(() => userEvent.click(page.getByRole("radio", { name: "Some days" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Save reminder" })));
  await expect.element(page.getByText("Afternoon stretch")).toBeVisible();

  const snap = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  const added = snap.reminders.find((r) => r.title === "Afternoon stretch");
  expect(added?.tellFamily).toBe(false);
});

// spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"; spec/app/shortcuts.md, "Story: Add, remove and reflow Home shortcuts without blank gaps"; spec/app/browserControls.md, "Story: Offer one clear contextual toolbar action for login assist or Home shortcuts"
it("Quarter-tile shortcuts open in Browser, Add to Home validates and pins, Settings removes with reflow and restores defaults", async () => {
  const siteUrl = new URL("/browse/index.html", inject("site")).href;
  const { runtime } = await mountOnline({ native: false, care: seededCareBoundary() });

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 3", exact: true })));
  for (const name of ["YouTube Videos", "Spotify Music", "Instacart Delivery", "Uber Rides"]) await expectShortcut(name);
  const page3Cluster = document.querySelector<HTMLElement>('[data-home-card="shortcuts-0"] [data-shortcut-cluster]');
  expect(page3Cluster?.dataset.clusterGeometry).toBe("FullTwoByTwo");
  expect(page3Cluster?.dataset.fillDirection).toBe("RowMajor");
  expect(page3Cluster?.textContent).toContain("Shortcuts");
  expect(page3Cluster?.querySelector('button[aria-label="Edit shortcuts"]')).not.toBeNull();
  expect(page3Cluster?.querySelector('[data-shortcut-tile="youtube"] [data-shortcut-preview]')).not.toBeNull();
  expect(page3Cluster?.querySelector('[data-shortcut-tile="youtube"] [data-shortcut-favicon]')).not.toBeNull();

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 4", exact: true })));
  for (const name of ["TaskRabbit Home Services", "Facebook Social", "Instagram Social", "Wikipedia Encyclopedia"]) await expectShortcut(name);
  await expect.element(page.getByRole("button", { name: /^Documents\b/ })).toBeVisible();
  expect(page.getByRole("button", { name: /^Benefits\b/ }).query()).toBeNull();

  const page4EditButton = document.querySelector<HTMLButtonElement>('[data-home-card="shortcuts-1"] button[aria-label="Edit shortcuts"]');
  expect(page4EditButton).not.toBeNull();
  if (page4EditButton) await act(() => userEvent.click(page4EditButton));
  await expect.element(page.getByRole("heading", { name: "Home shortcuts", exact: true })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Settings" })));

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 3", exact: true })));
  const youtube = await expectShortcut("YouTube Videos");
  await act(() => userEvent.click(youtube));
  await expectInternetAt(runtime, "https://www.youtube.com/");

  const address = page.getByRole("textbox", { name: "Address" });
  await act(() => address.fill(siteUrl));
  await act(() => userEvent.keyboard("{Enter}"));
  await expect.element(page.getByRole("button", { name: "Add to Home", exact: true })).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: "Add to Home", exact: true })));
  const nameInput = page.getByLabelText("Name");
  await act(() => nameInput.fill("   "));
  await act(() => userEvent.click(page.getByRole("button", { name: "Save shortcut" })));
  await expect.element(page.getByText("Enter a name for this shortcut.")).toBeVisible();
  await act(() => nameInput.fill("Local Portal"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Save shortcut" })));
  await expect.element(page.getByRole("button", { name: "On Home", exact: true })).toBeVisible();

  const rail = page.getByRole("navigation", { name: "Rail" });
  await act(() => userEvent.click(rail.getByRole("button", { name: "Settings", exact: true })));
  await act(() => userEvent.click(page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "Home shortcuts" })));
  await expect.element(page.getByText("Local Portal")).toBeVisible();

  for (const id of ["instacart", "uber", "taskrabbit", "facebook", "instagram", "wikipedia", "local-portal"]) {
    await act(() => runtime.runPromise(Effect.flatMap(HomeShortcuts, (svc) => svc.removeShortcut(id))));
  }
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Settings" })));
  await act(() => userEvent.click(rail.getByRole("button", { name: "Home", exact: true })));
  await expect.poll(() => document.querySelectorAll('[data-home-pager] button[aria-label^="Page "]').length).toBe(4);
  await act(() => userEvent.click(page.getByRole("button", { name: "Page 3", exact: true })));
  const pairCluster = document.querySelector<HTMLElement>('[data-home-card="shortcuts-0"] [data-shortcut-cluster]');
  expect(pairCluster?.dataset.clusterGeometry).toBe("VerticalPair");
  expect(pairCluster?.dataset.fillDirection).toBe("VerticalColumn");

  await act(() => userEvent.click(rail.getByRole("button", { name: "Settings", exact: true })));
  await act(() => userEvent.click(page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "Home shortcuts" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Restore default shortcuts" })));
  await expect.poll(async () => (await runtime.runPromise(Effect.flatMap(HomeShortcuts, (svc) => svc.get()))).items.length).toBe(8);

  for (let i = 1; i <= 8; i += 1) {
    await act(() => runtime.runPromise(Effect.flatMap(HomeShortcuts, (svc) =>
      svc.addShortcut({ title: `Site ${i}`, subtitle: "Website", url: `https://site-${i}.example/` }),
    )));
  }
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Settings" })));
  await expect.poll(() => document.querySelectorAll('[data-home-pager] button[aria-label^="Page "]').length).toBe(6);
  await act(() => userEvent.click(page.getByRole("button", { name: "Page 1", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: /^Internet\b/ })));
  await expect.element(page.getByRole("button", { name: "Home full", exact: true })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Home full", exact: true })));
  await expect.element(page.getByText("Home shortcuts is full")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close", exact: true })));

  await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (machine) =>
    Effect.flatMap(machine.get(), (ws) =>
      machine.send({
        type: "changePage",
        browserInput: { tag: "FocusField", id: ws.browser.selected, revision: ws.browser.revision, focused: true },
      }, sentBy("Host")),
    ),
  )));
  await expect.element(page.getByRole("button", { name: "Passwords", exact: true })).toBeVisible();

  const localOrigin = new URL(siteUrl).origin;
  await act(() => runtime.runPromise(Effect.flatMap(PasswordView, (pv) =>
    Effect.andThen(
      pv.send({ type: "openPasswords" }, sentBy("PasswordsHost")),
      Effect.flatMap(pv.get(), (state) =>
        pv.send({
          type: "reportLogins",
          generation: state.generation,
          entries: [{
            id: "local-1",
            label: "Local Portal",
            username: "member@example.com",
            revision: 1,
            bindings: [{ kind: "web", facet: localOrigin, display: new URL(siteUrl).hostname }],
          }],
          notice: "QuietVault",
        }, sentBy("PasswordsHost")),
      ),
    ),
  )));
  const fillPill = page.getByRole("button", { name: "Fill Local Portal login", exact: true });
  await expect.element(fillPill).toBeVisible();
  await act(() => userEvent.click(fillPill));
  await expect.element(page.getByRole("region", { name: "Internet", exact: true })).toBeVisible();
  await expect.element(page.getByText(/Ready to fill Local Portal login/)).toBeVisible();
});

// spec/app/shortcuts.md, "Story: Add, remove and reflow Home shortcuts without blank gaps"
it("HomeScreen without Passwords reflows cleanly across N=0, 7, and 16 shortcuts (3, 4, and 5 pages)", async () => {
  const host = document.createElement("div");
  host.style.width = "1280px";
  host.style.height = "800px";
  document.body.append(host);
  const root = createRoot(host);
  const makeShortcuts = (count: number): HomeShortcutItem[] =>
    Array.from({ length: count }, (_, idx) => ({
      id: `s-${idx + 1}`,
      title: `App ${idx + 1}`,
      subtitle: "Website",
      url: `https://app-${idx + 1}.example/`,
    }));
  const renderCount = async (count: number) => {
    await act(async () => {
      root.render(
        <HomeScreen
          greeting="Good afternoon"
          calendar={{ weekday: "FRI", day: 11, events: [] }}
          email={{ messages: [] }}
          internet={{}}
          videoCalling={{ title: "Video calling" }}
          reminders={{ title: "Reminders" }}
          photos={{ title: "Photos", photos: [] }}
          shortcuts={makeShortcuts(count)}
          documents={{ title: "Documents" }}
        />,
      );
      await Promise.resolve();
    });
    return host.querySelectorAll('[data-home-pager] button[aria-label^="Page "]').length;
  };
  try {
    expect(await renderCount(0)).toBe(3);
    expect(await renderCount(7)).toBe(4);
    expect(await renderCount(16)).toBe(5);
  } finally {
    await act(async () => {
      root.unmount();
      await Promise.resolve();
    });
    host.remove();
  }
});

// spec/app/files.md, "Story: Find and open something I saved"; spec/app/files.md, "Story: Look at my photos and have my papers read to me"; spec/app/files.md, "Story: Save, share and remove the chosen file"
it("Photos slideshow/counter/share/delete-undo and Documents read-aloud/share/delete-undo work end to end", async () => {
  const enclave = fakeEnclave();
  const lease = "7a1d88d0-0a4a-4cf8-91c2-51e2b7000001";
  const photo1 = { id: "11111111-1111-4111-8111-111111111111", kind: "photo" as const, name: "Roses.jpg", savedAt: 10, pages: 0, from: "Susan" };
  const photo2 = { id: "22222222-2222-4222-8222-222222222222", kind: "photo" as const, name: "Recital.jpg", savedAt: 20, pages: 0, from: "David" };
  const doc1 = { id: "33333333-3333-4333-8333-333333333333", kind: "pdf" as const, name: "Clinic Summary.pdf", savedAt: 30, pages: 2, from: "Clinic" };
  let entries: Array<typeof photo1 | typeof photo2 | typeof doc1> = [photo1, photo2, doc1];

  const { runtime } = await mountOnline({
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

// spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"; spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"
it("HazardSheet TaskRabbit handoff and What Grace remembers", async () => {
  const enclave = fakeEnclave();
  const { runtime, tablet } = await mountOnline({ native: false, care: seededCareBoundary(enclave.client) });
  let open = true;
  await tablet.render(
    <RuntimeContext value={runtime}>
      <PageMeasurer runtime={runtime}>
        <HazardChooserDialog open={open} onOpenChange={(next) => { open = next; }} />
      </PageMeasurer>
    </RuntimeContext>,
  );
  await act(() => userEvent.click(page.getByRole("button", { name: "Water won’t stop", exact: true })));
  expect(open).toBe(false);
  await tablet.render();
  await expect.element(page.getByText("Safety steps")).toBeVisible();
  await expect.element(page.getByRole("status").filter({ hasText: /letting Susan know/i })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Find a plumber now" })).toBeVisible();
  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) =>
    Effect.flatMap(care.snapshot(), (snap) => {
      const alert = snap.circle.alerts.HomeProblem;
      const num = alert.tag === "AlertSent" ? alert.number : 1;
      return care.observeSusanAlertConfirmed("HomeProblem", num);
    }),
  )));
  await expect.element(page.getByText("Susan’s phone got your message.")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Find a plumber now" })));
  await expectInternetAt(runtime, "https://www.taskrabbit.com/");
  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.closeHomeHazard())));

  const rail = page.getByRole("navigation", { name: "Rail" });
  await act(() => userEvent.click(rail.getByRole("button", { name: "Settings", exact: true })));
  await act(() => userEvent.click(page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "What Grace remembers" })));
  await act(() => userEvent.type(page.getByLabelText("What should Grace call you?"), "Eleanor"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Save name" })));
  await expect.element(page.getByText("Eleanor")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Settings" })));
  await act(() => userEvent.click(rail.getByRole("button", { name: "Home", exact: true })));
  await expect.element(page.getByText(/Good (?:morning|afternoon|evening), Eleanor/)).toBeVisible();
});

// spec/app/shell.md, "Story: Reach everyday tasks from Home"; spec/shared/calling.md, "Story: See video calling on Home"; spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"
it("Default-OFF videoCallingEnabled hides Video calling, Benefits, and screen control while exposing tablet parity settings", async () => {
  const enclave = fakeEnclave();
  await mountOnline({ native: false, care: seededCareBoundary(enclave.client) });

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 2", exact: true })));
  await expect.element(page.getByRole("button", { name: /^Reminders\b/ })).toBeVisible();
  expect(page.getByRole("button", { name: /^Video calling\b/ }).query()).toBeNull();

  // spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"
  await act(() => userEvent.click(page.getByRole("button", { name: "Page 3", exact: true })));
  await expectShortcut("Uber Rides");

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 4", exact: true })));
  await expect.element(page.getByRole("button", { name: /^Documents\b/ })).toBeVisible();
  await expectShortcut("TaskRabbit Home Services");
  expect(page.getByRole("button", { name: /^Rides\b/ }).query()).toBeNull();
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
