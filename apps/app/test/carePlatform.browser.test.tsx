// spec/app/shell.md, "Story: Reach everyday tasks from Home"; spec/app/deviceKeys.md, "Story: Step back inside Grace before leaving"; spec/shared/calling.md, "Story: Help on the screen during a call"; spec/shared/calling.md, "Story: Stop sharing at once and keep talking"; spec/shared/calling.md, "Story: Help on the screen during a call"; spec/platform/wellnessAndEnrichment.md, "Story: Offer senior-paced proactive daily check-ins respecting quiet hours, snooze and opt-out"
import { Effect, ManagedRuntime, Queue, Stream } from "effect";
import { act } from "react";
import { expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { Agent } from "../src/agent.vibe";
import { application } from "../src/app.vibe";
import { CarePlatform, type RemoteHelpRequest } from "../src/carePlatform.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import type { WakePort } from "../src/graceSpeechPlatform.ts";
import type { CareAction } from "../src/reply.schema.ts";
import { careStep, ReplyControls } from "../src/replyControls.vibe";
import type { PrivateViewKind, PrivateViewPlugin, RemoteKillSwitchEvent, RemoteKillTrigger } from "../src/surfacePlugin.ts";
import type { Runtime } from "../src/useApp.ts";
import { liveCallWithAnna } from "./liveCall.ts";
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
    request: (runtime: Runtime) => act(() => runtime.runPromise(Effect.gen(function* () {
      const care = yield* CarePlatform;
      yield* Queue.offer(queue, { who: "anna" });
      yield* Stream.runHead(Stream.filter(care.changes, ({ remote }) => remote.sharePhase === "ShareAsked" || remote.sharePhase === "ShareCountdown"));
    }))),
  };
}

