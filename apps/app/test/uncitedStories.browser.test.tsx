// spec/app/browser.md, "Story: Keep every tab reachable when the window changes"; spec/app/browser.md, "Story: Adjust the page without stale assistance"; spec/app/calendar.md, "Story: See a reminder and choose what to do"; spec/app/calendarView.md, "Story: Edit the selected occurrence and receive its reminders"; spec/app/deviceKeys.md, "Story: Answer a website before Grace goes on"; spec/app/handoffs.md, "Story: Open a link from an email in my browser"; spec/app/notices.md, "Story: Never have a decision covered"; spec/app/notices.md, "Story: A due reminder wakes the tablet into its sheet"; spec/app/notices.md, "Story: Hear about an appointment wherever I am"; spec/app/request.md, "Story: Only her own words ask Grace to act"; spec/app/shell.md, "Story: Know why a Home card is empty"; spec/app/shell.md, "Story: Keep the tablet to Grace"; spec/app/surface.md, "Story: Keep the page still while Grace covers it"; spec/app/websiteRequests.md, "Story: Answer what a website asks of me"; spec/app/websiteRequests.md, "Story: Call, email or find a place from a website"; spec/app/workspace.md, "Story: Leave and return without hidden work"; spec/app/workspace.md, "Story: Resume against the current website"; spec/app/workspace.md, "Story: Tap the website's button myself, and keep what may have happened"
import { Effect, ManagedRuntime } from "effect";
import { act } from "react";
import { expect, it, onTestFinished } from "vitest";
import { page, userEvent } from "vitest/browser";
import { observationMatches } from "../gen/app__browser.ts";
import { initial as initialMailbox } from "../gen/app__email.ts";
import { openEmailLink } from "../gen/app__handoffs.ts";
import { Machine as Notices } from "../gen/app__notices.effect.vibe";
import { Machine as Setup } from "../gen/app__setup.effect.vibe";
import { Machine as WebsiteRequests } from "../gen/app__websiteRequests.effect.vibe";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import { application } from "../src/app.vibe";
import { CarePlatform } from "../src/carePlatform.vibe";
import { NoticeHost } from "../src/notices.vibe";
import { PageCues } from "../src/pageCues.vibe";
import { buildWalkthroughReview, Walkthrough } from "../src/walkthrough.vibe";
import { builtInCalendar, seededCareBoundary, setTabletOnline } from "./careFixtures.ts";
import { fakeEnclave } from "./fakeEnclave.ts";
import { androidPagePluginAtItsBoundary } from "./journey.tsx";
import { actOnScreen, mount } from "./screen.tsx";
import { signedOutTablet } from "./tabletAccount.ts";
import "../src/main.css";

actOnScreen();

async function openOnlineInternet() {
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, care: { videoCallingEnabled: true } }));
  await mount(runtime);
  await setTabletOnline(runtime, true);
  await act(() => userEvent.click(page.getByRole("button", { name: /^Internet\b/ })));
  await expect.element(page.getByRole("region", { name: "Internet" })).toBeVisible();
  return runtime;
}

// spec/app/shell.md, "Story: Know why a Home card is empty"; spec/app/shell.md, "Story: Keep the tablet to Grace"; spec/app/request.md, "Story: Only her own words ask Grace to act"
it("Empty Home cards explain why, Rail stays clean, and offline Ask Grace opens Grace's quiet chat without sending a request", async () => {
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false });
  onTestFinished(() => { Reflect.deleteProperty(navigator, "onLine"); });
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, care: { videoCallingEnabled: true } }));
  await mount(runtime);
  await act(() => {
    window.dispatchEvent(new Event("offline"));
    return Promise.resolve();
  });
  await setTabletOnline(runtime, false);

  await expect.element(page.getByRole("button", { name: "Calendar Nothing planned" })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Email No email added yet" })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Video calling Last updated a few minutes ago" })).toBeVisible();
  await expect.element(page.getByRole("status").getByText("No internet right now"), { timeout: 5_000 }).toBeVisible();
  await act(() => userEvent.click(page.getByRole("status").getByRole("button", { name: "Close", exact: true })));

  await act(() => userEvent.click(page.getByRole("button", { name: "More apps", exact: true })));
  await expect.element(page.getByRole("button", { name: "Page 2", exact: true })).toHaveAttribute("aria-current", "true");
  await expect.element(page.getByRole("button", { name: "Email No email added yet" })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Video calling Last updated a few minutes ago" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Page 7", exact: true })));
  await expect.element(page.getByRole("button", { name: /^Documents\b/ })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "More apps", exact: true })));
  await expect.element(page.getByRole("button", { name: "Page 8", exact: true })).toHaveAttribute("aria-current", "true");
  await expect.element(page.getByRole("button", { name: /^Passwords\b/ })).toBeVisible();
  expect(page.getByRole("button", { name: /^Delivery\b/ }).query()).toBeNull();
  expect(page.getByRole("button", { name: /^Services\b/ }).query()).toBeNull();

  const rail = page.getByRole("navigation", { name: "Rail" });
  await act(() => userEvent.click(rail.getByRole("button", { name: /Ask Grace/i })));
  const grace = page.getByRole("region", { name: "Grace", exact: true });
  await expect.element(grace).toBeVisible();
  expect(page.getByText("Grace needs the internet").query()).toBeNull();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Grace", exact: true })));

  await act(() => {
    window.dispatchEvent(new Event("launcher-home"));
    return Promise.resolve();
  });
  await expect.element(page.getByRole("button", { name: "Page 1", exact: true })).toBeVisible();
});

