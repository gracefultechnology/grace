// spec/app/conversation.md, "Story: Talk or type without losing the conversation"; spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
import { Effect, type Latch } from "effect";

const uplinkBytes = 3200;
const windowMs = 60_000;
const windowPcmBytes = windowMs * 32;
export const relayQueueFrames = 64;

export function speechUplink(openedAt: number) {
  let connected = false;
  let windowEndsAt = openedAt + windowMs;
  let pcmBytes = 0;
  return {
    connect() { connected = true; },
    admit(bytes: number, at: number): "heard" | "lost" | "refused" {
      if (bytes < 2 || bytes % 2 !== 0 || bytes > uplinkBytes) return "refused";
      if (!connected) return "lost";
      while (at >= windowEndsAt) {
        windowEndsAt += windowMs;
        pcmBytes = 0;
      }
      if (pcmBytes + bytes > windowPcmBytes) return "refused";
      pcmBytes += bytes;
      return "heard";
    },
  };
}

export type RelayTurn =
  | { readonly type: "start-of-turn" | "turn-resumed" | "error" | "close"; readonly afterFrames?: number }
  | { readonly type: "transcript-update" | "eager-end-of-turn" | "end-of-turn"; readonly transcript: string; readonly afterFrames?: number };

export const speechMarks = () => performance.getEntriesByType("mark").filter(({ name }) => name.startsWith("grace/speech/"))
  .sort((a, b) => a.startTime - b.startTime).map(({ name }) => name.slice("grace/speech/".length));

export const spokenTurn = (transcript: string): RelayTurn[] => [{ type: "start-of-turn" }, { type: "end-of-turn", transcript }];

export function fixtureRelay({ token, path, heard }: { token: string; path: string; heard?: (pcm: ArrayBuffer) => void }) {
  const relay = {
    turns: [] as RelayTurn[],
    ready: undefined as Latch.Latch | undefined,
    connected: undefined as Latch.Latch | undefined,
    uplinkHeld: false,
    stalled: false,
    sendAudio: true,
    holdComplete: false,
    heardFrames: 0,
    lostFrames: 0,
    finishes: 0,
    phrases: [] as string[],
    sockets: [] as FixtureSocket[],
    release: () => {},
    disconnect: () => {},
  };

  class FixtureSocket extends EventTarget {
    readyState = 0;
    bufferedAmount = 0;
    extendsWhileFunded = false;
    private readonly uplink = speechUplink(performance.now());
    private readonly unsent: (string | ArrayBuffer)[] = [];
    private readonly queued: (string | ArrayBuffer)[] = [];
    private live = false;
    private framesSinceTurn = 0;

    constructor(url: string) {
      super();
      relay.sockets.push(this);
      if (new URL(url).pathname !== path) throw new Error("The speech socket opened another path");
      void Promise.resolve().then(() => {
        this.readyState = 1;
        this.dispatchEvent(new Event("open"));
      });
    }

    finishWindow() {
      if (this.extendsWhileFunded) this.receive({ t: "extended", expiresAt: new Date(Date.now() + windowMs).toISOString() });
      else this.close();
    }

    receive(payload: object | ArrayBuffer) {
      void Promise.resolve().then(() => this.dispatchEvent(new MessageEvent("message", {
        data: payload instanceof ArrayBuffer ? payload : JSON.stringify(payload),
      })));
    }

    send(value: string | ArrayBuffer) {
      if (!relay.uplinkHeld) return this.arrive(value);
      this.unsent.push(value);
      this.bufferedAmount += sizeOf(value);
    }

    drain(frames = this.unsent.length) {
      for (const value of this.unsent.splice(0, frames)) {
        this.bufferedAmount -= sizeOf(value);
        this.arrive(value);
      }
    }

    resume() {
      for (const value of this.queued.splice(0)) this.handle(value);
    }

    private arrive(value: string | ArrayBuffer) {
      if (this.readyState !== 1) return;
      if (!relay.stalled) return this.handle(value);
      this.queued.push(value);
      if (this.queued.length > relayQueueFrames) this.refuse("protocol");
    }

    private refuse(code: "protocol" | "unauthorized" | "unavailable") {
      this.receive({ t: "error", code });
      this.close();
    }

    private handle(value: string | ArrayBuffer) {
      if (this.readyState !== 1) return;
      if (value instanceof ArrayBuffer) this.hear(value);
      else this.obey(value);
    }

    private hear(pcm: ArrayBuffer) {
      if (!this.live) return this.refuse("unavailable");
      const verdict = this.uplink.admit(pcm.byteLength, performance.now());
      if (verdict === "refused") return this.refuse("protocol");
      if (verdict === "lost") {
        relay.lostFrames++;
        return;
      }
      relay.heardFrames++;
      heard?.(pcm);
      this.framesSinceTurn++;
      while (relay.turns.length > 0 && (relay.turns[0].afterFrames ?? 0) <= this.framesSinceTurn) {
        const [turn] = relay.turns.splice(0, 1);
        this.framesSinceTurn = 0;
        if (turn.type === "error") return this.refuse("unavailable");
        if (turn.type === "close") return this.close();
        this.receive({ t: "stt", event: { type: turn.type, transcript: "transcript" in turn ? turn.transcript : "" } });
      }
    }

    private connect() {
      this.uplink.connect();
      this.receive({ t: "stt", event: { type: "connected" } });
    }

    private async greet() {
      if (relay.ready) await Effect.runPromise(relay.ready.await);
      this.live = true;
      this.receive({ t: "ready", version: 1, sampleRate: 16000, channels: 1, expiresAt: new Date(Date.now() + windowMs).toISOString() });
      if (relay.connected) await Effect.runPromise(relay.connected.await);
      this.connect();
    }

    private obey(value: string) {
      const command: unknown = JSON.parse(value);
      if (typeof command !== "object" || command === null || !("t" in command)) return this.refuse("protocol");
      if (command.t === "hello" && "token" in command) {
        if (command.token !== token) return this.refuse("unauthorized");
        this.extendsWhileFunded = "extend" in command && command.extend === true;
        void this.greet();
      } else if (command.t === "tts" && "text" in command && typeof command.text === "string" && "id" in command && typeof command.id === "string") {
        relay.phrases.push(command.text);
        const id = new TextEncoder().encode(command.id);
        const output = new Uint8Array(2 + id.length + uplinkBytes);
        output[0] = 1;
        output[1] = id.length;
        output.set(id, 2);
        if (relay.sendAudio) this.receive(output.buffer);
      } else if (command.t === "finish" && "id" in command && typeof command.id === "string") {
        const complete = { t: "complete", id: command.id };
        relay.finishes++;
        relay.release = () => { this.receive(complete); };
        relay.disconnect = () => { this.close(); };
        if (!relay.holdComplete) relay.release();
      } else if (command.t === "stop") {
        this.close();
      }
    }

    close() {
      if (this.readyState > 1) return;
      this.readyState = 3;
      void Promise.resolve().then(() => this.dispatchEvent(new Event("close")));
    }
  }
  const sizeOf = (value: string | ArrayBuffer) => typeof value === "string" ? new TextEncoder().encode(value).length : value.byteLength;

  return Object.assign(relay, { Socket: FixtureSocket });
}
