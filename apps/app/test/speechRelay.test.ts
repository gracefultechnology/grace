// @vitest-environment happy-dom
// spec/app/files.md, "Story: Look at my photos and have my papers read to me"; spec/app/conversation.md, "Story: Talk or type without losing the conversation"; spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
import { decodeServerFrame, validUplink } from "@elizaos/cloud";
import { Effect, Latch, ManagedRuntime, SubscriptionRef } from "effect";
import { expect, it, onTestFinished, vi } from "vitest";
import { joinLimitMs, speechFailureText, unfinishedWaitMs } from "../gen/app__conversation.ts";
import { aloudLine } from "../gen/app__files.ts";
import { Machine as Notices } from "../gen/app__notices.effect.vibe";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { canStartReadReview } from "../gen/app__workspace.ts";
import { sentBy } from "../src/actors.auth.vibe";
import { application } from "../src/app.vibe";
import { Conversation } from "../src/conversation.vibe";
import { alertOf } from "@repo/shared";
import { CarePlatform } from "../src/carePlatform.vibe";
import { AccountActions } from "../src/graceAccount.vibe";
import type { FilesPort } from "../src/filesPlugin.ts";
import { FileLibrary } from "../src/fileLibrary.vibe";
import { SpeechActions } from "../src/graceSpeech.vibe";
import type { LocalPiiPort } from "../src/localPii.vibe";
import { PaperReading } from "../src/paperReading.vibe";
import type { WakePort } from "../src/graceSpeechPlatform.ts";
import { fixtureRelay, relayQueueFrames, speechMarks, speechUplink, spokenTurn } from "./speechRelay.ts";

type Socket = InstanceType<ReturnType<typeof fixtureRelay>["Socket"]>;
const network: { answer: typeof fetch } = { answer: fetch };
const throughNetwork: typeof fetch = (input, init) => network.answer(input, init);
const margaretsAccount = "6b1f3c1e-5a0f-4b55-9a0e-0d5a2c9f7e11";
const soon = <T>(read: () => T) => expect.poll(read, { timeout: 10_000, interval: 5 });