// spec/app/notices.md, "Story: A due reminder wakes the tablet into its sheet"; spec/app/notices.md, "Story: Hear about an appointment wherever I am"; spec/app/calendar.md, "Story: See a reminder and choose what to do"
it("Due reminder wakes into its takeover sheet and appointment notices appear on every screen", async () => {
  const enclave = fakeEnclave();
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, care: seededCareBoundary(enclave.client) }));
  await mount(runtime);
  await setTabletOnline(runtime, true);

  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.triggerReminderDue("rem-morning-stretch"))));
  const dueDialog = page.getByRole("dialog", { name: "Morning walk" });
  await expect.element(dueDialog).toBeVisible();
  await expect.element(dueDialog.getByRole("button", { name: "Later" })).toBeVisible();
  await act(() => userEvent.click(dueDialog.getByRole("button", { name: "I did it" })));
  await expect.element(dueDialog).not.toBeInTheDocument();

  const settingsBtn = page.getByRole("navigation", { name: "Rail" }).getByRole("button", { name: "Settings", exact: true });
  await act(() => userEvent.click(settingsBtn));
  await expect.element(page.getByRole("button", { name: "Close Settings", exact: true })).toBeVisible();

  await act(() => runtime.runPromise(Effect.flatMap(Notices, (m) => m.send({ type: "remind", subject: "Dr. Patel · 2:00 PM" }, sentBy("App")))));
  await expect.element(page.getByText("Dr. Patel · 2:00 PM")).toBeVisible();
  await expect.element(page.getByRole("button", { name: "See details" })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Later" })).not.toBeInTheDocument();
  const close = page.getByRole("status").filter({ hasText: "Dr. Patel" }).getByRole("button", { name: "Close" });
  await expect.element(close).toHaveAttribute("data-story", 'spec/app/notices.md, "Story: Hear about an appointment wherever I am"');
  await expect.element(close).toHaveAttribute("data-quint", "closeAppointment");
  await act(() => userEvent.click(close));
  await expect.element(page.getByText("Dr. Patel · 2:00 PM")).not.toBeInTheDocument();
  const state = await runtime.runPromise(Effect.flatMap(Notices, (m) => m.get()));
  expect(state.reminders).toContain("Dr. Patel · 2:00 PM");
  expect(state.closedAppointments).toContain("Dr. Patel · 2:00 PM");
});

