// @vitest-environment happy-dom
// spec/app/wake.md, "Story: Call Grace from any app or while the screen sleeps"; spec/shared/calling.md, "Story: Stop sharing at once and keep talking"
import { Effect, ManagedRuntime, Stream } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { voiceDisclosure } from "../gen/app__conversation.ts";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import { application } from "../src/app.vibe";
import { SpeechActions } from "../src/graceSpeech.vibe";
import type { WakePort } from "../src/graceSpeechPlatform.ts";
import { liveCallWithAnna } from "./liveCall.ts";

const caregiverRequest = Stream.succeed({ who: "anna" });

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

function stubAccountFetch() {
  vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.href);
    if (url.pathname === "/api/auth/session") return Promise.resolve(Response.json({ account: null }));
    if (url.pathname === "/api/auth/providers") return Promise.resolve(Response.json({ google: true, email: true, sms: false }));
    return Promise.resolve(new Response(null, { status: 404 }));
  });
}

function makeFakeWakePort(options: { readonly blockConfigureWhenRemoteStopArmed?: boolean; readonly saving?: boolean } = {}) {
  const events: string[] = [];
  let remoteStopArmed = false;
  let resolveArmed: (() => void) | undefined;
  let armedPromise = new Promise<void>((resolve) => { resolveArmed = resolve; });
  const resetArmedWait = () => {
    armedPromise = new Promise<void>((resolve) => { resolveArmed = resolve; });
  };
  const port: WakePort = {
    status: () => Promise.resolve({ available: true, permitted: true, saving: options.saving === true }),
    requestPermission: () => Promise.resolve({ available: true, permitted: true, saving: options.saving === true }),
    configure: ({ generation }) => {
      events.push(`configure:${String(generation)}`);
      if (options.blockConfigureWhenRemoteStopArmed && generation === null && remoteStopArmed) {
        return new Promise<void>(() => undefined);
      }
      return Promise.resolve();
    },
    setRemoteStopArmed: ({ active }) => {
      remoteStopArmed = active;
      events.push(`remoteStop:${String(active)}`);
      if (active) resolveArmed?.();
      return Promise.resolve();
    },
    chime: () => Promise.resolve(),
    addListener: () => Promise.resolve({ remove: () => Promise.resolve() }),
  };
  return {
    port,
    events,
    isRemoteStopArmed: () => remoteStopArmed,
    waitUntilArmed: () => armedPromise,
    resetArmedWait,
  };
}

function stubWebViewMic(events: string[]) {
  const tracks = [{ stop: () => { events.push("micTrackStop"); } }];
  const fakeNode = { connect: () => undefined, disconnect: () => undefined, gain: { value: 0 }, onaudioprocess: null };
  class FakeAudioContext {
    readonly sampleRate = 16_000;
    readonly destination = fakeNode;
    resume() { return Promise.resolve(); }
    createMediaStreamSource() { return fakeNode; }
    createScriptProcessor() { return fakeNode; }
    createGain() { return fakeNode; }
    close() {
      events.push("audioContextClose");
      return Promise.resolve();
    }
  }
  const previousAudio = Object.getOwnPropertyDescriptor(window, "AudioContext");
  const previousMedia = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
  Object.defineProperty(window, "AudioContext", { configurable: true, value: FakeAudioContext });
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: () => {
        events.push("getUserMedia");
        return Promise.resolve({ getTracks: () => tracks });
      },
    },
  });
  return () => {
    if (previousAudio) Object.defineProperty(window, "AudioContext", previousAudio);
    else Reflect.deleteProperty(window, "AudioContext");
    if (previousMedia) Object.defineProperty(navigator, "mediaDevices", previousMedia);
    else Reflect.deleteProperty(navigator, "mediaDevices");
  };
}

function makeSpeechRuntime(wake: ReturnType<typeof makeFakeWakePort>) {
  return ManagedRuntime.make(application(undefined, undefined, {
    native: false,
    cloud: { url: "https://cloud.example.test", key: "test" },
    wake: wake.port,
    care: { videoCallingEnabled: true, remoteControlEnabled: true, call: liveCallWithAnna, remoteRequests: caregiverRequest },
  }));
}

it('graceSpeech scope teardown disarms remoteStopArmed before configure(null) without deadlocking (spec/app/wake.md, "Story: Call Grace from any app or while the screen sleeps"; spec/shared/calling.md, "Story: Stop sharing at once and keep talking")', async () => {
  stubAccountFetch();
  const wake = makeFakeWakePort({ blockConfigureWhenRemoteStopArmed: true });
  const runtime = makeSpeechRuntime(wake);
  await runtime.runPromise(Effect.void);
  await wake.waitUntilArmed();
  expect(wake.isRemoteStopArmed()).toBe(true);

  const teardownStart = wake.events.length;
  const startedAt = performance.now();
  await runtime.dispose();
  const elapsedMs = performance.now() - startedAt;

  const teardownEvents = wake.events.slice(teardownStart);
  const disarmIndex = teardownEvents.indexOf("remoteStop:false");
  const configureNullIndex = teardownEvents.indexOf("configure:null");
  expect(disarmIndex).toBeGreaterThanOrEqual(0);
  expect(configureNullIndex).toBeGreaterThan(disarmIndex);
  expect(wake.isRemoteStopArmed()).toBe(false);
  expect(elapsedMs).toBeLessThan(1500);
});

it.each([false, true])('graceSpeech suspends native remoteStopArmed while WebView mic is open and re-arms on close (spec/app/wake.md, "Story: Call Grace from any app or while the screen sleeps"; spec/shared/calling.md, "Story: Stop sharing at once and keep talking") with saving=%s', async (saving) => {
  stubAccountFetch();
  const wake = makeFakeWakePort({ blockConfigureWhenRemoteStopArmed: true, saving });
  const restoreMic = stubWebViewMic(wake.events);
  const runtime = makeSpeechRuntime(wake);
  try {
    await runtime.runPromise(Effect.gen(function* () {
      const workspace = yield* Workspaces;
      yield* workspace.send({
        type: "setAvailability",
        availability: { connection: "Online", reasoning: true, microphone: true, observation: false },
      }, sentBy("Host"));
      yield* workspace.send({ type: "openGrace" }, sentBy("Person"));
    }));
    await wake.waitUntilArmed();
    expect(wake.isRemoteStopArmed()).toBe(true);

    if (saving) expect(wake.events.some((event) => /^configure:[0-9]/.test(event))).toBe(false);
    const beforeTalk = wake.events.length;
    localStorage.setItem("grace/voice-disclosure/talk", voiceDisclosure);
    const notice = await runtime.runPromise(Effect.flatMap(SpeechActions, (speech) => speech.talk({ scope: undefined, use: "talk" })));
    expect(notice).toBeUndefined();

    const talkEvents = wake.events.slice(beforeTalk);
    const suspendIndex = talkEvents.indexOf("remoteStop:false");
    const micIndex = talkEvents.indexOf("getUserMedia");
    expect(suspendIndex).toBeGreaterThanOrEqual(0);
    expect(micIndex).toBeGreaterThan(suspendIndex);
    expect(wake.isRemoteStopArmed()).toBe(false);

    wake.resetArmedWait();
    await runtime.runPromise(Effect.flatMap(Workspaces, (workspace) =>
      workspace.send({ type: "interact", input: { tag: "StopVoice" } }, sentBy("Person"))));
    await wake.waitUntilArmed();
    expect(wake.isRemoteStopArmed()).toBe(true);
  } finally {
    restoreMic();
    await runtime.dispose();
  }
});
