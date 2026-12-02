// spec/app/shell.md, "Story: Reach everyday tasks from Home"; spec/app/deviceKeys.md, "Story: Step back inside Grace before leaving"; spec/shared/remoteSession.md, "Story: Request consent-gated remote screen sharing by care plan mode"; spec/shared/remoteSession.md, "Story: Guarantee unstoppable sub-150ms local senior kill switches"; spec/shared/remoteSession.md, "Story: Enforce hardware FLAG_SECURE redaction, stale-tap rejection, and safe-zone exclusion"; spec/shared/emergencyResponse.md, "Story: Issue 15-minute Emergency Medical Break-Glass strictly barred from vault and billing"; spec/platform/wellnessAndEnrichment.md, "Story: Offer senior-paced proactive daily check-ins respecting quiet hours, snooze and opt-out"
import { Effect, ManagedRuntime, Queue, Stream } from "effect";
import { act } from "react";
import { expect, it, onTestFinished } from "vitest";
import { type Locator, page, userEvent } from "vitest/browser";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import { Agent } from "../src/agent.vibe";
import { application } from "../src/app.vibe";
import { CarePlatform, type RemoteHelpRequest } from "../src/carePlatform.vibe";
import type { WakePort } from "../src/graceSpeechPlatform.ts";
import type { CareAction } from "../src/reply.schema.ts";
import { careStep, ReplyControls } from "../src/replyControls.vibe";
import type { PrivateViewKind, PrivateViewPlugin, RemoteKillSwitchEvent, RemoteKillTrigger } from "../src/surfacePlugin.ts";
import type { Runtime } from "../src/useApp.ts";
import { fakeEnclave } from "./fakeEnclave.ts";
import { actOnScreen, mount } from "./screen.tsx";
import "../src/main.css";

actOnScreen();

async function pressHardwareBack() {
  const event = new Event("hardware-back", { cancelable: true });
  await act(() => {
    window.dispatchEvent(event);
    return Promise.resolve();
  });
  return event.defaultPrevented;
}

function fakePrivateView() {
  const protections: { view: PrivateViewKind; active: boolean }[] = [];
  const terminations: RemoteKillTrigger[] = [];
  let killListener: ((event: RemoteKillSwitchEvent) => void) | undefined;
  const plugin: PrivateViewPlugin = {
    protect: (input) => {
      protections.push(input);
      return Promise.resolve();
    },
    openVerificationApp: () => Promise.resolve(),
    terminateRemoteSession: ({ trigger }) => {
      terminations.push(trigger);
      return Promise.resolve({ teardownMs: 12 });
    },
    addListener: (_event, listener) => {
      killListener = listener;
      return Promise.resolve({
        remove: () => {
          killListener = undefined;
          return Promise.resolve();
        },
      });
    },
  };
  return {
    plugin,
    protections,
    terminations,
    fireHardwareKill: () => act(() => {
      killListener?.({ trigger: "HardwareVolumeChord1s", teardownMs: 18 });
      return Promise.resolve();
    }),
  };
}

function caregiverRequests() {
  const queue = Effect.runSync(Queue.unbounded<RemoteHelpRequest>());
  return {
    stream: Stream.fromQueue(queue),
    request: (runtime: Runtime, mode: RemoteHelpRequest["mode"]) => act(() => runtime.runPromise(Effect.gen(function* () {
      const care = yield* CarePlatform;
      yield* Queue.offer(queue, { mode, by: "RemotePrimaryCaregiver" });
      yield* Stream.runHead(Stream.filter(care.changes, ({ remote }) => remote.phase === "AwaitingSeniorApproval" || remote.phase === "Countdown10s"));
    }))),
  };
}