// spec/app/notices.md, "Story: Never have a decision covered"; spec/app/deviceKeys.md, "Story: Answer a website before Grace goes on"; spec/app/websiteRequests.md, "Story: Answer what a website asks of me"; spec/app/websiteRequests.md, "Story: Call, email or find a place from a website"
it("Website decisions are never covered by notices and hardware-back dismisses the website request first", async () => {
  const runtime = await openOnlineInternet();

  await act(() => runtime.runPromise(Effect.flatMap(NoticeHost, (h) =>
    h.raise({ source: "Calendar", offer: "NoOffer", subject: "Saved to your calendar", told: "Happened" }, true),
  )));
  await expect.element(page.getByText("Saved to your calendar")).toBeVisible();

  await act(() => runtime.runPromise(Effect.flatMap(WebsiteRequests, (w) =>
    Effect.gen(function* () {
      const state = yield* w.get();
      if (!state.shown) {
        yield* w.send({ type: "followView", view: { shown: true, selected: state.selected, paused: false } }, sentBy("WebsiteHost"));
      }
      const afterView = yield* w.get();
      if (!afterView.tabs.includes(afterView.selected)) {
        yield* w.send({ type: "pageStarted", tab: afterView.selected }, sentBy("WebsiteHost"));
      }
      yield* w.send({
        type: "raise",
        report: {
          tab: afterView.selected,
          ask: { tag: "SitePermission", origin: "https://clinic.example", kinds: { camera: true, microphone: false, location: false } },
          fromTap: true,
          topFrame: true,
        },
      }, sentBy("WebsiteHost"));
    }),
  )));

  await expect.element(page.getByRole("alertdialog")).toBeVisible();
  await expect.element(page.getByText("Saved to your calendar")).not.toBeInTheDocument();

  const backEvent = new Event("hardware-back", { cancelable: true });
  await act(() => {
    window.dispatchEvent(backEvent);
    return Promise.resolve();
  });
  expect(backEvent.defaultPrevented).toBe(true);
  await expect.element(page.getByText("Saved to your calendar")).toBeVisible();

  await act(() => runtime.runPromise(Effect.flatMap(WebsiteRequests, (w) =>
    Effect.flatMap(w.get(), (state) => w.send({
      type: "raise",
      report: {
        tab: state.selected,
        ask: { tag: "OtherApp", handoff: "DialApp", fallback: "tel:+15550199" },
        fromTap: true,
        topFrame: true,
      },
    }, sentBy("WebsiteHost"))),
  )));
  await expect.element(page.getByRole("alertdialog")).toBeVisible();
  await act(() => runtime.runPromise(Effect.flatMap(WebsiteRequests, (w) =>
    Effect.flatMap(w.get(), (state) => {
      const id = state.requests[0]?.id ?? 1;
      return w.send({ type: "answer", id, choice: { accept: false, text: "" } }, sentBy("WebsitePerson"));
    }),
  )));
  await expect.element(page.getByRole("alertdialog")).not.toBeInTheDocument();
});

// spec/app/browser.md, "Story: Keep every tab reachable when the window changes"; spec/app/browser.md, "Story: Adjust the page without stale assistance"; spec/app/surface.md, "Story: Keep the page still while Grace covers it"; spec/app/workspace.md, "Story: Leave and return without hidden work"; spec/app/workspace.md, "Story: Resume against the current website"
it("Browser tabs overflow, scroll/zoom, Grace stillness, and leave/return", async () => {
  onTestFinished(async () => { await page.viewport(1280, 800); });
  const runtime = await openOnlineInternet();
  const readWs = () => runtime.runPromise(Effect.flatMap(Workspaces, (ws) => ws.get()));
  const localSite = new URL("./site/index.html", import.meta.url).href;

  const addressInput = page.getByRole("textbox", { name: "Address" });
  await act(() => userEvent.fill(addressInput, localSite));
  await act(() => userEvent.click(page.getByRole("button", { name: "Go", exact: true })));
  await expect.poll(async () => (await readWs()).browser.tabs[0]?.load).toBe("Loaded");

  const loadedWs = await readWs();
  const initialSelected = loadedWs.browser.selected;
  const initialRevision = loadedWs.browser.revision;
  expect(observationMatches(loadedWs.browser, initialSelected, initialRevision)).toBe(true);

  await act(() => userEvent.click(page.getByRole("button", { name: "Open a new tab" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Open a new tab" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Open a new tab" })));
  await expect.poll(async () => (await readWs()).browser.tabs.length).toBe(4);

  await page.viewport(800, 800);
  await expect.element(page.getByRole("button", { name: "2 more" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "2 more" })));
  const overflowDialog = page.getByRole("dialog", { name: "More tabs" });
  await expect.element(overflowDialog).toBeVisible();
  await act(() => userEvent.click(overflowDialog.getByRole("button").first()));
  await page.viewport(1280, 800);

  if ((await readWs()).browser.selected !== initialSelected) {
    await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (ws) =>
      ws.send({ type: "changePage", browserInput: { tag: "SelectTab", id: initialSelected } }, sentBy("Person")),
    )));
  }
  const selectedBack = await readWs();
  const revBeforeAdjust = selectedBack.browser.revision;
  await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (ws) =>
    Effect.gen(function* () {
      yield* ws.send({
        type: "changePage",
        browserInput: { tag: "RememberPage", id: initialSelected, revision: revBeforeAdjust, scroll: 180, pagePanel: "main" },
      }, sentBy("Host"));
      yield* ws.send({ type: "changePage", browserInput: { tag: "ZoomPage", percent: 125 } }, sentBy("Host"));
    }),
  )));
  const afterAdjust = await readWs();
  const adjustedTab = afterAdjust.browser.tabs.find((t) => t.id === initialSelected);
  expect(afterAdjust.browser.revision).toBeGreaterThanOrEqual(revBeforeAdjust + 2);
  expect(adjustedTab?.scroll).toBe(180);
  expect(adjustedTab?.zoomPercent).toBe(125);
  expect(observationMatches(afterAdjust.browser, initialSelected, revBeforeAdjust)).toBe(false);
  expect(observationMatches(afterAdjust.browser, initialSelected, afterAdjust.browser.revision)).toBe(true);

  const rail = page.getByRole("navigation", { name: "Rail" });
  await act(() => userEvent.click(rail.getByRole("button", { name: /Ask Grace/i })));
  await expect.element(page.getByRole("region", { name: "Grace", exact: true })).toBeVisible();
  await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (ws) =>
    ws.send({ type: "interact", input: { tag: "Resize", expanded: true } }, sentBy("Person")),
  )));
  const browserSection = document.querySelector<HTMLElement>('section[aria-label="Internet"]');
  expect(browserSection?.hasAttribute("inert")).toBe(true);

  await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (ws) =>
    ws.send({ type: "interact", input: { tag: "Resize", expanded: false } }, sentBy("Person")),
  )));
  expect(browserSection?.hasAttribute("inert")).toBe(false);

  const keptLoadVersion = adjustedTab?.loadVersion;
  await act(() => userEvent.click(rail.getByRole("button", { name: "Home", exact: true })));
  await expect.element(page.getByRole("button", { name: /^Internet\b/ })).toBeVisible();
  expect((await readWs()).device.surface).toBe("Home");

  await act(() => userEvent.click(page.getByRole("button", { name: /^Internet\b/ })));
  await expect.element(page.getByRole("region", { name: "Internet" })).toBeVisible();
  const resumedTab = (await readWs()).browser.tabs.find((t) => t.id === initialSelected);
  expect(resumedTab?.load).toBe("Loaded");
  expect(resumedTab?.loadVersion).toBe(keptLoadVersion);
});

