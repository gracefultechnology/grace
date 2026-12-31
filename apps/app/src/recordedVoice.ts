// spec/app/setup.md, "Set-up is written, and spoken once she is connected and cloud speech is available"
import manifest from "../public/onboarding-voice/manifest.json" with { type: "json" };
import { readOnboardingClip } from "./onboardingClipCache.ts";

const keyOf = (text: string) => text.normalize("NFKC").replace(/[‘’]/gu, "'").replace(/[“”]/gu, "\"").replace(/[‐‑‒–—]/gu, "-").replace(/\s+/gu, " ").trim().toLowerCase();
const recorded = new Map<string, string>(Object.values(manifest.clips).map((clip) => [keyOf(clip.text), clip.file]));
const padding = new Map<string, { readonly leadMs: number; readonly tailMs: number }>(Object.values(manifest.clips).map((clip) => [clip.file, { leadMs: clip.leadMs, tailMs: clip.tailMs }]));

export const clipOf = (sentence: string): string | undefined => recorded.get(keyOf(sentence));
export const paddingOf = (file: string) => padding.get(file) ?? { leadMs: 0, tailMs: 0 };
export function recordingsFor(text: string, offline: readonly string[] | undefined): readonly string[] | undefined {
  const own = clipOf(text);
  if (own !== undefined) return [own];
  if (offline === undefined) return undefined;
  const files = offline.map((one) => clipOf(one));
  return files.every((file) => file !== undefined) ? files : undefined;
}

export interface RecordedVoice {
  play(file: string, rate: number, volume: number, started: () => void): Promise<boolean>;
  stop(): void;
  close(): void;
}

export function recordedVoice(): RecordedVoice | undefined {
  if (typeof Audio === "undefined") return undefined;
  const audio = new Audio();
  audio.hidden = true;
  document.body.append(audio);
  let playing: AbortController | undefined;
  let url: string | undefined;
  const release = () => {
    if (url !== undefined) URL.revokeObjectURL(url);
    url = undefined;
  };
  return {
    async play(file, rate, volume, started) {
      playing?.abort();
      const lifetime = new AbortController();
      playing = lifetime;
      try {
        const clip = await readOnboardingClip(file, lifetime.signal);
        if (lifetime.signal.aborted) return false;
        release();
        url = URL.createObjectURL(clip);
        audio.src = url;
        audio.defaultPlaybackRate = rate;
        audio.playbackRate = rate;
        audio.volume = Math.max(0, Math.min(1, volume));
        const ended = new Promise<boolean>((resolve) => {
          audio.addEventListener("playing", started, { once: true, signal: lifetime.signal });
          audio.addEventListener("ended", () => resolve(true), { once: true, signal: lifetime.signal });
          audio.addEventListener("error", () => resolve(false), { once: true, signal: lifetime.signal });
          lifetime.signal.addEventListener("abort", () => resolve(false), { once: true });
        });
        await audio.play();
        return await ended;
      } catch {
        return false;
      } finally {
        if (playing === lifetime) playing = undefined;
      }
    },
    stop() {
      playing?.abort();
      playing = undefined;
      audio.pause();
    },
    close() {
      playing?.abort();
      playing = undefined;
      audio.pause();
      release();
      audio.remove();
    },
  };
}
