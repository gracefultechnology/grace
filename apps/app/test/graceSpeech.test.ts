// @vitest-environment happy-dom
// spec/app/wake.md, "Story: Call Grace from any app or while the screen sleeps"; spec/shared/calling.md, "Story: Stop sharing at once and keep talking"
import { Effect, Latch, ManagedRuntime, Stream, SubscriptionRef } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { isEcho, lastWordsEchoMs, speechFailureText, voiceDisclosure } from "../gen/app__conversation.ts";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import { application } from "../src/app.vibe";
import { SpeechActions } from "../src/graceSpeech.vibe";
import { echoes, repeatsLastWords, spokenAnswer } from "../src/heard.ts";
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

function makeFakeWakePort(options: { readonly blockConfigureWhenRemoteStopArmed?: boolean; readonly blockConfigureOnceArmed?: boolean; readonly armed?: Latch.Latch; readonly saving?: boolean } = {}) {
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
      if (options.blockConfigureOnceArmed && generation === null && events.some((event) => /^configure:[0-9]/.test(event))) return new Promise<void>(() => undefined);
      if (options.blockConfigureWhenRemoteStopArmed && generation === null && remoteStopArmed) {
        return new Promise<void>(() => undefined);
      }
      return generation !== null && options.armed ? Effect.runPromise(options.armed.await) : Promise.resolve();
    },
    setRemoteStopArmed: ({ active }) => {
      remoteStopArmed = active;
      events.push(`remoteStop:${String(active)}`);
      if (active) resolveArmed?.();
      return active && options.armed ? Effect.runPromise(options.armed.await) : Promise.resolve();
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

const openGraceOnline = (runtime: ReturnType<typeof makeSpeechRuntime>) => runtime.runPromise(Effect.gen(function* () {
  const workspace = yield* Workspaces;
  yield* workspace.send({ type: "setAvailability", availability: { connection: "Online", reasoning: true, microphone: true, observation: false } }, sentBy("Host"));
  yield* workspace.send({ type: "openGrace" }, sentBy("Person"));
}));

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
    await openGraceOnline(runtime);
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

it('A wake detector that never lets go of the microphone is told as a microphone problem and never blocks the next tap (spec/app/wake.md, "Story: Call Grace from any app or while the screen sleeps"; spec/app/conversation.md, "A tap on Talk is answered at once, and Mic on shows only once she is being recorded")', async () => {
  stubAccountFetch();
  const wake = makeFakeWakePort({ blockConfigureOnceArmed: true });
  const restoreMic = stubWebViewMic(wake.events);
  const runtime = makeSpeechRuntime(wake);
  try {
    await runtime.runPromise(Effect.flatMap(Workspaces, (workspace) => workspace.send({
      type: "setAvailability",
      availability: { connection: "Online", reasoning: true, microphone: true, observation: false },
    }, sentBy("Host"))));
    await expect.poll(() => wake.events.some((event) => /^configure:[0-9]/.test(event)), { timeout: 10_000 }).toBe(true);
    await runtime.runPromise(Effect.flatMap(Workspaces, (workspace) => workspace.send({ type: "openGrace" }, sentBy("Person"))));
    localStorage.setItem("grace/voice-disclosure/talk", voiceDisclosure);
    const tap = () => runtime.runPromise(Effect.flatMap(SpeechActions, (speech) => speech.talk({ scope: undefined, use: "talk" })));
    for (const taps of [1, 2]) {
      expect(await tap()).toBeUndefined();
      const { messages } = (await runtime.runPromise(Effect.flatMap(Workspaces, (workspace) => workspace.get()))).assistant.conversation;
      expect(messages.filter(({ text }) => text === speechFailureText("MicrophoneProblem")).length).toBe(taps);
    }
    expect(wake.events).not.toContain("getUserMedia");
  } finally {
    restoreMic();
    await runtime.dispose();
  }
});

it.each([true, false])('A wake detector that is slow to answer lets go of the microphone before Talk opens it, whether or not it has answered (spec/app/wake.md, "Story: Call Grace from any app or while the screen sleeps"; spec/app/conversation.md, "A tap on Talk is answered at once, and Mic on shows only once she is being recorded"), answered %s', async (answered) => {
  stubAccountFetch();
  const armed = Latch.makeUnsafe();
  const wake = makeFakeWakePort({ armed });
  const restoreMic = stubWebViewMic(wake.events);
  const runtime = makeSpeechRuntime(wake);
  const shownArmed = () => runtime.runSync(Effect.flatMap(SpeechActions, (speech) => SubscriptionRef.get(speech.wakeStatus))).armed;
  try {
    await openGraceOnline(runtime);
    await expect.poll(() => wake.events.some((event) => /^configure:[0-9]/.test(event)), { timeout: 10_000 }).toBe(true);
    await Effect.runPromise(Effect.sleep("3 seconds"));
    expect(shownArmed()).toBe(false);
    if (answered) {
      armed.openUnsafe();
      await expect.poll(shownArmed).toBe(true);
    }
    const beforeTalk = wake.events.length;
    localStorage.setItem("grace/voice-disclosure/talk", voiceDisclosure);
    expect(await runtime.runPromise(Effect.flatMap(SpeechActions, (speech) => speech.talk({ scope: undefined, use: "talk" })))).toBeUndefined();
    expect(wake.events.slice(beforeTalk)).toEqual(["remoteStop:false", "configure:null", "getUserMedia"]);
  } finally {
    armed.openUnsafe();
    restoreMic();
    await runtime.dispose();
  }
});

it('A check of where her voice goes that never answers records nothing and shows the notice (spec/app/conversation.md, "A tap on Talk is answered at once, and Mic on shows only once she is being recorded")', async () => {
  stubAccountFetch();
  const events: string[] = [];
  const restoreMic = stubWebViewMic(events);
  const done = () => Promise.resolve();
  const listener = () => Promise.resolve({ remove: done });
  const account = { status: () => Promise.resolve({ kind: "signedOut" as const }), beginSignIn: done, signOut: done, cleanupLegacySignIn: done, addListener: listener, speechDisclosure: () => new Promise(() => undefined) };
  const surface = Object.fromEntries(["reconcileOwner", "createSurface", "setBounds", "setOcclusionRects", "presentSurface", "navigate", "destroySurface", "controlPage", "readPage"].map((name) => [name, done]));
  Reflect.set(window, "__graceDesktopHost", { surface: { ...surface, addListener: listener }, cloud: { url: "https://cloud.example.test", key: "test" }, account });
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: true, cloud: { url: "https://cloud.example.test", key: "test" }, account }));
  try {
    await openGraceOnline(runtime);
    expect(await runtime.runPromise(Effect.flatMap(SpeechActions, (speech) => speech.talk()))).toEqual({ scope: undefined, use: "talk" });
    expect(events).not.toContain("getUserMedia");
  } finally {
    Reflect.deleteProperty(window, "__graceDesktopHost");
    restoreMic();
    await runtime.dispose();
  }
});