it('Reach the five Home service cards past Page 3 while preserving Pages 1-3 and the left rail (spec/app/shell.md, "Story: Reach everyday tasks from Home")', async () => {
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
  await expect.element(page.getByRole("button", { name: /^Music\b/ })).toBeVisible();
  expect(page.getByRole("button", { name: /Emergency/i }).query()).toBeNull();

  await act(() => userEvent.click(next));
  await expect.element(page.getByRole("button", { name: /^Home & Concierge\b/ })).toBeVisible();
  expect(page.getByRole("button", { name: /Games & Music/i }).query()).toBeNull();
  expect(page.getByRole("button", { name: /Sleep Screen/i }).query()).toBeNull();
  await act(() => userEvent.click(page.getByRole("button", { name: "Page 5", exact: true })));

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

it('Kill active and counting-down remote sessions under 150ms via StopSafeZonePill, hardware chord and local voice (spec/shared/calling.md, "Story: Stop sharing at once and keep talking")', async () => {
  const privacy = fakePrivateView();
  const caregiver = caregiverRequests();
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, privateView: privacy.plugin, care: { call: liveCallWithAnna, remoteRequests: caregiver.stream } }));
  await mount(runtime);

  await expect.element(page.getByRole("button", { name: /Stop Sharing/ })).not.toBeInTheDocument();

  await caregiver.request(runtime);
  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.approveRemoteHelp())));

  const stopPill = page.getByRole("button", { name: "Stop Sharing" });
  await expect.element(stopPill).toBeVisible();
  await expect.element(stopPill).toHaveAttribute("data-safe-zone", "stop-sharing");
  await act(() => userEvent.click(stopPill));

  await expect.element(stopPill).not.toBeInTheDocument();
  const afterPill = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(afterPill.remote.sharePhase).toBe("NotSharing");
  expect(afterPill.remote.killCount).toBe(1);
  expect(afterPill.remote.lastKillTeardownMs).toBeGreaterThan(0);
  expect(afterPill.remote.lastKillTeardownMs).toBeLessThan(150);
  expect(privacy.terminations).toEqual(["StopSafeZonePill"]);

  await caregiver.request(runtime);
  const voiceHandled = await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.handleLocalVoiceStop("Hey Grace, stop sharing"))));
  expect(voiceHandled).toBe(true);
  const afterVoice = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(afterVoice.remote.sharePhase).toBe("NotSharing");
  expect(afterVoice.remote.killCount).toBe(2);
  expect(afterVoice.remote.lastKillTeardownMs).toBeLessThan(150);

  const managed = caregiverRequests();
  const managedRuntime = ManagedRuntime.make(application(undefined, undefined, {
    native: false, privateView: privacy.plugin,
    care: { remoteRequests: managed.stream, call: { ...afterVoice.remote, managedPrimary: "anna" } },
  }));
  await mount(managedRuntime);
  await managed.request(managedRuntime);
  await expect.element(page.getByRole("button", { name: /Stop Sharing/ })).toBeVisible();

  await privacy.fireHardwareKill();
  await expect.poll(async () => (await managedRuntime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).remote.sharePhase).toBe("NotSharing");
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
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, wake, care: { call: liveCallWithAnna, remoteRequests: caregiver.stream } }));
  await mount(runtime);

  const rail = page.getByRole("navigation", { name: "Rail" });
  await act(() => userEvent.click(rail.getByRole("button", { name: "Settings", exact: true })));
  await expect.element(page.getByRole("button", { name: "Close Settings", exact: true })).toBeVisible();

  await caregiver.request(runtime);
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
  expect(afterBackDecline.remote.sharePhase).toBe("NotSharing");
  await expect.element(page.getByRole("button", { name: "Close Settings", exact: true })).toBeVisible();
  expect(document.querySelector<HTMLElement>('button[aria-label="Close Settings"]')?.closest("[inert]")).toBeNull();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Settings", exact: true })));

  await caregiver.request(runtime);
  await expect.element(approvalDialog).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Decline" })));
  await expect.element(approvalDialog).not.toBeInTheDocument();
  const afterDecline = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(afterDecline.remote.sharePhase).toBe("NotSharing");

  await caregiver.request(runtime);
  await act(() => userEvent.click(page.getByRole("button", { name: "Approve Sharing" })));
  await expect.element(page.getByRole("button", { name: "Stop Sharing" })).toBeVisible();

  await act(() => {
    listeners.get("localVoiceStop")?.({ phrase: "Hey Grace, stop sharing" });
    return Promise.resolve();
  });
  await expect.poll(async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).remote.sharePhase).toBe("NotSharing");

  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.openServiceSurface("HomeAndConcierge"))));
  await expect.element(page.getByRole("region", { name: "Home & Concierge", exact: true })).toBeVisible();
  expect(page.getByRole("button", { name: "Request Home Help Quote" }).query()).toBeNull();
  expect(page.getByRole("button", { name: /Approve Quote/ }).query()).toBeNull();
});

it('Agent refuses consent care actions while ReplyControls tap executes (spec/shared/calling.md, "Story: Help on the screen during a call")', async () => {
  const caregiver = caregiverRequests();
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, care: { call: liveCallWithAnna, remoteRequests: caregiver.stream } }));
  await mount(runtime);

  await caregiver.request(runtime);
  const ws = await runtime.runPromise(Effect.flatMap(Workspaces, (machine) => machine.get()));
  const request = { generation: ws.assistant.conversation.generation, workVersion: ws.assistant.workVersion, origin: "Typed" as const };

  const refusedOutcomes = await runtime.runPromise(
    Effect.flatMap(Agent, (agent) =>
      agent.apply(
        [
          { kind: "approveRemoteHelp" },
        ],
        request,
      ),
    ),
  );
  expect(refusedOutcomes.map((item) => item.outcome)).toEqual(["OwnerRefused"]);
  const snapAfterRefusal = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(snapAfterRefusal.remote.sharePhase).toBe("ShareAsked");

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

  const offeredApprove = await offerAndGet([{ kind: "approveRemoteHelp" }]);
  expect(offeredApprove?.labels).toEqual(["Approve screen sharing"]);

  const choseApprove = await act(() => runtime.runPromise(
    Effect.flatMap(ReplyControls, (controls) => controls.choose(offeredApprove!.id, 0)),
  ));
  expect(choseApprove).toBe(true);
  const afterApprove = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(afterApprove.remote.sharePhase).toBe("Sharing");
  expect(afterApprove.remote.viewers).toEqual(["anna"]);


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
