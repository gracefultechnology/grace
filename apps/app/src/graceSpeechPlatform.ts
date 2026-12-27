// spec/app/conversation.md, "Story: Talk or type without losing the conversation"; spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
import { Capacitor, registerPlugin } from "@capacitor/core";
import { webView } from "./surfacePlugin.ts";

export interface WakePort {
  status(): Promise<unknown>;
  requestPermission(): Promise<unknown>;
  configure(input: { generation: number | null }): Promise<void>;
  setRemoteStopArmed?(input: { active: boolean }): Promise<void>;
  chime(): Promise<void>;
  addListener(event: "wakeDetected" | "wakeStatus" | "localVoiceStop", callback: (value: unknown) => void): Promise<{ remove(): Promise<void> }>;
}

export const wakePlugin = Capacitor.isPluginAvailable("GraceWake")
  ? registerPlugin<WakePort>("GraceWake") : undefined;

const utf8 = new TextDecoder();

const micWorkletSource = `
class GraceMicProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = new Int16Array(1024);
    this.offset = 0;
  }
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    for (let i = 0; i < channel.length; i += 1) {
      const s = Math.max(-1, Math.min(1, channel[i]));
      this.buffer[this.offset++] = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
      if (this.offset === this.buffer.length) {
        const out = this.buffer;
        this.buffer = new Int16Array(1024);
        this.offset = 0;
        this.port.postMessage(out.buffer, [out.buffer]);
      }
    }
    return true;
  }
}
registerProcessor("grace-mic-processor", GraceMicProcessor);
`;

export const speechBytesPerMs = 32;

const framesPerFlush = 32;
const unsentSocketBytes = framesPerFlush * 3200;

export type SpeechUplink = {
  open: () => boolean;
  send: (pcm: ArrayBuffer) => boolean;
  behind: () => void;
};

export type Microphone = {
  hold: () => void;
  attach: (uplink: SpeechUplink) => void;
  detach: () => void;
  turn: (generation: number | null) => void;
  rest: () => void;
  close: () => Promise<void>;
};

const speechSteps = ["started", "recording", "open", "ready", "connected", "heard"] as const;

export const speechClock = () => webView.window.performance.now();

export function markSpeech(step: typeof speechSteps[number], startTime = speechClock()) {
  const { performance } = webView.window;
  const name = (each: typeof speechSteps[number]) => `grace/speech/${each}`;
  if (step === "started") for (const each of speechSteps) performance.clearMarks(name(each));
  else if (performance.getEntriesByName(name("started")).length === 0) return;
  if (performance.getEntriesByName(name(step)).length === 0) performance.mark(name(step), { startTime });
}

async function loadWorklet(audio: AudioContext): Promise<boolean> {
  if (!audio.audioWorklet || typeof webView.window.AudioWorkletNode !== "function" ||
      typeof webView.window.Blob !== "function" || typeof webView.window.URL?.createObjectURL !== "function") {
    return false;
  }
  const url = webView.window.URL.createObjectURL(new webView.window.Blob([micWorkletSource], { type: "application/javascript" }));
  try {
    await audio.audioWorklet.addModule(url);
    return true;
  } catch {
    return false;
  } finally {
    webView.window.URL.revokeObjectURL(url);
  }
}

