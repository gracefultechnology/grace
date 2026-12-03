import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export type VideoPreset = "ultrafast" | "veryfast" | "fast" | "medium";

export type VideoEncodingConfig = {
  readonly width: number;
  readonly height: number;
  readonly crf?: number;
  readonly preset?: VideoPreset;
  readonly minDurationSec?: number;
  readonly posterFraction?: number;
  readonly removeSourceWebm?: boolean;
};

export type WallClockFrame = {
  readonly filePath: string;
  readonly timestampMs: number;
};

export type WallClockConcatConfig = {
  readonly maxFrameGapSec?: number;
  readonly minFrameDurationSec?: number;
  readonly tailHoldSec?: number;
};

export type WallClockEncodeArgs = {
  readonly frames: readonly WallClockFrame[];
  readonly mp4Path: string;
  readonly posterPath: string;
  readonly endTimestampMs?: number;
  readonly config?: Partial<VideoEncodingConfig> & WallClockConcatConfig & { readonly fps?: number };
};

export type WallClockCdpSessionLike = {
  send(method: string, params?: Record<string, unknown>): Promise<Record<string, unknown>>;
  on(event: string, listener: (payload: Record<string, unknown>) => void): void;
};

export type WallClockVideoRecorder = {
  readonly start: () => Promise<void>;
  readonly captureNow: () => Promise<void>;
  readonly heartbeatIfStale: (staleMs?: number) => Promise<void>;
  readonly stopAndEncode: (args: {
    readonly mp4Path: string;
    readonly posterPath: string;
    readonly config?: Partial<VideoEncodingConfig> & WallClockConcatConfig & { readonly fps?: number };
  }) => Promise<{
    readonly artifact: VideoArtifactResult;
    readonly frameCount: number;
    readonly expectedDurationSec: number;
    readonly clampedGapCount: number;
  }>;
  readonly dispose: () => void;
};

export type VideoProbeMetadata = {
  readonly codecName: string;
  readonly pixelFormat: string;
  readonly width: number;
  readonly height: number;
  readonly durationSec: number;
  readonly frameCount: number;
  readonly sizeBytes: number;
  readonly hasVideoStream: boolean;
};

export type VideoValidationExpectation = {
  readonly width: number;
  readonly height: number;
  readonly minDurationSec: number;
  readonly requiredCodec?: string;
  readonly requiredPixelFormat?: string;
};

export type VideoArtifactResult =
  | {
      readonly kind: "ok";
      readonly mp4Path: string;
      readonly posterPath: string;
      readonly webmPath?: string;
      readonly probe: VideoProbeMetadata;
    }
  | {
      readonly kind: "invalid";
      readonly mp4Path: string;
      readonly posterPath?: string;
      readonly probe?: VideoProbeMetadata;
      readonly reasons: readonly string[];
    };

export type TranscodeWebmArgs = {
  readonly webmPath: string;
  readonly mp4Path: string;
  readonly posterPath: string;
  readonly config?: Partial<VideoEncodingConfig>;
};

export type FfmpegAvailability =
  | { readonly available: true; readonly ffmpegVersion: string; readonly ffprobeVersion: string }
  | { readonly available: false; readonly reason: string };

const defaultVideoConfig: Required<VideoEncodingConfig> = {
  width: 1280,
  height: 800,
  crf: 23,
  preset: "fast",
  minDurationSec: 1.0,
  posterFraction: 0.65,
  removeSourceWebm: true,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function firstLine(text: string): string {
  return text.split(/\r?\n/u)[0]?.trim() ?? "";
}

export function checkFfmpegAvailable(): FfmpegAvailability {
  try {
    const ffmpegOut = execFileSync("ffmpeg", ["-version"], { encoding: "utf8", timeout: 10_000 });
    const ffprobeOut = execFileSync("ffprobe", ["-version"], { encoding: "utf8", timeout: 10_000 });
    return {
      available: true,
      ffmpegVersion: firstLine(ffmpegOut),
      ffprobeVersion: firstLine(ffprobeOut),
    };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      available: false,
      reason: `ffmpeg/ffprobe unavailable: ${detail}`,
    };
  }
}

