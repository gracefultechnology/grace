// spec/companion/index.md, "Story: Be in a call with Margaret from my phone"; spec/shared/calling.md, "Story: Answer a call"; spec/shared/calling.md, "Story: Help on the screen during a call"; spec/shared/calling.md, "Story: Stop sharing at once and keep talking"
import type { LiveKitClientOptions, LiveKitRoomSession, LiveKitSessionState } from "@repo/shared";
import { Effect, Exit, Layer, Schema, Scope } from "effect";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, onTestFinished } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Schemas as CompanionSchemas } from "../gen/companion.effect.vibe";
import { Schemas as CallingSchemas } from "../gen/shared__calling.effect.vibe";
import { App } from "../src/App.tsx";
import { testSender } from "../src/actors.auth.vibe";
import {
  CallMediaStore,
  CallingMachine,
  CareCircleMachine,
  CompanionSession,
  CompanionShell,
  createCompanionRuntime,
  TodayDigestMachine,
  type CompanionOptions,
  type CompanionRuntime,
} from "../src/companion.vibe";
import { pollCallingWhileActive } from "../src/domains/calling.vibe";
import {
  EnclaveClient,
  type EnclaveCallingActionPayload,
  type EnclaveCallingSnapshot,
} from "../src/enclaveClient.vibe";
import { replaceLiveKitConnector } from "../src/livekitMedia.ts";
import { primeCompanion } from "../src/useCompanion.ts";
import { connectedAs, permissiveNativeBridge } from "./nativeBridge.fixture.ts";
import "../src/main.css";

interface FakeLiveKitController {
  readonly options: LiveKitClientOptions;
  readonly mediaCalls: Array<{ readonly microphone: boolean; readonly camera: boolean }>;
  readonly publishedData: string[];
  disconnected: boolean;
  setState: (next: LiveKitSessionState) => void;
}

function makeCanvasStream(): { readonly stream: MediaStream; readonly track: MediaStreamTrack } {
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext("2d");
  if (ctx !== null) {
    ctx.fillRect(0, 0, 16, 16);
  }
  const stream = canvas.captureStream(1);
  const track = stream.getVideoTracks()[0];
  if (track === undefined) throw new Error("Expected canvas video track");
  onTestFinished(() => {
    for (const t of stream.getTracks()) t.stop();
  });
  return { stream, track };
}

function installFakeLiveKit(options: { readonly initialState?: LiveKitSessionState; readonly publishOk?: boolean } = {}) {
  const controllers: FakeLiveKitController[] = [];
  const restore = replaceLiveKitConnector((clientOptions) => {
    let state: LiveKitSessionState = options.initialState ?? "connecting";
    const mediaCalls: Array<{ readonly microphone: boolean; readonly camera: boolean }> = [];
    const publishedData: string[] = [];
    const controller: FakeLiveKitController = {
      options: clientOptions,
      mediaCalls,
      publishedData,
      disconnected: false,
      setState: (next) => {
        state = next;
        clientOptions.onStateChange?.(next);
      },
    };
    controllers.push(controller);
    clientOptions.onStateChange?.(state);
    const session: LiveKitRoomSession = {
      url: clientOptions.connection.url,
      wsUrl: clientOptions.connection.url,
      roomName: clientOptions.connection.roomName,
      state: () => state,
      attachElements: () => undefined,
      setMediaEnabled: (microphone, camera) => {
        mediaCalls.push({ microphone, camera });
      },
      setScreenShareEnabled: () => Promise.resolve(),
      publishControlData: (payload) => {
        const text = typeof payload === "string" ? payload : new TextDecoder().decode(payload);
        publishedData.push(text);
        return Promise.resolve(options.publishOk ?? true);
      },
      getRemoteTracks: () => [],
      disconnect: () => {
        controller.disconnected = true;
        state = "disconnected";
      },
    };
    return session;
  });
  onTestFinished(restore);
  return controllers;
}