it('Reach all six Home service cards past Page 3 while preserving Pages 1-3 and the left rail (spec/app/shell.md, "Story: Reach everyday tasks from Home")', async () => {
  const runtime = ManagedRuntime.make(application(undefined));
  await mount(runtime);
  const rail = page.getByRole("navigation", { name: "Rail" });
  await expect.element(rail.getByRole("button", { name: "Home", exact: true })).toBeVisible();
  await expect.element(rail.getByRole("button", { name: "Settings", exact: true })).toBeVisible();
  expect(rail.getByRole("button", { name: /Emergency|SOS|Family|Medications/i }).query()).toBeNull();

  await expect.element(page.getByRole("button", { name: "Page 1", exact: true })).toHaveAttribute("aria-current", "true");
  await expect.element(page.getByRole("button", { name: /^Internet\b/ })).toBeVisible();

  const next = page.getByRole("button", { name: "More apps" });
  await act(() => userEvent.click(next));
  await expect.element(page.getByRole("button", { name: "Page 2", exact: true })).toHaveAttribute("aria-current", "true");
  await expect.element(page.getByRole("button", { name: /^Files\b/ })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Passwords", exact: true })).not.toBeInTheDocument();

  await act(() => userEvent.click(next));
  await expect.element(page.getByRole("button", { name: "Page 3", exact: true })).toHaveAttribute("aria-current", "true");
  await expect.element(page.getByRole("button", { name: "Passwords", exact: true })).toBeVisible();
  await expect.element(page.getByRole("button", { name: /^Call Family\b/ })).not.toBeInTheDocument();

  await act(() => userEvent.click(next));
  await expect.element(page.getByRole("button", { name: /^Call Family\b/ })).toBeVisible();
  await expect.element(page.getByRole("button", { name: /^Medications\b/ })).toBeVisible();

  await act(() => userEvent.click(next));
  await expect.element(page.getByRole("button", { name: /^Rides & Groceries\b/ })).toBeVisible();
  await expect.element(page.getByRole("button", { name: /^Emergency Help\b/ })).toBeVisible();

  await act(() => userEvent.click(next));
  await expect.element(page.getByRole("button", { name: /^Music\b/ })).toBeVisible();
  await expect.element(page.getByRole("button", { name: /^Home & Concierge\b/ })).toBeVisible();
  expect(page.getByRole("button", { name: /Games & Music/i }).query()).toBeNull();
  expect(page.getByRole("button", { name: /Sleep Screen/i }).query()).toBeNull();

  await act(() => userEvent.click(page.getByRole("button", { name: /^Music\b/ })));
  await expect.element(page.getByRole("region", { name: "Music", exact: true })).toBeVisible();
  await expect.element(rail.getByRole("button", { name: "Home", exact: true })).not.toHaveAttribute("aria-current", "true");
  await act(() => userEvent.click(rail.getByRole("button", { name: "Volume", exact: true })));
  await expect.element(page.getByRole("button", { name: "Quieter", exact: true })).toBeVisible();
  expect(await pressHardwareBack()).toBe(true);
  await expect.element(page.getByRole("button", { name: "Quieter", exact: true })).not.toBeInTheDocument();
  await expect.element(page.getByRole("region", { name: "Music", exact: true })).toBeVisible();
  await expect.element(page.getByText("Not set up on this tablet yet")).toBeVisible();
  expect(page.getByRole("button", { name: "Play", exact: true }).query()).toBeNull();
  await act(() => userEvent.click(rail.getByRole("button", { name: "Home", exact: true })));
  await expect.element(page.getByRole("region", { name: "Music", exact: true })).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Page 1", exact: true })).toHaveAttribute("aria-current", "true");

  for (let step = 0; step < 4; step += 1) {
    await act(() => userEvent.click(next));
  }
  await act(() => userEvent.click(page.getByRole("button", { name: /^Emergency Help\b/ })));
  await expect.element(page.getByRole("region", { name: "Emergency Help", exact: true })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Call for Help (10s)" })));
  await expect.element(page.getByRole("button", { name: /Cancel Emergency/ })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: /Cancel Emergency/ })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Call 911 Now" })));
  await expect.element(page.getByRole("region", { name: "Emergency Help" }).getByText(/can’t open a phone dialer/)).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Call 911 Now" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Emergency Help" })));
  await expect.element(page.getByRole("alert")).toBeVisible();
  await expect.element(page.getByText(/Emergency Active/)).toBeVisible();

  await act(() => userEvent.click(rail.getByRole("button", { name: "Settings", exact: true })));
  await expect.element(page.getByRole("button", { name: "Close Settings", exact: true })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Open Emergency Help" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Open Emergency Help" })));
  await expect.element(page.getByRole("region", { name: "Emergency Help", exact: true })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Open Emergency Help" })).not.toBeInTheDocument();

  await act(() => userEvent.click(rail.getByRole("button", { name: "Settings", exact: true })));
  await expect.element(page.getByRole("button", { name: "Close Settings", exact: true })).toBeVisible();
  await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (machine) =>
    machine.send({ type: "changeLifecycle", lifecycle: "SleepDevice" }, sentBy("Host")))));
  await expect.element(page.getByRole("button", { name: "Wake Grace", exact: true })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Open Emergency Help" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Open Emergency Help" })));
  await expect.element(page.getByRole("button", { name: "Wake Grace", exact: true })).not.toBeInTheDocument();
  await expect.element(page.getByRole("region", { name: "Emergency Help", exact: true })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Open Emergency Help" })).not.toBeInTheDocument();
  const wsAfterBanner = await runtime.runPromise(Effect.flatMap(Workspaces, (machine) => machine.get()));
  expect(wsAfterBanner.device.readiness).toBe("Ready");
  expect(wsAfterBanner.device.surface).toBe("Home");

  await expect.element(page.getByRole("alert").getByRole("button", { name: "Call 911" })).toBeVisible();

  const snapEmergency = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(snapEmergency.emergency.phase).toBe("EmergencyActive");
  expect(snapEmergency.emergency.direct911Dialed).toBe(false);
  expect(snapEmergency.lastDial).toBe("unavailable");
  await act(() => userEvent.click(page.getByRole("button", { name: "End Emergency" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Emergency Help" })));

  for (let step = 0; step < 3; step += 1) {
    await act(() => userEvent.click(next));
  }
  await act(() => userEvent.click(page.getByRole("button", { name: /^Medications\b/ })));
  await expect.element(page.getByRole("region", { name: "Medications", exact: true })).toBeVisible();
  await expect.element(page.getByText("Not set up on this tablet yet")).toBeVisible();
  expect(page.getByRole("button", { name: "Mark Taken" }).query()).toBeNull();
  expect(page.getByRole("button", { name: "Snooze Check-In" }).element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  await act(() => userEvent.click(page.getByRole("button", { name: "Feeling Well" })));
  const snapMeds = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(snapMeds.wellness.checkInStatus).toBe("CheckInCompleted");
  expect(snapMeds.nonSamd.diagnosticOutputEverEmitted).toBe(false);
  expect(snapMeds.nonSamd.dosingOutputEverEmitted).toBe(false);

  for (const [surface, name] of [["CallFamily", "Call Family"], ["RidesAndGroceries", "Rides & Groceries"], ["HomeAndConcierge", "Home & Concierge"]] as const) {
    await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.openServiceSurface(surface))));
    await expect.element(page.getByRole("region", { name, exact: true })).toBeVisible();
    await expect.element(page.getByText("Not set up on this tablet yet")).toBeVisible();
    expect(page.getByRole("button", { name: /Video|Voice|Book|Place Order|Review Cart|Quote/ }).query()).toBeNull();
  }
});

it('SOS, hazards and 911 say only what was observed (spec/shared/emergencyResponse.md, "Story: Trigger unstoppable SOS with direct 911 fallback and BAA-gated dispatch")', async () => {
  let status = 200;
  let dialer: () => Promise<{ status: "opened" | "unavailable" }> = () => Promise.resolve({ status: "unavailable" });
  let dials = 0;
  const enclave = fakeEnclave(() => status);
  const privateView: PrivateViewPlugin = {
    ...fakePrivateView().plugin,
    dialEmergency: () => {
      dials += 1;
      return dialer();
    },
  };
  const requests = Effect.runSync(Queue.unbounded<RemoteHelpRequest>());
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: false, privateView, care: { enclave: enclave.client, remoteRequests: Stream.fromQueue(requests) },
  }));
  await mount(runtime);
  const snapshot = () => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  const open = () => act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.openServiceSurface("HomeAndConcierge"))));
  const help = page.getByRole("region", { name: "Emergency Help", exact: true });
  const call911 = help.getByRole("button", { name: "Call 911 Now" });

  await open();
  await act(() => userEvent.click(page.getByRole("region", { name: "Home & Concierge", exact: true }).getByRole("button", { name: "Emergency Help" })));
  await act(() => userEvent.click(help.getByRole("button", { name: "Gas Leak" })));
  await expect.element(help.getByText("Alert recorded. No one has answered yet.")).toBeVisible();
  await expect.element(help.getByText(/Gas leak: get outside/)).toBeVisible();
  await expect.element(help.getByText(/can’t open a phone dialer/)).toBeVisible();
  await expect.element(call911).toBeVisible();
  expect(enclave.bodies).toEqual([JSON.stringify({ action: "triggerSos" })]);
  expect(dials).toBe(1);
  expect((await snapshot()).emergency.direct911Dialed).toBe(false);
  expect(page.getByText(/Help is on the way|911 called/).query()).toBeNull();

  const uncovered = (button: Locator) => {
    const element = button.element();
    const { left, top, width, height } = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(left + width / 2, top + height / 2));
  };
  onTestFinished(() => page.viewport(1280, 800));
  for (const [width, height] of [[1024, 768], [800, 1280], [1280, 720]] as const) {
    await page.viewport(width, height);
    await expect.poll(() => [uncovered(help.getByRole("button", { name: "Close Emergency Help" })), uncovered(page.getByRole("alert").getByRole("button", { name: "Call 911" }))]).toEqual([true, true]);
  }
  await page.viewport(1280, 800);

  dialer = () => Promise.resolve({ status: "opened" });
  await act(() => userEvent.click(call911));
  await expect.element(help.getByText(/911 dialer opened/)).toBeVisible();
  await expect.element(call911).toBeVisible();
  await expect.poll(() => enclave.bodies.at(-1)).toBe(JSON.stringify({ action: "dial911", result: "DialerOpened", incidentId: 1 }));
  expect((await snapshot()).emergency.direct911Dialed).toBe(true);
  await act(() => userEvent.click(call911));
  await expect.poll(() => dials).toBe(3);

  await act(() => { Queue.offerUnsafe(requests, { mode: "ViewOnly", by: "RemotePrimaryCaregiver" }); return Promise.resolve(); });
  const approval = page.getByRole("dialog", { name: "Remote Help Request" });
  await act(() => userEvent.click(approval.getByRole("button", { name: "Call 911" })));
  await expect.poll(() => dials).toBe(4);
  await act(() => userEvent.click(approval.getByRole("button", { name: "Decline" })));

  await act(() => { Queue.offerUnsafe(requests, { mode: "ViewOnly", by: "RemotePrimaryCaregiver" }); return Promise.resolve(); });
  await act(() => userEvent.click(approval.getByRole("button", { name: "Approve Sharing" })));
  const stopSharing = page.getByRole("button", { name: "Stop Sharing" });
  await page.viewport(800, 1280);
  await expect.poll(() => [stopSharing, page.getByRole("alert").getByRole("button", { name: "Call 911" })].map(uncovered)).toEqual([true, true]);
  expect(stopSharing.element().getBoundingClientRect().top)
    .toBeGreaterThanOrEqual(document.querySelector("[data-emergency-senior-banner]")?.getBoundingClientRect().bottom ?? Infinity);
  await page.viewport(1280, 800);
  await act(() => userEvent.click(stopSharing));

  status = 503;
  await act(() => userEvent.click(help.getByRole("button", { name: "End Emergency" })));
  await expect.poll(() => enclave.bodies.at(-1)).toBe(JSON.stringify({ action: "resolve", incidentId: 1 }));
  expect((await snapshot()).emergency.direct911Dialed).toBe(false);
  await act(() => userEvent.click(help.getByRole("button", { name: "Close Emergency Help" })));
  const untold = page.getByText(/caregivers may still see the alert as active/);
  await expect.element(untold).toBeVisible();
  await open();
  await act(() => userEvent.click(page.getByRole("region", { name: "Home & Concierge", exact: true }).getByRole("button", { name: "Emergency Help" })));
  await expect.element(untold).toBeVisible();
  expect(uncovered(help.getByRole("button", { name: "Close Emergency Help" }))).toBe(true);
  await act(() => userEvent.click(page.getByRole("button", { name: "OK", exact: true })));
  await expect.element(untold).not.toBeInTheDocument();

  status = 503;
  dialer = () => Promise.reject(new Error("no dialer"));
  await act(() => userEvent.click(help.getByRole("button", { name: "Call for Help (10s)" })));
  await act(() => userEvent.click(help.getByRole("button", { name: "Send Now" })));
  await expect.element(help.getByText("Couldn’t reach help. Call 911.")).toBeVisible();
  await act(() => userEvent.click(call911));
  await expect.poll(() => dials).toBe(6);
  expect((await snapshot()).sosDelivery).not.toBe("Recorded");
  expect((await snapshot()).emergency.direct911Dialed).toBe(false);
  await expect.element(help.getByText("Couldn’t reach help. Call 911.")).toBeVisible();
  status = 200;
  await act(() => userEvent.click(help.getByRole("button", { name: "Try Alert Again" })));
  await expect.element(help.getByText("Alert recorded. No one has answered yet.")).toBeVisible();

  await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (machine) =>
    machine.send({ type: "chooseSettingsPage", page: "AboutSettings" }, sentBy("Person")))));
  await act(() => userEvent.click(page.getByRole("button", { name: "Clear browsing data" })));
  await expect.element(page.getByRole("dialog")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("alert").getByRole("button", { name: "Call 911" })));
  await expect.poll(() => dials).toBe(7);
});