export function probeVideo(filePath: string): VideoProbeMetadata {
  if (!existsSync(filePath)) {
    return {
      codecName: "",
      pixelFormat: "",
      width: 0,
      height: 0,
      durationSec: 0,
      frameCount: 0,
      sizeBytes: 0,
      hasVideoStream: false,
    };
  }
  const fileStat = statSync(filePath);
  const raw = execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-select_streams",
      "v:0",
      "-show_entries",
      "stream=codec_name,pix_fmt,width,height,nb_frames,duration",
      "-show_entries",
      "format=duration,size",
      "-of",
      "json",
      filePath,
    ],
    { encoding: "utf8", timeout: 30_000 },
  );
  const parsed: unknown = JSON.parse(raw);
  const root = isRecord(parsed) ? parsed : {};
  const streams = Array.isArray(root.streams) ? root.streams : [];
  const videoStream = streams.find((entry): entry is Record<string, unknown> => isRecord(entry));
  const format = isRecord(root.format) ? root.format : {};
  if (!videoStream) {
    return {
      codecName: "",
      pixelFormat: "",
      width: 0,
      height: 0,
      durationSec: asNumber(format.duration),
      frameCount: 0,
      sizeBytes: fileStat.size,
      hasVideoStream: false,
    };
  }
  const streamDuration = asNumber(videoStream.duration);
  const formatDuration = asNumber(format.duration);
  const durationSec = streamDuration > 0 ? streamDuration : formatDuration;
  const reportedSize = asNumber(format.size);
  return {
    codecName: asString(videoStream.codec_name),
    pixelFormat: asString(videoStream.pix_fmt),
    width: Math.trunc(asNumber(videoStream.width)),
    height: Math.trunc(asNumber(videoStream.height)),
    durationSec: Math.round(durationSec * 1000) / 1000,
    frameCount: Math.trunc(asNumber(videoStream.nb_frames)),
    sizeBytes: fileStat.size > 0 ? fileStat.size : Math.trunc(reportedSize),
    hasVideoStream: true,
  };
}

export function validateVideoProbe(
  probe: VideoProbeMetadata,
  expected: VideoValidationExpectation,
): readonly string[] {
  const reasons: string[] = [];
  if (!probe.hasVideoStream) reasons.push("missing video stream");
  if (probe.sizeBytes <= 0) reasons.push("video file is empty");
  if (probe.durationSec <= expected.minDurationSec) {
    reasons.push(`duration ${probe.durationSec}s is not greater than ${expected.minDurationSec}s`);
  }
  if (probe.width !== expected.width || probe.height !== expected.height) {
    reasons.push(`dimensions ${probe.width}x${probe.height} do not match expected ${expected.width}x${expected.height}`);
  }
  if (expected.requiredCodec && probe.codecName !== expected.requiredCodec) {
    reasons.push(`codec "${probe.codecName}" does not match "${expected.requiredCodec}"`);
  }
  if (expected.requiredPixelFormat && probe.pixelFormat !== expected.requiredPixelFormat) {
    reasons.push(`pixel format "${probe.pixelFormat}" does not match "${expected.requiredPixelFormat}"`);
  }
  return reasons;
}

function extractPosterFrame(args: {
  readonly mp4Path: string;
  readonly posterPath: string;
  readonly durationSec: number;
  readonly posterFraction: number;
}): boolean {
  mkdirSync(path.dirname(args.posterPath), { recursive: true });
  const preferredSec = Math.max(
    0.4,
    Math.min(Math.max(0.4, args.durationSec - 0.35), args.durationSec * args.posterFraction),
  );
  const timestamps = [preferredSec, Math.min(0.25, Math.max(0, args.durationSec * 0.25)), 0];
  for (const ts of timestamps) {
    try {
      execFileSync(
        "ffmpeg",
        [
          "-y",
          "-ss",
          ts.toFixed(3),
          "-i",
          args.mp4Path,
          "-frames:v",
          "1",
          "-update",
          "1",
          args.posterPath,
        ],
        { stdio: "pipe", timeout: 30_000 },
      );
      if (existsSync(args.posterPath) && statSync(args.posterPath).size > 0) {
        return true;
      }
    } catch {
      continue;
    }
  }
  return false;
}