function makeCallingEnclave(overrides: {
  readonly fetchCalling?: () => EnclaveCallingSnapshot;
  readonly onSyncCalling?: (payload: EnclaveCallingActionPayload) => EnclaveCallingSnapshot | void;
} = {}) {
  const defaultLivekit = {
    url: "wss://livekit.grace.example",
    roomName: "room-margaret",
    token: "lk-test-tok",
  };
  return Layer.succeed(EnclaveClient, {
    appendAudit: () => Effect.void,
    fetchAuditChain: () => Effect.succeed([]),
    fetchAuditChainDetails: () =>
      Effect.succeed({ records: [], verified: true, retentionMinDays: 2190, headHashHex: "hash0" }),
    changeCarePlan: () => Effect.void,
    fetchCircle: () => Effect.succeed({ householdId: "household-1", carePlan: "Independent", members: [] }),
    syncCircleAction: () => Effect.void,
    lookupInvite: (code) =>
      Effect.succeed({
        code,
        inviteToken: `tok-${code}`,
        inviteId: `inv-${code}`,
        householdId: "household-1",
        invitedBy: "Susan",
        firstName: "Margaret",
        memberId: "primary",
        role: "PrimaryCaregiver",
        grants: Schema.decodeUnknownSync(CompanionSchemas.ValidGrants)({
          call: true,
          screen: true,
          help: true,
          calendar: true,
          alerts: true,
        }),
      }),
    syncPairing: () => Effect.void,
    fetchDigest: () =>
      Effect.succeed({
        householdId: "household-1",
        revision: 1,
        seniorName: "Margaret",
        online: true,
        batteryPct: 88,
        data: {},
      }),
    fetchCalendar: () => Effect.succeed({ householdId: "household-1", revision: 1, data: {} }),
    syncCalendar: () => Effect.void,
    fetchReminders: () => Effect.succeed([]),
    syncReminders: () => Effect.void,
    fetchCalling: () =>
      Effect.sync(() => overrides.fetchCalling?.() ?? { householdId: "household-1", state: undefined }),
    syncCalling: (payload) =>
      Effect.sync(() => {
        const custom = overrides.onSyncCalling?.(payload);
        return custom ?? { householdId: "household-1", state: undefined, livekit: defaultLivekit };
      }),
    fetchDocuments: () => Effect.succeed([]),
    syncDocumentSwitches: () => Effect.void,
    syncNotifications: () => Effect.void,
    registerPushToken: () => Effect.void,
    syncMedia: (payload) => Effect.succeed({ id: "data" in payload ? payload.data.id : payload.id, tabletReported: false }),
    syncRide: () => Effect.void,
    syncDelivery: () => Effect.void,
    syncHomeService: () => Effect.void,
    syncBillDecision: () => Effect.void,
    syncMedications: () => Effect.void,
    fetchEnclaveHealth: () => Effect.succeed({ status: "ok", zoneMode: "two-zone-hipaa", rlsEnforced: true }),
    fetchB2bQuestionnaire: () =>
      Effect.succeed({ product: "Grace", nonSamd: true, zoneMode: "two-zone-hipaa", wormRetentionDays: 2190, items: [] }),
    fetchConciergeVoice: () => Effect.succeed({ phase: "Idle" }),
    syncConciergeVoice: () => Effect.succeed({ ok: true }),
    simulateCarrierInbound: () => Effect.succeed({ ok: true, rejected: true, coldInboundRejected: 1 }),
    fetchHumanDesk: () =>
      Effect.succeed({ householdId: "household-1", state: { fido2Verified: true, vdiVerified: true, jitGranted: true } }),
    syncHumanDesk: () => Effect.succeed({ ok: true }),
    shredHousehold: () => Effect.succeed({ hdekStatus: "HdekDestroyed", wormAuditPreserved: true }),
  });
}

async function enableVideoCallingForTest(runtime: CompanionRuntime) {
  await runtime.runPromise(
    Effect.flatMap(CallingMachine, (m) =>
      Effect.flatMap(m.get(), (state) =>
        state.videoCallingEnabled
          ? Effect.void
          : m.send({ type: "syncVideoCallingEnabled", on: true }, testSender("CallServer")),
      ),
    ),
  );
}

