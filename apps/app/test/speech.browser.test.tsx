// spec/app/conversation.md, "Story: Talk or type without losing the conversation"; spec/app/wake.md, "Story: Call Grace from any app or while the screen sleeps"
import { notContactedNotice } from "@repo/platform";
import { sentBy } from "../src/actors.auth.vibe";
import { Effect, Latch, Layer, ManagedRuntime } from "effect";
import { TestClock } from "effect/testing";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, onTestFinished, vi } from "vitest";
import { type Locator, page, userEvent } from "vitest/browser";
import { speechFailureText, voiceDisclosure } from "../gen/app__conversation.ts";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { App } from "../src/App.tsx";
import { application } from "../src/app.vibe";
import { AccountActions } from "../src/graceAccount.vibe";
import { actOnScreen, wakeBoundary } from "./screen.tsx";
import { deviceAgent, hello, sentTurn } from "./appBrowserHelpers.tsx";
import { fixtureRelay, speechMarks, spokenTurn } from "./speechRelay.ts";
import "../src/main.css";

actOnScreen();

const wakeJourney = "Wake using the phrase";
type SpeechJourney = "Talk and hear a reply" | "Answer a spoken question" | "Keep private card inputs out of chat" | "Open Passwords by voice" | "Answer a spoken emergency without a dialer" | "Listen once a starting agent is ready";

