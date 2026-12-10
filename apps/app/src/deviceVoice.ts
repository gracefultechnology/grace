// spec/app/setup.md, "Set-up is written, and spoken once she is connected and cloud speech is available"; spec/app/setup.md, "Set-up listens only after saying where her voice goes"
import { Schema } from "effect";
import { type DeviceVoicePort, deviceVoicePort } from "./preferencesPlugin.ts";

const Status = Schema.Struct({ speaks: Schema.Boolean, hears: Schema.Boolean });
const Spoken = Schema.Struct({ done: Schema.Boolean });
const Heard = Schema.Struct({ text: Schema.String });
const Sentence = Schema.Struct({ index: Schema.Number });
const Capturing = Schema.Struct({ on: Schema.Boolean });
const Spelled = Schema.Struct({ count: Schema.Number, kind: Schema.Literals(["ADDED", "TAKEN_OFF", "STARTED_OVER", "DONE", "NOTHING_YET"]) });

export type SpelledKind = typeof Spelled.Type["kind"];

export type DeviceVoiceStatus = typeof Status.Type;
export type Hearing = { readonly heard: (words: string) => void; readonly capturing: (on: boolean) => void; readonly spelled: (count: number, kind: SpelledKind) => void };

export interface DeviceVoice {
  status(): Promise<DeviceVoiceStatus>;
  say(sentences: readonly string[], rate: number, volume: number, started: (index: number) => void): Promise<boolean>;
  stop(): Promise<void>;
  listen(hearing: Hearing, spell: boolean): Promise<() => Promise<void>>;
  readBackSpelled(rate: number, volume: number): Promise<boolean>;
  clearSpelled(): Promise<void>;
  noteTap(label: string): Promise<void>;
}

export const tapLabel = (event: unknown): string | undefined => {
  const button = event instanceof Event && event.target instanceof Element ? event.target.closest("button") : null;
  if (button === null) return undefined;
  if (button.closest("[role=listitem]") !== null) return "network row";
  return button.innerText.trim().replace(/\s+/gu, " ") || (button.getAttribute("aria-label") ?? "unlabelled button");
};

const fromPort = (port: DeviceVoicePort): DeviceVoice => ({
  status: async () => Schema.decodeUnknownSync(Status)(await port.voiceStatus()),
  say: async (sentences, rate, volume, started) => {
    const handle = await port.addListener("sentence", (event) => {
      const sentence = Schema.decodeUnknownOption(Sentence)(event);
      if (sentence._tag === "Some") started(sentence.value.index);
    });
    try {
      return Schema.decodeUnknownSync(Spoken)(await port.speak({ sentences, rate, volume })).done;
    } finally {
      await handle.remove();
    }
  },
  stop: () => port.stopSpeaking(),
  readBackSpelled: async (rate, volume) => Schema.decodeUnknownSync(Spoken)(await port.readBackSpelled({ rate, volume })).done,
  clearSpelled: () => port.clearSpelled(),
  noteTap: (label) => port.noteTap({ label }),
  listen: async (hearing, spell) => {
    const words = await port.addListener("heard", (event) => {
      const heard = Schema.decodeUnknownOption(Heard)(event);
      if (heard._tag === "Some") hearing.heard(heard.value.text);
    });
    const capture = await port.addListener("capturing", (event) => {
      const state = Schema.decodeUnknownOption(Capturing)(event);
      if (state._tag === "Some") hearing.capturing(state.value.on);
    });
    const letters = await port.addListener("spelled", (event) => {
      const spelled = Schema.decodeUnknownOption(Spelled)(event);
      if (spelled._tag === "Some") hearing.spelled(spelled.value.count, spelled.value.kind);
    });
    await port.listen({ spell });
    return async () => {
      await port.stopListening();
      await words.remove();
      await capture.remove();
      await letters.remove();
      hearing.capturing(false);
    };
  },
});

export const deviceVoice: DeviceVoice | undefined = deviceVoicePort === undefined ? undefined : fromPort(deviceVoicePort);
