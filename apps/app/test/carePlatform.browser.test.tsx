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
  const listeners = new Map<string, (event: never) => void>();
  const plugin: PrivateViewPlugin = {
    protect: (input) => {
      protections.push(input);
      return Promise.resolve();
    },
    terminateRemoteSession: ({ trigger }) => {
      terminations.push(trigger);
      return Promise.resolve({ teardownMs: 12 });
    },
    addListener: (event, listener) => {
      listeners.set(event, listener);
      return Promise.resolve({
        remove: () => {
          listeners.delete(event);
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
      const killListener = listeners.get("remoteKillSwitch") as ((event: RemoteKillSwitchEvent) => void) | undefined;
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

it('Reach all seven Home positions and real surfaces while keeping the left rail clean (spec/app/shell.md, "Story: Reach everyday tasks from Home")', async () => {
  const runtime = ManagedRuntime.make(application(undefined));
  await mount(runtime);
  const rail = page.getByRole("navigation", { name: "Rail" });
  await expect.element(rail.getByRole("button", { name: "Home", exact: true })).toBeVisible();
  await expect.element(rail.getByRole("button", { name: "Settings", exact: true })).toBeVisible();
  expect(rail.getByRole("button", { name: /Emergency|SOS|Family|Medications/i }).query()).toBeNull();

  await expect.element(page.getByRole("button", { name: "Page 1", exact: true })).toHaveAttribute("aria-current", "true");
  await expect.element(page.getByRole("button", { name: /^Internet\b/ })).toBeVisible();

  const homeStory = 'spec/app/shell.md, "Story: Reach everyday tasks from Home"';
  const next = page.getByRole("button", { name: "More apps", exact: true });
  const previous = page.getByRole("button", { name: "Previous page", exact: true });
  const cardFace = (name: RegExp) => page.getByRole("button", { name }).element().closest<HTMLElement>("[data-home-card]")!;
  const bounds = (name: RegExp) => cardFace(name).getBoundingClientRect();
  const first = bounds(/^Calendar\b/);
  const second = bounds(/^Email\b/);
  expect(second.left).toBeGreaterThan(first.right);
  const motion = getComputedStyle(cardFace(/^Email\b/));
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    expect(motion.transitionProperty).toBe("none");
  } else {
    expect(motion.transitionProperty).toContain("transform");
    expect(motion.transitionDuration).toBe("0.6s");
  }
  await expect.element(previous).not.toBeInTheDocument();
  for (const control of [next, page.getByRole("button", { name: "Page 2", exact: true })]) {
    await expect.element(control).toHaveAttribute("data-story", homeStory);
    await expect.element(control).toHaveAttribute("data-quint", "chooseHomePage");
  }
  await act(() => userEvent.click(next));
  await expect.element(page.getByRole("button", { name: "Page 2", exact: true })).toHaveAttribute("aria-current", "true");
  await expect.poll(() => Math.abs(bounds(/^Email\b/).left - first.left)).toBeLessThan(2);
  await expect.poll(() => Math.abs(bounds(/^Reminders\b/).left - second.left)).toBeLessThan(2);
  expect(page.getByRole("button", { name: /^Video calling\b/ }).query()).toBeNull();
  await expect.element(page.getByRole("button", { name: /^Reminders\b/ })).toBeVisible();

  await act(() => userEvent.click(next));
  await expect.element(page.getByRole("button", { name: "Page 3", exact: true })).toHaveAttribute("aria-current", "true");
  await expect.element(page.getByRole("button", { name: /^Photos\b/ })).toBeVisible();
  await expect.element(page.getByRole("button", { name: /^Music\b/ })).toBeVisible();
  await expect.element(page.getByRole("button", { name: /^Videos\b/ })).toBeVisible();

  await act(() => userEvent.click(next));
  await expect.element(page.getByRole("button", { name: "Page 4", exact: true })).toHaveAttribute("aria-current", "true");
  await expect.element(page.getByRole("button", { name: /^YouTube\b/ })).toBeVisible();
  await act(() => userEvent.click(next));
  await expect.element(page.getByRole("button", { name: "Page 5", exact: true })).toHaveAttribute("aria-current", "true");
  await expect.element(page.getByRole("button", { name: /^YouTube\b/ })).toBeVisible();
  await expect.element(page.getByRole("button", { name: /^TaskRabbit\b/ })).toBeVisible();
  await act(() => userEvent.click(next));
  await expect.element(page.getByRole("button", { name: "Page 6", exact: true })).toHaveAttribute("aria-current", "true");
  await expect.element(page.getByRole("button", { name: /^Documents\b/ })).toBeVisible();
  expect(page.getByRole("button", { name: /^Benefits\b/ }).query()).toBeNull();
  await expect.element(page.getByRole("button", { name: /^Rides\b/ })).toBeVisible();
  expect(page.getByRole("button", { name: /Emergency|SOS/i }).query()).toBeNull();

  await act(() => userEvent.click(next));
  await expect.element(page.getByRole("button", { name: "Page 7", exact: true })).toHaveAttribute("aria-current", "true");
  expect(page.getByRole("button", { name: /^Delivery\b/ }).query()).toBeNull();
  expect(page.getByRole("button", { name: /^Services\b/ }).query()).toBeNull();
  const passwords = page.getByRole("button", { name: /^Passwords\b/ });
  await expect.element(passwords).toBeVisible();
  await expect.element(passwords).toHaveAttribute("data-story", homeStory);
  await expect.element(passwords).toHaveAttribute("data-quint", "openSurface");
  await expect.poll(() => Math.abs(bounds(/^Passwords\b/).height - first.height)).toBeLessThan(2);
  await expect.poll(() => Math.abs(bounds(/^Passwords\b/).left - second.left)).toBeLessThan(2);
  await expect.element(next).not.toBeInTheDocument();
  await expect.element(previous).toHaveAttribute("data-story", homeStory);
  await expect.element(previous).toHaveAttribute("data-quint", "chooseHomePage");
  await act(() => userEvent.click(previous));
  await expect.element(page.getByRole("button", { name: "Page 6", exact: true })).toHaveAttribute("aria-current", "true");
  await expect.element(passwords).not.toBeInTheDocument();
  await expect.poll(() => Math.abs(bounds(/^Documents\b/).left - second.left)).toBeLessThan(2);

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 3", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: /^Music\b/ })));
  await expect.element(page.getByRole("region", { name: "Music", exact: true })).toBeVisible();
  await expect.element(rail.getByRole("button", { name: "Home", exact: true })).not.toHaveAttribute("aria-current", "true");
  await act(() => userEvent.click(rail.getByRole("button", { name: "Volume", exact: true })));
  await expect.element(page.getByRole("button", { name: "Quieter", exact: true })).toBeVisible();
  expect(await pressHardwareBack()).toBe(true);
  await expect.element(page.getByRole("button", { name: "Quieter", exact: true })).not.toBeInTheDocument();
  await expect.element(page.getByRole("region", { name: "Music", exact: true })).toBeVisible();
  await act(() => userEvent.click(rail.getByRole("button", { name: "Home", exact: true })));
  await expect.element(page.getByRole("region", { name: "Music", exact: true })).not.toBeInTheDocument();

  await act(() => userEvent.click(page.getByRole("button", { name: "Page 2", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: /^Reminders\b/ })));
  await expect.element(page.getByRole("region", { name: "Reminders", exact: true })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Feeling Well" })));
  const snapMeds = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(snapMeds.wellness.checkInStatus).toBe("CheckInCompleted");
  expect(snapMeds.nonSamd.diagnosticOutputEverEmitted).toBe(false);
  expect(snapMeds.nonSamd.dosingOutputEverEmitted).toBe(false);
});

it('Kill active and counting-down remote sessions under 150ms via StopSafeZonePill, hardware chord and local voice (spec/shared/calling.md, "Story: Stop sharing at once and keep talking")', async () => {
  const privacy = fakePrivateView();
  const caregiver = caregiverRequests();
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, privateView: privacy.plugin, care: { videoCallingEnabled: true, remoteControlEnabled: true, call: liveCallWithAnna, remoteRequests: caregiver.stream } }));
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
    care: { videoCallingEnabled: true, remoteControlEnabled: true, remoteRequests: managed.stream, call: { ...afterVoice.remote, managedPrimary: "anna" } },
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
  let saving = false;
  let wakeGeneration: number | null = null;
  const status = () => Promise.resolve({ available: true, permitted: true, saving });
  const wake: WakePort = {
    status,
    requestPermission: status,
    configure: ({ generation }) => { wakeGeneration = generation; return Promise.resolve(); },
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
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, wake, care: { videoCallingEnabled: true, remoteControlEnabled: true, call: liveCallWithAnna, remoteRequests: caregiver.stream } }));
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
  await act(() => userEvent.click(page.getByRole("button", { name: "Not now" })));
  await expect.element(approvalDialog).not.toBeInTheDocument();
  const afterDecline = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(afterDecline.remote.sharePhase).toBe("NotSharing");

  await caregiver.request(runtime);
  await act(() => userEvent.click(page.getByRole("button", { name: "Approve Sharing" })));
  await expect.element(page.getByRole("button", { name: "Stop Sharing" })).toBeVisible();

  // spec/app/wake.md, "Settings and the sleep screen say when wake detection is unavailable"; spec/shared/calling.md, "Story: Stop sharing at once and keep talking"
  await expect.poll(() => wakeGeneration).not.toBeNull();
  saving = true;
  await act(async () => { listeners.get("wakeStatus")?.(await status()); });
  await expect.poll(() => wakeGeneration).toBeNull();
  expect(armedStates.at(-1)).toBe(true);
  await act(() => {
    listeners.get("localVoiceStop")?.({ phrase: "Hey Grace, stop sharing" });
    return Promise.resolve();
  });
  await expect.poll(async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).remote.sharePhase).toBe("NotSharing");
  await expect.poll(() => armedStates.at(-1)).toBe(false);
  expect(wakeGeneration).toBeNull();

  await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (machine) =>
    machine.send({ type: "visit", destination: "Services" }, sentBy("Person")))));
  await expect.element(page.getByRole("region", { name: "Services", exact: true })).toBeVisible();
});

it('Agent refuses consent care actions while ReplyControls tap executes (spec/shared/calling.md, "Story: Help on the screen during a call")', async () => {
  const caregiver = caregiverRequests();
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, care: { videoCallingEnabled: true, remoteControlEnabled: true, call: liveCallWithAnna, remoteRequests: caregiver.stream } }));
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
  expect(careStep({ kind: "morningCheckIn", mood: "Feeling Well" }, snoozedSnap, Date.now()).available).toBe(false);
  expect(careStep(
    { kind: "morningCheckIn", mood: "Feeling Well" },
    {
      ...snoozedSnap,
      wellness: { ...snoozedSnap.wellness, checkInStatus: "CheckInPrompted", checkInsToday: snoozedSnap.wellness.dailyCheckInCap },
    },
    Date.now(),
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
