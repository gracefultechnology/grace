import fs from "node:fs";
import path from "node:path";
import type { Browser } from "playwright";
import { defineCommand } from "../runner.ts";
import { buildApps, readSource, type Provenance, type Sites } from "../tour/apps.ts";
import { footageNotChecked } from "../tour/footage.ts";
import { launchBrowser, recordTake, type TakeResult } from "../tour/recorder.ts";
import { devices, scenes, type Device, type Scene, type SceneId, type Unfilmable } from "../tour/scenes.ts";
import { tourMeta } from "./descriptors.ts";
import { requireNonEmptyFlag, writeHumanLines, type ParsedValue } from "./parse.ts";

interface SceneResult {
  readonly id: SceneId;
  readonly title: string;
  readonly kind: Scene["kind"];
  readonly status: "recorded" | "failed" | "unfilmable" | "notRun";
  readonly takes: readonly TakeResult[];
  readonly unfilmable: readonly Unfilmable[];
}

interface Manifest {
  readonly ok: boolean;
  readonly everyDeclaredTakeRecorded: boolean;
  readonly momentsNotFilmed: number;
  readonly appsConnected: boolean;
  readonly startedAt: string;
  readonly finishedAt: string;
  readonly provenance: Provenance | null;
  readonly footageNotChecked: readonly string[];
  readonly sourceChangedWhileRecording: boolean | null;
  readonly failures: readonly string[];
  readonly scenes: readonly SceneResult[];
}

interface Run {
  readonly rootDir: string;
  readonly outDir: string;
  readonly workDir: string;
  readonly selected: readonly SceneId[];
  readonly signal: AbortSignal;
  readonly report: (line: string) => void;
}

const isSceneId = (id: string): id is SceneId => Object.hasOwn(scenes, id);
const sceneIds: readonly SceneId[] = Object.keys(scenes).filter(isSceneId);
const deviceOrder: readonly Device[] = ["tablet", "companion"];

export function resolveTourAppsConnected(env: NodeJS.ProcessEnv = process.env): boolean {
  const enclave = (env.GRACE_ENCLAVE_URL ?? env.VITE_ENCLAVE_ORIGIN ?? "").trim();
  const cloud = (env.GRACE_CLOUD_URL ?? env.VITE_CLOUD_ORIGIN ?? "").trim();
  return enclave.length > 0 && cloud.length > 0;
}

function parseScenes(raw: string | undefined): ParsedValue<readonly SceneId[]> {
  if (raw === undefined) return { ok: true, value: sceneIds };
  const asked = raw.split(",").map((id) => id.trim());
  const unknown = asked.find((id) => !isSceneId(id));
  if (unknown !== undefined) {
    return { ok: false, failure: { ok: false, message: `Unknown scene "${unknown}". Scenes: ${sceneIds.join(", ")}`, exitCode: 2 } };
  }
  const selected = sceneIds.filter((id) => asked.includes(id));
  if (selected.every((id) => scenes[id].kind === "unfilmable")) {
    const reasons = selected.flatMap((id) => sceneResult(id, "unfilmable").unfilmable.map(({ moment, reason }) => `${id} ${moment}: ${reason}`));
    return { ok: false, failure: { ok: false, message: ["None of these scenes can be filmed.", ...reasons].join("\n"), exitCode: 2 } };
  }
  return { ok: true, value: selected };
}

function claimDirectory(dir: string): ParsedValue<string> {
  const refusal = (reason: string): ParsedValue<string> => ({ ok: false, failure: { ok: false, message: `--out ${dir} ${reason}; choose a new or empty directory.`, exitCode: 2 } });
  try {
    fs.mkdirSync(dir, { recursive: true });
    if (fs.readdirSync(dir).length > 0) return refusal("is not empty");
    return { ok: true, value: fs.mkdtempSync(path.join(dir, ".work-")) };
  } catch (error: unknown) {
    return refusal(`cannot be used (${error instanceof Error ? error.message : String(error)})`);
  }
}

function removeWorkDir(dir: string): string | undefined {
  try {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    return undefined;
  } catch (error: unknown) {
    return `${dir} could not be removed: ${error instanceof Error ? error.message : String(error)}`;
  }
}

type Browsers = Record<Device, Browser>;

async function openBrowser(device: Device, signal: AbortSignal): Promise<Browser> {
  const launching = launchBrowser(device);
  const interrupted = new Promise<never>((_, reject) => {
    const stop = () => {
      void launching.then((browser) => browser.close(), () => undefined);
      reject(new Error("the browser had not started yet"));
    };
    if (signal.aborted) stop();
    else signal.addEventListener("abort", stop, { once: true });
  });
  return Promise.race([launching, interrupted]);
}

function sceneResult(id: SceneId, status: SceneResult["status"], takes: readonly TakeResult[] = []): SceneResult {
  const scene: Scene = scenes[id];
  return { id, title: scene.title, kind: scene.kind, status, takes, unfilmable: scene.unfilmable ?? [] };
}

async function recordScenes({ outDir, workDir, selected, signal, report }: Run, browsers: Browsers, sites: Sites, results: Map<SceneId, SceneResult>): Promise<void> {
  for (const id of selected) {
    if (signal.aborted) return;
    const scene: Scene = scenes[id];
    if (scene.kind === "unfilmable") continue;
    const recorded: TakeResult[] = [];
    for (const device of deviceOrder) {
      const steps = scene.takes[device];
      if (!steps || signal.aborted) continue;
      report(`Recording ${id} (${device})`);
      const { opens, alive } = devices[device];
      const take = await recordTake({ browser: browsers[device], device, site: sites[device], opens, alive, sceneId: id, title: scene.title, kind: scene.kind, steps, outDir, workDir, signal });
      recorded.push(take);
      for (const line of takeFailures(id, take)) report(line);
    }
    const complete = deviceOrder.every((device) => !scene.takes[device] || recorded.some((take) => take.device === device && take.failures.length === 0));
    results.set(id, sceneResult(id, complete ? "recorded" : "failed", recorded));
  }
}