async function meteredSpeech(journey: SpeechJourney | typeof wakeJourney) {
  const sessionId = "a0fe147c-3ee9-4e45-8104-e31cd1a2b6d7";
  const token = "8".repeat(42) + "A";
  const speechPath = "/api/v1/voice/speech";
  const firstAccount = crypto.randomUUID();
  const secondAccount = crypto.randomUUID();
  let accountId: string | undefined = firstAccount;
  let speechLeaseUnavailable = false;
  let heldLease: Latch.Latch | undefined;
  const warming = new Map<string, number>();
  const calls: string[] = [];
  const voiceInput = "What time is it?";
  const voiceOutput = "It is noon.";
  const replies: (string | Promise<string>)[] = [];
  const captures: MediaStreamTrack[] = [];
  let heldWorklet: { requested: Latch.Latch; release: Latch.Latch } | undefined;
  const microphones: AudioContext[] = [];
  const recordingSince: number[] = [];
  const capturedAt: number[] = [];
  vi.stubGlobal("AudioContext", class extends AudioContext {
    constructor(options?: AudioContextOptions) {
      const silentOutput = { ...options, sinkId: { type: "none" } };
      super(silentOutput);
      const held = heldWorklet;
      const worklet = this.audioWorklet;
      if (held && worklet) {
        const addModule = worklet.addModule.bind(worklet);
        vi.spyOn(worklet, "addModule").mockImplementation(async (url, options) => {
          held.requested.openUnsafe();
          await Effect.runPromise(held.release.await);
          return addModule(url, options);
        });
      }
    }
  });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const audio = vi.spyOn(navigator.mediaDevices, "getUserMedia").mockImplementation(async () => {
    const microphone = new AudioContext({ sampleRate: 16_000 });
    microphones.push(microphone);
    const source = microphone.createConstantSource();
    source.offset.setValueAtTime(-1, 0);
    source.offset.linearRampToValueAtTime(1, 60);
    const input = microphone.createMediaStreamDestination();
    source.connect(input);
    source.start();
    await microphone.resume();
    recordingSince.push(performance.now() - microphone.currentTime * 1000);
    captures.push(...input.stream.getAudioTracks());
    return input.stream;
  });
  onTestFinished(() => audio.mockRestore());
  const originalFetch = window.fetch.bind(window);
  const request = vi.spyOn(window, "fetch").mockImplementation(async (input, options) => {
    const pathname = new URL(input instanceof Request ? input.url : input, location.href).pathname;
    if (pathname === "/api/auth/session") return accountId ? Response.json({ account: { id: accountId, email: null } }) : new Response(null, { status: 401 });
    if (pathname === "/api/v1/billing/limits" || pathname === "/api/v1/eliza/google/status") return new Response(null, { status: 404 });
    if (!pathname.startsWith(speechPath)) return originalFetch(input, options);
    calls.push(pathname);
    const remaining = warming.get(pathname) ?? 0;
    if (remaining > 0) {
      warming.set(pathname, remaining - 1);
      return new Response(null, { status: 503, headers: { "x-eliza-admission": "warming", "Retry-After": "1" } });
    }
    if (pathname.endsWith("/consent")) {
      expect(options?.body).toBe(JSON.stringify({ consent: true }));
      return Response.json({ consented: true });
    }
    if (pathname.endsWith("/session")) {
      expect(options?.body).toBe(JSON.stringify({ consent: true }));
      if (speechLeaseUnavailable) return new Response(null, { status: 503 });
      if (heldLease) await Effect.runPromise(heldLease.await);
      return Response.json({
        version: 1,
        sessionId,
        token,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        wsUrl: `ws://localhost:8787${speechPath}/ws?sessionId=${sessionId}`,
      });
    }
    return Response.json({ revoked: true });
  });
  onTestFinished(() => request.mockRestore());
  const relay = fixtureRelay({ token, path: speechPath + "/ws", heard: (pcm) => {
    const level = new Int16Array(pcm, 0, 1)[0];
    if (level !== 0) capturedAt.push((recordingSince.at(-1) ?? 0) + (level / 32768 + 1) * 30_000);
  } });
  relay.turns = spokenTurn(voiceInput);
  vi.stubGlobal("WebSocket", relay.Socket);
  const wake = journey === wakeJourney ? wakeBoundary() : undefined;
  const { agent, listeners, requests, answer, created, refused } = deviceAgent(wake ? undefined : () => Promise.resolve(replies.shift() ?? voiceOutput));
  const microphonePort = journey === "Listen once a starting agent is ready" ? wakeBoundary(true).port : wake?.port;
  const app = application(undefined, undefined, { native: false, agent, wake: microphonePort });
  const runtime = ManagedRuntime.make(app.pipe(Layer.provideMerge(wake ? TestClock.layer() : Layer.empty)));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    const workspace = () => runtime.runSync(Effect.flatMap(Workspaces, (machine) => machine.get()));
    const greeting = hello();
    const greeted = async () => {
      await expect.poll(() => [workspace().assistant.conversation.turn, workspace().assistant.conversation.messages.map((turn) => turn.text)]).toEqual(["Ready", [greeting]]);
      await expect.poll(() => calls.filter((path) => path === revoke).length).toBe(calls.filter((path) => path === mint).length);
      calls.splice(0);
      relay.phrases.splice(0);
    };
    await act(() => Promise.resolve(root.render(<App runtime={runtime} />)));
    await expect.poll(() => workspace().device.reasoningAvailable).toBe(true);
    const press = (control: Locator) => act(() => userEvent.click(control));
    const stopMic = async (ended: number) => {
      await press(page.getByRole("switch", { name: "Mic on" }));
      await expect.poll(() => [workspace().assistant.conversation.turn, captures.map((track) => track.readyState)])
        .toEqual(["Ready", Array(ended).fill("ended")]);
    };
    const notice = page.getByRole("dialog", { name: "Talk to Grace" });
    const continueTalk = notice.getByRole("button", { name: "Continue to Talk" });
    const talkControl = page.getByRole("button", { name: "Allow mic" }).or(page.getByRole("switch", { name: "Mic off" }));
    const ask = page.getByRole("button", { name: "Ask Grace" });
    const consent = speechPath + "/consent";
    const mint = speechPath + "/session";
    const revoke = mint + "/" + sessionId + "/revoke";
    const speechSession = [mint, revoke];
    const consentedSession = [consent, ...speechSession];
    const choosePage = (page: "MainCards" | "DeliveryAndPasswords") => runtime.runPromise(Effect.flatMap(Workspaces, (machine) =>
      machine.send({ type: "chooseHomePage", page }, sentBy("Person"))));
    const refresh = () => act(async () => { await runtime.runPromise(Effect.flatMap(AccountActions, (account) => account.run({ kind: "refresh" }))); });
    if (wake) {
      const button = (name: string) => page.getByRole("button", { name, exact: true });
      await press(button("Settings"));
      await press(button("Grace’s voice"));
      await press(button("Allow microphone"));
      await expect.poll(wake.armed).not.toBeNull();
      await act(() => runtime.runPromise(TestClock.adjust("3 seconds")));
      const hearWake = async () => {
        const earlier = wake.armed();
        await press(button("Show sleep screen"));
        await expect.element(button("Wake Grace")).toBeVisible();
        await expect.poll(() => {
          const generation = wake.armed();
          return generation !== null && generation !== earlier;
        }).toBe(true);
        await wake.detect();
        await expect.element(button("Wake Grace")).not.toBeInTheDocument();
      };
      expect([audio.mock.calls.length, calls, relay.sockets]).toEqual([0, [], []]);
      await hearWake();
      await expect.poll(() => ({
        input: sentTurn(requests[0]?.body).said,
        turn: workspace().assistant.conversation.turn,
        captured: relay.heardFrames > 0,
        refused,
      }), { timeout: 10_000 }).toEqual({ input: voiceInput, turn: "Thinking", captured: true, refused: [] });
      expect(speechMarks().filter((step) => step !== "recording")).toEqual(["started", "open", "ready", "connected", "heard"]);
      expect(speechMarks()).toContain("recording");
      // spec/app/wake.md, "Settings and the sleep screen say when wake detection is unavailable"
      await wake.report(true);
      expect([workspace().device.microphoneAllowed, workspace().assistant.conversation.voice]).toEqual([true, true]);
      await answer(0, { text: voiceOutput });
      await act(async () => {
        await expect.poll(() => ({
          turn: workspace().assistant.conversation.turn,
          messages: workspace().assistant.conversation.messages.map((turn) => turn.text),
          tracks: captures.map((track) => track.readyState),
        }), { timeout: 10_000 }).toEqual({ turn: "Listening", messages: [voiceInput, voiceOutput], tracks: ["live"] });
      });
      await stopMic(1);
      await expect.poll(() => calls).toEqual(speechSession);
      expect(wake.chimes()).toBe(1);
      await press(button("Close Grace"));
      expect(wake.armed()).toBeNull();
      await wake.report(false);
      await expect.poll(wake.armed).not.toBeNull();
      const beforeSilence = relay.heardFrames;
      relay.ready = Latch.makeUnsafe();
      warming.set(mint, 4);
      await hearWake();
      const bootstrapCalls = [...speechSession, mint];
      for (let attempt = 0; attempt < 4; attempt++) {
        await expect.poll(() => calls).toEqual(bootstrapCalls);
        await act(() => runtime.runPromise(TestClock.adjust("1 second")));
        bootstrapCalls.push(mint);
      }
      await expect.poll(() => relay.sockets.length).toBe(2);
      await act(() => runtime.runPromise(TestClock.adjust("9 seconds")));
      expect([workspace().wake.phase, relay.heardFrames, captures.at(-1)?.readyState]).toEqual(["AwaitingSpeech", beforeSilence, "live"]);
      relay.ready.openUnsafe();
      relay.ready = undefined;
      await expect.poll(() => relay.heardFrames).toBeGreaterThan(beforeSilence);
      // spec/app/conversation.md, "Unusable speech gets one repeat request and then stops listening"; spec/app/wake.md, "Silence uses the current timer and cannot close a later conversation"
      const hear = async (...turns: typeof relay.turns) => {
        relay.turns = turns;
        await expect.poll(() => relay.turns.length).toBe(0);
        await Effect.runPromise(Effect.sleep("200 millis"));
      };
      await hear(...spokenTurn(""));
      await act(() => runtime.runPromise(TestClock.adjust("7 seconds")));
      expect([workspace().wake.phase, workspace().assistant.conversation.voice]).toEqual(["AwaitingSpeech", true]);
      await hear({ type: "start-of-turn" });
      await act(() => runtime.runPromise(TestClock.adjust("1 second")));
      expect([workspace().wake.phase, workspace().assistant.conversation.voice]).toEqual(["AwaitingSpeech", true]);
      await hear({ type: "end-of-turn", transcript: "" });
      await expect.poll(() => workspace().wake.phase).toBe("SilenceNotice");
      await expect.poll(() => captures.map((track) => track.readyState)).toEqual(["ended", "ended"]);
      await expect.element(button("Close Grace")).toBeVisible();
      await expect.poll(wake.armed).not.toBeNull();
      const duringNotice = wake.armed();
      await act(() => runtime.runPromise(TestClock.adjust("8 seconds")));
      await expect.element(button("Close Grace")).not.toBeInTheDocument();
      await expect.poll(() => [null, duringNotice].includes(wake.armed())).toBe(false);
      const beforeSecondWake = relay.heardFrames;
      await hearWake();
      await expect.poll(() => relay.heardFrames).toBeGreaterThan(beforeSecondWake);
      await hear(...spokenTurn(""));
      await act(() => runtime.runPromise(TestClock.adjust("8 seconds")));
      await expect.poll(() => workspace().wake.phase).toBe("SilenceNotice");
      await expect.poll(wake.armed).not.toBeNull();
      await wake.detect();
      await expect.poll(() => [workspace().wake.phase, workspace().assistant.conversation.voice, captures.map((track) => track.readyState)])
        .toEqual(["AwaitingSpeech", true, ["ended", "ended", "ended", "live"]]);
      await press(button("Close Grace"));
      expect(requests.map(({ body }) => sentTurn(body).said)).toEqual([voiceInput]);
      const settledCalls = [...bootstrapCalls, revoke, ...speechSession, ...speechSession];
      await expect.poll(() => calls).toEqual(settledCalls);
      speechLeaseUnavailable = true;
      await hearWake();
      const unavailableCalls = [...settledCalls, mint];
      await expect.poll(() => calls).toEqual(unavailableCalls);
      await expect.element(page.getByText(/voice service.*type/i)).toBeVisible();
      await expect.poll(() => ({
        wake: workspace().wake.phase,
        voice: workspace().assistant.conversation.voice,
        liveTracks: captures.filter((track) => track.readyState === "live").length,
      })).toEqual({ wake: "Dormant", voice: false, liveTracks: 0 });
      await press(button("Close Grace"));
      speechLeaseUnavailable = false;
      const pendingWorklet = { requested: Latch.makeUnsafe(), release: Latch.makeUnsafe() };
      heldWorklet = pendingWorklet;
      await hearWake();
      await Effect.runPromise(pendingWorklet.requested.await);
      await act(() => runtime.runPromise(TestClock.adjust("4 seconds")));
      await expect.poll(() => captures.map((track) => track.readyState)).toEqual(Array(6).fill("ended"));
      expect(calls).toEqual(unavailableCalls);
      heldWorklet = undefined;
      pendingWorklet.release.openUnsafe();
      await press(button("Close Grace"));
      relay.holdComplete = true;
      const beforeLateWords = relay.heardFrames;
      await hearWake();
      await expect.poll(() => relay.heardFrames).toBeGreaterThan(beforeLateWords);
      await act(() => runtime.runPromise(TestClock.adjust("7 seconds")));
      await hear({ type: "start-of-turn" });
      await act(() => runtime.runPromise(TestClock.adjust("2 seconds")));
      expect([workspace().wake.phase, workspace().assistant.conversation.voice]).toEqual(["AwaitingSpeech", true]);
      await hear({ type: "end-of-turn", transcript: voiceInput });
      await expect.poll(() => requests.map(({ body }) => sentTurn(body).said)).toEqual([voiceInput, voiceInput]);
      const priorFinishes = relay.finishes;
      const writtenReply = "It is just past noon.";
      await answer(1, { text: writtenReply });
      await expect.poll(() => [workspace().assistant.conversation.turn, relay.finishes, captures.at(-1)?.readyState])
        .toEqual(["Speaking", priorFinishes + 1, "live"]);
      await act(() => runtime.runPromise(TestClock.adjust("61 seconds")));
      await act(() => Promise.resolve(relay.sockets.at(-1)?.finishWindow()));
      await expect.poll(() => [workspace().assistant.conversation.turn, captures.at(-1)?.readyState]).toEqual(["Speaking", "live"]);
      await act(() => Promise.resolve(relay.disconnect()));
      await expect.poll(() => [workspace().assistant.conversation.turn, workspace().assistant.conversation.voice, captures.at(-1)?.readyState])
        .toEqual(["Ready", false, "ended"]);
      await expect.element(page.getByText(writtenReply, { exact: true })).toBeVisible();
      await expect.poll(() => calls).toEqual([...unavailableCalls, ...speechSession]);
      return;
    }
    const micStarting = page.getByRole("switch", { name: "Starting…" });
    const micOn = page.getByRole("switch", { name: "Mic on" });
    const expectStarting = async () => {
      await expect.element(micStarting).toHaveAttribute("aria-busy", "true");
      await expect.element(micStarting).toHaveAttribute("aria-checked", "false");
      await expect.element(micStarting).toHaveAttribute("data-story", 'spec/app/conversation.md, "Story: Talk with Grace through her cloud voice"');
      await expect.element(micStarting).toHaveAttribute("data-quint", "micSwitch");
    };
    if (journey === "Talk and hear a reply" || journey === "Answer a spoken question") {
      await press(page.getByRole("button", { name: "Settings", exact: true }));
      await press(page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "Grace’s voice" }));
      await expect.element(page.getByText(voiceDisclosure, { exact: true })).toBeVisible();
      // spec/app/preferences.md, "Night dimming and sound samples use the current preference without rewriting it"
      vi.stubGlobal("speechSynthesis", undefined);
      const played = vi.spyOn(AudioBufferSourceNode.prototype, "start");
      const sample = page.getByRole("button", { name: "Play a sample" });
      await press(sample);
      await expect.poll(() => [calls, relay.phrases, played.mock.calls.length]).toEqual([speechSession, ["Hi, this is how I sound."], 1]);
      speechLeaseUnavailable = true;
      await press(sample);
      await expect.element(page.getByText(speechFailureText("ServiceBusy"))).toBeVisible();
      expect([calls, relay.phrases.length, played.mock.calls.length, audio.mock.calls.length]).toEqual([[...speechSession, mint], 1, 1, 0]);
      speechLeaseUnavailable = false;
      calls.splice(0);
      relay.phrases.splice(0);
      played.mockRestore();
      await press(page.getByRole("button", { name: "Close Settings", exact: true }));
      await press(ask);
      await greeted();
      await press(talkControl);
      await expect.element(notice.getByText(voiceDisclosure)).toBeVisible();
      await press(notice.getByRole("button", { name: "Cancel" }));
      expect(audio).not.toHaveBeenCalled();
      expect(calls).toEqual([]);
      await press(talkControl);
      await expect.element(notice).toBeVisible();
      accountId = secondAccount;
      await refresh();
      await press(continueTalk);
      await expect.element(notice).toBeVisible();
      expect(audio).not.toHaveBeenCalled();
      expect(calls).toEqual([]);
      // spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
      relay.ready = Latch.makeUnsafe();
      const tappedAt = performance.now();
      await press(continueTalk);
      await expect.poll(() => microphones.at(-1)?.currentTime ?? 0, { timeout: 5000 }).toBeGreaterThan(1);
      expect(relay.heardFrames).toBe(0);
      const readyAt = performance.now();
      relay.ready.openUnsafe();
      relay.ready = undefined;
      await expect.poll(() => sentTurn(requests[0]?.body).said, { timeout: 30000 }).toBe(voiceInput);
      expect({
        heardBeforeReady: (capturedAt[0] ?? readyAt) < readyAt - 500,
        startedAtTap: (capturedAt[0] ?? readyAt) - tappedAt < 500,
        inOrder: capturedAt.every((at, index) => index === 0 || at >= capturedAt[index - 1]),
      }).toEqual({ heardBeforeReady: true, startedAtTap: true, inOrder: true });
      await act(async () => {
        await expect.poll(() => relay.heardFrames).toBeGreaterThan(0);
        await expect.poll(() => workspace().assistant.conversation.messages.map((turn) => turn.text)).toEqual([greeting, voiceInput, voiceOutput]);
        await expect.poll(() => [workspace().assistant.conversation.turn, captures.map((track) => track.readyState)]).toEqual(["Listening", ["live"]]);
      });
      await stopMic(1);
      await expect.poll(() => calls).toEqual(consentedSession);

      if (journey === "Talk and hear a reply") {
        replies.push(JSON.stringify({ text: "Review the plan.", isQuestion: false, answers: [], actions: [{ kind: "proposeReadPlan", steps: ["ReadBrowser"] }] }));
        relay.turns = [{ type: "start-of-turn" }, { type: "transcript-update", transcript: "Check the website" }];
        capturedAt.splice(0);
        const framesBeforeWait = relay.heardFrames;
        relay.ready = Latch.makeUnsafe();
        // spec/app/conversation.md, "A tap on Talk is answered at once, and Mic on shows only once she is being recorded"
        const opening = { requested: Latch.makeUnsafe(), release: Latch.makeUnsafe() };
        heldWorklet = opening;
        await press(page.getByRole("switch", { name: "Mic off" }));
        await expectStarting();
        await Effect.runPromise(opening.requested.await);
        await press(micStarting);
        expect([audio.mock.calls.length, workspace().assistant.conversation.voice]).toEqual([2, false]);
        heldWorklet = undefined;
        opening.release.openUnsafe();
        await expect.element(micOn).toHaveAttribute("aria-checked", "true");
        await expect.element(micStarting).not.toBeInTheDocument();
        await expect.poll(() => microphones.length).toBe(2);
        await expect.poll(() => microphones.at(-1)?.currentTime ?? 0, { timeout: 15_000 }).toBeGreaterThan(10);
        expect(relay.heardFrames).toBe(framesBeforeWait);
        const lateReadyAt = performance.now();
        relay.ready.openUnsafe();
        relay.ready = undefined;
        await expect.poll(() => capturedAt.length).toBeGreaterThan(100);
        expect(lateReadyAt - capturedAt[0]).toBeGreaterThan(7_000);
        expect(lateReadyAt - capturedAt[0]).toBeLessThan(8_500);
        await expect.element(page.getByRole("textbox", { name: "Message to Grace" })).toHaveValue("Check the website");
        expect(speechMarks().filter((step) => step !== "open")).toEqual(["started", "recording", "ready", "connected", "heard"]);
        expect(speechMarks().filter((step) => step !== "recording")).toEqual(["started", "open", "ready", "connected", "heard"]);
        expect(audio).toHaveBeenCalledTimes(2);
        relay.turns = [{ type: "end-of-turn", transcript: "Check the website I have open." }];
        await expect.poll(() => [workspace().review.request.steps, workspace().assistant.conversation.messages.at(-1)?.text])
          .toEqual([[{ tag: "ReadBrowser" }], "Review the selected-item checks before starting."]);
        await expect.poll(() => [workspace().assistant.conversation.turn, captures.map((track) => track.readyState)]).toEqual(["Listening", ["ended", "live"]]);
        await stopMic(2);
        await expect.poll(() => calls).toEqual([...consentedSession, ...speechSession]);
        speechLeaseUnavailable = true;
        await press(talkControl);
        await expect.element(page.getByText(speechFailureText("ServiceBusy"), { exact: true })).toBeVisible();
        await expect.poll(() => [workspace().assistant.conversation.voice, workspace().device.microphoneAllowed]).toEqual([false, true]);
        speechLeaseUnavailable = false;
        audio.mockRejectedValueOnce(new DOMException("Permission denied", "NotAllowedError"));
        await press(talkControl);
        await expect.poll(() => audio.mock.calls.length).toBe(4);
        await expect.element(page.getByText(speechFailureText("MicrophoneProblem"), { exact: true })).toBeVisible();
        await expect.element(notice).not.toBeInTheDocument();
        accountId = firstAccount;
        await refresh();
        await press(talkControl);
        await expect.element(notice).toBeVisible();
        expect(audio).toHaveBeenCalledTimes(4);
        await press(notice.getByRole("button", { name: "Cancel" }));
        return;
      }
      const conversation = () => workspace().assistant.conversation;
      const texts = () => conversation().messages.map((turn) => turn.text);
      const tracks = () => captures.map((track) => track.readyState);
      const question = "Shall I call Anne?";
      const chips = ["Yes, call Anne now", "Not now"];
      const asked = JSON.stringify({ text: question, isQuestion: true, answers: chips });
      const said = ["Call Anne for me", "Yes, please", "Call Anne again", "Phone my sister", "Mute the next reply", "Read another question", "Read the last question"];
      const ringing = "I’ll ring her now.";
      const done = notContactedNotice(said[1]);
      const micOff = page.getByRole("switch", { name: "Mic off" });
      const talk = async () => {
        await expect.element(micOff).toBeVisible();
        await expect.element(micOff).toBeEnabled();
        await press(micOff);
      };

      replies.push(asked, ringing);
      relay.turns = spokenTurn(said[0]);
      const before = conversation().generation;
      await talk();
      await expect.poll(() => [conversation().turn, conversation().voice, conversation().generation, texts().at(-1)]).toEqual(["Listening", true, before + 2, question]);
      expect(tracks()).toEqual(["ended", "live"]);
      expect(audio).toHaveBeenCalledTimes(2);
      await expect.element(page.getByRole("button", { name: chips[0] })).toBeEnabled();
      relay.turns = spokenTurn(said[1]);
      await expect.poll(() => texts()).toEqual([greeting, voiceInput, voiceOutput, said[0], question, said[1], done]);
      // spec/app/conversation.md, "Grace never hears herself"; spec/app/conversation.md, "A spoken answer is a clear yes or no or the words of an offered answer"
      const heard = async (words: string) => {
        relay.turns = spokenTurn(words);
        await expect.poll(() => relay.turns.length).toBe(0);
      };
      const pastEchoTail = () => Effect.runPromise(Effect.sleep("2 seconds"));
      const unclear = "I didn't catch your answer. Could you say it again, or tap it?";
      replies.push(asked, ringing);
      await expect.poll(() => conversation().turn).toBe("Listening");
      // spec/app/conversation.md, "Unusable speech gets one repeat request and then stops listening"
      await pastEchoTail();
      const quiet = conversation();
      for (let sound = 0; sound < 3; sound++) await heard("");
      relay.turns = [{ type: "start-of-turn" }, { type: "transcript-update", transcript: "Ring Anne" }];
      await expect.element(page.getByRole("textbox", { name: "Message to Grace" })).toHaveValue("Ring Anne");
      expect(conversation()).toEqual(quiet);
      relay.holdComplete = true;
      relay.turns = [{ type: "end-of-turn", transcript: "Ring Anne for me" }];
      await expect.poll(() => [conversation().turn, texts().at(-1)]).toEqual(["Speaking", question]);
      await heard("Shall I call Anne");
      await pastEchoTail();
      expect([conversation().turn, texts().at(-1), conversation().interrupted.length]).toEqual(["Speaking", question, 0]);
      relay.holdComplete = false;
      await act(() => Promise.resolve(relay.release()));
      await expect.poll(() => conversation().turn).toBe("Listening");
      await pastEchoTail();
      await heard("Call Anne");
      await expect.poll(() => [texts().slice(-2), conversation().answers]).toEqual([["Call Anne", unclear], chips]);
      await expect.element(page.getByRole("button", { name: chips[0] })).toBeEnabled();
      await expect.poll(() => conversation().turn).toBe("Listening");
      await heard("Yes");
      await expect.poll(() => texts().slice(-6)).toEqual(["Ring Anne for me", question, "Call Anne", unclear, "Yes", done]);
      const half = { ask: "Would you like the morning or the afternoon?", chips: ["The morning", "The afternoon"] };
      const nine = { ask: "Did you say nine?", chips: ["Yes, nine", "No, another number"] };
      const prompt = [
        { request: "Pick a time with me", ...half, answer: "The morning." },
        { request: "Which number did you hear", ...nine, answer: "No, five not nine" },
        { request: "Tell me the number you heard", ...nine, answer: "That's right." },
      ];
      for (const { request, ask, chips, answer } of prompt) {
        await expect.poll(() => conversation().turn).toBe("Listening");
        replies.push(JSON.stringify({ text: ask, isQuestion: true, answers: chips }));
        await heard(request);
        await expect.poll(() => [conversation().turn, texts().at(-1)]).toEqual(["Listening", ask]);
        await heard(answer);
        await expect.poll(() => texts().slice(-4)).toEqual([request, ask, answer, voiceOutput]);
      }
      // spec/app/conversation.md, "Words she adds before Grace replies join the same request"
      const number = ["My number is 5 5 5", "0 1 4", "2 9 8 3"];
      const thinking = Promise.withResolvers<string>();
      const read = "Shall I save 5550142983?";
      replies.push(thinking.promise, thinking.promise, thinking.promise);
      await expect.poll(() => conversation().turn).toBe("Listening");
      const rooms = created.length;
      for (const [index, piece] of number.entries()) {
        await heard(piece);
        await expect.poll(() => sentTurn(requests.at(-1)?.body).said).toBe(number.slice(0, index + 1).join(" "));
      }
      expect([conversation().turn, texts().slice(-3), created.length]).toEqual(["Thinking", number, rooms]);
      const sent = requests.length;
      listeners.get("streamData")?.({ id: requests.at(-1)?.id, data: JSON.stringify({ type: "status", activity: "running_tool" }) });
      await heard("Yes");
      await expect.element(page.getByRole("textbox", { name: "Message to Grace" })).toHaveValue("Yes");
      expect([texts().at(-1), requests.length]).toEqual([number[2], sent]);
      thinking.resolve(JSON.stringify({ text: read, isQuestion: true, answers: ["Yes, save it", "Not now"] }));
      await expect.poll(() => texts().slice(-6)).toEqual([...number, read, "Yes", voiceOutput]);
      expect([requests.length, conversation().interrupted.length]).toEqual([sent + 1, 1]);
      const story = "Anne called this morning to say she will visit on Sunday with the children.";
      replies.push(JSON.stringify({ text: story, isQuestion: true, answers: ["Tell me more", "That is all"] }));
      await expect.poll(() => conversation().turn).toBe("Listening");
      relay.holdComplete = true;
      const storyFinishes = relay.finishes;
      await heard("What did Anne say");
      await expect.poll(() => [conversation().turn, texts().at(-1), relay.finishes]).toEqual(["Speaking", story, storyFinishes + 1]);
      relay.holdComplete = false;
      await heard("Wait, stop. When is that?");
      await expect.poll(() => [conversation().interrupted.length, texts().slice(-3)]).toEqual([2, [story, "Wait, stop. When is that?", voiceOutput]]);
      expect(conversation().interrupted.at(-1)?.spoken).toBeLessThan(20);
      await expect.poll(() => [conversation().turn, conversation().voice, tracks()]).toEqual(["Listening", true, ["ended", "live"]]);
      await stopMic(2);
      expect(conversation().voice).toBe(false);
      await expect.poll(() => calls).toEqual([...consentedSession, ...speechSession]);

      replies.push(asked);
      relay.turns = spokenTurn(said[2]);
      await talk();
      await expect.poll(() => [conversation().turn, texts().at(-1)]).toEqual(["Listening", question]);
      // spec/app/conversation.md, "Listening waits for her first word for as long as Grace is open"
      await Effect.runPromise(Effect.sleep("9 seconds"));
      expect([conversation().turn, conversation().voice, tracks()]).toEqual(["Listening", true, ["ended", "ended", "live"]]);
      await stopMic(3);
      expect([texts().slice(-2), conversation().question, conversation().answers]).toEqual([[said[2], question], true, chips]);
      await expect.element(page.getByRole("button", { name: chips[1] })).toBeEnabled();

      replies.push(asked);
      relay.holdComplete = true;
      relay.turns = spokenTurn(said[3]);
      await talk();
      await expect.poll(() => [conversation().turn, texts().at(-1)]).toEqual(["Speaking", question]);
      await act(() => userEvent.click(page.getByRole("button", { name: "Pause Grace" })));
      await expect.poll(() => [conversation().turn, conversation().voice, tracks()]).toEqual(["Paused", false, ["ended", "ended", "ended", "ended"]]);
      await act(() => userEvent.click(page.getByRole("button", { name: "Resume Grace" })));
      await expect.poll(() => [conversation().turn, conversation().voice]).toEqual(["Speaking", false]);
      relay.holdComplete = false;
      relay.release();
      await expect.poll(() => [conversation().turn, conversation().voice]).toEqual(["Ready", false]);
      expect(audio).toHaveBeenCalledTimes(4);
      const preference = (muted: boolean) => act(() => runtime.runPromise(Effect.flatMap(Workspaces, (machine) =>
        machine.send({ type: "changePreferences", settings: { ...workspace().preferences.session, muted } }, sentBy("Person")))).then(() => undefined));
      for (const [offset, cause] of (["mute", "empty", "disconnect"] as const).entries()) {
        const index = 4 + offset;
        relay.sendAudio = cause !== "empty";
        const priorFinishes = relay.finishes;
        replies.push(asked);
        relay.turns = spokenTurn(said[index]);
        relay.holdComplete = true;
        await talk();
        await expect.poll(() => [conversation().turn, texts().at(-1), relay.finishes]).toEqual(["Speaking", question, priorFinishes + 1]);
        const delayedComplete = relay.release;
        if (cause === "mute") await preference(true);
        else await act(() => Promise.resolve(cause === "empty" ? relay.release() : relay.disconnect()));
        await expect.poll(() => [conversation().turn, conversation().voice, tracks().at(-1)]).toEqual(["Ready", false, "ended"]);
        await act(() => Promise.resolve(delayedComplete()));
        await expect.element(page.getByRole("button", { name: chips[0] })).toBeEnabled();
        expect([conversation().turn, conversation().voice]).toEqual(["Ready", false]);
        if (cause === "mute") await preference(false);
      }
      relay.holdComplete = false;
      const sessions = [consent, ...Array.from({ length: 7 }).flatMap(() => speechSession)];
      await expect.poll(() => calls).toEqual(sessions);
      const welcome = "Welcome back. What else can I help with?";
      const transcript = [...texts(), welcome];

      // spec/app/workspace.md, "Home, native controls and Close have explicit interruption semantics"
      await press(page.getByRole("button", { name: "Close Grace" }));
      heldWorklet = { requested: Latch.makeUnsafe(), release: Latch.makeUnsafe() };
      await press(ask);
      await Effect.runPromise(heldWorklet.requested.await);
      await expect.element(page.getByRole("region", { name: "Grace", exact: true }).getByText(welcome)).toBeVisible();
      expect(conversation().answers).toEqual(chips);
      await expect.poll(() => [relay.phrases.at(-1), conversation().turn]).toEqual([welcome, "Speaking"]);
      // spec/app/conversation.md, "A tap on Talk is answered at once, and Mic on shows only once she is being recorded"
      await expectStarting();
      heldWorklet.release.openUnsafe();
      heldWorklet = undefined;
      await expect.poll(() => [conversation().turn, conversation().voice, tracks().at(-1)]).toEqual(["Listening", true, "live"]);
      await expect.element(micOn).toHaveAttribute("data-story", 'spec/app/conversation.md, "Story: Talk with Grace through her cloud voice"');
      await expect.element(micStarting).not.toBeInTheDocument();
      await stopMic(8);
      await expect.poll(() => calls).toEqual([...sessions, ...speechSession]);
      expect(texts()).toEqual(transcript);

      relay.turns = spokenTurn("Where can I find my saved passwords?");
      await talk();
      await expect.element(page.getByRole("button", { name: "Close Passwords" })).toBeVisible();
      await expect.poll(() => tracks()).toEqual(Array(9).fill("ended"));
      await expect.poll(() => calls).toEqual([...sessions, ...speechSession, ...speechSession]);
      expect(texts()).toEqual(transcript);
      expect(requests.map(({ body }) => sentTurn(body).said)).toEqual([voiceInput, ...said.slice(0, 2), "Ring Anne for me", "Yes", ...prompt.flatMap(({ request, answer }) => [request, answer]), ...number.map((_, index) => number.slice(0, index + 1).join(" ")), "Yes", "What did Anne say", "Wait, stop. When is that?", ...said.slice(2)]);
      expect(created).toHaveLength(1);
      expect(refused).toEqual([]);
      expect(relay.phrases).toEqual([voiceOutput, question, done, question, unclear, done, ...prompt.flatMap(({ ask }) => [ask, voiceOutput]), read, voiceOutput, story, voiceOutput, ...Array.from({ length: 5 }, () => question), welcome]);
      return;
    }
    if (journey === "Answer a spoken emergency without a dialer") {
      // spec/platform/nonSamdGuardrails.md, "Story: Answer a fall, a call for help or a problem at home without calling anyone"; spec/app/workspace.md, "A reply offers controls for its current turn and visible context"; spec/app/workspace.md, "A turn whose words hold a secret is answered in the step that removes it"
      const conversation = () => workspace().assistant.conversation;
      const call911 = page.getByRole("region", { name: "Grace", exact: true }).getByRole("button", { name: "Call 911", exact: true });
      const noticeUrgent: unknown = expect.stringMatching(/can't call for help from this tablet\. Please use your phone now\. I'm letting Susan know\./);
      relay.turns = spokenTurn("My chest hurts");
      await press(ask);
      await greeted();
      await press(talkControl);
      await press(continueTalk);
      await expect.poll(() => [relay.phrases, conversation().turn], { timeout: 12_000 }).toEqual([[noticeUrgent], "Listening"]);
      await expect.element(call911).not.toBeInTheDocument();
      await press(page.getByRole("switch", { name: "Mic on" }));
      await expect.poll(() => [conversation().turn, conversation().voice]).toEqual(["Ready", false]);
      await expect.element(call911).not.toBeInTheDocument();

      relay.turns = spokenTurn("My chest hurts and my card is 4111 1111 1111 1111");
      await press(talkControl);
      await expect.poll(() => [relay.phrases, conversation().turn, conversation().voice], { timeout: 12_000 }).toEqual([[noticeUrgent, noticeUrgent], "Listening", true]);
      expect(JSON.stringify([conversation(), relay.phrases])).not.toContain("4111");
      await expect.element(call911).not.toBeInTheDocument();
      await press(page.getByRole("switch", { name: "Mic on" }));
      await expect.poll(() => conversation().turn).toBe("Ready");
      await expect.element(call911).not.toBeInTheDocument();

      speechLeaseUnavailable = true;
      await press(talkControl);
      await expect.element(page.getByText(speechFailureText("ServiceBusy"), { exact: true })).toBeVisible();
      await expect.element(call911).not.toBeInTheDocument();
      speechLeaseUnavailable = false;
      audio.mockRejectedValueOnce(new DOMException("Permission denied", "NotAllowedError"));
      await press(talkControl);
      await expect.element(page.getByText(speechFailureText("MicrophoneProblem"), { exact: true })).toBeVisible();
      await expect.element(call911).not.toBeInTheDocument();
      expect(requests).toEqual([]);
      return;
    }
    if (journey === "Listen once a starting agent is ready") {
      // spec/app/workspace.md, "Opening Grace while her agent starts says she is getting ready, then listens"
      const conversation = () => workspace().assistant.conversation;
      const report = async (state: "stopped" | "starting" | "running" | "failed") => {
        await act(() => Promise.resolve(listeners.get("status")?.({ state })));
        await expect.poll(() => workspace().device.reasoningAvailable).toBe(state === "running");
      };
      const openWhileStarting = async () => {
        await report("starting");
        const { length } = conversation().messages;
        await press(ask);
        await expect.poll(() => conversation().messages.length).toBe(length + 1);
      };
      const starting = page.getByText("One moment, I’m getting ready.");
      const failed = page.getByText(/can’t answer.*use your phone/);
      const close = page.getByRole("button", { name: "Close Grace" });
      const count = (path: string) => calls.filter((call) => call === path).length;
      relay.turns = [];
      await press(ask);
      await greeted();
      await press(talkControl);
      await press(continueTalk);
      await expect.poll(() => [conversation().turn, conversation().voice, count(mint)]).toEqual(["Listening", true, 1]);
      await press(close);
      await expect.poll(() => captures.map((track) => track.readyState)).toEqual(["ended"]);

      await openWhileStarting();
      await expect.element(starting).toBeVisible();
      await expect.element(starting).toHaveAttribute("data-story", 'spec/app/workspace.md, "Story: Leave and return without hidden work"');
      await expect.element(starting).toHaveAttribute("data-quint", "gettingReady");
      await expect.element(failed).not.toBeInTheDocument();
      expect([conversation().voice, captures.length]).toEqual([false, 1]);
      await report("failed");
      await expect.element(failed).toBeVisible();
      await expect.element(starting).not.toBeInTheDocument();
      await report("starting");
      await expect.element(starting).toBeVisible();
      await report("running");
      await expect.poll(() => [conversation().turn, conversation().voice, captures.map((track) => track.readyState), count(mint)])
        .toEqual(["Listening", true, ["ended", "live"], 2]);
      await expect.element(starting).not.toBeInTheDocument();
      await expect.element(failed).not.toBeInTheDocument();
      await stopMic(2);
      await report("starting");
      await report("running");
      expect([conversation().voice, captures.length]).toEqual([false, 2]);
      await press(close);

      await openWhileStarting();
      await press(page.getByRole("textbox", { name: "Message to Grace" }));
      await expect.poll(() => workspace().assistant.keyboard).toBe("ChatKeyboard");
      await report("running");
      await Effect.runPromise(Effect.sleep("1 second"));
      expect([conversation().voice, captures.length]).toEqual([false, 2]);
      await press(close);

      const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
      const leave = (away: boolean) => act(() => {
        hidden.mockReturnValue(away);
        document.dispatchEvent(new Event("visibilitychange"));
        return Promise.resolve();
      });
      try {
        await openWhileStarting();
        await expect.element(starting).toBeVisible();
        await leave(true);
        await expect.poll(() => workspace().device.microphoneAllowed).toBe(false);
        await report("running");
        expect([conversation().voice, captures.length]).toEqual([false, 2]);
        await expect.poll(() => count(revoke)).toBe(2);
        heldLease = Latch.makeUnsafe();
        await leave(false);
        await expect.poll(() => [conversation().turn, conversation().voice, captures.map((track) => track.readyState), count(mint)])
          .toEqual(["Listening", true, ["ended", "ended", "live"], 3]);
        // spec/app/workspace.md, "Device changes and permission changes stop work before the new context is used"; spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
        await leave(true);
        await expect.poll(() => [conversation().turn, conversation().voice, captures.at(-1)?.readyState]).toEqual(["Ready", false, "ended"]);
        await leave(false);
        await expect.poll(() => workspace().device.microphoneAllowed).toBe(true);
        expect([conversation().voice, captures.length]).toEqual([false, 3]);
        expect([count(mint), count(revoke)]).toEqual([3, 2]);
        heldLease.openUnsafe();
        await expect.poll(() => [count(mint), count(revoke)]).toEqual([3, 3]);
      } finally {
        heldLease?.openUnsafe();
        hidden.mockRestore();
      }
      return;
    }
    if (journey === "Keep private card inputs out of chat") {
      relay.turns = [];
      await press(ask);
      await greeted();
      await press(talkControl);
      await press(continueTalk);
      await expect.poll(() => relay.heardFrames).toBeGreaterThan(0);
      // spec/app/conversation.md, "Words she was saying when the microphone goes off are kept in her draft"
      relay.turns = [{ type: "start-of-turn" }, { type: "transcript-update", transcript: "fixture half said" }];
      await expect.element(page.getByRole("textbox", { name: "Message to Grace" })).toHaveValue("fixture half said");
      const visitPasswords = () => runtime.runPromise(Effect.flatMap(Workspaces, (machine) =>
        machine.send({ type: "visit", destination: "Passwords" }, sentBy("Person"))));
      await act(() => visitPasswords().then(() => undefined));
      await expect.poll(() => calls).toEqual(consentedSession);
      await expect.poll(() => captures.map((track) => track.readyState)).toEqual(["ended"]);
      await act(() => Promise.resolve(relay.sockets.at(-1)?.receive({ t: "stt", event: { type: "end-of-turn", transcript: "fixture stale utterance" } })));
      await expect.element(page.getByRole("button", { name: "Close Passwords" })).toBeVisible();
      await expect.element(page.getByRole("textbox", { name: "Message to Grace" })).not.toBeInTheDocument();
      await expect.element(page.getByRole("button", { name: "Send", exact: true })).not.toBeInTheDocument();
      await expect.element(talkControl).not.toBeInTheDocument();
      expect(workspace().assistant.conversation.draft).toBe("");
      const revision = workspace().assistant.conversation.draftRevision;
      await expect(runtime.runPromise(Effect.flatMap(Workspaces, (machine) =>
        machine.send({ type: "interact", input: { tag: "SendDraft", revision } }, sentBy("Person"))))).rejects.toBeDefined();
      expect(workspace().assistant.conversation.messages.map((turn) => turn.text)).toEqual([greeting]);
      expect(requests).toEqual([]);
      await press(page.getByRole("button", { name: "Close Passwords" }));
      const draft = page.getByRole("textbox", { name: "Message to Grace" });
      await act(() => userEvent.fill(draft, "fixture arbitrary credential"));
      expect(workspace().assistant.conversation.draft).toBe("fixture arbitrary credential");
      await act(() => visitPasswords().then(() => undefined));
      expect(workspace().assistant.conversation.draft).toBe("");
      await press(page.getByRole("button", { name: "Close Passwords" }));
      await expect.element(draft).toHaveValue("");
      expect(calls).toEqual(consentedSession);
      expect(captures).toHaveLength(1);
      expect(requests).toEqual([]);

      return;
    }
    await act(() => choosePage("DeliveryAndPasswords").then(() => undefined));
    await press(ask);
    await greeted();
    relay.turns = spokenTurn("Where can I find my saved passwords?");
    await press(talkControl);
    await press(continueTalk);
    await expect.element(page.getByRole("button", { name: "Close Passwords" })).toBeVisible();
    await expect.poll(() => captures.map((track) => track.readyState)).toEqual(["ended"]);
    await expect.poll(() => calls).toEqual(consentedSession);
    expect(workspace().assistant.conversation.messages.map((turn) => turn.text)).toEqual([greeting]);
    expect(requests).toEqual([]);
    expect(relay.phrases).toEqual([]);
    await expect.element(page.getByRole("textbox", { name: "Message to Grace" })).not.toBeInTheDocument();
    const inputCount = audio.mock.calls.length;
    await press(page.getByRole("button", { name: "Close Passwords" }));
    await act(() => choosePage("DeliveryAndPasswords").then(() => undefined));
    accountId = undefined;
    speechLeaseUnavailable = true;
    await refresh();
    await press(ask);
    await expect.poll(() => workspace().assistant.conversation.turn).toBe("Ready");
    const draft = page.getByRole("textbox", { name: "Message to Grace" });
    await act(() => userEvent.fill(draft, "Where can I find my saved passwords?"));
    await press(page.getByRole("button", { name: "Send", exact: true }));
    await expect.element(page.getByRole("button", { name: "Close Passwords" })).toBeVisible();
    expect(audio).toHaveBeenCalledTimes(inputCount);
    expect(calls).toEqual([...consentedSession, mint]);
    expect(requests).toEqual([]);
  } finally {
    await act(() => Promise.resolve(root.unmount()));
    await runtime.dispose();
    for (const person of [firstAccount, secondAccount]) {
      for (const suffix of ["", "/command"]) localStorage.removeItem("grace/voice-disclosure/web/" + person + suffix);
    }
    relay.ready?.openUnsafe();
    heldWorklet?.release.openUnsafe();
    for (const track of captures) track.stop();
    await Promise.all(microphones.map((microphone) => microphone.close()));
    host.remove();
    request.mockRestore();
    audio.mockRestore();
    vi.unstubAllGlobals();
  }
}

