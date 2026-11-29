// spec/app/shell.md, "Story: Reach everyday tasks from Home"; spec/app/deviceKeys.md, "Story: Step back inside Grace before leaving"; spec/shared/remoteSession.md, "Story: Request consent-gated remote screen sharing by care plan mode"; spec/shared/remoteSession.md, "Story: Guarantee unstoppable sub-150ms local senior kill switches"; spec/shared/remoteSession.md, "Story: Enforce hardware FLAG_SECURE redaction, stale-tap rejection, and safe-zone exclusion"; spec/shared/emergencyResponse.md, "Story: Issue 15-minute Emergency Medical Break-Glass strictly barred from vault and billing"; spec/concierge/medicationsAndRefills.md, "Story: Track verified medication schedules, adherence and non-SaMD drug lookups"; spec/concierge/homeServices.md, "Trusted Pros are checked before Google Places New and address stays withheld until caregiver approval"; spec/platform/wellnessAndEnrichment.md, "Story: Toggle enrichment modules and enforce ManagedMemorySupport Layout Stability Lock"
import { Effect, ManagedRuntime } from "effect";
import { act } from "react";
import { expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { Agent } from "../src/agent.vibe";
import { application } from "../src/app.vibe";
import { CarePlatform } from "../src/carePlatform.vibe";
import type { WakePort } from "../src/graceSpeechPlatform.ts";
import type { CareAction } from "../src/reply.schema.ts";
import { careStep, ReplyControls } from "../src/replyControls.vibe";
import type { PrivateViewKind, PrivateViewPlugin, RemoteKillSwitchEvent, RemoteKillTrigger } from "../src/surfacePlugin.ts";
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
  const playButtons = page.getByRole("button", { name: "Play", exact: true });
  await act(() => userEvent.click(playButtons.nth(2)));
  const snapAfterMusic = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(snapAfterMusic.wellness.activeModuleOpen).toBe(true);
  expect(snapAfterMusic.activeMusicStation).toBe("Classic Short Stories");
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
  await act(() => userEvent.click(page.getByRole("button", { name: "Share Medical Info (15 min)" })));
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
    machine.send({ type: "changeLifecycle", lifecycle: "SleepDevice" }, "Host"))));
  await expect.element(page.getByRole("button", { name: "Wake Grace", exact: true })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Open Emergency Help" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Open Emergency Help" })));
  await expect.element(page.getByRole("button", { name: "Wake Grace", exact: true })).not.toBeInTheDocument();
  await expect.element(page.getByRole("region", { name: "Emergency Help", exact: true })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Open Emergency Help" })).not.toBeInTheDocument();
  const wsAfterBanner = await runtime.runPromise(Effect.flatMap(Workspaces, (machine) => machine.get()));
  expect(wsAfterBanner.device.readiness).toBe("Ready");
  expect(wsAfterBanner.device.surface).toBe("Home");

  const snapEmergency = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(snapEmergency.emergency.phase).toBe("EmergencyActive");
  expect(snapEmergency.emergency.breakGlassActive).toBe(true);
  expect(snapEmergency.breakGlass).toEqual({
    medicalProfile: true,
    dnrPolst: true,
    passwordVault: false,
    billPayFinancial: false,
  });
  await act(() => userEvent.click(page.getByRole("button", { name: "End Emergency" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Emergency Help" })));

  for (let step = 0; step < 3; step += 1) {
    await act(() => userEvent.click(next));
  }
  await act(() => userEvent.click(page.getByRole("button", { name: /^Medications\b/ })));
  await expect.element(page.getByRole("region", { name: "Medications", exact: true })).toBeVisible();
  expect(page.getByRole("button", { name: "Read Pharmacy Label" }).element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  expect(page.getByRole("button", { name: "Snooze Check-In" }).element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  await act(() => userEvent.click(page.getByRole("button", { name: "Mark Taken" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Request Refill" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Feeling Well" })));
  const snapMeds = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(snapMeds.medications.doseStatus).toBe("DoseTaken");
  expect(snapMeds.medications.refillStatus).toBe("RefillRequested");
  expect(snapMeds.wellness.checkInStatus).toBe("CheckInCompleted");
  expect(snapMeds.nonSamd.diagnosticOutputEverEmitted).toBe(false);
  expect(snapMeds.nonSamd.dosingOutputEverEmitted).toBe(false);
});

it('Kill active and counting-down remote sessions under 150ms via StopSafeZonePill, hardware chord and local voice (spec/shared/remoteSession.md, "Story: Guarantee unstoppable sub-150ms local senior kill switches")', async () => {
  const privacy = fakePrivateView();
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, privateView: privacy.plugin }));
  await mount(runtime);

  await expect.element(page.getByRole("button", { name: /Stop Sharing/ })).not.toBeInTheDocument();

  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) =>
    Effect.andThen(care.requestRemoteHelp("ActiveTakeover"), care.approveRemoteHelp("ActiveTakeover")))));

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

  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) =>
    Effect.andThen(care.configureRemoteCarePlan("ManagedMemorySupport"), care.requestRemoteHelp("CoPilotPointer")))));
  await expect.element(page.getByRole("button", { name: /Stop Sharing/ })).toBeVisible();

  await privacy.fireHardwareKill();
  await expect.poll(async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).remote.phase).toBe("RemoteEnded");
  const afterChord = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(afterChord.remote.killCount).toBe(2);
  expect(afterChord.remote.lastKillTeardownMs).toBe(18);
  expect(privacy.terminations).toEqual(["StopSafeZonePill"]);

  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.requestRemoteHelp("ViewOnly"))));
  const voiceHandled = await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.handleLocalVoiceStop("Hey Grace, stop sharing"))));
  expect(voiceHandled).toBe(true);
  const afterVoice = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(afterVoice.remote.phase).toBe("RemoteEnded");
  expect(afterVoice.remote.killCount).toBe(3);
  expect(afterVoice.remote.lastKillTeardownMs).toBeLessThan(150);
});