// spec/app/handoffs.md, "Story: Open a link from an email in my browser"
it("Email link handoff declines unreleased or stale links and opens a released link in a new Browser tab", async () => {
  const runtime = await openOnlineInternet();
  const readWs = () => runtime.runPromise(Effect.flatMap(Workspaces, (ws) => ws.get()));
  const firstUrl = new URL("./site/index.html", import.meta.url).href;
  const handoffUrl = new URL("./site/instruction.html", import.meta.url).href;

  await act(() => userEvent.fill(page.getByRole("textbox", { name: "Address" }), firstUrl));
  await act(() => userEvent.click(page.getByRole("button", { name: "Go", exact: true })));
  await expect.poll(async () => (await readWs()).browser.tabs[0]?.load).toBe("Loaded");
  const tabsBefore = (await readWs()).browser.tabs.length;

  await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (ws) =>
    ws.send({ type: "visit", destination: "Email" }, sentBy("Person")),
  )));
  const onEmail = await readWs();
  expect(onEmail.device.surface).toBe("Email");

  expect(openEmailLink(onEmail.device, initialMailbox, onEmail.browser, handoffUrl).tag).toBe("LinkDeclined");
  const heldMailbox = {
    ...initialMailbox,
    view: "Message" as const,
    messageRef: "m1",
    link: { status: "LinkHeld" as const, ref: "m1", link: handoffUrl },
  };
  expect(openEmailLink(onEmail.device, heldMailbox, onEmail.browser, handoffUrl).tag).toBe("LinkDeclined");

  const staleResult = await runtime.runPromiseExit(
    Effect.flatMap(Workspaces, (ws) =>
      ws.send({
        type: "openReleasedEmailLink",
        release: { link: handoffUrl, deviceVersion: onEmail.device.contextVersion, browserRevision: onEmail.browser.revision - 1 },
      }, sentBy("Host")),
    ),
  );
  expect(staleResult._tag).toBe("Failure");
  expect((await readWs()).device.surface).toBe("Email");

  await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (ws) =>
    ws.send({
      type: "openReleasedEmailLink",
      release: { link: handoffUrl, deviceVersion: onEmail.device.contextVersion, browserRevision: onEmail.browser.revision },
    }, sentBy("Host")),
  )));

  await expect.element(page.getByRole("region", { name: "Internet" })).toBeVisible();
  const afterHandoff = await readWs();
  expect(afterHandoff.device.surface).toBe("Browser");
  expect(afterHandoff.browser.tabs.length).toBe(tabsBefore + 1);
  expect(afterHandoff.browser.tabs[0]?.history.at(-1)).toBe(firstUrl);
  const openedTab = afterHandoff.browser.tabs.find((t) => t.id === afterHandoff.browser.selected);
  expect(openedTab?.history.at(-1)).toBe(handoffUrl);
  await expect.element(page.getByRole("textbox", { name: "Address" })).toHaveValue(handoffUrl);
});