function workletTap(audio: AudioContext): AudioWorkletNode | undefined {
  try {
    return new webView.window.AudioWorkletNode(audio, "grace-mic-processor", { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
  } catch {
    return undefined;
  }
}

export async function openMicrophone(signal: AbortSignal, heldBytes: number): Promise<Microphone> {
  signal.throwIfAborted();
  const audio = new webView.window.AudioContext({ sampleRate: 16_000 });
  let media: MediaStream | undefined;
  let worklet: AudioWorkletNode | undefined;
  let closingAudio: Promise<void> | undefined;
  const release = () => {
    worklet?.port.close();
    for (const track of media?.getTracks() ?? []) track.stop();
    return closingAudio ??= audio.close();
  };
  const cancel = () => { void release().catch(() => undefined); };
  const askForMicrophone = async () => {
    const stream = await webView.window.navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      video: false,
    });
    media = stream;
    if (closingAudio) for (const track of stream.getTracks()) track.stop();
    return stream;
  };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    if (audio.sampleRate !== 16_000) throw new Error("Unsupported microphone sample rate");
    const [stream, loaded] = await Promise.all([askForMicrophone(), loadWorklet(audio), audio.resume()]);
    signal.throwIfAborted();
    const input = audio.createMediaStreamSource(stream);
    worklet = loaded ? workletTap(audio) : undefined;
    const script = worklet ? undefined : audio.createScriptProcessor(1024, 1, 1);
    const tap: AudioNode = worklet ?? script ?? audio.createGain();
    const silence = audio.createGain();
    silence.gain.value = 0;
    let held: ArrayBuffer[] = [];
    let heldSize = 0;
    let holding = true;
    let uplink: SpeechUplink | undefined;
    let recordedIn: number | null | undefined;
    const erase = () => {
      held = [];
      heldSize = 0;
    };
    const flush = () => {
      if (!uplink?.open()) return;
      let sent = 0;
      while (sent < framesPerFlush && held.length > 0 && uplink.send(held[0])) {
        heldSize -= held.shift()?.byteLength ?? 0;
        sent += 1;
      }
    };
    const deliver = (pcm: ArrayBuffer) => {
      if (!holding || recordedIn === null || (uplink && !uplink.open())) return;
      markSpeech("recording");
      held.push(pcm);
      heldSize += pcm.byteLength;
      flush();
      if (heldSize > heldBytes && uplink) uplink.behind();
      while (heldSize > heldBytes) heldSize -= held.shift()?.byteLength ?? heldSize;
    };
    if (worklet) {
      worklet.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
        if (event.data instanceof ArrayBuffer) deliver(event.data);
      };
    } else if (script) {
      script.onaudioprocess = (event) => {
        const samples = event.inputBuffer.getChannelData(0);
        const pcm = new ArrayBuffer(samples.length * 2);
        const data = new DataView(pcm);
        for (let index = 0; index < samples.length; index += 1) {
          const sample = Math.max(-1, Math.min(1, samples[index]));
          data.setInt16(index * 2, sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767), true);
        }
        for (let offset = 0; offset < pcm.byteLength; offset += 3200) {
          deliver(pcm.slice(offset, Math.min(offset + 3200, pcm.byteLength)));
        }
      };
    }
    input.connect(tap);
    tap.connect(silence);
    silence.connect(audio.destination);
    const rest = () => {
      holding = false;
      uplink = undefined;
      erase();
    };
    let closed = false;
    return {
      rest,
      hold() {
        if (!closed) holding = true;
      },
      attach(next) {
        if (closed || !holding || uplink) return;
        uplink = next;
        flush();
      },
      detach() {
        uplink = undefined;
      },
      turn(next) {
        if (next === recordedIn) return;
        if (next === null || recordedIn !== undefined) erase();
        recordedIn = next;
      },
      async close() {
        if (closed) return;
        closed = true;
        rest();
        if (worklet) {
          worklet.port.onmessage = null;
        } else if (script) {
          script.onaudioprocess = null;
        }
        input.disconnect();
        tap.disconnect();
        silence.disconnect();
        await release();
      },
    };
  } catch (failure) {
    cancel();
    throw failure;
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

export function gracePlayback() {
  const audio = new webView.window.AudioContext();
  const level = audio.createGain();
  level.connect(audio.destination);
  const sources = new Set<AudioBufferSourceNode>();
  let tail = 0;
  let begin: number | undefined;
  let total = 0;
  let finished: (() => void) | undefined;

  const cancel = () => {
    finished = undefined;
    for (const source of sources) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    sources.clear();
    tail = 0;
    begin = undefined;
    total = 0;
  };

  return {
    volume(value: number) { level.gain.value = value; },
    play(pcm: Uint8Array, volume: number, speed: number) {
      if (pcm.byteLength < 2 || pcm.byteLength % 2 !== 0) return;
      const buffer = audio.createBuffer(1, pcm.byteLength / 2, 16_000);
      const samples = buffer.getChannelData(0);
      const data = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
      for (let index = 0; index < samples.length; index += 1) samples[index] = data.getInt16(index * 2, true) / 32768;
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = speed;
      source.connect(level);
      level.gain.value = volume;
      const start = Math.max(audio.currentTime, tail);
      tail = start + buffer.duration / speed;
      begin ??= start;
      total += buffer.duration / speed;
      sources.add(source);
      source.onended = () => {
        sources.delete(source);
        source.disconnect();
        if (sources.size === 0 && finished) {
          const complete = finished;
          finished = undefined;
          complete();
        }
      };
      source.start(start);
    },
    progress() {
      return { played: begin === undefined ? 0 : Math.min(total, Math.max(0, audio.currentTime - begin)), total };
    },
    whenDrained(complete: () => void) {
      if (sources.size === 0) complete();
      else finished = complete;
    },
    paused(value: boolean) {
      return value ? audio.suspend() : audio.resume();
    },
    cancel,
    async close() {
      cancel();
      level.disconnect();
      await audio.close();
    },
  };
}

export function sendSpeechAudio(socket: WebSocket, pcm: ArrayBuffer) {
  if (socket.readyState !== 1 || socket.bufferedAmount >= unsentSocketBytes) return false;
  socket.send(pcm);
  return true;
}

export function openSpeechSocket(url: string) {
  const socket = new webView.window.WebSocket(url);
  socket.binaryType = "arraybuffer";
  return socket;
}

export function speechFrame(value: ArrayBuffer) {
  const frame = new Uint8Array(value);
  const length = frame[1] ?? 0;
  if (frame[0] !== 1 || frame.length > 65_602 || length < 1 || length > 64 || frame.length <= length + 2 ||
      (frame.length - length - 2) % 2 !== 0) return null;
  const context = utf8.decode(frame.subarray(2, length + 2));
  return /^[A-Za-z0-9_-]{1,64}$/.test(context) ? { context, pcm: frame.subarray(length + 2) } : null;
}

export function releaseSpeechSocket(socket: WebSocket, signal: AbortSignal): Promise<void> {
  if (socket.readyState !== 1) {
    if (socket.readyState < 2) socket.close();
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const finish = () => {
      socket.removeEventListener("close", finish);
      signal.removeEventListener("abort", abort);
      resolve();
    };
    const abort = () => {
      if (socket.readyState < 2) socket.close(1000, "Speech ended");
      finish();
    };
    socket.addEventListener("close", finish, { once: true });
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
    else {
      try {
        socket.send(JSON.stringify({ t: "stop" }));
      } catch {
        abort();
      }
    }
  });
}

export function cancelBrowserSpeech(): void {
  webView.window.speechSynthesis?.cancel();
}

export function speakBrowserText(text: string, volume: number, rate: number, localReminder = false): boolean {
  const synth = webView.window.speechSynthesis;
  if (!synth || typeof synth.speak !== "function" || typeof SpeechSynthesisUtterance === "undefined") return !localReminder;
  const voice = localReminder ? synth.getVoices?.().find((v) => v.localService && v.lang.startsWith("en")) : undefined;
  const utterance = new SpeechSynthesisUtterance(localReminder && !voice ? "You have a reminder." : text);
  if (voice) utterance.voice = voice;
  utterance.volume = volume;
  utterance.rate = rate;
  synth.speak(utterance);
  return true;
}
