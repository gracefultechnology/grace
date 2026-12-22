// @vitest-environment happy-dom
// spec/app/conversation.md, "Story: Talk or type without losing the conversation"; spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
import { decodeServerFrame, validUplink } from "@elizaos/cloud";
import { Effect, Latch, ManagedRuntime } from "effect";
import { expect, it, onTestFinished, vi } from "vitest";
import { speechFailureText } from "../gen/app__conversation.ts";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import { application } from "../src/app.vibe";
import { SpeechActions } from "../src/graceSpeech.vibe";
import { fixtureRelay, relayQueueFrames, speechUplink } from "./speechRelay.ts";

const soon = <T>(read: () => T) => expect.poll(read, { timeout: 10_000, interval: 5 });

async function talking() {
  const speechPath = "/api/v1/voice/speech";
  const sessionId = "a0fe147c-3ee9-4e45-8104-e31cd1a2b6d7";
  const token = "8".repeat(42) + "A";
  const levels: number[] = [];
  const relay = fixtureRelay({ token, path: speechPath + "/ws", heard: (pcm) => { levels.push(new Int16Array(pcm)[0]); } });
  relay.sendAudio = false;
  const script: { onaudioprocess: ((event: { inputBuffer: { getChannelData: () => Float32Array } }) => void) | null } & Record<string, unknown> =
    { onaudioprocess: null, connect: () => undefined, disconnect: () => undefined };
  const node = { connect: () => undefined, disconnect: () => undefined, gain: { value: 0 } };
  vi.stubGlobal("AudioContext", class {
    readonly sampleRate = 16_000;
    readonly currentTime = 0;
    readonly destination = node;
    resume() { return Promise.resolve(); }
    suspend() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
    createMediaStreamSource() { return node; }
    createScriptProcessor() { return script; }
    createGain() { return node; }
  });
  vi.stubGlobal("WebSocket", relay.Socket);
  const media = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: () => Promise.resolve({ getTracks: () => [{ stop: () => undefined }] }) } });
  vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
    const { pathname } = new URL(input instanceof Request ? input.url : String(input), location.href);
    if (pathname === "/api/auth/session") return Promise.resolve(Response.json({ account: null }));
    if (pathname === speechPath + "/consent") return Promise.resolve(Response.json({ consented: true }));
    if (pathname === speechPath + "/session") return Promise.resolve(Response.json({
      version: 1, sessionId, token, expiresAt: new Date(Date.now() + 60_000).toISOString(), wsUrl: `ws://localhost:8787${speechPath}/ws?sessionId=${sessionId}`,
    }));
    if (pathname.endsWith("/revoke")) return Promise.resolve(Response.json({ revoked: true }));
    return Promise.resolve(new Response(null, { status: 404 }));
  });
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, cloud: { url: "https://cloud.example.test", key: "test" } }));
  onTestFinished(async () => {
    relay.ready?.openUnsafe();
    relay.connected?.openUnsafe();
    await runtime.dispose();
    if (media) Object.defineProperty(navigator, "mediaDevices", media);
    else Reflect.deleteProperty(navigator, "mediaDevices");
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const send = (event: Parameters<Workspaces["Service"]["send"]>[0], by: "Host" | "Person") => runtime.runPromise(Effect.flatMap(Workspaces, (workspace) => workspace.send(event, sentBy(by))));
  const conversation = () => runtime.runSync(Effect.flatMap(Workspaces, (workspace) => workspace.get())).assistant.conversation;
  await send({ type: "setAvailability", availability: { connection: "Online", reasoning: true, microphone: true, observation: false } }, "Host");
  await send({ type: "openGrace" }, "Person");
  await soon(() => conversation().turn).toBe("Ready");
  let level = 0;
  return {
    relay,
    levels,
    conversation,
    said: () => conversation().messages.map(({ text }) => text),
    socket: () => relay.sockets[relay.sockets.length - 1],
    talk: () => runtime.runPromise(Effect.flatMap(SpeechActions, (speech) => speech.talk({ scope: undefined, use: "talk" }))),
    speak: (frames: number) => {
      for (let frame = 0; frame < frames; frame++) {
        level++;
        script.onaudioprocess?.({ inputBuffer: { getChannelData: () => new Float32Array(1024).fill(level / 32_767) } });
      }
    },
  };
}

// spec/app/conversation.md, "Story: Talk or type without losing the conversation"
it('One spoken number with a pause in it is one message (spec/app/conversation.md, "Story: Talk or type without losing the conversation")', async () => {
  const { relay, socket, talk, speak, said, levels, conversation } = await talking();
  relay.ready = Latch.makeUnsafe();
  relay.connected = Latch.makeUnsafe();
  relay.turns = [
    { type: "start-of-turn" }, { type: "transcript-update", transcript: "Call 555" }, { type: "eager-end-of-turn", transcript: "Call 555", afterFrames: 2 },
    { type: "turn-resumed", afterFrames: 1 }, { type: "transcript-update", transcript: "Call 555 0142" }, { type: "end-of-turn", transcript: "Call 555 0142", afterFrames: 2 },
  ];
  await talk();
  speak(3);
  await soon(() => socket()?.readyState).toBe(1);
  expect(relay.heardFrames + relay.lostFrames).toBe(0);
  relay.connected.openUnsafe();
  relay.ready.openUnsafe();
  await soon(() => levels).toEqual([1, 2, 3]);

  relay.uplinkHeld = true;
  speak(3);
  expect([socket().bufferedAmount, relay.heardFrames]).toEqual([3 * 2048, 3]);
  socket().drain(1);
  expect([socket().bufferedAmount, relay.heardFrames, relay.turns.length]).toEqual([2 * 2048, 4, 1]);
  expect([conversation().turn, said()]).toEqual(["Listening", []]);
  relay.uplinkHeld = false;
  socket().drain();
  expect([socket().bufferedAmount, levels, relay.lostFrames]).toEqual([0, [1, 2, 3, 4, 5, 6], 0]);
  await soon(said).toEqual(["Call 555 0142"]);
});

// spec/app/conversation.md, "Story: Talk or type without losing the conversation"
it.each([
  { fault: "an outage in the middle of a turn", ends: "error", told: [speechFailureText("ServiceBusy")] },
  { fault: "a dropped connection in the middle of a turn", ends: "close", told: [] },
  { fault: "more waiting audio than the relay accepts", ends: undefined, told: [speechFailureText("ServiceBusy")] },
] as const)('The microphone goes off after $fault (spec/app/conversation.md, "Story: Talk or type without losing the conversation")', async ({ ends, told }) => {
  const { relay, socket, talk, speak, said, conversation } = await talking();
  relay.turns = [{ type: "start-of-turn" }, { type: "transcript-update", transcript: "My password is b as in" }, ...(ends ? [{ type: ends, afterFrames: 1 }] : [])];
  await talk();
  await soon(() => { speak(1); return relay.heardFrames; }).toBeGreaterThan(0);
  relay.stalled = ends === undefined;
  if (relay.stalled) {
    const before = relay.heardFrames;
    speak(10);
    expect(relay.heardFrames).toBe(before);
    socket().resume();
    expect(relay.heardFrames).toBe(before + 10);
    speak(relayQueueFrames);
    expect(socket().readyState).toBe(1);
  }
  speak(1);
  expect(socket().readyState).toBe(3);
  await soon(() => conversation().voice).toBe(false);
  expect(said()).toEqual(expect.arrayContaining([...told]));
});

// spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
it("The test relay sends only messages that Eliza's codec accepts", async () => {
  const relay = fixtureRelay({ token: "token", path: "/ws" });
  const socket = new relay.Socket("ws://localhost/ws");
  const received: string[] = [];
  socket.addEventListener("message", (event) => {
    const data: unknown = event instanceof MessageEvent ? event.data : undefined;
    const frame = typeof data === "string" ? decodeServerFrame(data) : data instanceof ArrayBuffer ? decodeServerFrame(new Uint8Array(data)) : undefined;
    received.push(frame === undefined ? `refused: ${String(data)}` : frame.kind === "stt" ? frame.event : frame.kind);
  });
  await soon(() => socket.readyState).toBe(1);
  socket.send(JSON.stringify({ t: "hello", token: "token", errorReasons: true, extend: true }));
  await soon(() => received).toEqual(["ready", "SttConnected"]);
  relay.turns = [
    { type: "start-of-turn" }, { type: "transcript-update", transcript: "Call 555" }, { type: "eager-end-of-turn", transcript: "Call 555" },
    { type: "turn-resumed" }, { type: "end-of-turn", transcript: "Call 555 0142" }, { type: "error", afterFrames: 1 },
  ];
  socket.send(new ArrayBuffer(2048));
  socket.send(JSON.stringify({ t: "tts", id: "7", text: "Calling now.", flush: true }));
  socket.send(JSON.stringify({ t: "finish", id: "7" }));
  socket.finishWindow();
  socket.send(new ArrayBuffer(2048));
  await soon(() => received.slice(2)).toEqual(["StartOfTurn", "TranscriptUpdate", "EagerEndOfTurn", "TurnResumed", "EndOfTurn", "audio", "complete", "extended", "error"]);
});

// spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
it("The test relay hears audio only after connected, in the chunks and the one minute the real relay accepts", () => {
  const uplink = speechUplink(0);
  expect([uplink.admit(2048, 0), uplink.admit(3201, 0)]).toEqual(["lost", "refused"]);
  uplink.connect();
  for (const bytes of [0, 1, 2, 3, 3199, 3200, 3202]) expect([bytes, uplink.admit(bytes, 1) === "heard"]).toEqual([bytes, validUplink(bytes)]);
  const full = speechUplink(0);
  full.connect();
  expect(Array.from({ length: 600 }, () => full.admit(3200, 59_999)).every((verdict) => verdict === "heard")).toBe(true);
  expect([full.admit(2, 59_999), full.admit(3200, 60_000)]).toEqual(["refused", "heard"]);
});