// spec/app/workspace.md, "Story: Tap the website's button myself, and keep what may have happened"; spec/concierge/billPayGuardrails.md, "An OK is asked for only where an active caregiver can give it, and a check that failed is not an answer"
it("Website commitment review points after confirm and keeps durable key", async () => {
  const pointed: string[] = [];
  const dispatched: string[] = [];
  const reviewUrl = "https://portal.example/pay/review";
  const surface = androidPagePluginAtItsBoundary({
    controlPage: ({ command }) => {
      if (command.subaction === "snapshot") {
        return Promise.resolve({
          documentId: "doc-review",
          frameScope: "main",
          result: {
            snapshotId: "snap-review-1",
            url: reviewUrl,
            complete: true,
            readyState: "complete",
            text: "City Water. Total $124.50",
            title: "Review payment",
            domRevision: 1,
            blockers: [],
            structuredRegions: {
              complete: true,
              pageHeading: "Review payment",
              cards: [{ regionId: "card-0", heading: "Statement Balance", textLines: ["$124.50 due Dec 15"], badges: [], actionRefs: [] }],
              landmarks: [],
              tables: [],
              darkPatterns: [],
            },
            elements: [
              { id: "e-submit", tag: "button", role: "button", label: "Submit Payment", href: null, inViewport: true, disabled: false, sensitive: null, form: null, targetSelector: "#submit-pay", consequence: "commit" },
            ],
          },
        });
      }
      if (command.subaction === "guide") {
        if (command.guidance?.kind === "show") pointed.push(command.guidance.nodeId);
        return Promise.resolve({ documentId: "doc-review", frameScope: "main", result: { accepted: true } });
      }
      dispatched.push(command.subaction);
      return Promise.resolve({ documentId: "doc-review", frameScope: "main", result: { dispatched: true, completed: true, requiresReadback: true, domRevision: 2 } });
    },
  });

  const runtime = ManagedRuntime.make(application(surface.plugin, undefined, { native: true, account: signedOutTablet }));
  await mount(runtime);
  await setTabletOnline(runtime, true);
  await expect.poll(async () => (await runtime.runPromise(Effect.flatMap(Effect.service(Setup), (setup) => setup.get()))).graceAccount.tag).toBe("GraceDeviceSignedOut");
  const readWs = () => runtime.runPromise(Effect.flatMap(Workspaces, (ws) => ws.get()));

  await act(() => userEvent.click(page.getByRole("button", { name: /^Internet\b/ })));
  await act(() => userEvent.fill(page.getByRole("textbox", { name: "Address" }), reviewUrl));
  await act(() => userEvent.click(page.getByRole("button", { name: "Go", exact: true })));
  surface.finished(reviewUrl);
  await expect.poll(async () => (await readWs()).browser.tabs[0]?.load).toBe("Loaded");

  const staged = await runtime.runPromise(
    Effect.gen(function* () {
      const guide = yield* Walkthrough;
      const ws = yield* Workspaces;
      yield* ws.send({ type: "openGrace" }, sentBy("Person"));
      const opened = yield* ws.get();
      yield* ws.send({ type: "askAboutPage", pageQuestion: { deviceVersion: opened.device.contextVersion, browserRevision: opened.browser.revision } }, sentBy("Person"));
      yield* guide.begin({ kind: "WebWalkthrough", goal: "Pay statement balance $124.50", owner: "owner-1", account: "acct-1" });
      const summary = yield* guide.currentSummary();
      const review = buildWalkthroughReview({
        workspace: yield* ws.get(),
        summaryPage: summary,
        owner: "owner-1",
        summary: "Pay statement balance $124.50",
        target: "e-submit",
        amountCents: 12450,
        currency: "USD",
        recurring: false,
      });
      if (review === undefined) return false;
      return yield* guide.stageCommitment(review);
    }),
  );
  expect(staged).toBe(true);
  const premature = await runtime.runPromise(Effect.flatMap(PageCues, (cues) =>
    cues.afterReply("Pay statement balance $124.50", { kind: "guide", target: "e-submit", emphasis: "instruction", title: "Tap Submit Payment" }),
  ));
  expect(premature.tag).toBe("NoCue");
  expect(pointed).toEqual([]);
  expect(dispatched).toEqual([]);

  const approved = await runtime.runPromise(Effect.flatMap(Walkthrough, (guide) => guide.approveCommitment()));
  expect(approved).toBe(true);
  await runtime.runPromise(Effect.flatMap(PageCues, (cues) =>
    cues.afterReply("Pay statement balance $124.50", { kind: "guide", target: "e-submit", emphasis: "instruction", title: "Tap Submit Payment" }),
  ));
  expect(pointed).toContain("e-submit");
  expect(dispatched).toEqual([]);
  const guarded = await readWs();
  expect({ stage: guarded.commitment.stage, confirmed: guarded.commitment.confirmed, dispatched: guarded.commitment.dispatched }).toEqual({
    stage: "Guarded",
    confirmed: true,
    dispatched: false,
  });

  const tapped = await runtime.runPromise(Effect.flatMap(Walkthrough, (guide) => guide.observeCommitmentTap()));
  expect(tapped).toBe(true);
  expect((await readWs()).commitment.stage).toBe("Checking");

  await act(() => userEvent.click(page.getByRole("navigation", { name: "Rail" }).getByRole("button", { name: "Home", exact: true })));
  const afterLeave = await readWs();
  expect(afterLeave.device.surface).toBe("Home");
  expect(afterLeave.commitment.key.origin).toBe("https://portal.example");
  expect(dispatched).toEqual([]);
});

