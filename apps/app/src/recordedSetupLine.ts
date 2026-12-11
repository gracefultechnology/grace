// spec/app/setup.md, "Set-up reads its recorded lines offline and Talk practice needs cloud speech"
import { Effect } from "effect";
import manifest from "../public/onboarding-voice/manifest.json" with { type: "json" };
import { readOnboardingClip } from "./onboardingClipCache.ts";

type RecordedLine = { readonly files: readonly string[] };
const lines: Readonly<Record<string, RecordedLine>> = manifest.lines;

export function recordedSetupLine(audio: HTMLAudioElement, key: string) {
  const recordedKey = manifest.fallbacks.find((fallback) => fallback.key === key)?.offline ?? key;
  const files = lines[recordedKey]?.files;
  const lifetime = new AbortController();
  let urls: string[] = [];
  let loading: Promise<void> | undefined;
  let sentence = 0;
  let attempt = 0;

  function stop() {
    attempt++;
    audio.pause();
  }

  function play(index: number) {
    if (!urls[index] || document.hidden || lifetime.signal.aborted) return;
    sentence = index;
    audio.src = urls[index];
    void audio.play().catch(() => undefined);
  }

  function replay() {
    if (!files?.length || document.hidden) return;
    stop();
    const current = attempt;
    if (urls.length) {
      play(0);
      return;
    }
    loading ??= Promise.all(files.map((file) => readOnboardingClip(file, lifetime.signal))).then((clips) => {
      if (!lifetime.signal.aborted) urls = clips.map((clip) => URL.createObjectURL(clip));
    }).finally(() => { loading = undefined; });
    void loading.then(() => { if (current === attempt) play(0); }).catch(() => undefined);
  }

  audio.addEventListener("ended", () => {
    const next = sentence + 1;
    if (next >= urls.length) return;
    const current = attempt;
    void Effect.runPromise(Effect.sleep(manifest.sentenceGapMs), { signal: lifetime.signal })
      .then(() => { if (attempt === current) play(next); }).catch(() => undefined);
  }, { signal: lifetime.signal });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); }, { signal: lifetime.signal });

  return {
    replay,
    close() {
      lifetime.abort();
      stop();
      audio.removeAttribute("src");
      audio.load();
      for (const url of urls) URL.revokeObjectURL(url);
    },
  };
}
