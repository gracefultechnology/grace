// spec/companion/index.md, "Story: Be in a call with Margaret from my phone"; spec/shared/calling.md, "Story: Answer a call"; spec/shared/calling.md, "Story: Help on the screen during a call"; spec/shared/calling.md, "Story: Stop sharing at once and keep talking"
import type { LiveKitClientOptions, LiveKitRoomSession, LiveKitSessionState } from "@repo/shared";
import { Effect, Exit, Scope } from "effect";
import { act } from "react";
import { expect, it, onTestFinished } from "vitest";
import { page, userEvent } from "vitest/browser";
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
import { EnclaveClient, type EnclaveCallingActionPayload } from "../src/enclaveClient.vibe";
import type { LiveKitConnect } from "../src/livekitMedia.ts";
import {
  makeCompanionTestEnclave,
  placeAndAnswerIncomingCall,
  renderCompanionRuntime,
  takeScreenControlAndTap,
  type TestCallingSnapshot,
} from "./companionBrowserHelpers.tsx";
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

function makeBoundaryLiveKit(options: { readonly initialState?: LiveKitSessionState; readonly publishOk?: boolean } = {}) {
  const controllers: FakeLiveKitController[] = [];
  const connect: LiveKitConnect = (clientOptions) => {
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
  };
  return { controllers, connect };
}

function makeCallingEnclave(overrides: {
  readonly fetchCalling?: () => TestCallingSnapshot;
  readonly onSyncCalling?: (payload: EnclaveCallingActionPayload) => TestCallingSnapshot | void;
} = {}) {
  return makeCompanionTestEnclave({ seniorName: "Margaret", ...overrides });
}

async function enableCallingFlagsForTest(runtime: CompanionRuntime, remoteControlEnabled: boolean) {
  await runtime.runPromise(
    Effect.flatMap(CallingMachine, (m) =>
      Effect.gen(function* () {
        const state = yield* m.get();
        if (!state.videoCallingEnabled) {
          yield* m.send({ type: "syncVideoCallingEnabled", on: true }, testSender("CallServer"));
        }
        const afterVideo = yield* m.get();
        if (afterVideo.remoteControlEnabled !== remoteControlEnabled) {
          yield* m.send({ type: "syncRemoteControlEnabled", on: remoteControlEnabled }, testSender("CallServer"));
        }
      }),
    ),
  );
}

async function mountCalling(options: CompanionOptions = {}) {
  const effectiveRemote = options.remoteControlEnabled ?? true;
  const runtime = createCompanionRuntime({
    bridge: permissiveNativeBridge(),
    session: connectedAs("PrimaryCaregiver"),
    enclaveLayer: makeCallingEnclave(),
    videoCallingEnabled: true,
    remoteControlEnabled: effectiveRemote,
    ...options,
  });
  await enableCallingFlagsForTest(runtime, effectiveRemote);
  await runtime.runPromise(
    Effect.flatMap(TodayDigestMachine, (m) =>
      m.send({ type: "renameSeniorProfile", nextName: "Margaret" }, testSender("SeniorOwner")),
    ),
  );
  return renderCompanionRuntime(runtime);
}

async function answerIncomingLiveCall(runtime: CompanionRuntime) {
  await placeAndAnswerIncomingCall(runtime);
  await expect.element(page.getByText("On a video call with Margaret")).toBeVisible();
}

async function setupScreenControlCall(fakeOpts: { readonly initialState?: LiveKitSessionState; readonly publishOk?: boolean }) {
  const { controllers: sessions, connect } = makeBoundaryLiveKit(fakeOpts);
  const enclaveScreenCmds: EnclaveCallingActionPayload[] = [];
  const runtime = await mountCalling({
    livekitConnect: connect,
    enclaveLayer: makeCallingEnclave({
      onSyncCalling: (payload) => {
        if ("event" in payload && payload.event.type === "sendScreenMsg") {
          enclaveScreenCmds.push(payload);
        }
      },
    }),
  });
  await answerIncomingLiveCall(runtime);
  return { sessions, enclaveScreenCmds, runtime };
}