function validateAndFinalizeMp4(args: {
  readonly mp4Path: string;
  readonly posterPath: string;
  readonly cfg: Required<VideoEncodingConfig>;
  readonly webmPath?: string;
}): VideoArtifactResult {
  let probe: VideoProbeMetadata;
  try {
    probe = probeVideo(args.mp4Path);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      kind: "invalid",
      mp4Path: args.mp4Path,
      reasons: [`ffprobe failed: ${detail}`],
    };
  }

  const reasons = [
    ...validateVideoProbe(probe, {
      width: args.cfg.width,
      height: args.cfg.height,
      minDurationSec: args.cfg.minDurationSec,
      requiredCodec: "h264",
      requiredPixelFormat: "yuv420p",
    }),
  ];

  const posterOk = extractPosterFrame({
    mp4Path: args.mp4Path,
    posterPath: args.posterPath,
    durationSec: probe.durationSec,
    posterFraction: args.cfg.posterFraction,
  });
  if (!posterOk) {
    reasons.push(`poster extraction failed: ${args.posterPath}`);
  }

  if (reasons.length > 0) {
    return {
      kind: "invalid",
      mp4Path: args.mp4Path,
      ...(posterOk ? { posterPath: args.posterPath } : {}),
      probe,
      reasons,
    };
  }

  if (args.webmPath && args.cfg.removeSourceWebm && existsSync(args.webmPath)) {
    rmSync(args.webmPath, { force: true });
  }

  return {
    kind: "ok",
    mp4Path: args.mp4Path,
    posterPath: args.posterPath,
    ...(args.webmPath && !args.cfg.removeSourceWebm ? { webmPath: args.webmPath } : {}),
    probe,
  };
}

function escapeConcatPath(filePath: string): string {
  return filePath.replaceAll("'", "'\\''");
}

export function buildFfconcatManifest(
  frames: readonly WallClockFrame[],
  options?: WallClockConcatConfig & { readonly endTimestampMs?: number },
): {
  readonly manifest: string;
  readonly totalDurationSec: number;
  readonly clampedGapCount: number;
} {
  if (frames.length === 0) {
    return { manifest: "ffconcat version 1.0\n", totalDurationSec: 0, clampedGapCount: 0 };
  }
  const maxFrameGapSec = options?.maxFrameGapSec ?? 3.0;
  const minFrameDurationSec = options?.minFrameDurationSec ?? 0.02;
  const tailHoldSec = options?.tailHoldSec ?? 0.5;
  const sorted = [...frames].sort((a, b) => a.timestampMs - b.timestampMs);
  const lines: string[] = ["ffconcat version 1.0"];
  let totalDurationSec = 0;
  let clampedGapCount = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    const current = sorted[i];
    const next = sorted[i + 1];
    const rawSec = next
      ? (next.timestampMs - current.timestampMs) / 1000
      : options?.endTimestampMs !== undefined && options.endTimestampMs > current.timestampMs
        ? Math.max(tailHoldSec, (options.endTimestampMs - current.timestampMs) / 1000)
        : tailHoldSec;
    if (rawSec > maxFrameGapSec) clampedGapCount += 1;
    const durationSec = Math.min(maxFrameGapSec, Math.max(minFrameDurationSec, rawSec));
    totalDurationSec += durationSec;
    lines.push(`file '${escapeConcatPath(current.filePath)}'`);
    lines.push(`duration ${durationSec.toFixed(4)}`);
  }
  const last = sorted.at(-1);
  if (last) {
    lines.push(`file '${escapeConcatPath(last.filePath)}'`);
  }
  return {
    manifest: `${lines.join("\n")}\n`,
    totalDurationSec: Math.round(totalDurationSec * 1000) / 1000,
    clampedGapCount,
  };
}