it('Remote approval overlay, hardware-back, WakePort stop, and quote gate (spec/app/deviceKeys.md, "Story: Step back inside Grace before leaving")', async () => {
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
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, wake }));
  await mount(runtime);

  const rail = page.getByRole("navigation", { name: "Rail" });
  await act(() => userEvent.click(rail.getByRole("button", { name: "Settings", exact: true })));
  await expect.element(page.getByRole("button", { name: "Close Settings", exact: true })).toBeVisible();

  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.requestRemoteHelp("CoPilotPointer"))));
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

  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.requestRemoteHelp("CoPilotPointer"))));
  await expect.element(approvalDialog).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Decline" })));
  await expect.element(approvalDialog).not.toBeInTheDocument();
  const afterDecline = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(afterDecline.remote.phase).toBe("RemoteEnded");

  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.requestRemoteHelp("ViewOnly"))));
  await act(() => userEvent.click(page.getByRole("button", { name: "Approve Sharing" })));
  await expect.element(page.getByRole("button", { name: "Stop Sharing" })).toBeVisible();

  await act(() => {
    listeners.get("localVoiceStop")?.({ phrase: "Hey Grace, stop sharing" });
    return Promise.resolve();
  });
  await expect.poll(async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).remote.phase).toBe("RemoteEnded");

  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.openServiceSurface("HomeAndConcierge"))));
  await expect.element(page.getByRole("region", { name: "Home & Concierge", exact: true })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Request Home Help Quote" })));
  await expect.element(page.getByText(/Waiting for caregiver approval/i)).toBeVisible();
  expect(page.getByRole("button", { name: /Approve Quote/ }).query()).toBeNull();
});

