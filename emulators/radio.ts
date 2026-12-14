// spec/app/music.md, "Story: Listen to the radio"
import {
  createEmulatorServer,
  createWavFixture,
  sendBytes,
  sendJson,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";

const stations = [
  "news", "classical", "oldies", "bigband", "jazz", "country",
  "npr-news", "classical-mpr", "wqxr", "wbgo", "wwoz", "bluegrass-country",
];

export interface RadioEmulatorState {
  played: string[];
}

export async function createRadioEmulator(options: EmulatorOptions = {}): Promise<RunningEmulator<RadioEmulatorState>> {
  const tracks = new Map(stations.map((station, index) => [
    `/${station}.mp3`, createWavFixture({ durationMs: 5000, frequencyHz: 220 + index * 40, amplitude: 0.05 }),
  ]));
  return createEmulatorServer<RadioEmulatorState>({
    options,
    createInitial: () => ({ played: [] }),
    onRequest: (req, res, ctx) => {
      const track = tracks.get(req.pathname);
      if (!track || (req.method !== "GET" && req.method !== "HEAD")) {
        sendJson(res, 404, { error: "Station unavailable" });
        return;
      }
      const headers: Record<string, string> = { "accept-ranges": "bytes", "cache-control": "no-store" };
      const range = req.headers.range;
      const match = range && /^bytes=(\d*)-(\d*)$/.exec(range);
      let start = 0;
      let end = track.length - 1;
      if (range) {
        if (!match || (!match[1] && !match[2])) {
          sendBytes(res, 416, Buffer.alloc(0), "audio/wav", { "content-range": `bytes */${track.length}` });
          return;
        }
        start = match[1] ? Number(match[1]) : Math.max(0, track.length - Number(match[2]));
        if (match[1] && match[2]) end = Math.min(end, Number(match[2]));
        if (start > end) {
          sendBytes(res, 416, Buffer.alloc(0), "audio/wav", { "content-range": `bytes */${track.length}` });
          return;
        }
        headers["content-range"] = `bytes ${start}-${end}/${track.length}`;
      }
      if (req.method === "GET") ctx.getState().played.push(req.pathname.slice(1, -4));
      sendBytes(res, range ? 206 : 200, track.subarray(start, end + 1), "audio/wav", headers);
    },
  });
}
