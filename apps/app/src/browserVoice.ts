// spec/app/setup.md, "Inside a step, Grace follows the voice onboarding script"
import type { DeviceVoice, Hearing } from "./deviceVoice.ts";

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  abort: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onaudiostart: (() => void) | null;
  onaudioend: (() => void) | null;
};
type Recognizer = new () => Recognition;
const recognizer = (): Recognizer | undefined => (globalThis as { SpeechRecognition?: Recognizer; webkitSpeechRecognition?: Recognizer }).SpeechRecognition ?? (globalThis as { webkitSpeechRecognition?: Recognizer }).webkitSpeechRecognition;

const best = (synth: SpeechSynthesis) => synth.getVoices().filter((voice) => /^en/iu.test(voice.lang)).sort((a, b) => Number(b.localService) - Number(a.localService))[0];

const listenWith = (Ear: Recognizer, hearing: Hearing) => {
  let stopped = false;
  let ear: Recognition | undefined;
  const open = () => {
    if (stopped) return;
    const next = new Ear();
    next.lang = "en-US";
    next.interimResults = false;
    next.continuous = false;
    next.onaudiostart = () => hearing.capturing(true);
    next.onaudioend = () => hearing.capturing(false);
    next.onresult = (event) => {
      const result = event.results[event.results.length - 1];
      const heard = result?.[0]?.transcript ?? "";
      if (result?.isFinal === true && heard.trim()) hearing.heard(heard);
    };
    next.onend = open;
    ear = next;
    next.start();
  };
  open();
  return () => {
    stopped = true;
    ear?.abort();
    hearing.capturing(false);
    return Promise.resolve();
  };
};

export const browserVoice = (): DeviceVoice | undefined => {
  const synth = globalThis.speechSynthesis as SpeechSynthesis | undefined;
  if (synth === undefined) return undefined;
  const Ear = recognizer();
  return {
    status: () => Promise.resolve({ speaks: true, hears: Ear !== undefined }),
    say: (sentences, rate, volume, started) =>
      new Promise<boolean>((resolve) => {
        if (synth.speaking || synth.pending) synth.cancel();
        const voice = best(synth);
        sentences.forEach((text, index) => {
          const line = new SpeechSynthesisUtterance(text);
          if (voice) line.voice = voice;
          line.rate = rate * 0.83;
          line.volume = Math.min(1, volume);
          line.onstart = () => started(index);
          if (index === sentences.length - 1) {
            line.onend = () => resolve(true);
            line.onerror = () => resolve(false);
          }
          synth.speak(line);
        });
        if (sentences.length === 0) resolve(true);
      }),
    stop: () => {
      if (synth.speaking || synth.pending) synth.cancel();
      return Promise.resolve();
    },
    listen: (hearing) => Promise.resolve(Ear === undefined ? () => Promise.resolve() : listenWith(Ear, hearing)),
    readBackSpelled: () => Promise.resolve(false),
    clearSpelled: () => Promise.resolve(),
    noteTap: () => Promise.resolve(),
  };
};
