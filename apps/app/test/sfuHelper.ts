// spec/shared/calling.md, "Story: Call someone from the tablet"
import path from "node:path";
import { pathToFileURL } from "node:url";

export interface RunningLiveKit {
  readonly origin: string;
  readonly stop: () => Promise<void>;
}

/** @throws {Error} */
export async function startLiveKitSfu(testDir: string): Promise<RunningLiveKit> {
  const modPath = path.resolve(testDir, "../../../emulators/livekit.ts");
  const mod = (await import(pathToFileURL(modPath).href)) as {
    readonly createLiveKitEmulator: (opts?: Record<string, unknown>) => Promise<RunningLiveKit>;
  };
  return mod.createLiveKitEmulator({ requireAuth: false });
}