// spec/companion/index.md, "Story: Be in a call with Margaret from my phone"; spec/shared/calling.md, "Story: Answer a call"
it("CallFacesStage renders up to 4 remote video tiles, self-view from onLocalVideoTrack, and forwards mute/camera toggles", async () => {
  const { controllers: sessions, connect } = makeBoundaryLiveKit();
  const runtime = await mountCalling({ livekitConnect: connect });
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
  const { sessions, enclaveScreenCmds, runtime } = await setupScreenControlCall({ initialState: "connected", publishOk: true });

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

  await takeScreenControlAndTap();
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

  await page.getByRole("radio", { name: "Long press", exact: true }).click();
  const beforeLongPress = session.publishedData.length;
  await page.getByRole("button", { name: /Tap Margaret's screen/ }).click();
  await expect.poll(() => session.publishedData.length).toBe(beforeLongPress + 1);
  expect(JSON.parse(session.publishedData[beforeLongPress] ?? "{}")).toMatchObject({
    type: "screenMsg",
    who: "susan",
    msg: { kind: "LongPress", target: "PlainTarget" },
  });

  await page.getByRole("radio", { name: "Drag", exact: true }).click();
  const beforeDrag = session.publishedData.length;
  const mirrorStage = document.querySelector<HTMLElement>("[data-mirror-state]");
  expect(mirrorStage).not.toBeNull();
  const stageRect = mirrorStage!.getBoundingClientRect();
  await act(() => {
    mirrorStage!.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        button: 0,
        clientX: stageRect.left + stageRect.width * 0.2,
        clientY: stageRect.top + stageRect.height * 0.4,
      }),
    );
    mirrorStage!.dispatchEvent(
      new PointerEvent("pointerup", {
        bubbles: true,
        button: 0,
        clientX: stageRect.left + stageRect.width * 0.75,
        clientY: stageRect.top + stageRect.height * 0.4,
      }),
    );
    return Promise.resolve();
  });
  await expect.poll(() => session.publishedData.length).toBe(beforeDrag + 1);
  expect(JSON.parse(session.publishedData[beforeDrag] ?? "{}")).toMatchObject({
    type: "screenMsg",
    who: "susan",
    msg: { kind: "Drag", target: "PlainTarget" },
  });

  const clickAndExpectScreenMsg = async (
    button: ReturnType<typeof page.getByRole>,
    expected: Record<string, unknown>,
  ) => {
    const before = session.publishedData.length;
    await button.click();
    await expect.poll(() => session.publishedData.length).toBe(before + 1);
    expect(JSON.parse(session.publishedData[before] ?? "{}")).toMatchObject({
      type: "screenMsg",
      who: "susan",
      ...expected,
    });
  };

  for (const keyName of ["Backspace", "Enter", "Tab", "Escape"] as const) {
    await clickAndExpectScreenMsg(page.getByRole("button", { name: keyName, exact: true }), {
      msg: { kind: "PressKey", target: "PlainTarget" },
      key: keyName,
    });
  }

  const callRegion = page.getByRole("region", { name: "Video call with Margaret" });
  for (const navTarget of ["Back", "Home"] as const) {
    await clickAndExpectScreenMsg(callRegion.getByRole("button", { name: navTarget, exact: true }), {
      msg: { kind: "Navigate", target: "PlainTarget" },
      nav: navTarget,
    });
  }

  const enc = new TextEncoder();
  await act(() => {
    session.options.onControlData?.(
      enc.encode(JSON.stringify({ type: "screenAck", who: "susan", kind: "Tap", status: "Applied", viewportEpoch: 1, latencyMs: 6 })),
      "senior",
    );
    session.options.onControlData?.(
      enc.encode(JSON.stringify({ type: "viewportSync", viewportEpoch: 2, width: 1280, height: 800, protectedScreen: true, focusedInputMode: null })),
      "senior",
    );
    return Promise.resolve();
  });
  await expect.element(page.getByText(/Tap applied/)).toBeVisible();
  await expect.element(page.getByText(/private screen — remote control paused/i)).toBeVisible();

  const beforeKill = session.publishedData.length;
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await expect.poll(() => session.publishedData.length).toBeGreaterThanOrEqual(beforeKill + 1);
  expect(
    session.publishedData.slice(beforeKill).some((raw) => {
      const parsed = JSON.parse(raw) as { readonly type?: string };
      return parsed.type === "killSwitch";
    }),
  ).toBe(true);

  expect(enclaveScreenCmds).toHaveLength(0);
});

// spec/companion/index.md, "Story: Be in a call with Margaret from my phone"; spec/shared/calling.md, "Story: Answer a call"
it("Video calling ON with remoteControlEnabled OFF allows 2-party calls while hiding all screen-view and remote-control controls", async () => {
  const { controllers: sessions, connect } = makeBoundaryLiveKit({ initialState: "connected" });
  const runtime = await mountCalling({
    livekitConnect: connect,
    videoCallingEnabled: true,
    remoteControlEnabled: false,
  });
  await answerIncomingLiveCall(runtime);

  expect(sessions).toHaveLength(1);
  await expect.element(page.getByRole("button", { name: "Mute" })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Camera off" })).toBeVisible();
  await expect.element(page.getByRole("radio", { name: "Screen" })).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: /See her screen|Ask to see/i })).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: /Take control/i })).not.toBeInTheDocument();
});

// spec/shared/calling.md, "Story: Help on the screen during a call"
it("Screen control commands fall back to enclave syncCalling when LiveKit is not connected", async () => {
  const { enclaveScreenCmds, runtime } = await setupScreenControlCall({ initialState: "disconnected", publishOk: false });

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
  const { controllers: sessions, connect } = makeBoundaryLiveKit({ initialState: "connected" });
  let fetchCount = 0;
  let remoteSnapshot: TestCallingSnapshot = {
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
    livekitConnect: connect,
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
      const callMediaSvc = yield* CallMediaStore;
      const enclave = yield* EnclaveClient;
      yield* pollCallingWhileActive(
        sessionSvc,
        calling,
        circle,
        callMediaSvc.store,
        callMediaSvc.controller,
        enclave,
        40,
      ).pipe(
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