function takeFailures(id: SceneId, { device, failures }: TakeResult): readonly string[] {
  return failures.map(({ step, action, message }) => `Scene ${id} (${device})${step === null ? "" : ` step ${String(step)}`}, ${action}: ${message}`);
}

async function produce(run: Run): Promise<Manifest> {
  const { rootDir, outDir, workDir, selected, signal, report } = run;
  const startedAt = new Date().toISOString();
  const results = new Map<SceneId, SceneResult>(sceneIds.map((id) => [id, sceneResult(id, scenes[id].kind === "unfilmable" ? "unfilmable" : "notRun")]));
  const problems: string[] = [];
  let provenance: Provenance | null = null;
  let sourceChanged: boolean | null = null;
  const opened: Browser[] = [];
  try {
    const open = async (device: Device) => {
      const browser = await openBrowser(device, signal);
      opened.push(browser);
      return browser;
    };
    const browsers = { tablet: await open("tablet"), companion: await open("companion") };
    const apps = await buildApps({ rootDir, outDir, workDir, signal }, report);
    provenance = apps.provenance;
    const sites = await apps.serveAll();
    try {
      await recordScenes(run, browsers, sites, results);
    } finally {
      await Promise.all(deviceOrder.map((device) => sites[device].close()));
    }
    sourceChanged = (await readSource(rootDir, outDir)).sha256 !== provenance.source.sha256;
    if (sourceChanged) problems.push("The checkout changed while recording, so the recorded commit and changes no longer describe it");
  } catch (error: unknown) {
    problems.push(error instanceof Error ? error.message : String(error));
  } finally {
    for (const browser of opened) await browser.close().catch((error: unknown) => problems.push(`A browser did not close: ${String(error)}`));
    const left = removeWorkDir(workDir);
    if (left !== undefined) problems.push(left);
  }
  const all = [...results.values()];
  if (signal.aborted) problems.unshift("Interrupted");
  const failures = [
    ...problems,
    ...all.flatMap(({ id, takes }) => takes.flatMap((take) => takeFailures(id, take))),
    ...all.filter(({ id, status }) => status === "notRun" && selected.includes(id)).map(({ id }) => `Scene ${id} was not recorded`),
  ];
  const ok = failures.length === 0;
  const manifest: Manifest = {
    ok,
    everyDeclaredTakeRecorded: ok && selected.length === sceneIds.length,
    momentsNotFilmed: all.filter(({ id }) => selected.includes(id)).reduce((total, { unfilmable }) => total + unfilmable.length, 0),
    appsConnected: resolveTourAppsConnected(),
    startedAt,
    finishedAt: new Date().toISOString(),
    provenance,
    footageNotChecked,
    sourceChangedWhileRecording: sourceChanged,
    failures,
    scenes: all,
  };
  fs.writeFileSync(path.join(outDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

function ignoreClosedOutput(error: NodeJS.ErrnoException): void {
  if (error.code !== "EPIPE" && error.code !== "EIO") throw error;
}

export const tourCommand = defineCommand({
  ...tourMeta,
  run: async ({ flags, positionals }, ctx) => {
    if (positionals.length > 0) return { ok: false, message: `Usage: ${tourMeta.usage}`, exitCode: 2 };
    const out = requireNonEmptyFlag(flags.out, "out", tourMeta.usage);
    if (!out.ok) return out.failure;
    const selected = parseScenes(flags.scenes);
    if (!selected.ok) return selected.failure;
    const outDir = path.resolve(ctx.cwd, out.value);
    const claimed = claimDirectory(outDir);
    if (!claimed.ok) return claimed.failure;
    const workDir = claimed.value;

    for (const stream of [process.stdout, process.stderr]) {
      if (!stream.listeners("error").includes(ignoreClosedOutput)) stream.on("error", ignoreClosedOutput);
    }
    const interrupt = new AbortController();
    const onSignal = () => {
      if (interrupt.signal.aborted) {
        removeWorkDir(workDir);
        process.exit(130);
      }
      interrupt.abort();
    };
    const signals = ["SIGINT", "SIGTERM", "SIGHUP"] as const;
    for (const name of signals) process.on(name, onSignal);
    try {
      const manifest = await produce({
        rootDir: ctx.rootDir,
        outDir,
        workDir,
        selected: selected.value,
        signal: interrupt.signal,
        report: (line) => {
          writeHumanLines(ctx, [line]);
        },
      });
      if (!manifest.ok) {
        return { ok: false, message: manifest.failures.join("\n"), exitCode: interrupt.signal.aborted ? 130 : 1, data: manifest };
      }
      const recorded = manifest.scenes.filter(({ status }) => status === "recorded");
      const partial = recorded.filter(({ unfilmable }) => unfilmable.length > 0);
      return {
        ok: true,
        data: manifest,
        lines: [
          `Recorded ${String(recorded.length)} of ${String(selected.value.length)} selected scenes into ${outDir}`,
          `${String(manifest.momentsNotFilmed)} moments of the selected scenes are not filmed; manifest.json lists each with its reason`,
          ...(partial.length > 0 ? [`Recorded in part: ${partial.map(({ id }) => id).join(", ")}`] : []),
        ],
      };
    } finally {
      for (const name of signals) process.removeListener(name, onSignal);
    }
  },
});