it('Agent refuses consent care actions while ReplyControls tap executes (spec/shared/remoteSession.md, "Story: Request consent-gated remote screen sharing by care plan mode")', async () => {
  const runtime = ManagedRuntime.make(application(undefined));
  await mount(runtime);

  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.requestRemoteHelp("ActiveTakeover"))));
  const ws = await runtime.runPromise(Effect.flatMap(Workspaces, (machine) => machine.get()));
  const request = { generation: ws.assistant.conversation.generation, workVersion: ws.assistant.workVersion, origin: "Typed" as const };

  const refusedOutcomes = await runtime.runPromise(
    Effect.flatMap(Agent, (agent) =>
      agent.apply(
        [
          { kind: "approveRemoteHelp", mode: "ActiveTakeover" },
          { kind: "manageDropIn", member: "family1", allow: true },
          { kind: "dialLocal911" },
          { kind: "startSosCountdown" },
          { kind: "ringFamily", member: "primary", media: "VideoCall" },
          { kind: "toggleEnrichment", module: "GamesModule", enable: false },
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
    "OwnerRefused",
  ]);
  const snapAfterRefusal = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(snapAfterRefusal.remote.phase).toBe("AwaitingSeniorApproval");
  expect(snapAfterRefusal.call.dropInConsentedIds).not.toContain("family1");
  expect(snapAfterRefusal.emergency.direct911Dialed).toBe(false);
  expect(snapAfterRefusal.sosCountdownSec).toBeNull();
  expect(snapAfterRefusal.call.phase).toBe("CallIdle");
  expect(snapAfterRefusal.wellness.gamesEnabled).toBe(true);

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
    }, "Host");
    yield* machine.send({ type: "openGrace" }, "Person");
    yield* machine.send({ type: "interact", input: { tag: "TypeIntoChat" } }, "Person");
    yield* machine.send({ type: "interact", input: { tag: "EditDraft", text: "Allow drop-in for family 1 and approve screen help" } }, "Person");
    const drafted = yield* machine.get();
    yield* machine.send({ type: "interact", input: { tag: "SendDraft", revision: drafted.assistant.conversation.draftRevision } }, "Person");
    const thinking = yield* machine.get();
    yield* machine.send({
      type: "interact",
      input: { tag: "Respond", token: thinking.assistant.conversation.generation, text: "Tap a button below.", isQuestion: false, answers: [], audible: false },
    }, "Host");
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
    { kind: "manageDropIn", member: "family1", allow: true },
  ]);
  expect(offeredApprove?.labels).toEqual(["Approve screen sharing", "Allow Drop-In from Family Member 1"]);

  const choseApprove = await act(() => runtime.runPromise(
    Effect.flatMap(ReplyControls, (controls) => controls.choose(offeredApprove!.id, 0)),
  ));
  expect(choseApprove).toBe(true);
  const afterApprove = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(afterApprove.remote.phase).toBe("RemoteActive");
  expect(afterApprove.remote.grantedMode).toBe("ActiveTakeover");

  const offeredDropIn = await offerAndGet([{ kind: "manageDropIn", member: "family1", allow: true }]);
  const choseDropIn = await act(() => runtime.runPromise(
    Effect.flatMap(ReplyControls, (controls) => controls.choose(offeredDropIn!.id, 0)),
  ));
  expect(choseDropIn).toBe(true);
  const afterGrant = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(afterGrant.call.dropInConsentedIds).toContain("family1");

  const afterIdempotentRetry = await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.setDropInConsent("family1", true))));
  expect(afterIdempotentRetry.call.dropInConsentedIds).toContain("family1");
  const afterExplicitRevoke = await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.setDropInConsent("family1", false))));
  expect(afterExplicitRevoke.call.dropInConsentedIds).not.toContain("family1");

  const snoozedSnap = await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snoozeMorningCheckIn())));
  expect(careStep({ kind: "morningCheckIn", mood: "Feeling Well" }, snoozedSnap).available).toBe(false);
  expect(careStep(
    { kind: "morningCheckIn", mood: "Feeling Well" },
    {
      ...snoozedSnap,
      wellness: { ...snoozedSnap.wellness, checkInStatus: "CheckInPrompted", checkInsToday: snoozedSnap.wellness.dailyCheckInCap },
    },
  ).available).toBe(true);
  expect(careStep({ kind: "toggleEnrichment", module: "AudiobooksAndPodcastsModule", enable: false }, snoozedSnap).available).toBe(false);
  expect(careStep(
    { kind: "toggleEnrichment", module: "AudiobooksAndPodcastsModule", enable: true },
    { ...snoozedSnap, wellness: { ...snoozedSnap.wellness, carePlan: "ManagedMemorySupport", audiobooksEnabled: false } },
  ).available).toBe(false);
  expect(careStep(
    { kind: "toggleEnrichment", module: "AudiobooksAndPodcastsModule", enable: false },
    { ...snoozedSnap, wellness: { ...snoozedSnap.wellness, carePlan: "IndependentTier" } },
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