// spec/app/calendarView.md, "Story: Edit the selected occurrence and receive its reminders"
it("Editing a calendar occurrence cancels cleanly without corrupting saved fields and saves in place under one identity", async () => {
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false }));
  await mount(runtime);
  await setTabletOnline(runtime, true);
  const readCalendar = () => runtime.runPromise(Effect.flatMap(builtInCalendar, (c) => c.get()));

  await act(() => userEvent.click(page.getByRole("button", { name: /^Calendar\b/ })));
  await expect.element(page.getByRole("region", { name: "Calendar" })).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: "Add", exact: true })));
  await act(() => userEvent.fill(page.getByRole("textbox", { name: "What" }), "Dentist visit"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Save", exact: true })));
  await expect.element(page.getByText("Saved to your calendar")).toBeVisible();

  const savedEntries = (await readCalendar()).entries.filter((e) => e.hasSaved && e.phase !== "Deleted");
  expect(savedEntries).toHaveLength(1);
  const original = savedEntries[0];
  if (original === undefined) throw new Error("Expected saved occurrence");
  expect(original.committed.title).toBe("Dentist visit");
  const originalId = original.identity.occurrenceId;

  await act(() => userEvent.click(page.getByRole("button", { name: /Dentist visit/ }).first()));
  await act(() => userEvent.click(page.getByRole("button", { name: "Edit", exact: true })));
  await act(() => userEvent.fill(page.getByRole("textbox", { name: "What" }), "Cancelled draft"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Back to Calendar", exact: true })));

  const afterCancel = (await readCalendar()).entries.filter((e) => e.hasSaved && e.phase !== "Deleted");
  expect(afterCancel).toHaveLength(1);
  expect(afterCancel[0]?.identity.occurrenceId).toBe(originalId);
  expect(afterCancel[0]?.committed.title).toBe("Dentist visit");
  expect(afterCancel[0]?.phase).toBe("Saved");
  const revisionAfterCancel = afterCancel[0]?.revision ?? 0;

  await act(() => userEvent.click(page.getByRole("button", { name: "Edit", exact: true })));
  await act(() => userEvent.fill(page.getByRole("textbox", { name: "What" }), "Dentist follow-up"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Save", exact: true })));

  await expect.poll(async () => {
    const entries = (await readCalendar()).entries.filter((e) => e.hasSaved && e.phase !== "Deleted");
    return entries.map((e) => ({ id: e.identity.occurrenceId, title: e.committed.title, revised: e.revision > revisionAfterCancel }));
  }).toEqual([{ id: originalId, title: "Dentist follow-up", revised: true }]);
});
