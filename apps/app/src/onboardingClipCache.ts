// spec/app/setup.md, "Story: Set up my tablet"
import { Capacitor } from "@capacitor/core";
import manifest from "../public/onboarding-voice/manifest.json" with { type: "json" };

type Clip = { readonly file: string; readonly audioSha256: string };
const clips = new Map<string, Clip>(Object.values(manifest.clips).map((clip) => [clip.file, clip]));
const cacheName = "grace-onboarding-voice-v1";

async function openClipCache(): Promise<Cache | undefined> {
  try {
    return await window.caches.open(cacheName);
  } catch {
    return undefined;
  }
}

function requestClip(clip: Clip): Request {
  const path = `${import.meta.env.BASE_URL}onboarding-voice/${clip.file}`;
  if (Capacitor.isNativePlatform()) return new Request(path);
  const bytes = clip.audioSha256.match(/../g) ?? [];
  const integrity = "sha256-" + btoa(String.fromCharCode(...bytes.map((byte) => Number.parseInt(byte, 16))));
  return new Request(`${path}?v=${clip.audioSha256}`, { integrity });
}

export async function readOnboardingClip(file: string, signal: AbortSignal): Promise<Blob> {
  const clip = clips.get(file);
  if (!clip) throw new Error(`Unknown onboarding recording ${file}`);
  signal.throwIfAborted();
  const request = requestClip(clip);
  const cache = Capacitor.isNativePlatform() ? undefined : await openClipCache();
  const cached = await cache?.match(request).catch(() => undefined);
  if (cached) return cached.blob();
  const response = await fetch(request, { signal });
  if (!response.ok) throw new Error(`Could not load recording ${file}`);
  await cache?.put(request, response.clone()).catch(() => undefined);
  signal.throwIfAborted();
  return response.blob();
}

export async function cacheOnboardingClips(): Promise<void> {
  const cache = await openClipCache();
  if (!cache) return;
  let pending = [...clips.values()];
  for (let attempt = 0; attempt < 2 && pending.length > 0 && navigator.onLine; attempt++) {
    const queue = pending.values();
    const retry: Clip[] = [];
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (const clip of queue) {
        if (!navigator.onLine) break;
        try {
          const request = requestClip(clip);
          if (!await cache.match(request)) await cache.add(request);
        } catch {
          retry.push(clip);
        }
      }
    }));
    pending = retry;
  }
}