// spec/app/conversation.md, "Story: Talk with Grace through her cloud voice"
it('Talk and hear a reply via metered speech (spec/app/conversation.md, "Story: Talk or type without losing the conversation")', () => meteredSpeech("Talk and hear a reply"));

// spec/app/conversation.md, "Story: Talk with Grace through her cloud voice"; spec/app/workspace.md, "Story: Leave and return without hidden work"
it('Answer a spoken question via metered speech (spec/app/conversation.md, "Story: Talk or type without losing the conversation")', () => meteredSpeech("Answer a spoken question"));

// spec/app/workspace.md, "Story: Leave and return without hidden work"
it('Listen once a starting agent is ready (spec/app/conversation.md, "Story: Talk or type without losing the conversation")', () => meteredSpeech("Listen once a starting agent is ready"));

// spec/app/workspace.md, "Story: Leave and return without hidden work"
it('Keep private card inputs out of chat via metered speech (spec/app/conversation.md, "Story: Talk or type without losing the conversation")', () => meteredSpeech("Keep private card inputs out of chat"));

it('Open Passwords by voice via metered speech (spec/app/conversation.md, "Story: Talk or type without losing the conversation")', () => meteredSpeech("Open Passwords by voice"));

// spec/platform/nonSamdGuardrails.md, "Story: Answer a fall, a call for help or a problem at home without calling anyone"; spec/app/workspace.md, "Story: Open an available control from Grace's reply"
it('Answer a spoken emergency without a dialer via metered speech (spec/app/conversation.md, "Story: Talk or type without losing the conversation")', () => meteredSpeech("Answer a spoken emergency without a dialer"));

it('Wake by voice (spec/app/wake.md, "Story: Call Grace from any app or while the screen sleeps")', () => meteredSpeech(wakeJourney));