it('A prompt answer is hers and the end of Grace\'s own question is not (spec/app/conversation.md, "Grace never hears herself"; spec/app/conversation.md, "A spoken answer is a clear yes or no or the words of an offered answer")', () => {
  const half = { ask: "Would you like the morning or the afternoon?", chips: ["The morning", "The afternoon"] };
  const call = { ask: "Shall I call Anne?", chips: ["Yes, call Anne now", "Not now"] };
  const heardAs = (words: string, { ask, chips }: typeof half, sinceSpokenMs: number) => {
    const { kind, index } = spokenAnswer(words, ask, chips);
    const echo = isEcho({ sharesHerWords: echoes(words, ask), repeatsLastWords: repeatsLastWords(words, ask), clearAnswer: kind === "Answer", speaking: false, sinceSpokenMs });
    return echo ? "Echo" : kind === "Answer" ? chips[index] : kind;
  };
  expect([
    heardAs("The morning.", half, 0), heardAs("the afternoon", half, 0), heardAs("the afternoon", half, lastWordsEchoMs),
    ...["Yes", "Right.", "That\u2019s right", "Correct", "That's it", "Correct, thank you", "That's right, thanks", "No thanks", "Not now"].map((words) => heardAs(words, call, 0)),
  ]).toEqual([half.chips[0], "Echo", half.chips[1], ...Array.from({ length: 7 }, () => call.chips[0]), call.chips[1], call.chips[1]]);
  expect(heardAs("Thank you", call, 0)).toBe("Request");
  expect(["That's not right", "That isn't right", "The right one is Tuesday", "Is that right?", "No, five not nine", "No, ring Bob", "Cancel my dentist visit"].map((words) => heardAs(words, call, 0)))
    .toEqual(["Unclear", "Unclear", "Request", "Request", "Request", "Request", "Request"]);
  const bank = { ask: "Shall I open the internet and go to Chase?", chips: ["Yes, open Chase", "Not now"] };
  expect(["open Chase", "the internet Chase", "Yes, no, Chase", "Yes, maybe later", "Yes I think so but I'm not certain", "How much was my Chase bill last month?", "I fell and I can't get up. Open the door"].map((words) => heardAs(words, bank, 2_000)))
    .toEqual(["Unclear", "Unclear", "Unclear", "Unclear", "Unclear", "Request", "Request"]);
  expect(["Yes", "Correct", "Okay, how much was my bill last month?"].map((words) => heardAs(words, half, 2_000))).toEqual(["Unclear", "Unclear", "Request"]);
});
