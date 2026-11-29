import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, statSync } from "node:fs";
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
  const filter = `scale=${cfg.width}:${cfg.height}:force_original_aspect_ratio=decrease,pad=${cfg.width}:${cfg.height}:(ow-iw)/2:(oh-ih)/2:color=white`;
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

  const reasons = [...validateVideoProbe(probe, {
    width: cfg.width,
    height: cfg.height,
    minDurationSec: cfg.minDurationSec,
    requiredCodec: "h264",
    requiredPixelFormat: "yuv420p",
  })];

  const posterOk = extractPosterFrame({
    mp4Path: args.mp4Path,
    posterPath: args.posterPath,
    durationSec: probe.durationSec,
    posterFraction: cfg.posterFraction,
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

  if (cfg.removeSourceWebm && existsSync(args.webmPath)) {
    rmSync(args.webmPath, { force: true });
  }

  return {
    kind: "ok",
    mp4Path: args.mp4Path,
    posterPath: args.posterPath,
    ...(!cfg.removeSourceWebm ? { webmPath: args.webmPath } : {}),
    probe,
  };
}
