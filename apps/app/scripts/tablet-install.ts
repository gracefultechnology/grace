import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const app = path.resolve(import.meta.dirname, "..");
const serial = process.argv[2];
if (serial === undefined) {
  process.stderr.write("Usage: pnpm tablet:install <adb serial>\n");
  process.exit(2);
}
const step = (what: string, command: string, args: readonly string[]) => {
  const result = spawnSync(command, args, { cwd: app, stdio: "inherit" });
  if (result.status !== 0) {
    process.stderr.write(`Refused: ${what} failed, so nothing was installed on ${serial}.\n`);
    process.exit(1);
  }
};
step("the set-up recordings check", "pnpm", ["exec", "vitest", "run", "test/setupRecordings.test.ts"]);
step("the Android build", "pnpm", ["android"]);
const apk = path.join(app, "android/generated/app/build/outputs/apk/launcher/debug/app-launcher-debug.apk");
if (!existsSync(apk)) {
  process.stderr.write(`Refused: no APK at ${apk}.\n`);
  process.exit(1);
}
const adb = path.join(process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT ?? path.join(homedir(), "Library/Android/sdk"), "platform-tools/adb");
step("adb install -r", adb, ["-s", serial, "install", "-r", apk]);
