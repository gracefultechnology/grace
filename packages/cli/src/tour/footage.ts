import fs from "node:fs";
import path from "node:path";
import type { Browser, Locator } from "playwright";
import { expect } from "playwright/test";

const VIDEO_TIMEOUT_MS = 60_000;
const DECODE_TIMEOUT_MS = 600_000;
const MAX_PADDING = 0.4;
const STILL_TOLERANCE_SECONDS = 1;
const LOAD_TOLERANCE_SECONDS = 0.5;
const BLOCK = 16;
const MAX_BLOCK_DIFFERENCE = 16;
const CHANGED_PIXEL = 32;
const MIN_CHANGED_PIXELS = 8;
const MIN_FRAME_CONTRAST = 24;
const PNG_SIGNATURE = "89504e470d0a1a0a";
const PNG_END = "49454e44ae426082";
const PLAYER = "http://127.0.0.1/player";

export interface Period {
  readonly from: number;
  readonly to: number;
}

export interface Shot extends Period {
  readonly file: string;
}

export interface Footage {
  readonly seconds: number;
  readonly frames: number;
}

export interface Filmed {
  readonly width: number;
  readonly height: number;
  readonly atLeast: number;
  readonly atMost: number;
  readonly cardAt: number;
  readonly shots: readonly Shot[];
  readonly loads: readonly Period[];
  readonly timeoutMs?: number;
}

interface Pictures {
  readonly frames: number;
  readonly paddedAt: number | null;
  readonly blankAt: number | null;
  readonly differences: readonly number[];
}

export const footageNotChecked = [
  "what a video shows between its compared frames, apart from gray and blank frames",
  `changes of fewer than ${String(MIN_CHANGED_PIXELS * 4)} screen pixels or under ${String(CHANGED_PIXEL)} of 255 in brightness between two compared frames`,
] as const;

export function stillProblem(file: string, { width, height }: { readonly width: number; readonly height: number }): string | undefined {
  if (!fs.existsSync(file)) return "was not written";
  const bytes = fs.readFileSync(file);
  if (bytes.length < 24 || bytes.subarray(0, 8).toString("hex") !== PNG_SIGNATURE || bytes.subarray(-8).toString("hex") !== PNG_END) return "is not a complete png";
  return bytes.readUInt32BE(16) === width && bytes.readUInt32BE(20) === height ? undefined : "has the wrong size";
}