export function encodeFramesToMp4(args: WallClockEncodeArgs): {
  readonly artifact: VideoArtifactResult;
  readonly expectedDurationSec: number;
  readonly clampedGapCount: number;
} {
  const cfg: Required<VideoEncodingConfig> = {
    ...defaultVideoConfig,
    width: 1440,
    height: 900,
    ...args.config,
  };
  const fps = args.config?.fps ?? 25;
  const validFrames = args.frames.filter((frame) => existsSync(frame.filePath) && statSync(frame.filePath).size > 0);
  if (validFrames.length === 0) {
    return {
      artifact: {
        kind: "invalid",
        mp4Path: args.mp4Path,
        reasons: ["no captured video frames available to encode"],
      },
      expectedDurationSec: 0,
      clampedGapCount: 0,
    };
  }
  const { manifest, totalDurationSec, clampedGapCount } = buildFfconcatManifest(validFrames, {
    ...(args.config?.maxFrameGapSec !== undefined ? { maxFrameGapSec: args.config.maxFrameGapSec } : {}),
    ...(args.config?.minFrameDurationSec !== undefined ? { minFrameDurationSec: args.config.minFrameDurationSec } : {}),
    ...(args.config?.tailHoldSec !== undefined ? { tailHoldSec: args.config.tailHoldSec } : {}),
    ...(args.endTimestampMs !== undefined ? { endTimestampMs: args.endTimestampMs } : {}),
  });
  mkdirSync(path.dirname(args.mp4Path), { recursive: true });
  const concatDir = path.dirname(validFrames[0].filePath);
  const concatPath = path.join(concatDir, "frames.ffconcat");
  writeFileSync(concatPath, manifest, "utf8");
  const filter = `fps=${String(fps)},scale=${String(cfg.width)}:${String(cfg.height)}:force_original_aspect_ratio=decrease,pad=${String(cfg.width)}:${String(cfg.height)}:(ow-iw)/2:(oh-ih)/2:color=white,format=yuv420p`;
  try {
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        concatPath,
        "-vf",
        filter,
        "-fps_mode",
        "cfr",
        "-r",
        String(fps),
        "-c:v",
        "libx264",
        "-preset",
        cfg.preset,
        "-crf",
        String(cfg.crf),
        "-pix_fmt",
        "yuv420p",
        "-color_range",
        "tv",
        "-movflags",
        "+faststart",
        "-an",
        args.mp4Path,
      ],
      { stdio: "pipe", timeout: 180_000 },
    );
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      artifact: {
        kind: "invalid",
        mp4Path: args.mp4Path,
        reasons: [`ffmpeg wall-clock encode failed: ${detail}`],
      },
      expectedDurationSec: totalDurationSec,
      clampedGapCount,
    };
  }
  return {
    artifact: validateAndFinalizeMp4({ mp4Path: args.mp4Path, posterPath: args.posterPath, cfg }),
    expectedDurationSec: totalDurationSec,
    clampedGapCount,
  };
}

