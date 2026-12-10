// spec/app/setup.md, "Set-up is written, and spoken once she is connected and cloud speech is available"; spec/app/setup.md, "Set-up listens only after saying where her voice goes"
import { Schema } from "effect";
import { type DeviceVoicePort, deviceVoicePort } from "./preferencesPlugin.ts";

const Status = Schema.Struct({ speaks: Schema.Boolean, hears: Schema.Boolean });
const Spoken = Schema.Struct({ done: Schema.Boolean });
const Heard = Schema.Struct({ text: Schema.String });

export type DeviceVoiceStatus = typeof Status.Type;

export interface DeviceVoice {
  status(): Promise<DeviceVoiceStatus>;
  say(text: string, rate: number, volume: number): Promise<boolean>;
  stop(): Promise<void>;
  listen(onHeard: (words: string) => void): Promise<() => Promise<void>>;
}

const fromPort = (port: DeviceVoicePort): DeviceVoice => ({
  status: async () => Schema.decodeUnknownSync(Status)(await port.voiceStatus()),
  say: async (text, rate, volume) => Schema.decodeUnknownSync(Spoken)(await port.speak({ text, rate, volume })).done,
  stop: () => port.stopSpeaking(),
  listen: async (onHeard) => {
    const handle = await port.addListener("heard", (event) => {
      const heard = Schema.decodeUnknownOption(Heard)(event);
      if (heard._tag === "Some") onHeard(heard.value.text);
    });
    await port.listen();
    return async () => {
      await port.stopListening();
      await handle.remove();
    };
  },
});

export const deviceVoice: DeviceVoice | undefined = deviceVoicePort === undefined ? undefined : fromPort(deviceVoicePort);
