import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { defineCommand } from "../runner.ts";
import { companionMeta } from "./descriptors.ts";
import { requireSubcommand } from "./parse.ts";

type Platform = "ios" | "android";

interface Step {
  readonly name: "web" | "sync" | "native";
  readonly command: string;
  readonly ok: boolean;
  readonly ms: number;
}

interface NativeReport {
  readonly platform: Platform;
  readonly built: boolean;
  readonly steps: readonly Step[];
  readonly artifact?: { readonly path: string; readonly bytes: number };
  readonly output?: string;
}

interface Invocation {
  readonly name: Step["name"];
  readonly cwd: string;
  readonly command: string;
  readonly args: readonly string[];
}

const isPlatform = (value: string | undefined): value is Platform => value === "ios" || value === "android";

const nativeBuilds: Readonly<Record<Platform, { readonly invocation: (appDir: string) => Invocation; readonly artifact: string }>> = {
  ios: {
    invocation: (appDir) => ({
      name: "native",
      cwd: path.join(appDir, "ios/App"),
      command: "xcodebuild",
      args: ["-project", "App.xcodeproj", "-scheme", "App", "-configuration", "Debug", "-sdk", "iphonesimulator", "-destination", "generic/platform=iOS Simulator", "-derivedDataPath", "DerivedData", "CODE_SIGNING_ALLOWED=NO", "build"],
    }),
    artifact: "ios/App/DerivedData/Build/Products/Debug-iphonesimulator/App.app",
  },
  android: {
    invocation: (appDir) => ({ name: "native", cwd: path.join(appDir, "android"), command: "./gradlew", args: ["assembleDebug", "--console=plain"] }),
    artifact: "android/app/build/outputs/apk/debug/app-debug.apk",
  },
};

function runStep({ name, cwd, command, args }: Invocation, quiet: boolean): Step & { readonly output: string } {
  const started = Date.now();
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 512 * 1024 * 1024,
    stdio: quiet ? ["ignore", "pipe", "pipe"] : "inherit",
  });
  const missing = result.error && "code" in result.error && result.error.code === "ENOENT";
  const output = missing ? `${command} was not found from ${cwd}` : result.error ? result.error.message : `${result.stdout ?? ""}${result.stderr ?? ""}`;
  return { name, command: [command, ...args].join(" "), ok: result.status === 0, ms: Date.now() - started, output: output.slice(-4_000) };
}

function bytesOf(target: string): number {
  if (!fs.statSync(target).isDirectory()) return fs.statSync(target).size;
  return fs
    .readdirSync(target, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .reduce((total, entry) => total + fs.statSync(path.join(entry.parentPath, entry.name)).size, 0);
}

export const companionCommand = defineCommand({
  ...companionMeta,
  run: ({ flags, positionals }, ctx) => {
    const unknown = requireSubcommand(positionals, "native", companionMeta.usage);
    if (unknown) return unknown;
    const platform = flags.platform;
    if (!isPlatform(platform)) return { ok: false, message: `--platform must be ios or android. Usage: ${companionMeta.usage}`, exitCode: 2 };
    const appDir = path.join(ctx.rootDir, "apps/companion");
    const build = nativeBuilds[platform];
    const plan: readonly Invocation[] = [
      { name: "web", cwd: appDir, command: "pnpm", args: ["-s", "build"] },
      { name: "sync", cwd: appDir, command: "pnpm", args: ["exec", "cap", "sync", platform] },
      ...(flags.build ? [build.invocation(appDir)] : []),
    ];
    const steps: Step[] = [];
    for (const invocation of plan) {
      const { output, ...step } = runStep(invocation, ctx.json);
      steps.push(step);
      if (!step.ok) {
        const data: NativeReport = { platform, built: false, steps, output };
        return { ok: false, message: `${step.name} step failed: ${step.command}`, exitCode: 1, data };
      }
    }
    if (!flags.build) {
      return { ok: true, data: { platform, built: false, steps } satisfies NativeReport, lines: [`Synced ${platform} at ${path.join(appDir, platform)}`] };
    }
    const artifactPath = path.join(appDir, build.artifact);
    if (!fs.existsSync(artifactPath)) {
      return { ok: false, message: `The ${platform} build succeeded but ${artifactPath} is missing.`, exitCode: 1, data: { platform, built: false, steps } satisfies NativeReport };
    }
    const artifact = { path: artifactPath, bytes: bytesOf(artifactPath) };
    return { ok: true, data: { platform, built: true, steps, artifact } satisfies NativeReport, lines: [`Built ${artifact.path} (${String(artifact.bytes)} bytes)`] };
  },
});