async function inspect(video: Locator, { cardAt, shots, loads }: Filmed): Promise<Pictures> {
  return video.evaluate(async (player, { cardAt, shots, loads, maxPadding, minContrast, size, limit, stillTolerance, loadTolerance, changedPixel, minChanged }) => {
    if (!(player instanceof HTMLVideoElement)) throw new Error("no player");
    const canvas = document.createElement("canvas");
    canvas.width = player.videoWidth / 2;
    canvas.height = player.videoHeight / 2;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("the browser cannot read its own pixels");
    const columns = Math.ceil(canvas.width / size);
    const look = (source: CanvasImageSource) => {
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      const sums = new Float64Array(columns * Math.ceil(canvas.height / size));
      const counts = new Float64Array(sums.length);
      const lights = new Uint8ClampedArray(data.length / 4);
      let padded = 0;
      for (let at = 0; at < data.length; at += 4) {
        const red = data[at] ?? 0;
        const green = data[at + 1] ?? 0;
        const blue = data[at + 2] ?? 0;
        if (Math.abs(red - 128) <= 6 && Math.abs(green - 128) <= 6 && Math.abs(blue - 128) <= 6) padded += 1;
        const pixel = at / 4;
        const block = Math.floor(Math.floor(pixel / canvas.width) / size) * columns + Math.floor((pixel % canvas.width) / size);
        const light = red * 0.2126 + green * 0.7152 + blue * 0.0722;
        lights[pixel] = light;
        sums[block] = (sums[block] ?? 0) + light;
        counts[block] = (counts[block] ?? 0) + 1;
      }
      return { padding: padded / (data.length / 4), lights, blocks: sums.map((sum, block) => sum / (counts[block] ?? 1)) };
    };
    const wanted: { readonly from: number; readonly to: number; readonly blocks: Float64Array; readonly changes: readonly { readonly pixel: number; readonly old: number; readonly now: number }[] }[] = [];
    let before: Uint8ClampedArray | undefined;
    for (const [index, { from, to }] of shots.entries()) {
      const image = new Image();
      image.src = `/shot/${String(index)}`;
      await image.decode();
      const { blocks, lights } = look(image);
      const changes = [];
      for (const [pixel, now] of lights.entries()) {
        const old = before?.[pixel] ?? now;
        if (Math.abs(now - old) > changedPixel) changes.push({ pixel, old, now });
      }
      wanted.push({ from, to, blocks, changes: changes.length < minChanged ? [] : changes });
      before = lights;
    }
    const bytes = new Uint8Array(await (await fetch("/take.webm")).arrayBuffer());
    const view = new DataView(bytes.buffer);
    const number = (at: number, width: number) => bytes.subarray(at, at + width).reduce((total, byte) => total * 256 + byte, 0);
    const widthAt = (at: number) => Math.clz32(bytes[at] ?? 0) - 23;
    const chunks: EncodedVideoChunk[] = [];
    let cluster = 0;
    for (let at = 0; at < bytes.length;) {
      const id = number(at, widthAt(at));
      at += widthAt(at);
      const width = widthAt(at);
      const length = ((bytes[at] ?? 0) % 2 ** (8 - width)) * 256 ** (width - 1) + number(at + 1, width - 1);
      at += width;
      if (id === 0x18538067 || id === 0x1f43b675 || id === 0xa0) continue;
      if (at + length > bytes.length) break;
      if (id === 0xe7) cluster = number(at, length);
      if (id === 0xa3 || id === 0xa1) {
        chunks.push(new EncodedVideoChunk({
          type: chunks.length === 0 || (id === 0xa3 && ((bytes[at + 3] ?? 0) & 0x80) !== 0) ? "key" : "delta",
          timestamp: (cluster + view.getInt16(at + 1)) * 1000,
          data: bytes.subarray(at + 4, at + length),
        }));
      }
      at += length;
    }
    const differences = wanted.map(() => 255);
    const blanks: { readonly from: number; to: number }[] = [];
    const usedLoads = new Set<number>();
    let frames = 0;
    let first: number | null = null;
    let paddedAt: number | null = null;
    let blank = false;
    const see = (at: number, { padding, blocks, lights }: ReturnType<typeof look>) => {
      frames += 1;
      if (padding > maxPadding) paddedAt ??= at;
      const flat = Math.max(...blocks) - Math.min(...blocks) < minContrast;
      if (!flat) first ??= at;
      const last = blanks.at(-1);
      if (flat && blank && last) last.to = at;
      else if (flat) blanks.push({ from: at, to: at });
      blank = flat;
      if (first === null) return;
      const wall = cardAt + (at - first) * 1000;
      for (const [index, { from, to, blocks: still, changes }] of wanted.entries()) {
        if (wall < from - stillTolerance || wall > to + stillTolerance) continue;
        const off = (kind: "old" | "now") => changes.reduce((total, change) => total + Math.abs(change[kind] - (lights[change.pixel] ?? 0)), 0);
        if (changes.length > 0 && off("now") > off("old") / 2) continue;
        const difference = still.reduce((most, light, block) => Math.max(most, Math.abs(light - (blocks[block] ?? 0))), 0);
        differences[index] = Math.min(differences[index] ?? 255, difference);
      }
    };
    await new Promise<void>((resolve, reject) => {
      const decoder = new VideoDecoder({
        output: (frame) => {
          see(frame.timestamp / 1_000_000, look(frame));
          frame.close();
        },
        error: (error) => {
          reject(new Error(`the video cannot be decoded: ${error.message}`));
        },
      });
      AbortSignal.timeout(limit).addEventListener("abort", () => {
        reject(new Error("the video took too long to decode"));
      });
      decoder.configure({ codec: "vp09.00.10.08", hardwareAcceleration: "prefer-software" });
      const feed = async () => {
        for (const chunk of chunks) {
          while (decoder.decodeQueueSize > 4) {
            await new Promise((ready) => {
              decoder.addEventListener("dequeue", ready, { once: true });
            });
          }
          decoder.decode(chunk);
        }
        await decoder.flush();
        decoder.close();
      };
      feed().then(resolve, reject);
    });
    if (frames === 0 || frames !== chunks.length) throw new Error(`only ${String(frames)} of ${String(chunks.length)} frames decode`);
    const card = first;
    const unexpected = blanks.find(({ from, to }) => {
      if (card === null) return true;
      if (to < card) return false;
      const start = cardAt + (from - card) * 1000;
      const end = cardAt + (to - card) * 1000;
      const load = loads.findIndex((period, index) => !usedLoads.has(index) && start >= period.from - loadTolerance && end <= period.to + loadTolerance && end - start <= period.to - period.from + loadTolerance);
      if (load < 0) return true;
      usedLoads.add(load);
      return false;
    });
    return { frames, paddedAt, blankAt: unexpected?.from ?? null, differences };
  }, {
    cardAt,
    shots,
    loads,
    maxPadding: MAX_PADDING,
    minContrast: MIN_FRAME_CONTRAST,
    size: BLOCK / 2,
    changedPixel: CHANGED_PIXEL,
    minChanged: MIN_CHANGED_PIXELS,
    limit: DECODE_TIMEOUT_MS,
    stillTolerance: STILL_TOLERANCE_SECONDS * 1000,
    loadTolerance: LOAD_TOLERANCE_SECONDS * 1000,
  });
}