async function mountCalling(options: CompanionOptions = {}) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const runtime = createCompanionRuntime({
    bridge: permissiveNativeBridge(),
    session: connectedAs("PrimaryCaregiver"),
    enclaveLayer: makeCallingEnclave(),
    videoCallingEnabled: true,
    ...options,
  });
  await enableVideoCallingForTest(runtime);
  await runtime.runPromise(
    Effect.flatMap(TodayDigestMachine, (m) =>
      m.send({ type: "renameSeniorProfile", nextName: "Margaret" }, testSender("SeniorOwner")),
    ),
  );
  const primed = await primeCompanion(runtime);
  const root = createRoot(container);
  await act(() => {
    root.render(<App companion={primed} />);
    return Promise.resolve();
  });
  onTestFinished(async () => {
    await act(() => {
      root.unmount();
      return Promise.resolve();
    });
    container.remove();
    await runtime.dispose();
  });
  return runtime;
}

async function answerIncomingLiveCall(runtime: CompanionRuntime) {
  await runtime.runPromise(
    Effect.flatMap(CallingMachine, (m) =>
      m.send(
        {
          type: "placeCall",
          callee: "susan",
          wantsScreen: false,
          privateContext: Schema.decodeUnknownSync(CallingSchemas.SecretCallContext)("hi"),
        },
        testSender("Tablet"),
      ),
    ),
  );
  await expect.element(page.getByRole("button", { name: "Answer" })).toBeVisible();
  await page.getByRole("button", { name: "Answer" }).click();
  await expect.element(page.getByText("On a video call with Margaret")).toBeVisible();
}

// spec/companion/index.md, "Story: Be in a call with Margaret from my phone"; spec/shared/calling.md, "Story: Answer a call"
it("CallFacesStage renders up to 4 remote video tiles, self-view from onLocalVideoTrack, and forwards mute/camera toggles", async () => {
  const sessions = installFakeLiveKit();
  const runtime = await mountCalling();
  await answerIncomingLiveCall(runtime);

  expect(sessions).toHaveLength(1);
  const session = sessions[0];
  if (session === undefined) throw new Error("Expected LiveKit session");
  expect(session.options.microphoneEnabled).toBe(true);
  expect(session.options.cameraEnabled).toBe(true);

  const local = makeCanvasStream();
  const senior = makeCanvasStream();
  const david = makeCanvasStream();
  const lily = makeCanvasStream();
  const graceHelp = makeCanvasStream();
  const extra = makeCanvasStream();

  await act(() => {
    session.setState("connected");
    session.options.onLocalVideoTrack?.(local.track, local.stream);
    session.options.onRemoteParticipantTrack?.({
      participantIdentity: "senior",
      trackSid: "tr-senior",
      kind: "video",
      source: "camera",
      track: senior.track,
      stream: senior.stream,
    });
    session.options.onRemoteParticipantTrack?.({
      participantIdentity: "david",
      trackSid: "tr-david",
      kind: "video",
      source: "camera",
      track: david.track,
      stream: david.stream,
    });
    session.options.onRemoteParticipantTrack?.({
      participantIdentity: "lily",
      trackSid: "tr-lily",
      kind: "video",
      source: "camera",
      track: lily.track,
      stream: lily.stream,
    });
    session.options.onRemoteParticipantTrack?.({
      participantIdentity: "graceHelp",
      trackSid: "tr-grace",
      kind: "video",
      source: "camera",
      track: graceHelp.track,
      stream: graceHelp.stream,
    });
    session.options.onRemoteParticipantTrack?.({
      participantIdentity: "extra-person",
      trackSid: "tr-extra",
      kind: "video",
      source: "camera",
      track: extra.track,
      stream: extra.stream,
    });
    return Promise.resolve();
  });

  const tileGrid = document.querySelector("[data-call-tiles]");
  expect(tileGrid?.getAttribute("data-call-tiles")).toBe("4");
  const tiles = Array.from(document.querySelectorAll("[data-call-tile]")).map((el) =>
    el.getAttribute("data-call-tile"),
  );
  expect(tiles).toEqual(["senior", "david", "lily", "graceHelp"]);

  const selfVideo = document.querySelector<HTMLVideoElement>('video[aria-label="Your video preview"]');
  expect(selfVideo?.srcObject).toBe(local.stream);
  const seniorVideo = document.querySelector<HTMLVideoElement>('video[aria-label="Margaret\'s video"]');
  expect(seniorVideo?.srcObject).toBe(senior.stream);

  await page.getByRole("button", { name: "Mute" }).click();
  expect(session.mediaCalls.at(-1)).toEqual({ microphone: false, camera: true });

  await page.getByRole("button", { name: "Camera off" }).click();
  expect(session.mediaCalls.at(-1)).toEqual({ microphone: false, camera: false });

  await page.getByRole("button", { name: "End" }).click();
  expect(session.disconnected).toBe(true);
});