it('Kill active and counting-down remote sessions under 150ms via StopSafeZonePill, hardware chord and local voice (spec/shared/remoteSession.md, "Story: Guarantee unstoppable sub-150ms local senior kill switches")', async () => {
  const privacy = fakePrivateView();
  const caregiver = caregiverRequests();
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, privateView: privacy.plugin, care: { remoteRequests: caregiver.stream } }));
  await mount(runtime);

  await expect.element(page.getByRole("button", { name: /Stop Sharing/ })).not.toBeInTheDocument();

  await caregiver.request(runtime, "ActiveTakeover");
  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.approveRemoteHelp("ActiveTakeover"))));

  const stopPill = page.getByRole("button", { name: "Stop Sharing" });
  await expect.element(stopPill).toBeVisible();
  await expect.element(stopPill).toHaveAttribute("data-safe-zone", "stop-sharing");
  await act(() => userEvent.click(stopPill));

  await expect.element(stopPill).not.toBeInTheDocument();
  const afterPill = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(afterPill.remote.phase).toBe("RemoteEnded");
  expect(afterPill.remote.killCount).toBe(1);
  expect(afterPill.remote.lastKillTeardownMs).toBeGreaterThan(0);
  expect(afterPill.remote.lastKillTeardownMs).toBeLessThan(150);
  expect(privacy.terminations).toEqual(["StopSafeZonePill"]);

  await caregiver.request(runtime, "ViewOnly");
  const voiceHandled = await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.handleLocalVoiceStop("Hey Grace, stop sharing"))));
  expect(voiceHandled).toBe(true);
  const afterVoice = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(afterVoice.remote.phase).toBe("RemoteEnded");
  expect(afterVoice.remote.killCount).toBe(2);
  expect(afterVoice.remote.lastKillTeardownMs).toBeLessThan(150);

  const managed = caregiverRequests();
  const managedRuntime = ManagedRuntime.make(application(undefined, undefined, {
    native: false, privateView: privacy.plugin,
    care: { remoteRequests: managed.stream, remoteSession: { ...afterVoice.remote, carePlan: "ManagedMemorySupport" } },
  }));
  await mount(managedRuntime);
  await managed.request(managedRuntime, "CoPilotPointer");
  await expect.element(page.getByRole("button", { name: /Stop Sharing/ })).toBeVisible();

  await privacy.fireHardwareKill();
  await expect.poll(async () => (await managedRuntime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).remote.phase).toBe("RemoteEnded");
  const afterChord = await managedRuntime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(afterChord.remote.killCount).toBe(3);
  expect(afterChord.remote.lastKillTeardownMs).toBe(18);
  expect(privacy.terminations).toEqual(["StopSafeZonePill", "LocalVoiceStopCommand"]);
});