export async function playVideo(browser: Browser, file: string, filmed: Filmed, signal?: AbortSignal): Promise<Footage> {
  const { width, height, atLeast, atMost, cardAt, shots, timeoutMs = VIDEO_TIMEOUT_MS } = filmed;
  const page = await browser.newPage({ viewport: { width, height } });
  const stop = () => void page.close().catch(() => undefined);
  signal?.addEventListener("abort", stop, { once: true });
  try {
    if (signal?.aborted) throw new Error("interrupted");
    const served = new Map([["/take.webm", file], ...shots.map((shot, index) => [`/shot/${String(index)}`, shot.file] as const)]);
    await page.route("**/*", async (route) => {
      const asked = served.get(new URL(route.request().url()).pathname);
      await route.fulfill(asked === undefined ? { contentType: "text/html", body: "<video muted></video>" } : { body: fs.readFileSync(asked) });
    });
    await page.goto(PLAYER);
    const video = page.locator("video");
    await video.evaluate(async (player) => {
      if (!(player instanceof HTMLVideoElement)) throw new Error("no player");
      const response = await fetch("/take.webm");
      player.src = URL.createObjectURL(new Blob([await response.arrayBuffer()], { type: "video/webm" }));
    });
    await page.waitForFunction(() => {
      const player = document.querySelector("video");
      return player && (player.error ?? player.readyState >= 2);
    }, undefined, { timeout: timeoutMs });
    const found = await video.evaluate((player) => player instanceof HTMLVideoElement ? { problem: player.error ? player.error.message || "cannot be decoded" : null, seconds: player.duration, width: player.videoWidth, height: player.videoHeight } : null);
    if (found?.problem !== null) throw new Error(`the video does not play: ${found?.problem ?? "no player"}`);
    const { seconds } = found;
    if (found.width !== width || found.height !== height) throw new Error(`the video is ${String(found.width)} by ${String(found.height)}, not ${String(width)} by ${String(height)}`);
    if (!Number.isFinite(seconds) || seconds < atLeast || seconds > atMost) {
      throw new Error(`the video lasts ${String(seconds)}s, not the recorded ${atLeast.toFixed(1)}s to ${atMost.toFixed(1)}s`);
    }
    const { frames, paddedAt, blankAt, differences } = await inspect(video, filmed);
    if (paddedAt !== null) throw new Error(`the video shows gray padding instead of the app at ${paddedAt.toFixed(2)}s`);
    if (blankAt !== null) throw new Error(`the video is blank at ${blankAt.toFixed(2)}s`);
    const unseen = shots.flatMap((shot, index) => {
      const difference = differences[index] ?? 255;
      return difference > MAX_BLOCK_DIFFERENCE ? [`${path.basename(shot.file)} between ${((shot.from - cardAt) / 1000).toFixed(1)}s and ${((shot.to - cardAt) / 1000).toFixed(1)}s after the title (${difference.toFixed(0)} of 255 off)`] : [];
    });
    if (unseen.length > 0) throw new Error(`the video never shows ${unseen.join(", ")}`);
    await video.evaluate((player) => {
      if (!(player instanceof HTMLVideoElement)) return;
      player.requestVideoFrameCallback((_, { mediaTime }) => {
        player.dataset.shown = String(mediaTime);
      });
      player.currentTime = player.duration - 0.5;
    });
    await expect.poll(async () => Number(await video.getAttribute("data-shown")), { timeout: timeoutMs, message: "the last second of the video plays" }).toBeGreaterThan(seconds - 1);
    return { seconds, frames };
  } finally {
    signal?.removeEventListener("abort", stop);
    await page.close();
  }
}