export function createWallClockVideoRecorder(args: {
  readonly cdpSession: WallClockCdpSessionLike;
  readonly width?: number;
  readonly height?: number;
  readonly quality?: number;
  readonly maxFrameGapSec?: number;
}): WallClockVideoRecorder {
  const width = args.width ?? 1440;
  const height = args.height ?? 900;
  const quality = args.quality ?? 88;
  const defaultMaxGap = args.maxFrameGapSec ?? 3.0;
  const framesDir = mkdtempSync(path.join(tmpdir(), "grace-wallclock-"));
  const frames: WallClockFrame[] = [];
  let running = false;
  let stopped = false;
  let lastFrameAtMs = 0;
  let frameSeq = 0;
  let capturingSnapshot = false;

  const appendBase64Jpeg = (base64: string, timestampMs: number) => {
    if (!base64 || stopped) return;
    frameSeq += 1;
    const filePath = path.join(framesDir, `frame_${String(frameSeq).padStart(6, "0")}.jpg`);
    writeFileSync(filePath, Buffer.from(base64, "base64"));
    frames.push({ filePath, timestampMs });
    lastFrameAtMs = timestampMs;
  };

  const captureNow = async (): Promise<void> => {
    if (!running || stopped || capturingSnapshot) return;
    capturingSnapshot = true;
    try {
      const captured = await args.cdpSession.send("Page.captureScreenshot", {
        format: "jpeg",
        quality,
      });
      const data = asString(captured.data);
      if (data) appendBase64Jpeg(data, Date.now());
    } catch {
      return;
    } finally {
      capturingSnapshot = false;
    }
  };

  const start = async (): Promise<void> => {
    if (running || stopped) return;
    running = true;
    args.cdpSession.on("Page.screencastFrame", (evt) => {
      const sessionId = evt.sessionId;
      if (typeof sessionId === "number") {
        void args.cdpSession.send("Page.screencastFrameAck", { sessionId }).catch(() => undefined);
      }
      if (!running || stopped) return;
      const data = asString(evt.data);
      if (data) appendBase64Jpeg(data, Date.now());
    });
    await captureNow();
    await args.cdpSession.send("Page.startScreencast", {
      format: "jpeg",
      quality,
      maxWidth: width,
      maxHeight: height,
      everyNthFrame: 1,
    });
  };

  const heartbeatIfStale = async (staleMs = 900): Promise<void> => {
    if (!running || stopped) return;
    if (Date.now() - lastFrameAtMs >= staleMs) {
      await captureNow();
    }
  };

  const stopAndEncode: WallClockVideoRecorder["stopAndEncode"] = async (encodeArgs) => {
    if (running && !stopped) {
      if (Date.now() - lastFrameAtMs >= 80) {
        await captureNow();
      }
      stopped = true;
      running = false;
      await args.cdpSession.send("Page.stopScreencast").catch(() => undefined);
    }
    const endTimestampMs = Date.now();
    const encoded = encodeFramesToMp4({
      frames,
      mp4Path: encodeArgs.mp4Path,
      posterPath: encodeArgs.posterPath,
      endTimestampMs,
      config: {
        width,
        height,
        maxFrameGapSec: defaultMaxGap,
        ...encodeArgs.config,
      },
    });
    return {
      artifact: encoded.artifact,
      frameCount: frames.length,
      expectedDurationSec: encoded.expectedDurationSec,
      clampedGapCount: encoded.clampedGapCount,
    };
  };

  const dispose = (): void => {
    stopped = true;
    running = false;
    rmSync(framesDir, { recursive: true, force: true });
  };

  return { start, captureNow, heartbeatIfStale, stopAndEncode, dispose };
}

export function transcodeWebmToMp4(args: TranscodeWebmArgs): VideoArtifactResult {
  const cfg: Required<VideoEncodingConfig> = {
    ...defaultVideoConfig,
    ...args.config,
  };
  if (!existsSync(args.webmPath) || statSync(args.webmPath).size === 0) {
    return {
      kind: "invalid",
      mp4Path: args.mp4Path,
      reasons: [`source webm missing or empty: ${args.webmPath}`],
    };
  }
  mkdirSync(path.dirname(args.mp4Path), { recursive: true });
  const filter = `scale=${String(cfg.width)}:${String(cfg.height)}:force_original_aspect_ratio=decrease,pad=${String(cfg.width)}:${String(cfg.height)}:(ow-iw)/2:(oh-ih)/2:color=white`;
  try {
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-i",
        args.webmPath,
        "-c:v",
        "libx264",
        "-preset",
        cfg.preset,
        "-crf",
        String(cfg.crf),
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        "-vf",
        filter,
        "-an",
        args.mp4Path,
      ],
      { stdio: "pipe", timeout: 120_000 },
    );
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      kind: "invalid",
      mp4Path: args.mp4Path,
      reasons: [`ffmpeg transcode failed: ${detail}`],
    };
  }

  return validateAndFinalizeMp4({
    mp4Path: args.mp4Path,
    posterPath: args.posterPath,
    cfg,
    webmPath: args.webmPath,
  });
}
