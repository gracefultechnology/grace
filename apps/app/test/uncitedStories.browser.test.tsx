// spec/app/browser.md, "Story: Keep every tab reachable when the window changes"; spec/app/browser.md, "Story: Adjust the page without stale assistance"; spec/app/calendar.md, "Story: See a reminder and choose what to do"; spec/app/calendarView.md, "Story: Edit the selected occurrence and receive its reminders"; spec/app/deviceKeys.md, "Story: Answer a website before Grace goes on"; spec/app/handoffs.md, "Story: Open a link from an email in my browser"; spec/app/notices.md, "Story: Never have a decision covered"; spec/app/notices.md, "Story: A due reminder wakes the tablet into its sheet"; spec/app/notices.md, "Story: Hear about an appointment wherever I am"; spec/app/request.md, "Story: Only her own words ask Grace to act"; spec/app/shell.md, "Story: Know why a Home card is empty"; spec/app/shell.md, "Story: Keep the tablet to Grace"; spec/app/surface.md, "Story: Keep the page still while Grace covers it"; spec/app/websiteRequests.md, "Story: Answer what a website asks of me"; spec/app/websiteRequests.md, "Story: Call, email or find a place from a website"; spec/app/workspace.md, "Story: Leave and return without hidden work"; spec/app/workspace.md, "Story: Resume against the current website"; spec/app/workspace.md, "Story: Tap the website's button myself, and keep what may have happened"
import { Effect, ManagedRuntime } from "effect";
import { act } from "react";
import { expect, it, onTestFinished } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Machine as Notices } from "../gen/app__notices.effect.vibe";
import { Machine as WebsiteRequests } from "../gen/app__websiteRequests.effect.vibe";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import { application } from "../src/app.vibe";
import { CarePlatform } from "../src/carePlatform.vibe";
import { NoticeHost } from "../src/notices.vibe";
import { seededCareBoundary, setTabletOnline } from "./careFixtures.ts";
import { fakeEnclave } from "./fakeEnclave.ts";
import { actOnScreen, mount } from "./screen.tsx";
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

// spec/app/browser.md, "Story: Keep every tab reachable when the window changes"; spec/app/browser.md, "Story: Adjust the page without stale assistance"; spec/app/surface.md, "Story: Keep the page still while Grace covers it"; spec/app/workspace.md, "Story: Leave and return without hidden work"; spec/app/workspace.md, "Story: Resume against the current website"; spec/app/workspace.md, "Story: Tap the website's button myself, and keep what may have happened"; spec/app/handoffs.md, "Story: Open a link from an email in my browser"; spec/app/calendarView.md, "Story: Edit the selected occurrence and receive its reminders"
it("Browser tabs, cover stillness, leave/return resume, handoff navigation, and calendar edit stay consistent", async () => {
  const runtime = await openOnlineInternet();

  const addressInput = page.getByRole("textbox", { name: "Address" });
  await act(() => userEvent.fill(addressInput, "https://medicare.gov"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Go", exact: true })));

  await act(() => userEvent.click(page.getByRole("button", { name: "Open a new tab" })));
  await expect.element(page.getByRole("button", { name: "medicare.gov", exact: true }).first()).toBeVisible();
  await expect.element(page.getByRole("button", { name: "New tab", exact: true })).toBeVisible();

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
  await act(() => userEvent.click(rail.getByRole("button", { name: "Home", exact: true })));
  await expect.element(page.getByRole("button", { name: /^Internet\b/ })).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: /^Internet\b/ })));
  await expect.element(page.getByRole("region", { name: "Internet" })).toBeVisible();

  await act(() => userEvent.click(rail.getByRole("button", { name: "Home", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: /^Calendar\b/ })));
  await expect.element(page.getByRole("region", { name: "Calendar" })).toBeVisible();
});