// spec/shared/calling.md, "Story: Help on the screen during a call"; spec/companion/index.md, "Story: Be in a call with Margaret from my phone"
it("CallScreenMirrorStage renders remote screen-share video and publishes Point, Tap, Scroll and TypeText over LiveKit DataChannel", async () => {
  const sessions = installFakeLiveKit({ initialState: "connected", publishOk: true });
  const enclaveScreenCmds: EnclaveCallingActionPayload[] = [];
  const runtime = await mountCalling({
    enclaveLayer: makeCallingEnclave({
      onSyncCalling: (payload) => {
        if ("event" in payload && payload.event.type === "sendScreenMsg") {
          enclaveScreenCmds.push(payload);
        }
      },
    }),
  });
  await answerIncomingLiveCall(runtime);

  const session = sessions[0];
  if (session === undefined) throw new Error("Expected LiveKit session");
  const share = makeCanvasStream();

  await runtime.runPromise(
    Effect.flatMap(CallingMachine, (m) => m.send({ type: "startSharing", viewerIds: ["susan"] }, testSender("Tablet"))),
  );
  await act(() => {
    session.options.onRemoteScreenShareTrack?.(share.track, share.stream, "senior");
    return Promise.resolve();
  });

  await page.getByRole("radio", { name: "Screen" }).click();
  const shareVideo = document.querySelector<HTMLVideoElement>('video[aria-label="Margaret\'s shared screen"]');
  expect(shareVideo).not.toBeNull();
  expect(shareVideo?.srcObject).toBe(share.stream);

  await page.getByRole("button", { name: /Point at a spot on Margaret's screen/ }).click();
  await expect.poll(() => session.publishedData.length).toBe(1);
  const pointMsg: unknown = JSON.parse(session.publishedData[0] ?? "{}");
  expect(pointMsg).toMatchObject({
    type: "screenMsg",
    who: "susan",
    msg: { kind: "Point", target: "PlainTarget" },
  });

  await page.getByRole("button", { name: "Take control" }).click();
  await expect.element(page.getByRole("button", { name: "Give back control" })).toBeVisible();

  await page.getByRole("button", { name: /Tap Margaret's screen/ }).click();
  await expect.poll(() => session.publishedData.length).toBe(2);
  expect(JSON.parse(session.publishedData[1] ?? "{}")).toMatchObject({
    type: "screenMsg",
    who: "susan",
    msg: { kind: "Tap", target: "PlainTarget" },
  });

  await page.getByRole("button", { name: "Scroll down" }).click();
  await expect.poll(() => session.publishedData.length).toBe(3);
  expect(JSON.parse(session.publishedData[2] ?? "{}")).toMatchObject({
    type: "screenMsg",
    who: "susan",
    msg: { kind: "Scroll", target: "PlainTarget" },
    dy: 180,
  });

  await userEvent.type(page.getByLabelText("Type on Margaret's screen"), "Hello");
  await page.getByRole("button", { name: "Send" }).click();
  await expect.poll(() => session.publishedData.length).toBe(4);
  expect(JSON.parse(session.publishedData[3] ?? "{}")).toMatchObject({
    type: "screenMsg",
    who: "susan",
    msg: { kind: "TypeText", target: "PlainTarget" },
    text: "Hello",
  });

  expect(enclaveScreenCmds).toHaveLength(0);
});

// spec/shared/calling.md, "Story: Help on the screen during a call"
it("Screen control commands fall back to enclave syncCalling when LiveKit is not connected", async () => {
  installFakeLiveKit({ initialState: "disconnected", publishOk: false });
  const enclaveScreenCmds: EnclaveCallingActionPayload[] = [];
  const runtime = await mountCalling({
    enclaveLayer: makeCallingEnclave({
      onSyncCalling: (payload) => {
        if ("event" in payload && payload.event.type === "sendScreenMsg") {
          enclaveScreenCmds.push(payload);
        }
      },
    }),
  });
  await answerIncomingLiveCall(runtime);

  await runtime.runPromise(
    Effect.flatMap(CallingMachine, (m) => m.send({ type: "startSharing", viewerIds: ["susan"] }, testSender("Tablet"))),
  );
  await page.getByRole("radio", { name: "Screen" }).click();
  await page.getByRole("button", { name: /Point at a spot on Margaret's screen/ }).click();

  await expect.poll(() => enclaveScreenCmds.length).toBe(1);
  expect(enclaveScreenCmds[0]).toMatchObject({
    event: {
      type: "sendScreenMsg",
      who: "susan",
      msg: { kind: "Point", target: "PlainTarget" },
    },
  });
});

// spec/shared/calling.md, "Story: Answer a call"; spec/shared/calling.md, "Story: Help on the screen during a call"
it("pollCallingWhileActive polls enclave.fetchCalling while Ringing/Live, mirrors tablet state, and stops when Ended", async () => {
  const sessions = installFakeLiveKit({ initialState: "connected" });
  let fetchCount = 0;
  let remoteSnapshot: EnclaveCallingSnapshot = {
    householdId: "household-1",
    state: {
      phase: "Live",
      seniorAnswered: true,
      joined: ["senior", "susan"],
      sharePhase: "Sharing",
      viewers: ["susan"],
      screen: "OrdinaryScreen",
      controller: "senior",
    },
    livekit: {
      url: "wss://livekit.grace.example",
      roomName: "room-polled",
      token: "tok-polled",
    },
  };

  const runtime = await mountCalling({
    enclaveLayer: makeCallingEnclave({
      fetchCalling: () => {
        fetchCount += 1;
        return remoteSnapshot;
      },
    }),
  });

  const scope = await runtime.runPromise(Scope.make());
  onTestFinished(() => runtime.runPromise(Scope.close(scope, Exit.void)));

  await runtime.runPromise(
    Effect.gen(function* () {
      const sessionSvc = yield* CompanionSession;
      const calling = yield* CallingMachine;
      const circle = yield* CareCircleMachine;
      const callMediaStore = (yield* CallMediaStore).store;
      const enclave = yield* EnclaveClient;
      yield* pollCallingWhileActive(sessionSvc, calling, circle, callMediaStore, enclave, 40).pipe(
        Scope.provide(scope),
      );
    }),
  );

  await expect.poll(() => fetchCount).toBeLessThanOrEqual(1);
  const countBeforePoll = fetchCount;
  await runtime.runPromise(Effect.sleep("90 millis"));
  expect(fetchCount).toBe(countBeforePoll);

  await runtime.runPromise(Effect.flatMap(CompanionShell, (shell) => shell.startVideoCall()));

  await expect.poll(() => fetchCount).toBeGreaterThanOrEqual(countBeforePoll + 2);
  await expect
    .poll(async () => runtime.runPromise(Effect.flatMap(CallingMachine, (m) => m.get())))
    .toMatchObject({ phase: "Live", sharePhase: "Sharing", viewers: ["susan"] });

  const mediaState = await runtime.runPromise(Effect.map(CallMediaStore, (s) => s.store.get()));
  expect(mediaState.livekit?.roomName).toBe("room-polled");
  expect(sessions.some((s) => s.options.connection.roomName === "room-polled")).toBe(true);

  remoteSnapshot = {
    householdId: "household-1",
    state: { phase: "Ended", endReason: "HungUp" },
  };
  await expect
    .poll(async () => (await runtime.runPromise(Effect.flatMap(CallingMachine, (m) => m.get()))).phase)
    .toBe("Ended");

  const countAtEnd = fetchCount;
  await runtime.runPromise(Effect.sleep("120 millis"));
  expect(fetchCount).toBe(countAtEnd);
});