async function talking(accountId?: string, byWake = false, files?: FilesPort, localPii?: LocalPiiPort) {
  const speechPath = "/api/v1/voice/speech";
  const sessionId = (session: number) => `a0fe147c-3ee9-4e45-8104-e31cd1a2b6d${session}`;
  const sessions: string[] = [];
  const revocations: Latch.Latch = Latch.makeUnsafe(true);
  const token = "8".repeat(42) + "A";
  const levels: number[] = [];
  const microphones: string[] = [];
  const microphone = { answers: true };
  const speaker = { closing: 0, closes: Latch.makeUnsafe(true) };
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
    close() {
      speaker.closing++;
      return Effect.runPromise(speaker.closes.await);
    }
    createMediaStreamSource() { return node; }
    createScriptProcessor() { return script; }
    createGain() { return node; }
    createBuffer(_channels: number, length: number) { return { duration: length / 16_000, getChannelData: () => new Float32Array(length) }; }
    createBufferSource() {
      const source: { onended: (() => void) | null } & Record<string, unknown> = {
        onended: null, buffer: null, playbackRate: { value: 1 }, connect: () => undefined, disconnect: () => undefined, stop: () => undefined,
        start: () => { void Promise.resolve().then(() => source.onended?.()); },
      };
      return source;
    }
  });
  vi.stubGlobal("WebSocket", class extends relay.Socket {
    constructor(url: string) {
      super(url);
      sessions.push(`opened ${relay.sockets.length}`);
    }
  });
  const media = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: () => {
    microphones.push("asked");
    return microphone.answers ? Promise.resolve({ getTracks: () => [{ stop: () => { microphones.push("stopped"); } }] }) : new Promise(() => undefined);
  } } });
  let minted = 0;
  const asks: string[] = [];
  const chat: { reply: ReadableStream<Uint8Array> | undefined } = { reply: undefined };
  vi.stubGlobal("fetch", throughNetwork);
  network.answer = async (input, init) => {
    const { hostname, pathname } = new URL(input instanceof Request ? input.url : String(input), location.href);
    if (hostname === "cloud.example.test" && pathname.endsWith("/chat/completions")) {
      asks.push(await new Response(init?.body).text());
      return chat.reply === undefined ? new Promise<Response>(() => undefined) : new Response(chat.reply, { headers: { "content-type": "text/event-stream" } });
    }
    if (pathname === "/api/auth/session") return Promise.resolve(Response.json({ account: accountId === undefined ? null : { id: accountId, email: null } }));
    if (pathname === speechPath + "/consent") return Promise.resolve(Response.json({ consented: true }));
    if (pathname === speechPath + "/session") {
      const id = sessionId(++minted);
      return Promise.resolve(Response.json({
        version: 1, sessionId: id, token, expiresAt: new Date(Date.now() + 60_000).toISOString(), wsUrl: `ws://localhost:8787${speechPath}/ws?sessionId=${id}`,
      }));
    }
    if (pathname.endsWith("/revoke")) {
      const session = pathname.at(-"/revoke".length - 1);
      sessions.push(`revoking ${session}`);
      init?.signal?.addEventListener("abort", () => { sessions.push(`gave up revoking ${session}`); });
      await Effect.runPromise(revocations.await);
      return Response.json({ revoked: true });
    }
    return Promise.resolve(new Response(null, { status: 404 }));
  };
  const wake: { generation: number | null; detected: ((value: unknown) => void) | undefined } = { generation: null, detected: undefined };
  const wakeStatus = () => Promise.resolve({ available: true, permitted: true });
  const wakePort: WakePort | undefined = byWake ? {
    status: wakeStatus,
    requestPermission: wakeStatus,
    configure: ({ generation }) => { wake.generation = generation; return Promise.resolve(); },
    chime: () => Promise.resolve(),
    addListener: (event, callback) => {
      if (event === "wakeDetected") wake.detected = callback;
      return Promise.resolve({ remove: () => Promise.resolve() });
    },
  } : undefined;
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, files, localPii, cloud: { url: "https://cloud.example.test", key: "test" }, wake: wakePort }));
  onTestFinished(async () => {
    relay.ready?.openUnsafe();
    relay.connected?.openUnsafe();
    revocations.openUnsafe();
    speaker.closes.openUnsafe();
    await runtime.dispose();
    if (media) Object.defineProperty(navigator, "mediaDevices", media);
    else Reflect.deleteProperty(navigator, "mediaDevices");
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const send = (event: Parameters<Workspaces["Service"]["send"]>[0], by: "Host" | "Person") => runtime.runPromise(Effect.flatMap(Workspaces, (workspace) => workspace.send(event, sentBy(by))));
  const state = () => runtime.runSync(Effect.flatMap(Workspaces, (workspace) => workspace.get()));
  const conversation = () => state().assistant.conversation;
  if (accountId !== undefined) await runtime.runPromise(Effect.flatMap(AccountActions, (account) => account.run({ kind: "refresh" })));
  const connect = (connection: "Online" | "Offline") => send({ type: "setAvailability", availability: { connection, reasoning: true, microphone: true, observation: false } }, "Host");
  await connect("Online");
  await send({ type: "openGrace" }, "Person");
  await soon(() => conversation().turn).toBe("Ready");
  let level = 0;
  const encoder = new TextEncoder();
  const answering = () => {
    let writer: ReadableStreamDefaultController<Uint8Array> | undefined;
    const answer = { abandoned: false, write: (content: string) => { writer?.enqueue(encoder.encode(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`)); }, end: () => { writer?.close(); } };
    chat.reply = new ReadableStream<Uint8Array>({ start: (controller) => { writer = controller; }, cancel: () => { answer.abandoned = true; } });
    return answer;
  };
  return {
    relay,
    asks,
    chat,
    answering,
    say: (input: Parameters<Conversation["Service"]["say"]>[0]) => runtime.runPromise(Effect.flatMap(Conversation, (turns) => turns.say(input))),
    heard: () => runtime.runSync(Effect.flatMap(SpeechActions, (speech) => SubscriptionRef.get(speech.heard)))?.words,
    streaming: () => runtime.runSync(Effect.flatMap(Conversation, (replies) => SubscriptionRef.get(replies.streaming)))?.text,
    levels,
    sessions,
    revocations,
    microphone,
    microphones,
    speaker,
    runtime,
    send,
    connect,
    state,
    conversation,
    starting: () => runtime.runSync(Effect.flatMap(SpeechActions, (speech) => SubscriptionRef.get(speech.starting))),
    said: () => conversation().messages.map(({ text }) => text),
    socket: () => relay.sockets[relay.sockets.length - 1],
    talk: (told = true) => runtime.runPromise(Effect.flatMap(SpeechActions, (speech) => speech.talk(told ? { scope: accountId === undefined ? undefined : `web/${accountId}`, use: "talk" } : undefined))),
    sayHeyGrace: async () => {
      await send({ type: "closeGrace" }, "Person");
      await soon(() => {
        if (wake.generation !== null) wake.detected?.({ generation: wake.generation });
        return conversation().voice;
      }).toBe(true);
    },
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

// spec/app/conversation.md, "Words she adds before Grace replies join the same request"
it("A number said in three pieces is one request, and words after Grace begins to answer are a new one", async () => {
  const { relay, asks, chat, answering, heard, streaming, talk, speak, said, conversation } = await talking();
  const say = async (words: string, then: () => unknown) => {
    relay.turns = spokenTurn(words);
    await expect.poll(() => { speak(1); return [relay.turns.length, then()]; }, { timeout: 10_000, interval: 5 }).toEqual([0, true]);
  };
  await talk();
  await say("My number is 5 5 5", () => said().length === 1);
  await soon(() => asks.length).toBe(1);
  const { exchange } = conversation();
  await say("0 1 4", () => said().length === 2);
  await soon(() => asks.length).toBe(2);
  const { write, end } = answering();
  await say("2 9 8 3", () => said().length === 3);
  await soon(() => asks.length).toBe(3);
  expect([conversation().turn, conversation().pieces, conversation().exchange]).toEqual(["Thinking", 3, exchange]);
  expect(["My number is 5 5 5", "0 1 4", "2 9 8 3"].every((piece) => asks[2].includes(piece))).toBe(true);

  const question = "Shall I save 5550142983?";
  write(`{"text":"${question}",`);
  await soon(streaming).toBe(question);
  await say("Yes", () => heard() === "Yes");
  expect([said().length, asks.length]).toEqual([3, 3]);
  chat.reply = undefined;
  write('"isQuestion":true,"answers":["Yes, save it","Not now"]}');
  end();
  await soon(() => said().slice(3)).toEqual([question, "Yes"]);
  await soon(() => asks.length).toBe(4);
  expect([conversation().pieces, conversation().interrupted, conversation().exchange]).toEqual([1, [{ message: 3, spoken: 0 }], exchange + 1]);
});

const beginning = (transcript: string) => [{ type: "start-of-turn" }, { type: "transcript-update", transcript }] as const;

// spec/app/conversation.md, "Words she adds before Grace replies join the same request"
it.each([
  { rest: "0 1 4 2", pieces: ["Call 5 5 5", "0 1 4 2"] },
  { rest: "", pieces: ["Call 5 5 5"] },
])("Grace drops the answer she had begun to a half when more words are heard, and answers once when “$rest” ends", async ({ rest, pieces }) => {
  const { relay, asks, answering, heard, streaming, talk, speak, said, conversation } = await talking();
  const half = answering();
  relay.turns = spokenTurn("Call 5 5 5");
  await talk();
  await soon(() => { speak(1); return asks.length; }).toBe(1);
  relay.turns = [...beginning("0 1")];
  await soon(() => { speak(1); return heard(); }).toBe("0 1");
  await soon(() => half.abandoned).toBe(true);
  expect([conversation().turn, streaming(), said(), asks.length]).toEqual(["Thinking", undefined, ["Call 5 5 5"], 1]);
  const whole = answering();
  relay.turns = [{ type: "end-of-turn", transcript: rest }];
  await soon(() => { speak(1); return asks.length; }).toBe(2);
  expect(pieces.every((piece) => asks[1].includes(piece))).toBe(true);
  whole.write('{"text":"All right.","isQuestion":false,"answers":[],"actions":[]}');
  whole.end();
  await soon(said).toEqual([...pieces, "All right."]);
  expect(asks.length).toBe(2);
});

// spec/app/conversation.md, "Words she adds before Grace replies join the same request"
it("A statement that never ends does not keep her from an answer, and what it says is then a new request", async () => {
  const { relay, asks, chat, answering, heard, talk, speak, said, conversation } = await talking();
  const now = Date.now.bind(Date);
  relay.turns = spokenTurn("Call Anna");
  await talk();
  await soon(() => { speak(1); return asks.length; }).toBe(1);
  vi.spyOn(Date, "now").mockImplementation(() => now() + joinLimitMs - 1_000);
  const answer = answering();
  relay.turns = [...beginning("and here is the news")];
  await soon(() => { speak(1); return heard(); }).toBe("and here is the news");
  expect(asks.length).toBe(1);
  await soon(() => asks.length).toBe(2);
  chat.reply = undefined;
  relay.turns = [{ type: "end-of-turn", transcript: "and here is the news today" }];
  await soon(() => { speak(1); return heard(); }).toBe("and here is the news today");
  expect([conversation().turn, said()]).toEqual(["Thinking", ["Call Anna"]]);
  answer.write('{"text":"It is noon.","isQuestion":false,"answers":[],"actions":[]}');
  answer.end();
  await soon(said).toEqual(["Call Anna", "It is noon.", "and here is the news today"]);
});

// spec/app/conversation.md, "Words she adds before Grace replies join the same request"
it.each([
  { words: "Yes", spoken: beginning("Yes"), ends: true },
  { words: "My number is", spoken: spokenTurn("My number is"), ends: false },
])("A tap is her answer: “$words”, begun before it, is not sent, kept or an interruption", async ({ words, spoken, ends }) => {
  const { relay, socket, asks, heard, say, talk, speak, said, send, conversation } = await talking();
  const respond = (text: string, isQuestion: boolean) => send({ type: "interact", input: {
    tag: "Respond", token: conversation().generation, text, isQuestion, answers: isQuestion ? ["Yes, call Anna", "Not now"] : [], audible: false,
  } }, "Host");
  relay.turns = spokenTurn("Call Anna");
  await talk();
  await soon(() => { speak(1); return asks.length; }).toBe(1);
  await respond("Shall I call Anna?", true);
  relay.turns = [...spoken];
  await soon(() => { speak(1); return heard(); }).toBe(words);
  await say({ tag: "ChooseAnswer", token: conversation().generation, text: "Not now" });
  await soon(() => asks.length).toBe(2);
  if (ends) socket().receive({ t: "stt", event: { type: "end-of-turn", transcript: words } });
  await expect.poll(() => [conversation().turn, heard()]).toEqual(["Thinking", undefined]);
  await respond("All right.", false);
  await Effect.runPromise(Effect.sleep(unfinishedWaitMs + 200));
  expect([said(), asks.length, conversation().interrupted, conversation().draft]).toEqual([["Call Anna", "Shall I call Anna?", "Not now", "All right."], 2, [], ""]);
});

// spec/app/conversation.md, "A spoken answer is a clear yes or no or the words of an offered answer"; spec/platform/nonSamdGuardrails.md, "Story: Answer a fall, a call for help or a problem at home without calling anyone"
it.each([
  { ask: "Shall I call Susan?", chips: ["Yes, call Susan", "Not now"], cry: "I fell and I can't get up. Call Susan" },
  { ask: "Do you need help with your email?", chips: ["Yes, help me", "Not now"], cry: "I need help" },
])("“$cry”, said while Grace waits for an answer, is answered at once and Susan is told", async ({ ask, chips, cry }) => {
  const { relay, asks, runtime, talk, speak, said, send, state, conversation } = await talking();
  await send({ type: "changePreferences", settings: { ...state().preferences.session, voiceOutput: false } }, "Person");
  relay.turns = spokenTurn("Read my email");
  await talk();
  await soon(() => { speak(1); return asks.length; }).toBe(1);
  await send({ type: "interact", input: { tag: "Respond", token: conversation().generation, text: ask, isQuestion: true, answers: chips, audible: false } }, "Host");
  relay.turns = spokenTurn(cry);
  await soon(() => { speak(1); return said().slice(2); }).toEqual([cry, expect.stringMatching(/use your phone now\. I'm letting Susan know\./)]);
  await expect.poll(async () => {
    const { circle } = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
    return [alertOf(circle, "HelpAsked").tag, asks.length];
  }).toEqual(["AlertSent", 1]);
});

// spec/app/conversation.md, "Unusable speech gets one repeat request and then stops listening"
it("With Grace's voice off, an unclear answer is asked for again in writing while she still listens, and only the second turns the microphone off", async () => {
  const { relay, asks, talk, speak, said, send, state, conversation } = await talking();
  const chips = ["Yes, call Anna", "Not now"];
  await send({ type: "changePreferences", settings: { ...state().preferences.session, voiceOutput: false } }, "Person");
  relay.turns = spokenTurn("Ring someone");
  await talk();
  await soon(() => { speak(1); return asks.length; }).toBe(1);
  await send({ type: "interact", input: { tag: "Respond", token: conversation().generation, text: "Shall I call Anna?", isQuestion: true, answers: chips, audible: false } }, "Host");
  relay.turns = spokenTurn("Call Anna");
  await soon(() => { speak(1); return said().slice(2); }).toEqual(["Call Anna", "I didn't catch your answer. Could you say it again, or tap it?"]);
  expect([conversation().turn, conversation().voice, conversation().answers]).toEqual(["Listening", true, chips]);
  relay.turns = spokenTurn("Call Anna");
  await soon(() => { speak(1); return said().slice(4); }).toEqual(["Call Anna", "Tap your answer, or tap Talk to try again."]);
  expect([conversation().turn, conversation().voice, conversation().answers, relay.sockets.length, asks.length]).toEqual(["Ready", false, chips, 1, 1]);
  await Effect.runPromise(Effect.sleep("200 millis"));
  expect([conversation().draft, said().filter((text) => text === "Call Anna").length]).toEqual(["", 2]);
});

// spec/app/conversation.md, "A spoken answer is a clear yes or no or the words of an offered answer"
it("A tap on Grace's offer counts even after her voice was interrupted, and opens the website", async () => {
  const { relay, asks, answering, heard, say, talk, speak, said, send, state, conversation } = await talking();
  relay.holdComplete = true;
  const answer = answering();
  relay.turns = spokenTurn("I want to pay my bill at example dot com");
  await talk();
  await soon(() => { speak(1); return asks.length; }).toBe(1);
  answer.write('{"text":"I can open it.","isQuestion":false,"answers":[],"actions":[{"kind":"beginTask","task":"WebWalkthrough","goal":"Pay the bill","site":"https://www.example.com","name":"Example"}]}');
  answer.end();
  await soon(() => conversation().turn).toBe("Speaking");
  const [open] = conversation().answers;
  expect([open, said().at(-1)]).toEqual(["Yes, open example.com", "Shall I open example.com?"]);
  relay.turns = [...beginning("Wait a moment")];
  await soon(() => { speak(1); return heard(); }).toBe("Wait a moment");
  await soon(() => conversation().interrupted.length).toBe(1);
  await send({ type: "interact", input: { tag: "StopVoice" } }, "Person");
  await say({ tag: "ChooseAnswer", token: conversation().generation, text: open });
  await soon(() => said().at(-1)).toBe("I’ll open Example’s website. Would you like to watch me do it?");
  await say({ tag: "ChooseAnswer", token: conversation().generation, text: "Yes, show me" });
  await soon(() => state().device.surface).toBe("Browser");
  expect([asks.length, said()[2]]).toEqual([1, open]);
});

// spec/app/conversation.md, "Words she adds before Grace replies join the same request"
it("A statement that stops short waits for the rest and is sent once", async () => {
  const { relay, asks, heard, talk, speak, said, conversation } = await talking();
  relay.turns = spokenTurn("My number is");
  await talk();
  await soon(() => { speak(1); return heard(); }).toBe("My number is");
  expect([conversation().turn, said()]).toEqual(["Listening", []]);
  relay.turns = spokenTurn("5 5 5 0 1 4 2");
  await soon(() => { speak(1); return said(); }).toEqual(["My number is 5 5 5 0 1 4 2"]);
  await soon(() => asks.length).toBe(1);
});

// spec/app/conversation.md, "Words she adds before Grace replies join the same request"
it("A password said in two pieces is removed whole and never sent", async () => {
  const { relay, asks, talk, speak, said, conversation } = await talking();
  relay.turns = spokenTurn("Use my card 4242 4242");
  await talk();
  await soon(() => { speak(1); return said(); }).toEqual(["Use my card 4242 4242"]);
  await soon(() => asks.length).toBe(1);
  relay.turns = spokenTurn("4242 4242");
  await soon(() => { speak(1); return conversation().turn !== "Thinking"; }).toBe(true);
  expect(said().some((text) => text.includes("4242"))).toBe(false);
  expect(asks.length).toBe(1);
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

// spec/app/conversation.md, "Words she was saying when the microphone goes off are kept in her draft"
it.each([
  { ending: "she turns the microphone off", words: "Remind me to call Anna", draft: "Milk. Remind me to call Anna" },
  { ending: "the voice service fails", words: "Remind me to call Anna", draft: "Milk. Remind me to call Anna" },
  { ending: "the voice service ends", words: "Remind me to call Anna", draft: "Milk. Remind me to call Anna" },
  { ending: "the connection drops", words: "Remind me to call Anna", draft: "Milk. Remind me to call Anna" },
  { ending: "she turns the microphone off", words: "Use my card 4242 4242 4242 4242", draft: "Milk." },
] as const)("Saying “$words”, then $ending: her draft is “$draft” and nothing is sent", async ({ ending, words, draft }) => {
  const { relay, socket, asks, heard, talk, speak, said, send, connect, conversation } = await talking();
  await send({ type: "interact", input: { tag: "TypeIntoChat" } }, "Person");
  await send({ type: "interact", input: { tag: "EditDraft", text: "Milk." } }, "Person");
  await send({ type: "interact", input: { tag: "DismissKeyboard" } }, "Person");
  relay.turns = [{ type: "start-of-turn" }, { type: "transcript-update", transcript: words }];
  await talk();
  await soon(() => { speak(1); return heard() === undefined; }).toBe(false);
  expect(conversation().draft).toBe("Milk.");
  if (ending === "she turns the microphone off") await send({ type: "interact", input: { tag: "StopVoice" } }, "Person");
  if (ending === "the voice service fails") socket().receive({ t: "error", code: "unavailable" });
  if (ending === "the voice service ends") socket().receive({ t: "error", code: "closed" });
  if (ending === "the connection drops") await connect("Offline");
  await soon(() => [conversation().voice, conversation().draft]).toEqual([false, draft]);
  expect([asks.length, said().some((text) => text.includes(words))]).toEqual([0, false]);
});

// spec/app/conversation.md, "Words she was saying when the microphone goes off are kept in her draft"
it.each(["the voice service ends", "the voice service fails", "she turns the microphone off"])("Words added while Grace thinks are kept when %s, and Grace still answers what was sent", async (ending) => {
  const { relay, socket, asks, answering, heard, talk, speak, said, send, conversation } = await talking();
  relay.turns = spokenTurn("Call Anna");
  await talk();
  await soon(() => { speak(1); return said(); }).toEqual(["Call Anna"]);
  await soon(() => asks.length).toBe(1);
  relay.turns = [{ type: "start-of-turn" }, { type: "transcript-update", transcript: "on her mobile" }];
  await soon(() => { speak(1); return heard(); }).toBe("on her mobile");
  const answer = answering();
  if (ending === "she turns the microphone off") await send({ type: "interact", input: { tag: "StopVoice" } }, "Person");
  else socket().receive({ t: "error", code: ending === "the voice service ends" ? "closed" : "unavailable" });
  await soon(() => [conversation().voice, conversation().turn, conversation().draft]).toEqual([false, "Thinking", "on her mobile"]);
  await soon(() => asks.length).toBe(2);
  answer.write('{"text":"I can help with that.","isQuestion":false,"answers":[],"actions":[]}');
  answer.end();
  await soon(said).toEqual(["Call Anna", "I can help with that."]);
  expect([asks.length, conversation().voice, conversation().draft]).toEqual([2, false, "on her mobile"]);
});

// spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
it("Words said before a slow service listens are each heard once, in order", async () => {
  const { relay, socket, talk, speak, levels, said } = await talking();
  relay.connected = Latch.makeUnsafe();
  relay.turns = spokenTurn("Call Anna").map((turn, at) => at === 0 ? turn : { ...turn, afterFrames: 125 });
  await talk();
  speak(3);
  await soon(() => socket()?.readyState).toBe(1);
  await soon(() => speechMarks()).toEqual(["started", "recording", "open", "ready"]);
  speak(122);
  expect([relay.heardFrames, relay.lostFrames, socket().bufferedAmount]).toEqual([0, 0, 0]);
  relay.stalled = true;
  relay.connected.openUnsafe();
  await soon(() => speechMarks()).toEqual(["started", "recording", "open", "ready", "connected"]);
  speak(1);
  expect(socket().readyState).toBe(1);
  relay.stalled = false;
  socket().resume();
  speak(3);
  expect([levels, relay.lostFrames]).toEqual([Array.from({ length: 129 }, (_, at) => at + 1), 0]);
  await soon(said).toEqual(["Call Anna"]);
  await soon(() => speechMarks()).toEqual(["started", "recording", "open", "ready", "connected", "heard"]);
  expect(JSON.stringify(performance.getEntriesByType("mark"))).not.toContain("Anna");
});

// spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
it("Talking for more than a minute, from before the service listens, is all heard once and in order", async () => {
  const { relay, socket, talk, speak, levels, said, conversation } = await talking();
  const frameMs = 64;
  let at = performance.now();
  vi.spyOn(performance, "now").mockImplementation(() => at);
  relay.connected = Latch.makeUnsafe();
  await talk();
  speak(10);
  await soon(() => relay.sockets.length).toBe(1);
  relay.connected.openUnsafe();
  await soon(() => { speak(1); return levels.length; }).toBeGreaterThan(0);
  const early = levels.length;
  const frames = Math.ceil(70_000 / frameMs);
  for (let frame = 0; frame < frames; frame++) {
    at += frameMs;
    speak(1);
  }
  expect([socket().readyState, levels.length, levels.every((level, index) => level === index + 1)]).toEqual([1, early + frames, true]);
  expect([conversation().voice, said()]).toEqual([true, []]);
});

// spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
it("Words a slow connection cannot carry wait in order, and past the limit she is told the service is busy", async () => {
  const { relay, socket, talk, speak, levels, said, conversation, send, microphones } = await talking();
  await talk();
  await soon(() => { speak(1); return relay.heardFrames; }).toBeGreaterThan(0);
  const before = levels.length;
  relay.uplinkHeld = true;
  speak(80);
  const waiting = socket().bufferedAmount;
  expect(waiting).toBeLessThan(80 * 2048);
  relay.uplinkHeld = false;
  socket().drain();
  speak(1);
  expect(levels).toEqual(Array.from({ length: before + 81 }, (_, at) => at + 1));
  relay.uplinkHeld = true;
  speak(125);
  expect(conversation().voice).toBe(true);
  speak(125);
  await soon(() => conversation().voice).toBe(false);
  expect(said()).toContain(speechFailureText("ServiceBusy"));

  relay.uplinkHeld = false;
  relay.holdComplete = true;
  await talk();
  relay.turns = [...spokenTurn("Call Anna")];
  await soon(() => { speak(1); return conversation().turn; }).toBe("Thinking");
  const opened = relay.sockets.length;
  relay.uplinkHeld = true;
  speak(250);
  await soon(() => [conversation().voice, conversation().turn, microphones.at(-1)]).toEqual([false, "Thinking", "stopped"]);
  expect([relay.sockets.length, said().at(-1)]).toEqual([opened, "Call Anna"]);
  relay.uplinkHeld = false;
  await send({ type: "interact", input: { tag: "Respond", token: conversation().generation, text: "Her mobile or her home?", isQuestion: true, answers: ["Her mobile", "Her home"], audible: true } }, "Host");
  await soon(() => relay.finishes).toBe(1);
  expect([conversation().turn, said().at(-1)]).toEqual(["Speaking", "Her mobile or her home?"]);
  relay.release();
  await soon(() => said().slice(-2)).toEqual(["Her mobile or her home?", speechFailureText("ServiceBusy")]);
  expect([conversation().turn, conversation().voice, conversation().answers]).toEqual(["Ready", false, ["Her mobile", "Her home"]]);
});

// spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
it.each([
  { fault: "a dropped connection", told: true, lose: (socket: Socket) => { socket.close(); } },
  { fault: "a relay that says it closed", told: true, lose: (socket: Socket) => { socket.receive({ t: "error", code: "closed" }); } },
  { fault: "Grace leaving the screen", told: false, lose: () => { vi.spyOn(document, "hidden", "get").mockReturnValue(true); document.dispatchEvent(new Event("visibilitychange")); } },
])("Words held for a service that is not listening yet are erased after $fault, and she is told of a failure: $told", async ({ told, lose }) => {
  const { relay, socket, talk, speak, said, conversation, microphones } = await talking();
  relay.connected = Latch.makeUnsafe();
  await talk();
  speak(20);
  await soon(() => speechMarks()).toEqual(["started", "recording", "open", "ready"]);
  lose(socket());
  await soon(() => [conversation().voice, conversation().turn, microphones.at(-1)]).toEqual([false, "Ready", "stopped"]);
  expect([relay.heardFrames, relay.sockets.length, said()]).toEqual([0, 1, told ? [speechFailureText("ServiceBusy")] : []]);
});

// spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
it.each(["Talk", "Hey Grace"])("Words still waiting when her turn ends never reach the service after Grace replies, started with %s", async (start) => {
  const { relay, socket, talk, sayHeyGrace, speak, levels, conversation, state, send, sessions } = await talking(undefined, start === "Hey Grace");
  relay.holdComplete = true;
  const reply = (audible: boolean) => send({ type: "interact", input: {
    tag: "Respond", token: conversation().generation, text: "Shall I call Anna?", isQuestion: true, answers: ["Yes, call Anna", "Not now"], audible,
  } }, "Host");
  await (start === "Talk" ? talk() : sayHeyGrace());
  await soon(() => { speak(1); return relay.heardFrames; }).toBeGreaterThan(0);
  const { finishes } = relay;
  relay.uplinkHeld = true;
  speak(100);
  const spoken = levels.length + 100;
  expect(socket().bufferedAmount).toBeLessThan(100 * 2048);
  socket().receive({ t: "stt", event: { type: "end-of-turn", transcript: "Call Anna" } });
  await soon(() => conversation().turn).toBe("Thinking");
  const accepted = levels.length + socket().bufferedAmount / 2048;
  await reply(true);
  relay.uplinkHeld = false;
  socket().drain();
  await soon(() => { socket().drain(); return relay.finishes; }).toBe(finishes + 1);
  await soon(() => { speak(1); return levels.at(-1) ?? 0; }).toBeGreaterThan(spoken);
  expect(conversation().turn).toBe("Speaking");
  expect(levels.filter((level) => level > accepted && level <= spoken)).toEqual([]);

  relay.release();
  await soon(() => conversation().turn).toBe("Ready");
  relay.connected = Latch.makeUnsafe();
  const next = `opened ${relay.sockets.length + 1}`;
  await talk();
  await soon(() => sessions).toContain(next);
  await send({ type: "changePreferences", settings: { ...state().preferences.session, voiceOutput: false } }, "Person");
  speak(5);
  const before = levels.length;
  const early = (levels.at(-1) ?? 0) + 5;
  await send({ type: "interact", input: { tag: "ChooseAnswer", token: conversation().generation, text: "Not now" } }, "Person");
  expect([conversation().turn, conversation().voice]).toEqual(["Thinking", true]);
  speak(5);
  await reply(false);
  relay.connected.openUnsafe();
  await soon(() => { speak(1); return levels.length; }).toBeGreaterThan(before);
  expect(levels[before]).toBeGreaterThan(early + 5);
});

// spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
it("Listening that starts again when the internet returns is timed from its own start", async () => {
  const { relay, talk, speak, conversation, connect } = await talking(margaretsAccount);
  await talk();
  await soon(() => { speak(1); return relay.heardFrames; }).toBeGreaterThan(0);
  expect(speechMarks()).toEqual(["started", "recording", "open", "ready", "connected"]);
  await connect("Offline");
  await soon(() => conversation().voice).toBe(false);
  relay.connected = Latch.makeUnsafe();
  const returned = performance.now();
  await connect("Online");
  await soon(() => { speak(1); return [speechMarks()[0], speechMarks().toSorted()]; }).toEqual(["started", ["open", "ready", "recording", "started"]]);
  expect(performance.getEntriesByName("grace/speech/started").map(({ startTime }) => startTime > returned)).toEqual([true]);
});

// spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
it.each([true, false])("A session lost while Grace thinks about what she said is replaced at once and loses none of it, spoken replies %s", async (audible) => {
  const { relay, socket, talk, speak, levels, said, conversation, state, send, sessions, speaker } = await talking();
  relay.holdComplete = true;
  if (!audible) await send({ type: "changePreferences", settings: { ...state().preferences.session, voiceOutput: false } }, "Person");
  relay.turns = [...spokenTurn("Call Anna")];
  await talk();
  await soon(() => { speak(1); return conversation().turn; }).toBe("Thinking");
  const before = levels.length;
  relay.connected = Latch.makeUnsafe();
  speaker.closes.closeUnsafe();
  socket().close();
  speak(2);
  await soon(() => speaker.closing).toBe(1);
  speak(3);
  expect(relay.sockets.length).toBe(1);
  speaker.closes.openUnsafe();
  await soon(() => sessions).toContain("revoking 1");
  speak(5);
  await soon(() => relay.sockets.length).toBe(2);
  expect([conversation().turn, conversation().voice]).toEqual(["Thinking", true]);
  relay.turns = [...spokenTurn("on her mobile")];
  relay.connected.openUnsafe();
  await soon(() => { speak(1); return said(); }).toEqual(["Call Anna", "on her mobile"]);
  expect(levels.slice(before, before + 11)).toEqual(Array.from({ length: 11 }, (_, at) => before + at + 1));
  await send({ type: "interact", input: { tag: "Respond", token: conversation().generation, text: "Her mobile or her home?", isQuestion: false, answers: [], audible } }, "Host");
  expect(conversation().turn).toBe(audible ? "Speaking" : "Listening");
  relay.turns = [...spokenTurn("Try the kitchen phone")];
  await soon(() => { speak(1); return said(); }).toContain("Try the kitchen phone");
  expect(relay.sockets.length).toBe(2);
});

// spec/app/conversation.md, "A speech failure while she talks, Grace speaks, speech is paused or Grace is idle tells her and leaves Type usable"
it.each([
  { then: "Grace answers", tells: "ServiceBusy" },
  { then: "Grace answers, her allowance used up,", tells: "NoAllowance" },
  { then: "the internet drops and returns before Grace answers", tells: undefined },
  { then: "the internet drops and returns before Grace answers, her allowance used up,", tells: "NoAllowance" },
  { then: "she talks again first", tells: undefined },
  { then: "she closes Grace first", tells: undefined },
  { then: "she left the screen, which ended it", tells: undefined },
  { then: "Grace answers one that was listening and came to a normal end,", tells: undefined },
] as const)("A replacement lost before she adds to the request turns the microphone off, and when $then she is told of it: $tells", async ({ then, tells }) => {
  const { relay, socket, asks, talk, speak, said, conversation, send, connect, microphones } = await talking(margaretsAccount);
  const listened = then.includes("was listening");
  relay.turns = [...spokenTurn("Call Anna")];
  await talk();
  await soon(() => { speak(1); return conversation().turn; }).toBe("Thinking");
  socket().close();
  await soon(() => relay.sockets.length).toBe(2);
  relay.turns = [...spokenTurn("on her mobile")];
  await soon(() => { speak(1); return said(); }).toEqual(["Call Anna", "on her mobile"]);
  if (!listened) relay.connected = Latch.makeUnsafe();
  const heard = relay.heardFrames;
  socket().close();
  await soon(() => relay.sockets.length).toBe(3);
  await soon(() => socket().readyState).toBe(1);
  speak(5);
  if (listened) await soon(() => { speak(1); return relay.heardFrames; }).toBeGreaterThan(heard + 5);
  expect([conversation().turn, conversation().voice]).toEqual(["Thinking", true]);
  const leaves = then.startsWith("she left the screen");
  if (leaves) {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    await soon(() => [conversation().voice, conversation().turn, microphones.at(-1)]).toEqual([false, "Ready", "stopped"]);
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
  } else {
    await soon(() => {
      if (tells === "NoAllowance") socket().receive({ t: "error", code: "unavailable", reason: "allowance_exhausted" });
      else socket().close();
      return [conversation().voice, conversation().turn, microphones.at(-1)];
    }).toEqual([false, "Thinking", "stopped"]);
  }
  expect([relay.sockets.length, said()]).toEqual([3, ["Call Anna", "on her mobile"]]);
  relay.connected?.openUnsafe();
  if (leaves || then === "she talks again first") {
    await talk();
    expect(conversation().voice).toBe(true);
    await send({ type: "interact", input: { tag: "StopVoice" } }, "Person");
    await talk();
    relay.turns = [...spokenTurn("Call the pharmacy")];
    await soon(() => { speak(1); return said(); }).toContain("Call the pharmacy");
  } else if (then === "she closes Grace first") {
    await send({ type: "closeGrace" }, "Person");
    await send({ type: "openGrace" }, "Person");
    await soon(() => said().length).toBeGreaterThan(2);
  } else {
    if (then.startsWith("the internet drops")) {
      await soon(() => asks.length).toBe(2);
      await connect("Offline");
      await soon(() => [conversation().turn, conversation().outage]).toEqual(["Ready", speechFailureText("NoInternet")]);
      await connect("Online");
      await soon(() => [conversation().turn, asks.length]).toEqual(["Thinking", 3]);
      expect(said()).toEqual(["Call Anna", "on her mobile"]);
    }
    await send({ type: "interact", input: { tag: "Respond", token: conversation().generation, text: "Calling Anna.", isQuestion: false, answers: [], audible: false } }, "Host");
  }
  if (tells) await soon(() => said().slice(-2)).toEqual(["Calling Anna.", speechFailureText(tells)]);
  if (then === "the internet drops and returns before Grace answers") {
    await soon(() => [conversation().turn, conversation().voice]).toEqual(["Listening", true]);
    relay.turns = [...spokenTurn("Call the pharmacy")];
    await soon(() => { speak(1); return said().slice(2); }).toEqual(["Calling Anna.", "Call the pharmacy"]);
  }
  if (listened) {
    await Effect.runPromise(Effect.sleep(200));
    expect([said().slice(2), conversation().turn, conversation().voice]).toEqual([["Calling Anna."], "Ready", false]);
  }
  expect((["ServiceBusy", "NoAllowance"] as const).filter((failure) => said().includes(speechFailureText(failure)))).toEqual(tells ? [tells] : []);
});

// spec/app/conversation.md, "A speech failure while she talks, Grace speaks, speech is paused or Grace is idle tells her and leaves Type usable"
it.each([
  { offers: "asked for", ask: "Make the words larger and open my calendar", actions: [{ kind: "setTextSize", size: "Larger" }, { kind: "setPace", pace: "Slower" }, { kind: "open", surface: "Calendar" }] },
  { offers: "offers to check", ask: "Check my calendar for me", actions: [{ kind: "proposeReadPlan", steps: ["ReadCalendar"] }] },
])("Telling her that a replacement was lost keeps what Grace $offers in a reply that is only written", async ({ ask, actions }) => {
  const { relay, socket, asks, answering, talk, speak, said, conversation, state, send } = await talking();
  await send({ type: "changePreferences", settings: { ...state().preferences.session, voiceOutput: false } }, "Person");
  const { textSize, pace } = state().preferences.session;
  expect([textSize, pace, state().device.surface]).toEqual(["StandardText", "Normal", "Home"]);
  const answer = answering();
  relay.turns = [...spokenTurn(ask)];
  await talk();
  await soon(() => { speak(1); return asks.length; }).toBe(1);
  relay.connected = Latch.makeUnsafe();
  socket().close();
  await soon(() => relay.sockets.length).toBe(2);
  await soon(() => socket().readyState).toBe(1);
  await soon(() => { socket().close(); return [conversation().voice, conversation().turn]; }).toEqual([false, "Thinking"]);
  const { generation } = conversation();
  answer.write(JSON.stringify({ text: "All right.", isQuestion: false, answers: [], actions }));
  answer.end();
  await soon(() => said().at(-1)).toBe(speechFailureText("ServiceBusy"));
  expect([conversation().turn, conversation().voice]).toEqual(["Ready", false]);
  if (actions[0].kind === "proposeReadPlan") {
    expect(said()).toEqual([ask, "Review the selected-item checks before starting.", speechFailureText("ServiceBusy")]);
    expect(conversation().generation).toBe(generation);
    expect(canStartReadReview(state(), state().review.revision, "Person")).toBe(true);
    return;
  }
  const { session } = state().preferences;
  expect([session.textSize, session.pace, state().device.surface]).toEqual(["Larger", "Slower", "Calendar"]);
  expect(said().filter((text) => text === "All right.")).toEqual(["All right."]);
});

// spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
it("A session lost while Grace thinks about a tap is replaced when Grace answers it", async () => {
  const { relay, socket, say, talk, speak, levels, said, conversation, send, sessions } = await talking();
  const respond = (text: string, answers: string[]) => send({ type: "interact", input: {
    tag: "Respond", token: conversation().generation, text, isQuestion: answers.length > 0, answers, audible: false,
  } }, "Host");
  relay.turns = [...spokenTurn("Call Anna")];
  await talk();
  await soon(() => { speak(1); return conversation().turn; }).toBe("Thinking");
  await respond("Her mobile or her home?", ["Her mobile", "Her home"]);
  await say({ tag: "ChooseAnswer", token: conversation().generation, text: "Her home" });
  const before = levels.length;
  socket().close();
  await soon(() => sessions).toContain("revoking 1");
  speak(5);
  expect([relay.sockets.length, conversation().turn]).toEqual([1, "Thinking"]);
  await respond("All right.", []);
  await soon(() => relay.sockets.length).toBe(2);
  relay.turns = [...spokenTurn("Try the kitchen phone")];
  await soon(() => { speak(1); return said(); }).toContain("Try the kitchen phone");
  expect(levels.slice(before).every((level) => level > before + 5)).toBe(true);
});

// spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
it("A quick second Talk opens its session while the first is still being closed, and never sends what she cancelled", async () => {
  const { relay, socket, talk, speak, levels, said, conversation, send, sessions, revocations, microphones, runtime } = await talking();
  revocations.closeUnsafe();
  relay.connected = Latch.makeUnsafe();
  await talk();
  speak(3);
  await soon(() => socket()?.readyState).toBe(1);
  await send({ type: "interact", input: { tag: "StopVoice" } }, "Person");
  await soon(() => microphones).toEqual(["asked", "stopped"]);
  relay.connected.openUnsafe();
  relay.turns = [...spokenTurn("Call Anna")];
  await talk();
  await soon(() => { speak(1); return said(); }).toContain("Call Anna");
  expect(sessions).toContain("opened 2");
  expect(sessions.slice(0, sessions.indexOf("opened 2"))).not.toContain("gave up revoking 1");
  expect(levels[0]).toBeGreaterThan(3);
  expect(conversation().voice).toBe(true);
  await runtime.dispose();
  expect(sessions).toEqual(expect.arrayContaining(["revoking 1", "revoking 2"]));
});

// spec/app/conversation.md, "A tap on Talk is answered at once, and Mic on shows only once she is being recorded"
it("Talk says it is starting at once, records nothing before she is told, and a microphone that never opens leaves the next tap working", async () => {
  const { talk, speak, said, conversation, starting, microphone, microphones, relay } = await talking();
  expect(await talk(false)).toEqual({ scope: undefined, use: "talk" });
  expect([microphones, starting()]).toEqual([[], 0]);
  microphone.answers = false;
  const tap = talk();
  expect([starting() > 0, conversation().voice]).toEqual([true, false]);
  await talk();
  expect(starting()).toBeGreaterThan(0);
  await tap;
  expect([starting(), said().at(-1), microphones]).toEqual([0, speechFailureText("MicrophoneProblem"), ["asked"]]);
  microphone.answers = true;
  await talk();
  expect([starting(), conversation().voice]).toEqual([0, true]);
  relay.turns = [...spokenTurn("Call Anna")];
  await soon(() => { speak(1); return said(); }).toContain("Call Anna");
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

it('Read it to me says the words of the page on screen in the cloud voice, stops when she turns the page, and says why a page is not read (spec/app/files.md, "Story: Look at my photos and have my papers read to me")', async () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const hides: { gate: Promise<void>; asked: number; outcome: "checked" | "unavailable" } = { gate: Promise.resolve(), asked: 0, outcome: "checked" };
  const pages: Record<number, string> = { 1: "Riverside Electric. Account number 4400 1234 5678 Amount due $68.40. Due December 28. Write to 14 Elm Street or call 800-555-0142.", 2: "How to read your meter.", 3: "", 4: "Your diagnosis is type 2 diabetes.", 5: "HIV test result: positive", 6: "" };
  const unused = () => Promise.reject(new Error("unused"));
  let opened = 0;
  const { relay, runtime, send, connect } = await talking("margaret", false, {
    open: () => Promise.resolve({ lease: `22222222-2222-4222-8222-${String(++opened).padStart(12, "0")}` }),
    close: () => Promise.resolve(),
    list: () => Promise.resolve({ entries: [{ id, name: "Bill.pdf", kind: "pdf", pages: 6, savedAt: Date.UTC(2026, 11, 1) }], damaged: 0 }),
    preview: ({ page }) => Promise.resolve({ id, page, image: "data:image/jpeg;base64,/9j/4Q==" }),
    pageText: ({ page }) => Promise.resolve({ id, page, text: pages[page], looked: page !== 6 }),
    content: unused, saveAttachments: unused, remove: unused, restore: unused, forget: unused,
  }, {
    warmPii: () => Promise.resolve(), unloadPii: () => Promise.resolve(),
    redactKnownSecrets: async (text) => {
      hides.asked += 1;
      await hides.gate;
      return { redacted: text, replacementCount: 0, outcome: hides.outcome };
    },
  });
  relay.sendAudio = true;
  await send({ type: "closeGrace" }, "Person");
  await send({ type: "visit", destination: "Documents" }, "Person");
  const files = runtime.runSync(Effect.service(FileLibrary));
  const reader = runtime.runSync(Effect.service(PaperReading));
  const paper = () => runtime.runSync(SubscriptionRef.get(reader.state));
  const shown = () => { const now = runtime.runSync(files.get()); return now.kind === "ready" && now.model.contentReady ? now.model.page : now.kind; };
  const says = (ending: Parameters<typeof aloudLine>[0]) => soon(() => paper().line).toBe(aloudLine(ending));
  const turn = async (page: number) => {
    await runtime.runPromise(files.run({ kind: "page", direction: 1 }));
    await soon(shown).toBe(page);
  };
  await soon(() => { const now = runtime.runSync(files.get()); return now.kind === "ready" && now.model.loaded; }).toBe(true);
  await runtime.runPromise(files.run({ kind: "open", id }));
  await soon(shown).toBe(1);
  // spec/app/files.md, "Help me pay this bill is offered only when the page she is looking at says an amount to pay"
  await soon(() => paper().pays).toBe(true);
  expect(paper().gist).toEqual({ file: id, amounts: ["$68.40"], dates: ["December 28"] });
  await runtime.runPromise(reader.readAloud());
  await soon(() => relay.phrases.join(" ")).toBe(pages[1].replace("4400 1234 5678", "hidden"));
  await soon(() => paper().aloud.page).toBe(0);
  expect(paper().line).toBe("");
  // spec/app/files.md, "Reading aloud ends with the page, and says plainly when it cannot be done"
  relay.holdComplete = true;
  await runtime.runPromise(reader.readAloud());
  await soon(() => relay.finishes).toBe(2);
  expect(paper().aloud).toEqual({ file: id, page: 1 });
  await runtime.runPromise(reader.stop());
  expect(paper()).toMatchObject({ aloud: { file: "", page: 0 }, line: "" });
  await soon(() => relay.sockets.at(-1)?.readyState).toBe(3);

  const waiting = Promise.withResolvers<undefined>();
  hides.gate = waiting.promise.then(() => undefined);
  const { asked } = hides;
  await runtime.runPromise(reader.readAloud());
  await soon(() => hides.asked).toBe(asked + 1);
  await runtime.runPromise(reader.readAloud());
  await soon(() => hides.asked).toBe(asked + 2);
  waiting.resolve(undefined);
  await soon(() => relay.finishes).toBe(3);
  expect(relay.sockets.length).toBe(3);
  await runtime.runPromise(Effect.flatMap(Notices, (notices) =>
    Effect.andThen(notices.send({ type: "remindDue", subject: "Take a walk" }, sentBy("App")), notices.send({ type: "speakDueReminder" }, sentBy("App")))));
  await soon(() => paper().aloud.page).toBe(0);
  expect(paper().line).toBe("");
  await soon(() => relay.sockets.map(({ readyState }) => readyState)).toEqual([3, 3, 3]);
  expect(paper().aloud.page).toBe(0);

  await runtime.runPromise(reader.readAloud());
  await soon(() => relay.finishes).toBe(4);
  await turn(2);
  await soon(() => paper().aloud.page).toBe(0);
  await soon(() => relay.sockets.at(-1)?.readyState).toBe(3);
  await soon(() => paper().pays).toBe(false);
  await turn(3);
  await runtime.runPromise(reader.readAloud());
  await says("AloudNoWords");
  await turn(4);
  await runtime.runPromise(reader.readAloud());
  await says("AloudAboutHealth");
  await turn(5);
  await runtime.runPromise(reader.readAloud());
  await says("AloudAboutHealth");
  await turn(6);
  await runtime.runPromise(reader.readAloud());
  await says("AloudWordsUnknown");
  await runtime.runPromise(files.run({ kind: "page", direction: -1 }));
  await soon(shown).toBe(5);
  await runtime.runPromise(files.run({ kind: "page", direction: -1 }));
  await soon(shown).toBe(4);
  await runtime.runPromise(files.run({ kind: "page", direction: -1 }));
  await soon(shown).toBe(3);
  await runtime.runPromise(files.run({ kind: "page", direction: -1 }));
  await soon(shown).toBe(2);
  // spec/app/localPii.md, "A turn that could not be checked for her saved passwords is not sent"
  hides.outcome = "unavailable";
  const checks = hides.asked;
  await runtime.runPromise(reader.readAloud());
  await says("AloudFailed");
  expect(hides.asked).toBe(checks + 2);
  hides.outcome = "checked";
  await connect("Offline");
  await runtime.runPromise(reader.readAloud());
  await says("AloudNoInternet");
  expect(relay.sockets.length).toBe(4);
});