it('Remote approval overlay, hardware-back, WakePort stop, and no invented quotes (spec/app/deviceKeys.md, "Story: Step back inside Grace before leaving")', async () => {
  const listeners = new Map<string, (value: unknown) => void>();
  const armedStates: boolean[] = [];
  const wake: WakePort = {
    status: () => Promise.resolve({ available: true, permitted: true }),
    requestPermission: () => Promise.resolve({ available: true, permitted: true }),
    configure: () => Promise.resolve(),
    setRemoteStopArmed: ({ active }) => {
      armedStates.push(active);
      return Promise.resolve();
    },
    chime: () => Promise.resolve(),
    addListener: (event, callback) => {
      listeners.set(event, callback);
      return Promise.resolve({
        remove: () => {
          listeners.delete(event);
          return Promise.resolve();
        },
      });
    },
  };
  const caregiver = caregiverRequests();
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, wake, care: { remoteRequests: caregiver.stream } }));
  await mount(runtime);

  const rail = page.getByRole("navigation", { name: "Rail" });
  await act(() => userEvent.click(rail.getByRole("button", { name: "Settings", exact: true })));
  await expect.element(page.getByRole("button", { name: "Close Settings", exact: true })).toBeVisible();

  await caregiver.request(runtime, "CoPilotPointer");
  const approvalDialog = page.getByRole("dialog", { name: "Remote Help Request" });
  await expect.element(approvalDialog).toBeVisible();
  await expect.poll(() => armedStates.includes(true)).toBe(true);
  const settingsBtn = document.querySelector<HTMLElement>('button[aria-label="Close Settings"]');
  expect(settingsBtn?.closest("[inert]")).not.toBeNull();
  const railEl = document.querySelector<HTMLElement>('nav[aria-label="Rail"]');
  expect(railEl?.closest("[inert]")).not.toBeNull();

  const approveBtn = approvalDialog.getByRole("button", { name: "Approve Sharing" }).element();
  if (approveBtn instanceof HTMLElement) approveBtn.focus();
  await act(() => userEvent.tab());
  expect(document.activeElement?.closest('[role="dialog"]')).not.toBeNull();
  await act(() => userEvent.tab());
  expect(document.activeElement?.closest("[inert]")).toBeNull();

  expect(await pressHardwareBack()).toBe(true);
  await expect.element(approvalDialog).not.toBeInTheDocument();
  const afterBackDecline = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(afterBackDecline.remote.phase).toBe("RemoteEnded");
  await expect.element(page.getByRole("button", { name: "Close Settings", exact: true })).toBeVisible();
  expect(document.querySelector<HTMLElement>('button[aria-label="Close Settings"]')?.closest("[inert]")).toBeNull();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Settings", exact: true })));

  await caregiver.request(runtime, "CoPilotPointer");
  await expect.element(approvalDialog).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Decline" })));
  await expect.element(approvalDialog).not.toBeInTheDocument();
  const afterDecline = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(afterDecline.remote.phase).toBe("RemoteEnded");

  await caregiver.request(runtime, "ViewOnly");
  await act(() => userEvent.click(page.getByRole("button", { name: "Approve Sharing" })));
  await expect.element(page.getByRole("button", { name: "Stop Sharing" })).toBeVisible();

  await act(() => {
    listeners.get("localVoiceStop")?.({ phrase: "Hey Grace, stop sharing" });
    return Promise.resolve();
  });
  await expect.poll(async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).remote.phase).toBe("RemoteEnded");

  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.openServiceSurface("HomeAndConcierge"))));
  await expect.element(page.getByRole("region", { name: "Home & Concierge", exact: true })).toBeVisible();
  expect(page.getByRole("button", { name: "Request Home Help Quote" }).query()).toBeNull();
  expect(page.getByRole("button", { name: /Approve Quote/ }).query()).toBeNull();
});

