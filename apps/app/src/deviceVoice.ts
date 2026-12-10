// spec/app/setup.md, "Set-up is written, and spoken once she is connected and cloud speech is available"; spec/app/setup.md, "Set-up listens only after saying where her voice goes"
import { Schema } from "effect";
import { type DeviceVoicePort, deviceVoicePort } from "./preferencesPlugin.ts";

const Status = Schema.Struct({ speaks: Schema.Boolean, hears: Schema.Boolean });
const Spoken = Schema.Struct({ done: Schema.Boolean });
const Heard = Schema.Struct({ text: Schema.String });
const Sentence = Schema.Struct({ index: Schema.Number });
const Capturing = Schema.Struct({ on: Schema.Boolean });

export type DeviceVoiceStatus = typeof Status.Type;
export type Hearing = { readonly heard: (words: string) => void; readonly capturing: (on: boolean) => void };

export interface DeviceVoice {
  status(): Promise<DeviceVoiceStatus>;
  say(sentences: readonly string[], rate: number, volume: number, started: (index: number) => void): Promise<boolean>;
  stop(): Promise<void>;
  listen(hearing: Hearing): Promise<() => Promise<void>>;
}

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
  listen: async (hearing) => {
    const words = await port.addListener("heard", (event) => {
      const heard = Schema.decodeUnknownOption(Heard)(event);
      if (heard._tag === "Some") hearing.heard(heard.value.text);
    });
    const capture = await port.addListener("capturing", (event) => {
      const state = Schema.decodeUnknownOption(Capturing)(event);
      if (state._tag === "Some") hearing.capturing(state.value.on);
    });
    await port.listen();
    return async () => {
      await port.stopListening();
      await words.remove();
      await capture.remove();
      hearing.capturing(false);
    };
  },
});

export const deviceVoice: DeviceVoice | undefined = deviceVoicePort === undefined ? undefined : fromPort(deviceVoicePort);