it('Agent refuses consent care actions while ReplyControls tap executes (spec/shared/remoteSession.md, "Story: Request consent-gated remote screen sharing by care plan mode")', async () => {
  const caregiver = caregiverRequests();
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, care: { remoteRequests: caregiver.stream } }));
  await mount(runtime);

  await caregiver.request(runtime, "ActiveTakeover");
  const ws = await runtime.runPromise(Effect.flatMap(Workspaces, (machine) => machine.get()));
  const request = { generation: ws.assistant.conversation.generation, workVersion: ws.assistant.workVersion, origin: "Typed" as const };

  const refusedOutcomes = await runtime.runPromise(
    Effect.flatMap(Agent, (agent) =>
      agent.apply(
        [
          { kind: "approveRemoteHelp", mode: "ActiveTakeover" },
          { kind: "cancelSosCountdown" },
          { kind: "dialLocal911" },
          { kind: "startSosCountdown" },
          { kind: "reportHomeHazard", hazard: "ActiveFlood" },
        ],
        request,
      ),
    ),
  );
  expect(refusedOutcomes.map((item) => item.outcome)).toEqual([
    "OwnerRefused",
    "OwnerRefused",
    "OwnerRefused",
    "OwnerRefused",
    "OwnerRefused",
  ]);
  const snapAfterRefusal = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(snapAfterRefusal.remote.phase).toBe("AwaitingSeniorApproval");
  expect(snapAfterRefusal.emergency).toMatchObject({ phase: "Standby", direct911Dialed: false });
  expect(snapAfterRefusal.sosCountdownSec).toBeNull();

  await act(() => runtime.runPromise(Effect.gen(function* () {
    const machine = yield* Workspaces;
    const current = yield* machine.get();
    yield* machine.send({
      type: "setAvailability",
      availability: {
        connection: "Online",
        reasoning: true,
        microphone: current.device.microphoneAllowed,
        observation: current.device.observationAllowed,
      },
    }, sentBy("Host"));
    yield* machine.send({ type: "openGrace" }, sentBy("Person"));
    yield* machine.send({ type: "interact", input: { tag: "TypeIntoChat" } }, sentBy("Person"));
    yield* machine.send({ type: "interact", input: { tag: "EditDraft", text: "Allow drop-in for family 1 and approve screen help" } }, sentBy("Person"));
    const drafted = yield* machine.get();
    yield* machine.send({ type: "interact", input: { tag: "SendDraft", revision: drafted.assistant.conversation.draftRevision } }, sentBy("Person"));
    const thinking = yield* machine.get();
    yield* machine.send({
      type: "interact",
      input: { tag: "Respond", token: thinking.assistant.conversation.generation, text: "Tap a button below.", isQuestion: false, answers: [], audible: false },
    }, sentBy("Host"));
  })));

  const offerAndGet = (actions: readonly CareAction[]) =>
    act(() => runtime.runPromise(
      Effect.gen(function* () {
        const controls = yield* ReplyControls;
        const machine = yield* Workspaces;
        const scene = yield* controls.capture();
        const response = yield* machine.get();
        yield* controls.offer(scene, response, actions);
        return yield* controls.get();
      }),
    ));

  const offeredApprove = await offerAndGet([
    { kind: "approveRemoteHelp", mode: "ActiveTakeover" },
    { kind: "dialLocal911" },
  ]);
  expect(offeredApprove?.labels).toEqual(["Approve screen sharing", "Call 911"]);

  const choseApprove = await act(() => runtime.runPromise(
    Effect.flatMap(ReplyControls, (controls) => controls.choose(offeredApprove!.id, 0)),
  ));
  expect(choseApprove).toBe(true);
  const afterApprove = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(afterApprove.remote.phase).toBe("RemoteActive");
  expect(afterApprove.remote.grantedMode).toBe("ActiveTakeover");

  const offered911 = await offerAndGet([{ kind: "dialLocal911" }]);
  const chose911 = await act(() => runtime.runPromise(Effect.flatMap(ReplyControls, (controls) => controls.choose(offered911!.id, 0))));
  expect(chose911).toBe(true);
  const after911 = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect([after911.emergency.phase, after911.emergency.direct911Dialed, after911.lastDial]).toEqual(["EmergencyActive", false, "unavailable"]);
  expect(careStep({ kind: "dialLocal911" }, after911).available).toBe(true);

  const snoozedSnap = await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snoozeMorningCheckIn())));
  expect(careStep({ kind: "morningCheckIn", mood: "Feeling Well" }, snoozedSnap).available).toBe(false);
  expect(careStep(
    { kind: "morningCheckIn", mood: "Feeling Well" },
    {
      ...snoozedSnap,
      wellness: { ...snoozedSnap.wellness, checkInStatus: "CheckInPrompted", checkInsToday: snoozedSnap.wellness.dailyCheckInCap },
    },
  ).available).toBe(true);
  const wsAfterTurn = await runtime.runPromise(Effect.flatMap(Workspaces, (machine) => machine.get()));
  const snoozedOutcome = await runtime.runPromise(
    Effect.flatMap(Agent, (agent) =>
      agent.apply(
        [{ kind: "morningCheckIn", mood: "Feeling Well" }],
        { generation: wsAfterTurn.assistant.conversation.generation, workVersion: wsAfterTurn.assistant.workVersion, origin: "Typed" },
      ),
    ),
  );
  expect(snoozedOutcome.map((item) => item.outcome)).toEqual(["OwnerRefused"]);
});
