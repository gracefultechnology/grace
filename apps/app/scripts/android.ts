import { createHash, randomUUID } from "node:crypto";
import { type ChildProcess, execFile, execFileSync, spawn, spawnSync } from "node:child_process";
import { closeSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { createInterface } from "node:readline/promises";
import { isDeepStrictEqual, parseArgs, promisify } from "node:util";
import { Schema } from "effect";
import { parseAst } from "vite";
import { stageRuntimePayload } from "@elizaos/os/android/android-runtime-inventory.mjs";
import { buildAndroidConsumer } from "@elizaos/os/android/build-consumer.mjs";
import { generateAndroidConsumerHost } from "@elizaos/os/android/consumer-host.mjs";
import { manifestFacts, parseApkSignerDigest } from "@elizaos/os";
import { resolveAndroidSdkRoot, resolveJavaHome } from "@elizaos/os/android/toolchain.ts";
import config, { androidPaths, CloudProfile, cloudProfiles, standaloneProfile } from "../capacitor.config.ts";
import { lookEveryMs } from "../gen/app__calendar.ts";
import { chimeFloorPercent, dueArrivalMs, dueDisplayMs } from "../gen/app__notices.ts";
import { agentRestMs, lowBatteryIdleMs, lowBatteryPercent, recoveredBatteryPercent } from "../gen/app__shell.ts";
import { nightEndsHour, nightStartsHour, wakeRetryLimit, wakeRetryMs } from "../gen/app__wake.ts";
import { stageWebsiteBrowser } from "./website-twins.ts";

const app = path.resolve(import.meta.dirname, "..");
const upstream = path.resolve(app, "../../vendor/eliza");
const artifacts = path.join(app, "artifacts");
const variant = "launcher";
export const identity = Schema.decodeUnknownSync(
  Schema.Struct({ appId: Schema.String, appName: Schema.String, android: Schema.Struct({ path: Schema.String }) }),
)(config);
const activity = `${identity.appId}/.MainActivity`;
const sharedSignInModules = ["sign-in", "secure-store", "agent-service", "runtime-files"].map((module) => ({
  name: `eliza-${module}`, source: { root: "upstream", path: `packages/os/android/${module}` },
  appDependency: module === "sign-in" || module === "secure-store",
}));
const apkOutput = (cloudProfile: CloudProfile) => cloudProfile === standaloneProfile ? "artifacts" : `artifacts/cloud-profiles/${cloudProfile}`;
const inferenceClass = /^L(ai\/eliza\/voice\/|ai\/onnxruntime\/|org\/tensorflow\/lite\/|org\/pytorch\/|com\/k2fsa\/|com\/google\/mediapipe\/|org\/vosk\/)/;

const readJson = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));
const writeJson = (file: string, value: unknown) => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
};
const SourceReference = Schema.Struct({ root: Schema.String, path: Schema.String });
const NativeHost = Schema.Struct({
  signing: Schema.Record(Schema.String, Schema.String),
  modules: Schema.Array(Schema.Struct({
    name: Schema.String, source: SourceReference,
    appDependency: Schema.optional(Schema.Boolean), relocateBuild: Schema.optional(Schema.Boolean),
  })),
  embeddedAgent: Schema.Struct({ host: SourceReference, character: SourceReference, policy: SourceReference }),
  sourceSets: Schema.Struct({
    main: Schema.Struct({ java: Schema.Array(SourceReference), res: Schema.Array(SourceReference) }),
    androidTest: Schema.Struct({ java: Schema.Array(SourceReference) }),
  }),
});
const profile = Schema.decodeUnknownSync(Schema.StructWithRest(NativeHost, [Schema.Record(Schema.String, Schema.Unknown)]))(
  readJson(path.join(app, "android/host.json")),
);
const { signing } = profile;
const keystore = signing.storeFile;

const Reasons = Schema.Record(Schema.String, Schema.String);
const GracePolicyAction = Schema.Struct({
  returns: Schema.NonEmptyArray(Schema.NonEmptyString),
  becomes: Schema.NonEmptyString,
});
const Policy = Schema.Struct({
  model: Schema.NonEmptyString,
  plugins: Schema.Struct({ load: Reasons, refuse: Reasons }),
  actions: Schema.Struct({
    grace: Schema.Record(Schema.String, GracePolicyAction),
    upstream: Schema.Struct({ allow: Reasons, refuse: Reasons, plannerTools: Reasons, refusedSubactionsOf: Schema.Array(Schema.String) }),
  }),
});
const policy = Schema.decodeUnknownSync(Policy)(readJson(path.join(app, "agent/policy.json")));
const pluginLoad = Object.keys(policy.plugins.load);
const androidBundlePlugins = pluginLoad.filter((name) => name !== "@elizaos/plugin-local-inference");
if (pluginLoad.some((name) => Object.hasOwn(policy.plugins.refuse, name)))
  throw new Error("Grace's device policy cannot load a plugin it refuses");
if (Object.keys(policy.actions.grace).some((name) => Object.hasOwn(policy.actions.upstream.refuse, name)))
  throw new Error("Grace's device policy cannot allow a Grace action it refuses");
const Abi = Schema.Literals(["arm64-v8a", "x86_64"]);
type Abi = typeof Abi.Type;
const wakeModel = {
  name: "sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01",
  sha256: "f170013b4716e41b62b9bfd809687c207cef798ef9bc6534d524e17af9b6561a",
  files: [
    { name: "encoder.onnx", source: "encoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx", sha256: "1e721676515bcd42a186979733981213c66c80db680e1cc582dfedf3be76e678" },
    { name: "decoder.onnx", source: "decoder-epoch-12-avg-2-chunk-16-left-64.onnx", sha256: "f61ebd3eed3773a44d088d53dfae92dbb6aec4839f4dcaee2d402414741663a3" },
    { name: "joiner.onnx", source: "joiner-epoch-12-avg-2-chunk-16-left-64.int8.onnx", sha256: "eae9da0c7e1e6c6a3f4cc42d167899c388f6c6701b94cb96320e4f55df79624c" },
    { name: "tokens.txt", source: "tokens.txt", sha256: "fd2ded4050a55d2b1578870ba8697d02371980217806b7558bd0a5cc60f3ba53" },
  ],
};
const wakeRuntime = {
  version: "2.0.3",
  sha256: "7744a3a8f08f017d59c2d8ed8d9b700345561f5abe9f4e06dc6eaef3a0b977b4",
  library: "libsherpa-onnx-jni.so",
  libraries: {
    "arm64-v8a": "ef745a6a58fb5c4825aa636ce1f976166da09f85026ccddefedc5423186fa1b5",
    x86_64: "62cb846f66d0f1945c7d9378bae6443e0c8c7b459bf3bc0c53ec49e5787ab9e4",
  },
  javaSha256: "2a50d5dc2134046e9e686698b6119d0570ac4b8315c4d92d2a3bf41ae86a56f1",
  java: [
    "FeatureConfig", "KeywordSpotter", "KeywordSpotter$Companion", "KeywordSpotterConfig",
    "KeywordSpotterResult", "KeywordSpotterResult$toString$timestampsStr$1", "OnlineModelConfig",
    "OnlineNeMoCtcModelConfig", "OnlineParaformerModelConfig", "OnlineStream", "OnlineStream$Companion",
    "OnlineToneCtcModelConfig", "OnlineTransducerModelConfig", "OnlineZipformer2CtcModelConfig", "QnnConfig",
  ].map((name) => "com/k2fsa/sherpa/onnx/" + name),
};
const wakeAssets = "grace-wake";
const wakeNotices = [
  { name: "model-attribution.txt", sha256: "74e42d37d63acd2366b042151d576fcc0c4917a41de339414a37f1e79f4e80e2" },
  { name: "onnxruntime-license.txt", sha256: "2f07c72751aed99790b8a4869cf2311df85a860b22ded05fa22803587a48922c" },
  { name: "onnxruntime-third-party-notices.txt", sha256: "0e07b95f3a8d6230037707c5c4a2b554d12c4cb67369669ac255635528ffcee2" },
  { name: "sherpa-onnx-license.txt", sha256: "cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30" },
];
const wakeKeywords = "▁HE Y ▁GRA CE @HEY_GRACE\n";
const localPiiAssets = "grace-pii";
const localPiiRouterModel = { name: "bert-tiny-pii-router-q8_0.gguf", sha256: "906d9bc01a8928f158e0ef8779365e759723368aaa867580e6291f1af22fa294" };
const localPiiDetectorModels = [
  { name: "nym-pii-multilingual-small-q4_0-emb-q8_0-body.gguf", sha256: "0ad9bebd9d0eb10c7125595fc50df1c2aac7ddac56d2d524b01fdab63eab608c" },
  { name: "nym-pii-multilingual-small-q4_0-emb-f16-body.gguf", sha256: "8be597f7ad574c67cefe977885de7fa7eb13fe791cc31041069fcfb9b2a035c9" },
  { name: "nym-pii-multilingual-small-q8_0-emb-f16-body.gguf", sha256: "047dca00892e3aff00ccc500095ab6c95d1f42f94da8a40300862bf4abd7ccf9" },
];
const localPiiModelFiles = [localPiiRouterModel, ...localPiiDetectorModels];
const localPiiNativeLibraries = ["libelizainference.so", "libparadeevoicejni.so"];
const wakeDownload = "https://github.com/k2-fsa/sherpa-onnx/releases/download/";
const wakeLimit = 64 * 1024 * 1024;
const exportedComponents: Readonly<Record<string, string | null>> = {
  [`${identity.appId}.MainActivity`]: null,
  [`${identity.appId}.GraceDeviceOwner`]: "android.permission.BIND_DEVICE_ADMIN",
  [`${identity.appId}.GraceProvisioning`]: "android.permission.BIND_DEVICE_ADMIN",
  [`${identity.appId}.GraceSupportUnpin`]: "android.permission.DUMP",
  [`${identity.appId}.GraceLibraryProvider`]: "android.permission.MANAGE_DOCUMENTS",
  "ai.eliza.plugins.passwords.ElizaPasswordAutofillService": "android.permission.BIND_AUTOFILL_SERVICE",
  "com.google.android.gms.auth.api.signin.RevocationBoundService": "com.google.android.gms.auth.api.signin.permission.REVOCATION_NOTIFICATION",
  "androidx.profileinstaller.ProfileInstallReceiver": "android.permission.DUMP",
  "androidx.work.impl.background.systemjob.SystemJobService": "android.permission.BIND_JOB_SERVICE",
  "androidx.work.impl.diagnostics.DiagnosticsReceiver": "android.permission.DUMP",
};
const debugSignerSha256 = "41c273724aeaba693f1bb091a08be7607e75add8a4c4199baf69500c3a89c064";
const ReleaseSignerSchema = Schema.Struct({
  packageName: Schema.Literal(identity.appId),
  certificateSha256: Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/)),
});
export const releaseSignerSha256 = () =>
  Schema.decodeUnknownSync(ReleaseSignerSchema)(readJson(path.join(app, "android/release-signer.json"))).certificateSha256;
const forbiddenApkEntries = new RegExp([
  String.raw`\.(gguf|onnx|ort|tflite|safetensors|pte|task)$`,
  String.raw`(^|/)(lib[^/]*(llama|ggml|mtmd|onnxruntime|sherpa|whisper|piper|executorch|elizainference|omnivoice)[^/]*\.so(\.\d[^/]*)?|llama(-omnivoice)?-server)$`,
  String.raw`^assets/(?!public/)([^/]+/)*(tts|asr|models?)/.*[^/]$`,
  String.raw`^assets/${wakeAssets}/.*[^/]$`,
].join("|"), "i");
const requiredApkEntries = ["assets/eliza-agent.json", "assets/agent/agent.mjs", "assets/agent/inventory.json"];
const builtApks = (directory: string) => existsSync(directory)
  ? readdirSync(directory).filter((name) => name.startsWith(`${variant}-`) && name.endsWith(".apk"))
  : [];
const discardApks = (directory: string) => {
  for (const name of [...builtApks(directory), "apk-manifest.json"]) rmSync(path.join(directory, name), { force: true });
};
const ApkManifest = Schema.Array(Schema.Struct({ name: Schema.String, sha256: Schema.String }));
export function checkedApk(file: string) {
  const listing = path.join(path.dirname(file), "apk-manifest.json");
  const digest = sha256(readFileSync(file));
  const entry = existsSync(listing) ? Schema.decodeUnknownSync(ApkManifest)(readJson(listing)).find(({ name }) => name === path.basename(file)) : undefined;
  if (entry?.sha256 !== digest) throw new Error(`${file} is not the checked build ${listing} lists; rebuild it`);
  return digest;
}
const unzipEntry = (archive: string, entry: string) => execFileSync("unzip", ["-p", archive, entry], { maxBuffer: wakeLimit });
const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
export const readApkEntries = (file: string) => execFileSync("unzip", ["-Z1", file], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
  .split("\n").filter(Boolean);
export function readApkSignerDigest(file: string, apksigner: string) {
  const report = execFileSync(apksigner, ["verify", "--print-certs", file], { encoding: "utf8" });
  const signer = parseApkSignerDigest(report);
  if (!signer) throw new Error(`${file} has no single verified APK signer`);
  return signer;
}

function verifyWakeBytes(bytes: Buffer, digest: string, name: string) {
  if (sha256(bytes) !== digest) throw new Error(`Wake keyword input differs from its pin: ${name}`);
  return bytes;
}

function downloadWakeInput(file: string, url: string, digest: string) {
  execFileSync("curl", ["--proto", "=https", "--proto-redir", "=https", "--fail", "--location", "--silent", "--show-error",
    "--retry", "2", "--connect-timeout", "15", "--max-time", "180", "--max-filesize", String(wakeLimit), "--output", file, url]);
  verifyWakeBytes(readFileSync(file), digest, file);
}

function stageWakeRuntime(abi: Abi) {
  const directory = path.join(artifacts, "wake-runtime", wakeRuntime.sha256, wakeModel.sha256, abi);
  const assets = path.join(directory, "assets");
  const jniLibs = path.join(directory, "jniLibs");
  const archive = path.join(directory, "sherpa-kws.jar");
  const nativeEntry = path.join(abi, wakeRuntime.library);
  const classEntries = wakeRuntime.java.map((name) => name + ".class");
  if (!existsSync(directory)) {
    mkdirSync(path.dirname(directory), { recursive: true });
    const scratch = mkdtempSync(path.join(path.dirname(directory), ".stage-"));
    try {
      const originalAar = path.join(scratch, "sherpa.aar");
      const originalModel = path.join(scratch, "model.tar.bz2");
      const originalJar = path.join(scratch, "classes.jar");
      const classes = path.join(scratch, "classes");
      downloadWakeInput(originalAar, `${wakeDownload}v${wakeRuntime.version}/sherpa-onnx-static-link-onnxruntime-${wakeRuntime.version}.aar`, wakeRuntime.sha256);
      downloadWakeInput(originalModel, `${wakeDownload}kws-models/${wakeModel.name}.tar.bz2`, wakeModel.sha256);
      const model = path.join(scratch, "assets", wakeAssets);
      mkdirSync(model, { recursive: true });
      for (const item of wakeModel.files) {
        const input = execFileSync("tar", ["-xOf", originalModel, `${wakeModel.name}/${item.source}`], { maxBuffer: wakeLimit });
        writeFileSync(path.join(model, item.name), verifyWakeBytes(input, item.sha256, item.source));
      }
      const library = path.join(scratch, "jniLibs", nativeEntry);
      mkdirSync(path.dirname(library), { recursive: true });
      writeFileSync(library, verifyWakeBytes(unzipEntry(originalAar, "jni/" + nativeEntry), wakeRuntime.libraries[abi], nativeEntry));
      writeFileSync(originalJar, unzipEntry(originalAar, "classes.jar"));
      for (const entry of classEntries) {
        const file = path.join(classes, entry);
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(file, unzipEntry(originalJar, entry));
      }
      execFileSync("zip", ["-q", path.join(scratch, "sherpa-kws.jar"), ...classEntries], { cwd: classes });
      for (const file of [originalAar, originalModel, originalJar, classes]) rmSync(file, { recursive: true });
      if (!existsSync(directory)) renameSync(scratch, directory);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }
  for (const item of wakeModel.files)
    verifyWakeBytes(readFileSync(path.join(assets, wakeAssets, item.name)), item.sha256, item.name);
  const readIfPresent = (file: string): Buffer | null => {
    try { return readFileSync(file); } catch (error: unknown) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
      throw error;
    }
  };
  const writeIfChanged = (file: string, next: Buffer | string) => {
    const data = typeof next === "string" ? Buffer.from(next, "utf8") : next;
    if (!readIfPresent(file)?.equals(data)) writeFileSync(file, data);
  };
  for (const item of wakeNotices) {
    const source = path.join(app, "android", "wake-notices", item.name);
    const staged = path.join(assets, wakeAssets, item.name);
    const bytes = verifyWakeBytes(readFileSync(source), item.sha256, item.name);
    writeIfChanged(staged, bytes);
  }
  verifyWakeBytes(readFileSync(path.join(jniLibs, nativeEntry)), wakeRuntime.libraries[abi], nativeEntry);
  const stagedEntries = execFileSync("unzip", ["-Z1", archive], { encoding: "utf8" }).trim().split("\n");
  if (!isDeepStrictEqual(stagedEntries, classEntries)) throw new Error("Wake keyword Android bindings differ from their pin");
  verifyWakeBytes(Buffer.concat(classEntries.map((entry) => unzipEntry(archive, entry))), wakeRuntime.javaSha256, archive);
  const keywords = path.join(assets, wakeAssets, "keywords.txt");
  writeIfChanged(keywords, wakeKeywords);
  const gradle = path.join(directory, "wake.gradle");
  const gradlePath = archive.replaceAll("\\", "\\\\").replaceAll("'", "\\'");
  const script = `dependencies { implementation files('${gradlePath}') }\nandroid.packaging.jniLibs.keepDebugSymbols += '**/${wakeRuntime.library}'\n`;
  writeIfChanged(gradle, script);
  const source = (file: string) => ({ root: "consumer", path: path.relative(app, file) });
  return { assets: source(assets), jniLibs: source(jniLibs), gradle: source(gradle) };
}

function verifyLocalPiiBytes(bytes: Buffer, digest: string, name: string) {
  if (sha256(bytes) !== digest) throw new Error(`Local PII model input differs from its pin: ${name}`);
  return bytes;
}

function findLocalPiiFile(root: string, name: string): string | undefined {
  const direct = path.join(root, name);
  if (existsSync(direct)) return direct;
  const nested = path.join(root, "assets", localPiiAssets, name);
  return existsSync(nested) ? nested : undefined;
}

function stageLocalPiiRuntime(abi: Abi) {
  const configured = process.env.GRACE_LOCAL_PII_MODELS_DIR?.trim() ?? "";
  const candidates = [
    ...(configured ? [configured] : []),
    path.join(artifacts, "local-pii", abi),
    path.join(upstream, "packages/os/dist/android/local-pii", abi),
  ];
  let sourceRoot: string | undefined;
  let routerInput: string | undefined;
  let detectorItem: (typeof localPiiDetectorModels)[number] | undefined;
  let detectorInput: string | undefined;
  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue;
    const foundRouter = findLocalPiiFile(candidate, localPiiRouterModel.name);
    if (foundRouter === undefined) continue;
    const foundDetector = localPiiDetectorModels.find((item) => findLocalPiiFile(candidate, item.name) !== undefined);
    if (foundDetector === undefined) continue;
    sourceRoot = candidate;
    routerInput = foundRouter;
    detectorItem = foundDetector;
    detectorInput = findLocalPiiFile(candidate, foundDetector.name);
    break;
  }
  if (sourceRoot === undefined || routerInput === undefined || detectorItem === undefined || detectorInput === undefined) {
    if (configured) throw new Error(`GRACE_LOCAL_PII_MODELS_DIR (${configured}) is missing required local PII models`);
    return undefined;
  }
  const directory = path.join(artifacts, "local-pii-staged", abi);
  const assets = path.join(directory, "assets");
  const modelDir = path.join(assets, localPiiAssets);
  rmSync(modelDir, { recursive: true, force: true });
  mkdirSync(modelDir, { recursive: true });
  for (const { item, inputPath } of [
    { item: localPiiRouterModel, inputPath: routerInput },
    { item: detectorItem, inputPath: detectorInput },
  ]) {
    const bytes = verifyLocalPiiBytes(readFileSync(inputPath), item.sha256, item.name);
    writeFileSync(path.join(modelDir, item.name), bytes);
  }
  const jniLibs = path.join(directory, "jniLibs");
  let stagedLibraries = 0;
  for (const library of localPiiNativeLibraries) {
    const candidatesLib = [
      path.join(sourceRoot, "jniLibs", abi, library),
      path.join(sourceRoot, abi, library),
      path.join(sourceRoot, library),
    ];
    const foundLib = candidatesLib.find((candidate) => existsSync(candidate));
    if (foundLib === undefined) continue;
    const destination = path.join(jniLibs, abi, library);
    mkdirSync(path.dirname(destination), { recursive: true });
    copyFileSync(foundLib, destination);
    stagedLibraries += 1;
  }
  const source = (file: string) => ({ root: "consumer", path: path.relative(app, file) });
  return {
    assets: source(assets),
    ...(stagedLibraries > 0 ? { jniLibs: source(jniLibs) } : {}),
  };
}

const virtualDevice = /^(emulator-\d+|(0\.0\.0\.0|127\.0\.0\.1):65\d\d)$/;
const EmulatorSerial = Schema.String.check(Schema.isPattern(virtualDevice));
const AgentStatus = Schema.Struct({
  state: Schema.Literals(["unavailable", "stopped", "starting", "running", "failed"]),
  failure: Schema.optional(Schema.Literals(["payload", "storage", "config", "credential", "agent", "crashed", "runtime"])),
});
const PluginCall = {
  call: Schema.String.check(Schema.isPattern(/^[A-Z]\w*\.[a-z]\w*$/)),
  with: Schema.optional(Schema.Record(Schema.String, Schema.Unknown)),
};
const PowerReading = Schema.Struct({
  screen: Schema.Literals(["Awake", "Asleep"]),
  agent: Schema.Literals(["foreground", "stopped"]),
  recording: Schema.Boolean,
});
const Step = Schema.Union([
  Schema.Struct({ tap: Schema.NonEmptyString }),
  Schema.Struct({ touch: Schema.NonEmptyString, on: Schema.Literals(["website", "grace"]) }),
  Schema.Struct({ homeCard: Schema.NonEmptyString }),
  Schema.Struct({ type: Schema.String, into: Schema.NonEmptyString, replace: Schema.optional(Schema.Boolean) }),
  Schema.Struct({ press: Schema.Literal("Enter") }),
  Schema.Struct({ expect: Schema.NonEmptyString }),
  Schema.Struct({ agent: AgentStatus }),
  Schema.Struct({ signIn: Schema.Struct({ signedIn: Schema.Boolean, google: Schema.Boolean }) }),
  Schema.Struct({ service: Schema.String.check(Schema.isPattern(/^[A-Z]\w*$/)) }),
  Schema.Struct({ leaveFor: Schema.String.check(Schema.isPattern(/^android\.settings\.[A-Z_]+$/)) }),
  Schema.Struct({ key: Schema.Literals(["VOLUME_UP", "VOLUME_DOWN", "WAKEUP"]) }),
  Schema.Struct({ battery: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 })), charging: Schema.Boolean }),
  Schema.Struct({ power: PowerReading }),
  Schema.Struct({ ...PluginCall, returns: Schema.Record(Schema.String, Schema.Unknown) }),
  Schema.Struct({ ...PluginCall, refuses: Schema.NonEmptyString }),
  Schema.Struct({ evaluate: Schema.NonEmptyString, returns: Schema.Unknown }),
  Schema.Struct({ evaluate: Schema.NonEmptyString, rejects: Schema.NonEmptyString }),
  Schema.Struct({ grant: Schema.String.check(Schema.isPattern(/^android\.permission\.[A-Z_]+$/)) }),
  Schema.Struct({ forget: Schema.NonEmptyString }),
  Schema.Struct({ approve: Schema.NonEmptyString }),
  Schema.Struct({ notification: Schema.String.check(Schema.isPattern(/^[\w ,.-]+$/)) }),
  Schema.Struct({ browse: Schema.String.check(Schema.isPattern(/^https:\/\/[\w.-]+\/[\w./-]*$/)) }),
  Schema.Struct({ inFront: Schema.Literal("Grace"), withinMinutes: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 20 }))) }),
  Schema.Struct({ chimed: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 5 })) }),
  Schema.Struct({ network: Schema.Literals(["off", "on"]) }),
  Schema.Struct({ look: Schema.Literal("reminders") }),
  Schema.Struct({ instrumented: Schema.String.check(Schema.isPattern(/^[\w.]+(,[\w.]+)*$/)) }),
  Schema.Struct({ restart: Schema.Literals(["force-stop", "reinstall", "reboot"]) }),
]);
type Step = typeof Step.Type;
type OnDevice = Extract<Step, { service: string } | { leaveFor: string } | { key: string } | { battery: number } | { power: typeof PowerReading.Type } | { grant: string } | { forget: string } | { approve: string } | { notification: string } | { browse: string } | { inFront: string } | { chimed: number } | { network: string } | { look: string } | { instrumented: string }>;
type Touch = Extract<Step, { touch: string }>;
type InSession = Exclude<Step, { restart: string }>;
const isOnDevice = (step: InSession): step is OnDevice => "service" in step || "leaveFor" in step || "key" in step || "battery" in step || "power" in step || "grant" in step || "forget" in step || "approve" in step || "notification" in step || "browse" in step || "inFront" in step || "chimed" in step || "network" in step || "look" in step || "instrumented" in step;
const Benchmark = Schema.Struct({
  taskId: Schema.NonEmptyString,
  intent: Schema.NonEmptyString,
  startUrl: Schema.NonEmptyString,
});
type Benchmark = typeof Benchmark.Type;
type BenchmarkRun = { input: Benchmark; receipt: string };
const fixtureId = Schema.String.check(Schema.isPattern(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/));
const Arguments = Schema.Struct({
  "cloud-profile": Schema.optional(CloudProfile),
  release: Schema.optional(Schema.Boolean),
  verify: Schema.optional(Schema.Boolean),
  abi: Schema.optional(Abi),
  "version-code": Schema.optional(Schema.String.check(Schema.isPattern(/^[1-9][0-9]{0,9}$/))),
  "version-name": Schema.optional(Schema.String.check(Schema.isPattern(/^[0-9A-Za-z][0-9A-Za-z.+_-]{0,63}$/))),
  "update-manifest-url": Schema.optional(Schema.NonEmptyString),
  "update-allowed-hosts": Schema.optional(Schema.NonEmptyString),
  "update-allow-loopback-http": Schema.optional(Schema.Boolean),
  install: Schema.optional(EmulatorSerial),
  emulator: Schema.optional(Schema.NonEmptyString),
  exercise: Schema.optional(Schema.String.check(Schema.isPattern(/^[a-z0-9-]+$/))),
  "billworld-passwords": Schema.optional(Schema.NonEmptyString),
  "verify-billworld-run": Schema.optional(fixtureId),
  "verify-website-run": Schema.optional(fixtureId),
  "website-twins": Schema.optional(Schema.NonEmptyString),
  benchmark: Schema.optional(Schema.NonEmptyString),
  receipt: Schema.optional(Schema.NonEmptyString),
});

const located = (found: string | null, missing: string) => {
  if (found === null) throw new Error(missing);
  return found;
};
const androidHome = () => located(resolveAndroidSdkRoot(), "No Android SDK was found: set ANDROID_HOME");

export function buildTool(name: string): string {
  const tool = path.join(androidHome(), "build-tools", "36.0.0", name);
  if (!existsSync(tool)) throw new Error(`Missing ${name}: install Android SDK build-tools;36.0.0`);
  return tool;
}

const inherited = ["PATH", "HOME", "TMPDIR", "LANG", "GRADLE_OPTS", "GRADLE_USER_HOME", ...Object.values(signing)];
const environment = () => ({
  ...Object.fromEntries(inherited.flatMap((name) => process.env[name]?.trim() ? [[name, process.env[name]]] : [])),
  ANDROID_HOME: androidHome(),
  JAVA_HOME: located(resolveJavaHome(), "No JDK was found: set JAVA_HOME to a JDK 21"),
  ...(process.env[keystore]?.trim() ? { [keystore]: path.resolve(app, process.env[keystore]) } : {}),
});

const versionCode = (version: string) => {
  const parts = /^(\d+)\.(\d{1,3})\.(\d{1,3})$/.exec(version);
  if (!parts) throw new Error(`package.json version ${version} is not MAJOR.MINOR.PATCH below 1000`);
  return Number(parts[1]) * 1e6 + Number(parts[2]) * 1e3 + Number(parts[3]);
};

const Commit = Schema.String.check(Schema.isPattern(/^[a-f0-9]{40}$/));
const NodeVersion = Schema.String.check(Schema.isPattern(/^26\.[0-9]+\.[0-9]+$/));
const NodeToolchain = {
  version: NodeVersion,
  ndk: Schema.NonEmptyString,
  apiLevel: Schema.Int.check(Schema.isGreaterThanOrEqualTo(29)),
};
const Digest = Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/));
const SourceArtifact = Schema.String.check(Schema.isPattern(/^https:\/\/github\.com\/elizaOS\/eliza\/releases\/download\/android-node-v26\.[0-9]+\.[0-9]+-ndk-[0-9.]+\/node-v26\.[0-9]+\.[0-9]+-android-(arm64-v8a|x86_64)\.zip$/));
const NodeManifest = Schema.Struct({ schema: Schema.Literal(1), abi: Abi, ...NodeToolchain, sha256: Digest, sourceSha256: Digest, buildCommit: Commit });
const NodeLock = Schema.Struct({ ...NodeToolchain, sourceSha256: Digest, buildCommit: Commit, entries: Schema.Array(Schema.Struct({
  abi: Abi, sha256: Digest, archiveSha256: Digest, url: SourceArtifact,
})) });
const BundlePin = Schema.Struct({ schema: Schema.Literal(1), sourceCommit: Commit, plugins: Schema.Array(Schema.String) });
const agentBundleInputs = [
  "agent/entry.vibe", "agent/graceProductPlugin.vibe", "agent/appGuide.ts", "agent/policy.json",
  "src/actionVocabulary.ts", "src/reply.schema.ts",
];

function agentBundleInputDigest() {
  const hash = createHash("sha256");
  hash.update(JSON.stringify(androidBundlePlugins));
  for (const relative of agentBundleInputs) {
    hash.update("\0");
    hash.update(relative);
    hash.update("\0");
    hash.update(readFileSync(path.join(app, relative)));
  }
  return hash.digest("hex").slice(0, 16);
}

function resolveNodeRuntime(directory: string, lock: typeof NodeLock.Type, abi: Abi) {
  const selected = lock.entries.filter((entry) => entry.abi === abi);
  if (selected.length !== 1) throw new Error(`Eliza's runtime lock must name ${abi} once`);
  const [source] = selected;
  const executable = "libeliza_node.so";
  const manifest = "manifest.json";
  function verified(binary: Buffer, receipt: Buffer) {
    const candidate = Schema.decodeUnknownSync(NodeManifest)(JSON.parse(receipt.toString("utf8")));
    if (candidate.abi !== abi || candidate.version !== lock.version || candidate.ndk !== lock.ndk
        || candidate.apiLevel !== lock.apiLevel || candidate.buildCommit !== lock.buildCommit
        || candidate.sourceSha256 !== lock.sourceSha256 || candidate.sha256 !== source.sha256
        || createHash("sha256").update(binary).digest("hex") !== source.sha256) {
      throw new Error(`Eliza's Android Node ${abi} differs from the runtime lock`);
    }
    return { ...candidate, file: path.join(directory, executable), url: source.url };
  }
  if (existsSync(path.join(directory, executable)) && existsSync(path.join(directory, manifest))) {
    return verified(readFileSync(path.join(directory, executable)), readFileSync(path.join(directory, manifest)));
  }
  mkdirSync(path.dirname(directory), { recursive: true });
  const scratch = mkdtempSync(path.join(path.dirname(directory), ".android-node-"));
  const archive = path.join(scratch, "runtime.zip");
  const formatLimit = 256 * 1024 * 1024;
  try {
    execFileSync("curl", ["--proto", "=https", "--proto-redir", "=https", "--fail", "--location", "--silent", "--show-error",
      "--retry", "2", "--connect-timeout", "15", "--max-time", "240", "--max-filesize", String(formatLimit),
      "--output", archive, source.url], { stdio: "inherit" });
    if (createHash("sha256").update(readFileSync(archive)).digest("hex") !== source.archiveSha256)
      throw new Error(`Eliza's Android Node ${abi} archive differs from the runtime lock`);
    const read = (entry: string) => execFileSync("unzip", ["-p", archive, entry], { maxBuffer: formatLimit });
    const binary = read(executable);
    const receipt = read(manifest);
    const runtime = verified(binary, receipt);
    writeFileSync(path.join(scratch, executable), binary, { mode: 0o755 });
    writeFileSync(path.join(scratch, manifest), receipt, { mode: 0o644 });
    rmSync(archive);
    renameSync(scratch, directory);
    return runtime;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

function bundleAgent(commit: string, bundle: string) {
  execFileSync("pnpm", ["--dir", upstream, "--filter", "@elizaos/core-node", "run", "build"], { stdio: "inherit" });
  const build = path.join(upstream, "packages/agent-host/src/bundle/build.vibe");
  const sourceRoot = path.resolve(app, "../..");
  execFileSync(process.execPath, [
    "--no-warnings",
    "--conditions", "eliza-source",
    "--import", "vibelang/register",
    "--input-type=module",
    "--eval",
    [
      'import { pathToFileURL } from "node:url";',
      'const [file, outDir, sourceCommit, sourceRoot, plugins, entry] = process.argv.slice(1);',
      'const { buildAgentBundle } = await import(pathToFileURL(file).href);',
      'await buildAgentBundle({ outDir, sourceCommit, sourceRoot, plugins: JSON.parse(plugins), entry });',
    ].join("\n"),
    build,
    bundle,
    commit,
    sourceRoot,
    JSON.stringify(androidBundlePlugins),
    "apps/app/agent/entry.vibe",
  ], {
    cwd: path.join(upstream, "packages/agent-host"),
    env: { ...process.env, VIBELANG_CACHE_DIR: path.join(upstream, "packages/agent-host/.cache/vibelang") },
    stdio: "inherit",
  });
}

function bundleMatches(manifestFile: string, commit: string) {
  const pin = Schema.decodeUnknownSync(BundlePin)(readJson(manifestFile));
  return pin.sourceCommit === commit && isDeepStrictEqual(pin.plugins, androidBundlePlugins);
}

function readStamp(file: string) {
  try {
    return readFileSync(file, "utf8").trim();
  } catch {
    return undefined;
  }
}

function writeStamp(file: string, digest: string) {
  const temp = `${file}.${randomUUID()}.tmp`;
  writeFileSync(temp, `${digest}\n`);
  renameSync(temp, file);
}

function agentRuntime(abi: Abi) {
  const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  const commit = Schema.decodeUnknownSync(Commit)(git(app, "rev-parse", "HEAD:vendor/eliza"));
  if (git(upstream, "rev-parse", "HEAD") !== commit) throw new Error(`The Eliza checkout must match Grace's gitlink ${commit}`);
  const inputDigest = agentBundleInputDigest();
  const output = path.join(artifacts, "agent-runtime", `${commit}-${inputDigest}`, abi);
  const inventory = path.join(output, "android/app/src/main/assets/agent/inventory.json");
  if (!existsSync(inventory)) {
    const runtime = path.join(upstream, "packages/os/dist/android", abi);
    const bundle = path.join(upstream, "packages/agent-host/dist/bundle");
    const nodeLockFile = path.join(upstream, "packages/os/aosp/runtime/node.lock.json");
    const bundleFile = path.join(bundle, "agent.mjs");
    const bundleManifest = path.join(bundle, "manifest.json");
    const bundleStamp = path.join(bundle, "grace-inputs.sha256");
    if (!existsSync(nodeLockFile)) throw new Error(`Pinned Eliza runtime ${commit} lacks the reviewed Android Node lock`);
    const nodeLock = Schema.decodeUnknownSync(NodeLock)(readJson(nodeLockFile));
    const androidNode = resolveNodeRuntime(runtime, nodeLock, abi);
    const freshStamp = readStamp(bundleStamp) === inputDigest;
    if (!existsSync(bundleFile) || !existsSync(bundleManifest) || !freshStamp || !bundleMatches(bundleManifest, commit)) {
      const sourceEdits = git(upstream, "status", "--porcelain", "--", "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml",
        "packages/core", "packages/core-node", "packages/cloud", "packages/agent", "packages/agent-host", "packages/os", "spec", "vibestack");
      if (sourceEdits) throw new Error("The Eliza device source has uncommitted changes");
      bundleAgent(commit, bundle);
      writeStamp(bundleStamp, inputDigest);
    }
    stageRuntimePayload({
      runtime: androidNode, nodeLock,
      bundle: bundleFile, bundleManifest, sourceCommit: commit, targetAbi: abi, output,
    });
  }
  const manifest = path.join(path.dirname(inventory), "manifest.json");
  if (!bundleMatches(manifest, commit))
    throw new Error("The staged Android bundle belongs to another Eliza commit or plugin set");
  return output;
}

function writeAgentData(directory: string, agentOrigin: string) {
  const host = Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.Unknown))(readJson(path.join(app, "android/agent.json")));
  writeJson(path.join(directory, "host.json"), {
    ...host,
    cloud: { baseUrl: agentOrigin, smallModel: policy.model, largeModel: policy.model },
    privacy: { secretSwap: true, piiSwap: true, localPiiRedaction: false },
  });
  writeJson(path.join(directory, "policy.json"), {
    schema: 1,
    actions: { allowed: policy.actions.upstream.allow, refused: policy.actions.upstream.refuse, grace: policy.actions.grace },
    plugins: { load: androidBundlePlugins },
  });
}

const httpsOnlyDomains = ["graceforseniors.com", "eliza.app"];

function optionalEnclaveOrigin(value: string | undefined, release: boolean) {
  const trimmed = value?.trim() ?? "";
  if (trimmed === "") return "";
  const url = URL.parse(trimmed);
  if (!url || url.protocol !== "https:" || url.href !== `${url.origin}/` || (release && url.hostname.endsWith(".invalid")))
    throw new Error("GRACE_ENCLAVE_ORIGIN must be an https origin without path, query, or fragment (and non-.invalid for release builds)");
  if (release && !httpsOnlyDomains.some((domain) => url.hostname === domain || url.hostname.endsWith(`.${domain}`)))
    throw new Error(`GRACE_ENCLAVE_ORIGIN must be on ${httpsOnlyDomains.join(" or ")} in a release build, or res/xml/network_security.xml must list its domain too`);
  return url.origin;
}

// spec/app/accounts.md, "Only a provider this tablet can finish is offered"
function microsoftClientId(value: string | undefined) {
  const trimmed = value?.trim().toLowerCase() ?? "";
  if (trimmed !== "" && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(trimmed))
    throw new Error("GRACE_MICROSOFT_CLIENT_ID must be the public client id Microsoft gave Grace's registration");
  return trimmed;
}

type TestIssuer = "billworld" | "website";
function buildAndroid({
  release = false,
  abi,
  cloudProfile = standaloneProfile,
  fixture,
  versionCodeOverride,
  versionNameOverride,
  updateManifestUrl = "",
  updateAllowedHosts = "",
  updateAllowLoopbackHttp = false,
}: {
  release?: boolean;
  abi: Abi;
  cloudProfile?: CloudProfile;
  fixture?: { kind: TestIssuer; output: string; resources: string };
  versionCodeOverride?: number;
  versionNameOverride?: string;
  updateManifestUrl?: string;
  updateAllowedHosts?: string;
  updateAllowLoopbackHttp?: boolean;
}) {
  if (release && fixture) throw new Error("Local test CA resources are debug-only");
  if (release && updateAllowLoopbackHttp) {
    throw new Error("--update-allow-loopback-http is only available in debug builds");
  }
  const selected = cloudProfiles[cloudProfile];
  const enclaveOrigin = optionalEnclaveOrigin(process.env.GRACE_ENCLAVE_ORIGIN, release);
  const microsoftClient = microsoftClientId(process.env.GRACE_MICROSOFT_CLIENT_ID);
  const output = fixture?.output ?? apkOutput(cloudProfile);
  const project = gradleProject(output, cloudProfile);
  const webDir = cloudProfile === standaloneProfile ? androidPaths.web : `${output}/web`;
  const agentDirectory = `${output}/agent`;
  const { version: packageVersion } = Schema.decodeUnknownSync(Schema.Struct({ version: Schema.String }))(readJson(path.join(app, "package.json")));
  const resolvedVersionName = versionNameOverride ?? packageVersion;
  const resolvedVersionCode = versionCodeOverride ?? versionCode(packageVersion);
  if (!Number.isSafeInteger(resolvedVersionCode) || resolvedVersionCode < 1 || resolvedVersionCode > 2_100_000_000) {
    throw new Error(`Invalid Android versionCode: ${resolvedVersionCode}`);
  }
  const resolvedUpdateManifestUrl = updateManifestUrl.trim();
  const isLoopbackHost = (host: string) => host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "[::1]";
  let resolvedUpdateHosts = updateAllowedHosts.trim();
  if (resolvedUpdateManifestUrl) {
    const parsedUrl = new URL(resolvedUpdateManifestUrl);
    const host = parsedUrl.hostname.toLowerCase();
    const loopback = isLoopbackHost(host);
    if (release) {
      if (parsedUrl.protocol !== "https:" || loopback) {
        throw new Error("Release builds require an https:// non-loopback --update-manifest-url");
      }
    } else if (parsedUrl.protocol !== "https:" && !(parsedUrl.protocol === "http:" && updateAllowLoopbackHttp && loopback)) {
      throw new Error("--update-manifest-url requires https:// (or loopback http:// with --update-allow-loopback-http in debug builds)");
    }
    if (!resolvedUpdateHosts) resolvedUpdateHosts = host;
  }
  if (release && resolvedUpdateHosts) {
    const hosts = resolvedUpdateHosts.split(",").map((entry) => entry.trim().toLowerCase()).filter(Boolean);
    if (hosts.some(isLoopbackHost)) {
      throw new Error("Release builds cannot allow loopback hosts in --update-allowed-hosts");
    }
  }
  const resolvedSignerSha256 = release ? releaseSignerSha256() : debugSignerSha256;
  const wake = stageWakeRuntime(abi);
  const localPii = stageLocalPiiRuntime(abi);
  writeAgentData(path.join(app, agentDirectory), selected.agentOrigin);
  generateAndroidConsumerHost({
    consumerRoot: app,
    upstreamRoot: upstream,
    dependencyRoot: realpathSync(path.dirname(createRequire(import.meta.url).resolve("@capacitor/android/package.json"))),
    output: path.join(app, project),
    identity: { appId: identity.appId, appName: identity.appName, version: resolvedVersionName, versionCode: resolvedVersionCode },
    profile: {
      ...profile,
      appScripts: [wake.gradle],
      modules: selected.sources === "shared-cloud"
        ? [...profile.modules, ...sharedSignInModules]
        : profile.modules,
      embeddedAgent: {
        ...profile.embeddedAgent,
        host: { root: "consumer", path: `${agentDirectory}/host.json` },
        policy: { root: "consumer", path: `${agentDirectory}/policy.json` },
      },
      manifestPlaceholders: { graceCloudCallbackHost: new URL(selected.webOrigin).hostname, graceCloudCallbackPath: selected.callbackPath },
      buildConfigFields: [
        { name: "LOW_BATTERY_PERCENT", type: "int" as const, value: lowBatteryPercent },
        { name: "RECOVERED_BATTERY_PERCENT", type: "int" as const, value: recoveredBatteryPercent },
        { name: "LOW_BATTERY_IDLE_MS", type: "int" as const, value: lowBatteryIdleMs },
        { name: "AGENT_REST_MS", type: "int" as const, value: agentRestMs },
        { name: "WAKE_RETRY_LIMIT", type: "int" as const, value: wakeRetryLimit },
        { name: "WAKE_RETRY_MS", type: "int" as const, value: wakeRetryMs },
        { name: "NIGHT_STARTS_HOUR", type: "int" as const, value: nightStartsHour },
        { name: "NIGHT_ENDS_HOUR", type: "int" as const, value: nightEndsHour },
        { name: "DUE_ARRIVAL_MS", type: "int" as const, value: dueArrivalMs },
        { name: "DUE_DISPLAY_MS", type: "int" as const, value: dueDisplayMs },
        { name: "CHIME_FLOOR_PERCENT", type: "int" as const, value: chimeFloorPercent },
        { name: "REMINDER_LOOK_EVERY_MS", type: "int" as const, value: lookEveryMs },
        ...Object.entries({
          CLOUD_PROFILE: cloudProfile, CLOUD_ENVIRONMENT: selected.environment, CLOUD_API_ORIGIN: selected.apiOrigin,
          CLOUD_WEB_ORIGIN: selected.webOrigin, CLOUD_CALLBACK_PATH: selected.callbackPath,
          ENCLAVE_API_ORIGIN: enclaveOrigin,
          MICROSOFT_CLIENT_ID: microsoftClient,
          GRACE_UPDATE_MANIFEST_URL: resolvedUpdateManifestUrl,
          GRACE_UPDATE_ALLOWED_HOSTS: resolvedUpdateHosts,
          GRACE_UPDATE_SIGNER_SHA256: resolvedSignerSha256,
        }).map(([name, value]) => ({ name, type: "String" as const, value })),
        { name: "GRACE_UPDATE_ALLOW_LOOPBACK_HTTP", type: "boolean" as const, value: !release && updateAllowLoopbackHttp },
      ],
      sourceSets: {
        ...profile.sourceSets,
        main: { ...profile.sourceSets.main,
          assets: [wake.assets, ...(localPii ? [localPii.assets] : [])],
          jniLibs: [wake.jniLibs, ...(localPii?.jniLibs ? [localPii.jniLibs] : [])],
          java: [...profile.sourceSets.main.java, { root: "consumer", path: `android/${selected.sources}/java` }] },
        ...(fixture ? { debug: { res: [{ root: "consumer", path: fixture.resources }] } } : {}),
      },
    },
    runtimeDirectory: agentRuntime(abi),
  });
  const userHome = path.join(app, project, "android-user");
  mkdirSync(userHome, { recursive: true });
  copyFileSync(path.join(app, "android/debug.keystore"), path.join(userHome, "debug.keystore"));
  if (!release && fixture === undefined) for (const suffix of ["", "-unsigned"])
    rmSync(path.join(app, output, `${variant}-release${suffix}.apk`), { force: true });
  try {
    buildAndroidConsumer({
      root: app,
      environment: {
        ...environment(), ANDROID_USER_HOME: userHome,
        GRACE_ANDROID_CAPACITOR_PROJECT: project, GRACE_ANDROID_CAPACITOR_WEB_DIR: webDir,
        VITE_GRACE_CLOUD_PROFILE: cloudProfile, VITE_GRACE_CLOUD_API_ORIGIN: selected.apiOrigin, VITE_GRACE_CLOUD_WEB_ORIGIN: selected.webOrigin,
        VITE_ENCLAVE_API_ORIGIN: enclaveOrigin,
        VITE_GRACE_OUTLOOK_READY: microsoftClient === "" ? "" : "1",
      },
      variants: [variant],
      release,
      lint: false,
      androidTest: false,
      daemon: true,
      project,
      output,
      signing: { environment: Object.values(signing) },
      prepare: [
        { command: "pnpm", args: ["run", "build", "--outDir", webDir] },
        { command: path.join(app, "node_modules/.bin/cap"), args: ["copy", "android"] },
        ...(release ? [] : [{ gradleTasks: [":eliza-browser-surface:assembleDebugAndroidTest"] }]),
      ],
      verify: { command: process.execPath, args: [import.meta.filename, "--cloud-profile", cloudProfile,
        ...(fixture ? [fixture.kind === "website" ? "--verify-website-run" : "--verify-billworld-run", path.basename(fixture.output)] : ["--verify"])] },
    });
  } catch (error) {
    discardApks(path.join(app, output));
    throw error;
  }
}

type Syntax = { type: string; [key: string]: unknown };
const isSyntax = (value: unknown): value is Syntax => typeof value === "object" && value !== null && typeof Reflect.get(value, "type") === "string";
const actionName = (node: unknown) => isSyntax(node) && node.type === "Literal" && typeof node.value === "string" && /^[A-Z][A-Z0-9_]+$/.test(node.value) ? node.value : undefined;
const identifier = (node: unknown) => isSyntax(node) && node.type === "Identifier" ? String(node.name) : undefined;
const keyOf = (property: Syntax) => property.type === "Property" ? identifier(property.key) ?? (isSyntax(property.key) && property.key.type === "Literal" ? String(property.key.value) : undefined) : undefined;

function declaredActions(bundle: string) {
  const objects: Syntax[][] = [];
  const constants = new Map<string, string[] | null>();
  const pending: unknown[] = [parseAst(bundle)];
  while (pending.length) {
    const node = pending.pop();
    if (Array.isArray(node)) pending.push(...Array.from<unknown>(node));
    if (!isSyntax(node)) continue;
    if (node.type === "ObjectExpression") objects.push(Schema.decodeUnknownSync(Schema.Array(Schema.Unknown))(node.properties).filter(isSyntax));
    const [target, value] = node.type === "VariableDeclarator" ? [node.id, node.init] : node.type === "AssignmentExpression" ? [node.left, node.right] : [];
    const name = identifier(target);
    const literal = actionName(value);
    if (name && value) constants.set(name, literal && constants.get(name) !== null ? [...constants.get(name) ?? [], literal] : null);
    pending.push(...Object.values(node).filter((child) => typeof child === "object" && child !== null));
  }
  return new Set(objects.filter((properties) => properties.some((property) => ["similes", "handler", "validate"].includes(keyOf(property) ?? "")))
    .flatMap((properties) => {
      const name = properties.find((property) => keyOf(property) === "name")?.value;
      const literal = actionName(name);
      return literal ? [literal] : constants.get(identifier(name) ?? "") ?? [];
    }));
}

const checked = new Map<string, number>();
function checkPolicy(bundle: string) {
  const digest = createHash("sha256").update(bundle).digest("hex");
  const known = checked.get(digest);
  if (known !== undefined) return known;
  const declared = declaredActions(bundle);
  const { allow, refuse, plannerTools, refusedSubactionsOf } = policy.actions.upstream;
  const unlisted = [...declared].filter((name) => ![allow, refuse, plannerTools, policy.actions.grace].some((listed) => Object.hasOwn(listed, name))
    && !refusedSubactionsOf.some((umbrella) => name.startsWith(`${umbrella}_`))).sort();
  if (unlisted.length) throw new Error(`The agent registers actions agent/policy.json neither allows nor refuses: ${unlisted.join(", ")}`);
  checked.set(digest, declared.size);
  return declared.size;
}

function writeApkManifest(cloudProfile: CloudProfile, directory = path.join(app, apkOutput(cloudProfile)), issuer?: TestIssuer) {
  try {
    writeCheckedManifest(cloudProfile, directory, issuer);
  } catch (error) {
    discardApks(directory);
    throw error;
  }
}

function checkNetworkSecurity({ file, aapt, aapt2, manifestReference, issuer }: {
  file: string; aapt: string; aapt2: string; manifestReference: unknown; issuer: TestIssuer | undefined;
}) {
  const resources = execFileSync(aapt2, ["dump", "resources", file], { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
  const resource = /^ {4}resource (0x[\da-f]+) xml\/network_security\n((?: {6}[^\n]+\n)*)/m.exec(resources);
  const resourcePath = /^\(\) \(file\) (res\/(?:[\w-]+\/)*[\w-]+\.xml) type=XML$/.exec(resource?.[2]?.trim() ?? "")?.[1];
  if (!resource || `@${resource[1]}` !== manifestReference || !resourcePath) {
    throw new Error(`${path.basename(file)} must use a single default network security resource`);
  }
  const xml = execFileSync(aapt, ["dump", "xmltree", file, resourcePath], { encoding: "utf8" })
    .trimEnd().replace(/ \(line=\d+\)$/gm, "");
  const base = "E: network-security-config\n  E: base-config\n    A: cleartextTrafficPermitted=(type 0x12)";
  if (issuer === "website") {
    const ca = /^ {4}resource (0x[\da-f]+) raw\/twins_test_ca$/m.exec(resources)?.[1];
    if (!ca || xml !== [
      base + "0x0", "    E: trust-anchors", "  E: domain-config",
      "    A: cleartextTrafficPermitted=(type 0x12)0x0", "    E: domain",
      "      A: includeSubdomains=(type 0x12)0x0", '      C: "127.0.0.1"',
      "    E: trust-anchors", "      E: certificates", "        A: src=@" + ca,
    ].join("\n")) throw new Error("Expected only the local simulator CA for 127.0.0.1");
    return;
  }
  const valid = issuer === "billworld"
    ? xml.startsWith(`${base}0x0\n`) && !xml.includes("cleartextTrafficPermitted=(type 0x12)0xffffffff")
    : xml === [
      base + "0xffffffff", "  E: domain-config", "    A: cleartextTrafficPermitted=(type 0x12)0x0",
      ...httpsOnlyDomains.flatMap((domain) => ["    E: domain", "      A: includeSubdomains=(type 0x12)0xffffffff", `      C: "${domain}"`]),
    ].join("\n");
  if (!valid) throw new Error(`${path.basename(file)} has an unexpected network security configuration`);
}

function writeCheckedManifest(cloudProfile: CloudProfile, directory: string, issuer?: TestIssuer) {
  const apksigner = buildTool("apksigner");
  const aapt = buildTool("aapt");
  const aapt2 = buildTool("aapt2");
  const selected = cloudProfiles[cloudProfile];
  const callbackHost = new URL(selected.webOrigin).hostname;
  const apks = builtApks(directory);
  if (!apks.length) throw new Error("No Grace APK was produced for verification");
  const manifest = apks.map((name) => {
    const file = path.join(directory, name);
    const badging = execFileSync(aapt, ["dump", "badging", file], { encoding: "utf8" });
    const xml = execFileSync(aapt, ["dump", "xmltree", file, "AndroidManifest.xml"], { encoding: "utf8" });
    const facts = manifestFacts(xml, badging);
    const entries = readApkEntries(file);
    const voiceRoot = "assets/public/onboarding-voice/";
    const packagedVoice = unzipEntry(file, voiceRoot + "manifest.json");
    if (!packagedVoice.equals(readFileSync(path.join(app, "public/onboarding-voice/manifest.json")))) {
      throw new Error(`${name} contains a stale offline voice manifest`);
    }
    const voiceLines = Schema.decodeUnknownSync(Schema.Struct({
      lines: Schema.Record(Schema.String, Schema.Struct({
        files: Schema.NonEmptyArray(Schema.String.check(Schema.isPattern(/^clips\/[a-z0-9-]+\.ogg$/))),
      })),
    }))(JSON.parse(packagedVoice.toString("utf8"))).lines;
    const voiceFiles = new Set(Object.values(voiceLines).flatMap((line) => line.files));
    if (voiceFiles.size === 0) throw new Error(`${name} has no offline voice clips`);
    const abis = entries.flatMap((entry) => /^lib\/([^/]+)\/libeliza_node\.so$/.exec(entry)?.slice(1) ?? []);
    if (abis.length !== 1) throw new Error(`${name} does not carry one agent runtime: libeliza_node.so for ${abis.join(", ") || "no processor type"}`);
    const abi = Schema.decodeUnknownSync(Abi)(abis[0]);
    const keywordRoot = `assets/${wakeAssets}/`;
    const allowedWake = new Map([...wakeModel.files, ...wakeNotices].map((entry) => [keywordRoot + entry.name, entry.sha256]));
    allowedWake.set(keywordRoot + "keywords.txt", sha256(Buffer.from(wakeKeywords)));
    allowedWake.set(`lib/${abi}/${wakeRuntime.library}`, wakeRuntime.libraries[abi]);
    const { application, components, exported, permissions, queriedPackages, packageName, versionCode, versionName } = facts;
    const problems: string[] = [];
    if (packageName !== identity.appId || !application.declared || !versionCode || !versionName || versionName === "0") {
      problems.push("APK must declare Grace's application identity and a version");
    }
    if (application.allowBackup !== "0x0" || application.usesCleartextTraffic !== "0x0") {
      problems.push("Manifest must disable backups and app-wide cleartext by default");
    }
    for (const component of exported) {
      if (!Object.hasOwn(exportedComponents, component.name)) problems.push(`Unexpected exported ${component.tag} ${component.name}`);
      else if (exportedComponents[component.name] !== null && component.permission !== exportedComponents[component.name]) {
        problems.push(`Exported ${component.name} must require ${exportedComponents[component.name]}`);
      }
    }
    for (const value of [...components.map((component) => component.name), ...permissions, ...queriedPackages]) {
      if (/mock|fixture/i.test(value)) problems.push(`Test-only manifest entry ${value}`);
    }
    const maps = entries.filter((entry) => entry.startsWith("assets/") && entry.endsWith(".map"));
    if (maps.length) problems.push(`Source maps are packaged: ${maps.slice(0, 3).join(", ")}`);
    const allowedLocalPii = new Set<string>([
      ...localPiiModelFiles.map((entry) => `assets/${localPiiAssets}/${entry.name}`),
      ...localPiiNativeLibraries.map((library) => `lib/${abi}/${library}`),
    ]);
    const inferenceEntries = entries.filter((entry) => forbiddenApkEntries.test(entry) && !allowedWake.has(entry) && !allowedLocalPii.has(entry));
    if (inferenceEntries.length) problems.push(`An unapproved model or local inference file is packaged: ${inferenceEntries.slice(0, 3).join(", ")}`);
    for (const entry of requiredApkEntries) if (!entries.includes(entry)) problems.push(`${entry} is missing`);
    for (const clip of voiceFiles) if (!entries.includes(voiceRoot + clip)) problems.push(`${clip} is missing`);
    if (problems.length) throw new Error(`${name} fails the distribution check: ${problems.join("; ")}`);
    checkNetworkSecurity({ file, aapt, aapt2, manifestReference: facts.application.networkSecurityConfig, issuer });
    if (entries.includes("res/raw/billworld_episode_ca.pem") !== (issuer === "billworld") ||
      entries.includes("res/raw/twins_test_ca.pem") !== (issuer === "website") || (issuer && name.includes("-release"))) {
      throw new Error(`${name} has the wrong certificate resources for this build`);
    }
    const agentHost = Schema.decodeUnknownSync(Schema.Struct({ cloud: Schema.Struct({ baseUrl: Schema.String }) }))(
      JSON.parse(execFileSync("unzip", ["-p", file, "assets/eliza-agent.json"], { encoding: "utf8" })),
    );
    if (agentHost.cloud.baseUrl !== selected.agentOrigin)
      throw new Error(`${name} has the wrong cloud origin for ${cloudProfile}`);
    const links = Array.from(xml.matchAll(/^( *)E: intent-filter[^\n]*\n((?:\1  [^\n]*\n)+)/gm), ([, , filter]) => filter)
      .filter((filter) => filter.includes('"android.intent.category.BROWSABLE"'))
      .map((filter) => {
        const data = filter.split(/ E: data [^\n]*\n/);
        if (data.length !== 2 || !filter.includes('"android.intent.action.VIEW"') || !filter.includes("android:autoVerify(0x010104ee)=(type 0x12)0xffffffff"))
          throw new Error(`${name} has an unverified or ambiguous browser intent`);
        return Object.fromEntries(Array.from(data[1].matchAll(/A: android:(\w+)\(\w+\)="([^"]+)"/g), ([, key, value]) => [key, value]));
      });
    const expectedLinks = [selected.callbackPath, "/android/files/import", "/android/mail/signed-in"].map((route) => ({ scheme: "https", host: callbackHost, path: route }));
    if (links.length !== expectedLinks.length || !expectedLinks.every((expected) => links.some((link) => isDeepStrictEqual(link, expected))))
      throw new Error(`${name} must declare the selected account return, Files import and email sign-in links for ${selected.webOrigin}`);
    for (const [entry, digest] of allowedWake) {
      if (entries.filter((candidate) => candidate === entry).length !== 1) throw new Error(`${name} must package ${entry} once`);
      verifyWakeBytes(unzipEntry(file, entry), digest, `${name}:${entry}`);
    }
    for (const item of localPiiModelFiles) {
      const entry = `assets/${localPiiAssets}/${item.name}`;
      const occurrences = entries.filter((candidate) => candidate === entry).length;
      if (occurrences === 0) continue;
      if (occurrences !== 1) throw new Error(`${name} must package ${entry} at most once`);
      const bytes = execFileSync("unzip", ["-p", file, entry], { maxBuffer: 512 * 1024 * 1024 });
      verifyLocalPiiBytes(bytes, item.sha256, `${name}:${entry}`);
    }
    const inventory = Schema.decodeUnknownSync(Schema.Struct({
      schema: Schema.Literal(1),
      files: Schema.Array(Schema.Struct({
        path: Schema.String.check(Schema.isPattern(/^(assets\/agent\/|lib\/(arm64-v8a|x86_64)\/)[A-Za-z0-9_+./-]+$/)),
        size: Schema.Int.check(Schema.isGreaterThan(0), Schema.isLessThanOrEqualTo(512 * 1024 * 1024)),
        sha256: Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/)),
      })),
    }))(JSON.parse(execFileSync("unzip", ["-p", file, "assets/agent/inventory.json"], { encoding: "utf8" })));
    const listed = new Set(inventory.files.map((entry) => entry.path));
    if (listed.size !== inventory.files.length || !listed.has("assets/agent/agent.mjs")
        || !listed.has(`lib/${abis[0]}/libeliza_node.so`))
      throw new Error(`${name} does not list exactly its runtime files`);
    const unexpected = entries.filter((entry) => entry.startsWith("assets/agent/") && !entry.endsWith("/")
      && entry !== "assets/agent/inventory.json" && !listed.has(entry));
    if (unexpected.length) throw new Error(`${name} contains unlisted runtime files: ${unexpected.join(", ")}`);
    for (const entry of inventory.files) {
      if (entry.path.split("/").some((part) => part === "." || part === "..") || !entries.includes(entry.path))
        throw new Error(`${name} lacks its inventoried runtime file ${entry.path}`);
      const bytes = execFileSync("unzip", ["-p", file, entry.path], { maxBuffer: entry.size + 1 });
      if (bytes.length !== entry.size || createHash("sha256").update(bytes).digest("hex") !== entry.sha256)
        throw new Error(`${name} has a runtime file that differs from its inventory: ${entry.path}`);
    }
    const classes = Array.from(execFileSync(buildTool("dexdump"), [file], { encoding: "utf8", maxBuffer: 1024 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] })
      .matchAll(/^  Class descriptor  : '([^']+)'$/gm), ([, descriptor]) => descriptor);
    const wakeClasses = new Set(wakeRuntime.java.map((entry) => `L${entry};`));
    const inference = classes.filter((descriptor) => inferenceClass.test(descriptor) && !wakeClasses.has(descriptor));
    if (inference.length) throw new Error(`${name} carries unapproved local inference classes: ${inference.join(", ")}`);
    if (!classes.includes("Ltechnology/graceful/grace/GraceWakePlugin;") || !classes.includes("Lcom/k2fsa/sherpa/onnx/KeywordSpotter;"))
      throw new Error(`${name} lacks the local wake keyword bridge`);
    if (!classes.includes("Ltechnology/graceful/grace/GraceAccount;")) throw new Error(`${name} lacks the native Grace account`);
    if (!classes.includes("Ltechnology/graceful/grace/GraceUpdaterPlugin;")) throw new Error(`${name} lacks the native Grace updater plugin`);
    if (!classes.includes("Ltechnology/graceful/grace/GraceScreenCapturePlugin;")) throw new Error(`${name} lacks the native Grace screen capture plugin`);
    if (!classes.includes("Ltechnology/graceful/grace/GraceAttestation;")) throw new Error(`${name} lacks the native Grace attestation helper`);
    const actions = checkPolicy(execFileSync("unzip", ["-p", file, "assets/agent/agent.mjs"], { encoding: "utf8", maxBuffer: 1024 * 1024 * 1024 }));
    const debuggable = application.debuggable === "0xffffffff";
    if (name.includes("-release") && debuggable) throw new Error(`${name} is debuggable, so any computer on USB could read and drive Grace's page`);
    if (cloudProfiles[cloudProfile].environment === "staging" && !debuggable) throw new Error(`${name} ships staging in a production build`);
    const apkBytes = readFileSync(file);
    const bytes = apkBytes.length;
    process.stdout.write(`${name} ${abi} ${bytes} bytes, ${debuggable ? "debuggable" : "not debuggable"}, ${facts.permissions.length} permissions; ${classes.length} classes, the native Grace account and the pinned local wake keyword detector; its ${actions} actions declared by name are each allowed or refused\n`);
    return { name, cloudProfile, abi: abis[0], bytes, debuggable, sha256: sha256(apkBytes), permissions: facts.permissions,
      signer: name.endsWith("-unsigned.apk") ? null : readApkSignerDigest(file, apksigner) };
  });
  writeFileSync(path.join(directory, "apk-manifest.json"), JSON.stringify(manifest, null, 2));
}

const sdk = (tool: string) => path.join(androidHome(), tool);
const run = promisify(execFile);
const stopping = new AbortController();
const adb = async (args: string[], seconds = 60) => {
  const signal = AbortSignal.any([stopping.signal, AbortSignal.timeout(seconds * 1000)]);
  const { stdout } = await run(sdk("platform-tools/adb"), args, { encoding: "utf8", signal, killSignal: "SIGKILL" })
    .catch((error: unknown) => { throw new Error(`adb ${args.join(" ")} failed or ran past ${seconds} s`, { cause: error }); });
  return stdout;
};
const shell = (serial: string, command: string, seconds?: number) => adb(["-s", serial, "shell", command], seconds);
const forever = new Promise<never>(() => {});
const devices = async () => (await adb(["devices"])).split("\n").map((line) => line.split("\t")[0]);
const emulators = async () => (await devices()).filter((serial) => /^emulator-\d+$/.test(serial));
const avds = () => execFileSync(sdk("emulator/emulator"), ["-list-avds"], { encoding: "utf8", timeout: 60_000 }).split("\n");

type Target = { serial: typeof EmulatorSerial.Type; exited: Promise<never>; stop: () => void };

const attached = (serial: typeof EmulatorSerial.Type): Target => ({ serial, exited: forever, stop: () => {} });
const exit = (child: ChildProcess, log: string) => new Promise<never>((_, reject) => {
  child.once("error", (error) => reject(new Error(`Could not start the emulator; see ${log}`, { cause: error })));
  child.once("exit", (code) => reject(new Error(`The emulator exited with ${code} before it booted; see ${log}`)));
});

async function emulatorTarget(avd: string): Promise<Target> {
  const serials = await emulators();
  const names = await Promise.all(serials.map((serial) => adb(["-s", serial, "emu", "avd", "name"], 30).then((out) => out.split(/\r?\n/)[0], () => undefined)));
  const running = serials[names.indexOf(avd)];
  if (running) return attached(running);
  const port = Array.from({ length: 64 }, (_, i) => 5554 + 2 * i).find((p) => !serials.includes(`emulator-${p}`));
  if (port === undefined) throw new Error("Every emulator port from 5554 to 5680 is taken");
  const log = path.join(artifacts, `emulator-${avd}.log`);
  const output = openSync(log, "w");
  const flags = ["-gpu", "host", "-no-window", "-no-audio", "-no-boot-anim", "-no-snapshot-save"];
  let child: ChildProcess;
  try {
    child = spawn(sdk("emulator/emulator"), ["-avd", avd, "-port", String(port), ...flags], { detached: true, stdio: ["ignore", output, output] });
  } finally {
    closeSync(output);
  }
  child.unref();
  return {
    serial: `emulator-${port}`,
    exited: exit(child, log),
    stop: () => {
      if (child.pid !== undefined) spawnSync("kill", ["-TERM", "--", `-${child.pid}`], { stdio: "ignore" });
    },
  };
}

const Reply = Schema.Struct({ id: Schema.optional(Schema.Number), result: Schema.optional(Schema.Unknown), error: Schema.optional(Schema.Struct({ message: Schema.String })) });
const Nothing = Schema.Struct({});
const Evaluated = Schema.Struct({ result: Schema.Struct({ value: Schema.optional(Schema.Unknown) }) });
const ExceptionDetails = Schema.Struct({
  text: Schema.String,
  exception: Schema.optional(Schema.Struct({
    objectId: Schema.optional(Schema.NonEmptyString),
    value: Schema.optional(Schema.Unknown),
    description: Schema.optional(Schema.String),
  })),
});
const CompiledScript = Schema.Struct({
  scriptId: Schema.optional(Schema.NonEmptyString),
  exceptionDetails: Schema.optional(ExceptionDetails),
});
const RunScriptOutcome = Schema.Struct({
  result: Schema.Struct({ value: Schema.optional(Schema.Unknown) }),
  exceptionDetails: Schema.optional(ExceptionDetails),
});
const RemoteObject = Schema.Struct({ result: Schema.Struct({ objectId: Schema.NonEmptyString }) });
const Document = Schema.Struct({ root: Schema.Struct({ nodeId: Schema.Number }) });
const AXNode = Schema.Struct({ ignored: Schema.Boolean, role: Schema.optional(Schema.Struct({ value: Schema.Unknown })), name: Schema.optional(Schema.Struct({ value: Schema.String })), backendDOMNodeId: Schema.optional(Schema.Number) });
const AXNodes = Schema.Struct({ nodes: Schema.Array(AXNode) });
const Quads = Schema.Struct({ quads: Schema.Array(Schema.Tuple([Schema.Number, Schema.Number, Schema.Number, Schema.Number, Schema.Number, Schema.Number, Schema.Number, Schema.Number])) });
const SignInReport = Schema.Struct({
  status: Schema.Union([
    Schema.Struct({ kind: Schema.Literal("signedOut") }),
    Schema.Struct({ kind: Schema.Literal("signedIn"), voiceDisclosureScope: Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/)) }),
  ]),
  google: Schema.Boolean,
});
const selectedHome = `[...document.querySelectorAll("button[aria-current=true]:enabled")].some((control) => control.textContent.trim() === "Home")`;
type HomeControl = { label: string } | { homeCard: string };
const HomePoint = Schema.NullOr(Schema.Struct({ x: Schema.Number, y: Schema.Number }));
const homeControlPointFn = `function(controlName) {
  const control = [...document.querySelectorAll("button:enabled")].find((button) =>
    "label" in controlName ? button.getAttribute("aria-label") === controlName.label : (button.dataset.quint === "openSurface" && button.closest("[data-home-card]")?.dataset.homeCard === controlName.homeCard));
  if (!control || control.closest("[inert]")) return null;
  const { left, top, width, height } = control.getBoundingClientRect();
  const x = left + width / 2, y = top + height / 2;
  return control.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
}`;
const Targets = Schema.Array(Schema.Struct({ id: Schema.NonEmptyString, type: Schema.String, url: Schema.String, webSocketDebuggerUrl: Schema.optional(Schema.String), description: Schema.optional(Schema.String) }));
const TargetView = Schema.fromJsonString(Schema.Struct({ visible: Schema.Boolean, screenX: Schema.Number, screenY: Schema.Number, width: Schema.Number, height: Schema.Number }));
const Touches = Schema.NullOr(Schema.Struct({ pointerdown: Schema.Number, click: Schema.Number }));
const armTouches = `(() => { const seen = globalThis.graceTouches ??= Object.fromEntries(["pointerdown", "click"].map((type) => (addEventListener(type, (event) => { if (event.isTrusted) seen[type]++; }, true), [type, 0]))); seen.pointerdown = seen.click = 0; return true; })()`;
const MainFrame = Schema.Struct({ frameTree: Schema.Struct({ frame: Schema.Struct({ id: Schema.NonEmptyString, loaderId: Schema.NonEmptyString, url: Schema.NonEmptyString }) }) });
const GraceReadback = Schema.Struct({ address: Schema.NullOr(Schema.String), visible: Schema.NullOr(Schema.String) });

type DevToolsSender = <S extends Schema.ConstraintDecoder<unknown>>(call: { method: string; params: object; schema: S; signal: AbortSignal }) => Promise<S["Type"]>;

async function evaluateStepExpression(send: DevToolsSender, expression: string, signal: AbortSignal): Promise<{ returns: unknown } | { rejects: string }> {
  const readException = async (details: typeof ExceptionDetails.Type) => {
    const objectId = details.exception?.objectId;
    if (objectId !== undefined) {
      try {
        const { result } = await send({
          method: "Runtime.callFunctionOn",
          params: {
            objectId,
            functionDeclaration: "function() { return String(this?.code ?? this); }",
            returnByValue: true,
          },
          schema: Evaluated,
          signal,
        });
        return String(result.value);
      } finally {
        await send({ method: "Runtime.releaseObject", params: { objectId }, schema: Nothing, signal: AbortSignal.timeout(5_000) }).catch(() => {});
      }
    }
    const rawVal = details.exception?.value;
    if (typeof rawVal === "string" || typeof rawVal === "number" || typeof rawVal === "boolean") return String(rawVal);
    return details.exception?.description ?? details.text;
  };
  await send({ method: "Runtime.enable", params: {}, schema: Nothing, signal });
  const compiled = await send({
    method: "Runtime.compileScript",
    params: { expression, sourceURL: "grace-exercise-step.js", persistScript: true },
    schema: CompiledScript,
    signal,
  });
  if (compiled.exceptionDetails !== undefined || compiled.scriptId === undefined) {
    return {
      rejects: compiled.exceptionDetails !== undefined ? await readException(compiled.exceptionDetails) : "compile_failed",
    };
  }
  const executed = await send({
    method: "Runtime.runScript",
    params: { scriptId: compiled.scriptId, awaitPromise: true, returnByValue: true },
    schema: RunScriptOutcome,
    signal,
  });
  return executed.exceptionDetails !== undefined
    ? { rejects: await readException(executed.exceptionDetails) }
    : { returns: executed.result.value ?? null };
}

class WebViewClosed extends Error {}

async function devTools(url: string, signal: AbortSignal, cloudProfile: CloudProfile = standaloneProfile) {
  signal.throwIfAborted();
  const socket = new WebSocket(url);
  await new Promise<void>((resolve, reject) => {
    const onOpen = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error(`Could not open ${url}`));
    };
    const onAbort = () => {
      cleanup();
      socket.close();
      reject(new Error(`Could not open ${url}`, { cause: signal.reason }));
    };
    const cleanup = () => {
      socket.removeEventListener("open", onOpen);
      socket.removeEventListener("error", onError);
      signal.removeEventListener("abort", onAbort);
    };
    socket.addEventListener("open", onOpen);
    socket.addEventListener("error", onError);
    signal.addEventListener("abort", onAbort);
  });
  const pending = new Map<number, { resolve: (result: unknown) => void; reject: (error: unknown) => void }>();
  const rejectAll = (error: Error) => { for (const waiter of pending.values()) waiter.reject(error); };
  socket.addEventListener("message", (message) => {
    let reply: typeof Reply.Type;
    try {
      reply = Schema.decodeUnknownSync(Reply)(JSON.parse(String(message.data)));
    } catch {
      return rejectAll(new Error("Grace's WebView sent an unreadable reply"));
    }
    const waiter = reply.id === undefined ? undefined : pending.get(reply.id);
    if (reply.error) waiter?.reject(new Error(reply.error.message));
    else waiter?.resolve(reply.result);
  });
  const closed = () => new WebViewClosed("Grace's WebView closed its debugging socket");
  socket.addEventListener("close", () => rejectAll(closed()));
  let next = 0;
  type Call<S> = { method: string; params: object; schema: S; signal: AbortSignal };
  const send = async <S extends Schema.ConstraintDecoder<unknown>>({ method, params, schema, signal }: Call<S>): Promise<S["Type"]> => {
    signal.throwIfAborted();
    if (socket.readyState !== WebSocket.OPEN) throw closed();
    const id = next++;
    const abort = () => pending.get(id)?.reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    const result = await new Promise<unknown>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    }).finally(() => { pending.delete(id); signal.removeEventListener("abort", abort); });
    return Schema.decodeUnknownSync(schema)(result);
  };

  const nextFrame = (signal: AbortSignal) => send({
    method: "Runtime.evaluate",
    params: { expression: "new Promise((done) => requestAnimationFrame(() => done(true)))", awaitPromise: true, returnByValue: true },
    schema: Evaluated,
    signal,
  }).catch((error: unknown) => {
    if (error instanceof Error && error.message.includes("context was destroyed")) return { result: { value: false } };
    throw error;
  });

  const callOnWindow = async (functionDeclaration: string, args: readonly unknown[], signal: AbortSignal) => {
    const { result: { objectId } } = await send({ method: "Runtime.evaluate", params: { expression: "globalThis" }, schema: RemoteObject, signal });
    try {
      return await send({
        method: "Runtime.callFunctionOn",
        params: { objectId, functionDeclaration, arguments: args.map((value) => ({ value })), awaitPromise: true, returnByValue: true },
        schema: Evaluated,
        signal,
      });
    } finally {
      await send({ method: "Runtime.releaseObject", params: { objectId }, schema: Nothing, signal: AbortSignal.timeout(5_000) }).catch(() => {});
    }
  };

  const until = async (expression: string, signal: AbortSignal) => {
    for (;;) {
      await nextFrame(signal);
      if (expression === "true") return;
      const { result } = await send({ method: "Runtime.evaluate", params: { expression, returnByValue: true }, schema: Evaluated, signal })
        .catch((error: unknown) => { if (error instanceof Error && error.message.includes("context was destroyed")) return { result: { value: false } }; throw error; });
      if (result.value) return;
    }
  };

  const untilFn = async (functionDeclaration: string, args: readonly unknown[], signal: AbortSignal) => {
    for (;;) {
      await nextFrame(signal);
      const { result } = await callOnWindow(functionDeclaration, args, signal)
        .catch((error: unknown) => { if (error instanceof Error && error.message.includes("context was destroyed")) return { result: { value: false } }; throw error; });
      if (result.value === true) return;
    }
  };

  const find = async (target: string | { homeCard: string }, signal: AbortSignal) => {
    const { root } = await send({ method: "DOM.getDocument", params: { depth: 0 }, schema: Document, signal });
    const query = typeof target === "string" ? { accessibleName: target } : { role: "button" };
    const { nodes } = await send({ method: "Accessibility.queryAXTree", params: { nodeId: root.nodeId, ...query }, schema: AXNodes, signal });
    const named = typeof target === "string" ? nodes : nodes.filter(({ name }) => name?.value === target.homeCard || name?.value.startsWith(target.homeCard + " "));
    const matches = named.flatMap((node) => !node.ignored && node.role?.value !== "StaticText" && node.backendDOMNodeId !== undefined ? [node.backendDOMNodeId] : []);
    if (matches.length > 1) throw new Error(`${matches.length} controls match ${JSON.stringify(target)}`);
    return matches[0];
  };

  const point = async (target: string | { homeCard: string }, signal: AbortSignal) => {
    let node = await find(target, signal);
    while (node === undefined) {
      await until("true", signal);
      node = await find(target, signal);
    }
    await send({ method: "DOM.scrollIntoViewIfNeeded", params: { backendNodeId: node }, schema: Nothing, signal });
    const { quads: [quad] } = await send({ method: "DOM.getContentQuads", params: { backendNodeId: node }, schema: Quads, signal });
    if (!quad) throw new Error(`${JSON.stringify(target)} is not on screen`);
    return { x: (quad[0] + quad[2] + quad[4] + quad[6]) / 4, y: (quad[1] + quad[3] + quad[5] + quad[7]) / 4 };
  };

  const tap = async (target: string | { homeCard: string }, signal: AbortSignal) => await tapAt(await point(target, signal), signal);

  const value = async (expression: string, signal: AbortSignal) =>
    (await send({ method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true }, schema: Evaluated, signal })).result.value;

  const tapAt = async ({ x, y }: NonNullable<typeof HomePoint.Type>, signal: AbortSignal) => {
    for (const type of ["mousePressed", "mouseReleased"]) {
      await send({ method: "Input.dispatchMouseEvent", params: { type, x, y, button: "left", clickCount: 1 }, schema: Nothing, signal });
    }
  };

  const waitForHomeControl = async (control: HomeControl, signal: AbortSignal) => {
    for (;;) {
      await nextFrame(signal);
      const { result } = await callOnWindow(homeControlPointFn, [control], signal)
        .catch((error: unknown) => { if (error instanceof Error && error.message.includes("context was destroyed")) return { result: { value: null } }; throw error; });
      const point = Schema.decodeUnknownSync(HomePoint)(result.value);
      if (point !== null) return point;
    }
  };

  const describe = async () => {
    const expression = `(async () => JSON.stringify({ origin: location.origin, visibility: document.visibilityState, agent: await Capacitor.Plugins.EmbeddedAgent.getStatus().then(({state}) => state).catch(() => "unavailable") }))()`;
    const { result } = await send({ method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true }, schema: Evaluated, signal: AbortSignal.timeout(30_000) });
    return String(result.value);
  };

  return {
    until,
    untilFn,
    describe,
    point,
    value,
    tapAt,
    waitForHomeControl,
    async mainFrame(signal: AbortSignal) {
      const { frameTree } = await send({ method: "Page.getFrameTree", params: {}, schema: MainFrame, signal });
      return frameTree.frame;
    },
    async guidance(signal: AbortSignal) {
      const expression = `document.querySelector('[data-benchmark-observable="true"]') ? ({ address: document.querySelector('input[aria-label="Address"]')?.value ?? null, visible: document.querySelector('[aria-label="Grace"]')?.innerText ?? null }) : null`;
      const { result } = await send({ method: "Runtime.evaluate", params: { expression, returnByValue: true }, schema: Evaluated, signal });
      const guidance = Schema.decodeUnknownSync(Schema.NullOr(GraceReadback))(result.value);
      if (guidance === null) throw new Error("The benchmark cannot observe this surface");
      return guidance;
    },
    async step(step: Exclude<InSession, OnDevice | Touch>, signal = AbortSignal.timeout("agent" in step ? 300_000 : 120_000)) {
      if ("agent" in step) {
        const { result } = await callOnWindow(
          `function(expected) { return new Promise((done) => { const agent = Capacitor.Plugins.EmbeddedAgent; const listening = agent.addListener("status", (status) => check(status)); const check = (status) => (status.state === "failed" || Object.entries(expected).every(([key, value]) => status[key] === value)) && Promise.resolve(listening).then((listener) => listener.remove()).then(() => done({ state: status.state, failure: status.failure, error: status.error })); agent.getStatus().then(check); }); }`,
          [step.agent],
          signal,
        );
        const status = Schema.decodeUnknownSync(Schema.Struct({ ...AgentStatus.fields, error: Schema.optional(Schema.String) }))(result.value);
        if (status.state !== step.agent.state || status.failure !== step.agent.failure)
          throw new Error(`The agent is ${JSON.stringify(status)}, not ${JSON.stringify(step.agent)}`);
        return;
      }
      if ("evaluate" in step) {
        const outcome = await evaluateStepExpression(send, step.evaluate, signal);
        const expected = "returns" in step ? { returns: step.returns } : { rejects: step.rejects };
        if (!isDeepStrictEqual(outcome, expected)) throw new Error(`${step.evaluate} gave ${JSON.stringify(outcome)}`);
        return;
      }
      if ("call" in step) {
        const [plugin, method] = step.call.split(".");
        const { result } = await callOnWindow(
          `function(plugin, method, args) { return Capacitor.Plugins[plugin][method](args).then((value) => ({ value: value ?? null }), (error) => ({ refused: String(error.message) })); }`,
          [plugin, method, step.with ?? {}],
          signal,
        );
        const answer = Schema.decodeUnknownSync(Answer)(result.value);
        const expected = "returns" in step ? { value: step.returns } : { refused: step.refuses };
        if (!contains(answer, expected)) throw new Error(`${step.call} answered ${JSON.stringify(answer)}, not ${JSON.stringify(expected)}`);
        return;
      }
      if ("signIn" in step) {
        const selected = cloudProfiles[cloudProfile];
        const endpoint = new URL("/api/v1/app-auth/mobile/config", selected.apiOrigin);
        endpoint.search = new URLSearchParams({
          clientId: identity.appId, environment: selected.environment, redirectUri: selected.webOrigin + selected.callbackPath,
        }).toString();
        const { result } = await callOnWindow(
          `async function(endpointUrl) {
            const { GraceAccount, CapacitorHttp } = Capacitor.Plugins;
            const status = await GraceAccount.status();
            const config = await CapacitorHttp.get({ url: endpointUrl, responseType: "json" });
            return { status, google: config.status === 200 ? config.data?.google?.nativeSignIn : undefined };
          }`,
          [endpoint.href],
          signal,
        );
        if (/eliza_mobile_/.test(JSON.stringify(result.value))) throw new Error("A sign-in result carries an Eliza Cloud key");
        const report = Schema.decodeUnknownOption(SignInReport, { onExcessProperty: "error" })(result.value);
        if (report._tag === "None") throw new Error("The native account status or public sign-in configuration was unavailable or returned unexpected fields");
        const { status, google } = report.value;
        const found = { signedIn: status.kind === "signedIn", google };
        process.stdout.write(`sign-in status ${JSON.stringify(found)}\n`);
        if (found.signedIn !== step.signIn.signedIn || found.google !== step.signIn.google)
          throw new Error(`Sign-in is ${JSON.stringify(found)}, not ${JSON.stringify(step.signIn)}`);
        return;
      }
      if ("tap" in step) return await tap(step.tap, signal);
      if ("homeCard" in step) {
        await until(selectedHome, signal);
        return await tap(step, signal);
      }
      if ("into" in step) {
        await tap(step.into, signal);
        if (step.replace) {
          const select = { key: "a", code: "KeyA", windowsVirtualKeyCode: 65, modifiers: 2 };
          for (const type of ["rawKeyDown", "keyUp"]) await send({ method: "Input.dispatchKeyEvent", params: { type, ...select }, schema: Nothing, signal });
        }
        await send({ method: "Input.insertText", params: { text: step.type }, schema: Nothing, signal });
        return;
      }
      if ("press" in step) {
        const key = { key: step.press, code: step.press, windowsVirtualKeyCode: 13 };
        await send({ method: "Input.dispatchKeyEvent", params: { type: "keyDown", text: "\r", ...key }, schema: Nothing, signal });
        await send({ method: "Input.dispatchKeyEvent", params: { type: "keyUp", ...key }, schema: Nothing, signal });
        return;
      }
      return await untilFn(`function(expected) { return Boolean(document.body.innerText.includes(expected)); }`, [step.expect], signal);
    },
    close: () => socket.close(),
  };
}

const contains = (actual: unknown, expected: unknown): boolean =>
  typeof expected === "object" && expected !== null && !Array.isArray(expected)
    ? typeof actual === "object" && actual !== null && Object.entries(expected).every(([key, value]) => contains(Reflect.get(actual, key), value))
    : JSON.stringify(actual) === JSON.stringify(expected);
const Answer = Schema.Union([Schema.Struct({ value: Schema.Unknown }), Schema.Struct({ refused: Schema.String })]);

const failing = (what: string) => (error: unknown) => { throw new Error(`${what} failed: ${error instanceof Error ? error.message : String(error)}`, { cause: error }); };

function testOrigin(url: string) {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || !["127.0.0.1", "localhost", "10.0.2.2"].includes(parsed.hostname) || parsed.username || parsed.password)
    throw new Error("Benchmark sites must use synthetic HTTPS origins on the local test network");
  return parsed.origin;
}

async function runBenchmark({ input, receipt }: BenchmarkRun, page: Awaited<ReturnType<typeof devTools>>, listTargets: () => Promise<typeof Targets.Type>) {
  const origin = testOrigin(input.startUrl);
  const timeout = AbortSignal.timeout(180_000);
  const observations: Array<{ at: string; document: Awaited<ReturnType<typeof page.mainFrame>> & { targetId: string } }> = [];
  const transcripts: Array<{ at: string; text: string }> = [];
  const output = openSync(receipt, "wx", 0o600);
  let status: "operator-finished" | "timed-out" | "failed" = "failed";
  let failure: string | undefined;
  let requestAcceptedAt: string | undefined;
  let website: { targetId: string; page: Awaited<ReturnType<typeof devTools>> } | undefined;
  const observe = async () => {
    const guidance = await page.guidance(timeout);
    if (guidance.visible && transcripts.at(-1)?.text !== guidance.visible)
      transcripts.push({ at: new Date().toISOString(), text: guidance.visible });
    if (!guidance.address || !URL.canParse(guidance.address)) return;
    const address = new URL(guidance.address);
    if (address.origin !== origin) return;
    const targets = (await listTargets()).filter((target) => target.type === "page" && target.webSocketDebuggerUrl && URL.canParse(target.url) && new URL(target.url).origin === origin);
    const [target] = targets;
    if (targets.length > 1) throw new Error("Multiple test-origin WebViews prevent binding to the selected tab");
    if (!target?.webSocketDebuggerUrl) return;
    if (website?.targetId !== target.id) {
      website?.page.close();
      website = { targetId: target.id, page: await devTools(target.webSocketDebuggerUrl, timeout) };
    }
    const frame = await website.page.mainFrame(timeout);
    if (new URL(frame.url).origin !== origin || new URL(frame.url).href !== address.href) return;
    const document = { ...frame, targetId: target.id };
    const last = observations.at(-1);
    if (last?.document.targetId !== document.targetId || last.document.loaderId !== document.loaderId || last.document.url !== document.url)
      observations.push({ at: new Date().toISOString(), document });
  };
  try {
    if (!process.stdin.isTTY) throw new Error("A benchmark requires an interactive operator");
    await page.step({ tap: "Internet" }, timeout);
    await page.step({ type: input.startUrl, into: "Address" }, timeout);
    await page.step({ tap: "Go" }, timeout);
    while (!observations.length) {
      await observe();
      await page.until("true", timeout);
    }
    await page.step({ tap: "Ask Grace" }, timeout);
    await page.step({ type: input.intent, into: "Message to Grace" }, timeout);
    await page.step({ press: "Enter" }, timeout);
    const accepted = AbortSignal.any([timeout, AbortSignal.timeout(15_000)]);
    await page.untilFn(`function(intent) { return Boolean(document.querySelector('[aria-label="Grace"]')?.innerText.includes(intent)); }`, [input.intent], accepted)
      .catch(failing("Waiting for Grace to accept the task into chat; the app needs a bound decision service"));
    requestAcceptedAt = new Date().toISOString();
    const operator = createInterface({ input: process.stdin, output: process.stdout });
    try {
      let finished = false;
      const finish = operator.question("Follow Grace in the emulator, then press Enter to record the result. ", { signal: timeout })
        .finally(() => { finished = true; });
      void finish.catch(() => undefined);
      while (!finished) {
        await observe();
        await page.until("true", timeout);
      }
      await finish;
    } finally {
      operator.close();
    }
    await observe();
    status = "operator-finished";
  } catch (error) {
    status = timeout.aborted ? "timed-out" : "failed";
    failure = error instanceof Error ? error.message : String(error);
    throw error;
  } finally {
    website?.page.close();
    const first = observations[0]?.document;
    const since = requestAcceptedAt;
    const navigation = first && since ? observations.some(({ at, document }) => {
      const address = new URL(document.url);
      address.hash = "";
      const initial = new URL(first.url);
      initial.hash = "";
      return at >= since && document.loaderId !== first.loaderId && address.href !== initial.href;
    }) : false;
    try {
      writeFileSync(output, `${JSON.stringify({ surface: "android-webview", input, status, failure, requestAcceptedAt, navigation, observations, transcripts }, null, 2)}\n`);
    } finally {
      closeSync(output);
    }
  }
}

async function touch(serial: typeof EmulatorSerial.Type, grace: Awaited<ReturnType<typeof devTools>>, listTargets: () => Promise<typeof Targets.Type>, step: Touch) {
  const signal = AbortSignal.timeout(120_000);
  const shown = (await listTargets()).flatMap(({ type, url, webSocketDebuggerUrl, description }) => {
    const view = type === "page" && webSocketDebuggerUrl && description ? Schema.decodeUnknownOption(TargetView)(description) : undefined;
    return view?._tag === "Some" && view.value.visible ? [{ ...view.value, grace: URL.parse(url)?.origin === "https://localhost", socket: webSocketDebuggerUrl ?? "" }] : [];
  });
  const [host, ...otherHosts] = shown.filter((view) => view.grace);
  const [page, ...otherPages] = shown.filter((view) => !view.grace);
  if (!host || !page || otherHosts.length || otherPages.length) throw new Error(`Expected Grace over one shown website, found ${shown.length} shown WebViews`);
  const website = await devTools(page.socket, signal);
  try {
    const [target, view] = step.on === "website" ? [website, page] : [grace, host];
    const { x, y } = await target.point(step.touch, signal);
    const [ratio, width] = Schema.decodeUnknownSync(Schema.Tuple([Schema.Number, Schema.Number]))(await target.value("[devicePixelRatio, innerWidth]", signal));
    if (Math.abs(width * ratio - view.width) > 2) throw new Error(`The WebView is ${view.width} px wide on screen but ${width} CSS px at ${ratio}x`);
    const screen = { x: Math.round(view.screenX + x * ratio), y: Math.round(view.screenY + y * ratio) };
    if (screen.x < page.screenX || screen.x >= page.screenX + page.width || screen.y < page.screenY || screen.y >= page.screenY + page.height)
      throw new Error(`${step.touch} is at ${screen.x},${screen.y}, outside the page's rect`);
    const before = await website.mainFrame(signal);
    for (const side of [grace, website]) await side.value(armTouches, signal);
    await shell(serial, `input tap ${screen.x} ${screen.y}`);
    const touches = async (side: typeof grace) => Schema.decodeUnknownSync(Touches)(await side.value("globalThis.graceTouches ?? null", signal));
    const websiteReacted = async () => (await website.mainFrame(signal)).loaderId !== before.loaderId || ((await touches(website))?.click ?? 0) > 0;
    const settled = AbortSignal.any([signal, AbortSignal.timeout(15_000)]);
    if (step.on === "grace") await grace.until("globalThis.graceTouches.pointerdown > 0", settled).catch(failing(`Grace never saw the touch at ${screen.x},${screen.y}`));
    else while (!(await websiteReacted())) await website.until("true", settled).catch(failing(`The website never reacted to the touch at ${screen.x},${screen.y}`));
    await grace.until("true", signal);
    const reached = { grace: ((await touches(grace))?.pointerdown ?? 0) > 0, website: await websiteReacted() || ((await touches(website))?.pointerdown ?? 0) > 0 };
    if (reached.grace !== (step.on === "grace") || reached.website !== (step.on === "website"))
      throw new Error(`The touch at ${screen.x},${screen.y} reached ${JSON.stringify(reached)}`);
  } finally {
    website.close();
  }
}

const surfaceTests = "ai.eliza.plugins.browsersurface.test";
const gradleProject = (output: string, cloudProfile: CloudProfile) => cloudProfile === standaloneProfile ? androidPaths.project : `${output}/gradle`;

function unpin(serial: typeof EmulatorSerial.Type) {
  return shell(serial, `am broadcast -a ${identity.appId}.action.SUPPORT_UNPIN -n ${identity.appId}/.GraceSupportUnpin`);
}

// spec/app/shell.md, "Low battery pauses background work and lets Android sleep"; spec/app/wake.md, "Settings and the sleep screen say when wake detection is unavailable"
async function observePower(serial: typeof EmulatorSerial.Type, expected: typeof PowerReading.Type) {
  const deadline = performance.now() + (expected.agent === "stopped" ? agentRestMs + 30_000 : expected.screen === "Asleep" ? 80_000 : 30_000);
  const inspect = `dumpsys power | grep 'mWakefulness=' && dumpsys activity services ${identity.appId}/.GraceAgentService && cmd appops get ${identity.appId} RECORD_AUDIO`;
  let matched = false;
  for (;;) {
    const report = await shell(serial, inspect, 10);
    const service = report.split(/ active services:$/m).slice(1).join("\n").split(/^[ \t]*\* /m).slice(1)
      .find((record) => record.split("\n", 1)[0]?.includes(`${identity.appId}/.GraceAgentService`));
    if (!report.includes("ACTIVITY MANAGER SERVICES") || (!service && !report.includes("(nothing)")) || !/RECORD_AUDIO:|No operations/.test(report))
      throw new Error(`Incomplete Android power observations on ${serial}: ${report}`);
    const observed = {
      screen: /mWakefulness=(\w+)/.exec(report)?.[1],
      agent: service === undefined ? "stopped" : service.startsWith("ServiceRecord{") && service.includes("isForeground=true") ? "foreground" : "present",
      recording: /RECORD_AUDIO:.*\(running\)/.test(report),
    };
    const matches = isDeepStrictEqual(observed, expected);
    if (matches && matched) return;
    matched = matches;
    if (performance.now() >= deadline) throw new Error(`Android reported ${JSON.stringify(observed)}, expected ${JSON.stringify(expected)}`);
    await delay(500);
  }
}

async function withBatterySimulation(serial: typeof EmulatorSerial.Type, journey: () => Promise<void>) {
  if ((await shell(serial, "getprop ro.kernel.qemu")).trim() !== "1") throw new Error("Only an emulator may simulate the battery");
  const timeout = (await shell(serial, "settings get system screen_off_timeout")).trim();
  if (!/^(null|\d+)$/.test(timeout) || (await shell(serial, "dumpsys battery")).includes("UPDATES STOPPED"))
    throw new Error("The power exercise needs an emulator with a known screen timeout and no battery override");
  const restore = timeout === "null" ? "settings delete system screen_off_timeout" : `settings put system screen_off_timeout ${timeout}`;
  const reset = () => {
    const command = `cmd battery reset; ${restore}; input keyevent KEYCODE_WAKEUP; test "$(settings get system screen_off_timeout)" = "${timeout}" && ! dumpsys battery | grep -q "UPDATES STOPPED"`;
    execFileSync(sdk("platform-tools/adb"), ["-s", serial, "shell", command], { timeout: 20_000 });
  };
  process.prependOnceListener("exit", reset);
  try {
    await shell(serial, 'settings put system screen_off_timeout 180000 && test "$(settings get system screen_off_timeout)" = 180000 && input keyevent KEYCODE_WAKEUP');
    await journey();
  } finally {
    process.off("exit", reset);
    reset();
  }
}

const reminderLookJob = 0x475252;

async function observeChimes(serial: typeof EmulatorSerial.Type, pid: string, expected: number) {
  const deadline = performance.now() + 15_000;
  for (;;) {
    const report = await shell(serial, "dumpsys audio | grep 'player piid:' || true");
    const players = new Set([...report.matchAll(/new player piid:(\d+) uid\/pid:\d+\/(\d+)/g)].flatMap(([, player, owner]) => owner === pid ? [player] : []));
    const chimed = new Set(report.split("\n").filter((line) => line.includes("USAGE_ALARM")).map((line) => /player piid:(\d+)/.exec(line)?.[1]).filter((player) => player !== undefined && players.has(player)));
    if (chimed.size >= expected) return;
    if (performance.now() >= deadline) throw new Error(`Android heard ${chimed.size} chimes from Grace, expected at least ${expected}`);
    await delay(500);
  }
}

async function setNetwork(serial: typeof EmulatorSerial.Type, network: "off" | "on") {
  const [change, mode] = network === "off" ? ["enable", "enabled"] : ["disable", "disabled"];
  await shell(serial, `cmd connectivity airplane-mode ${change} && until [ "$(cmd connectivity airplane-mode)" = ${mode} ]; do sleep 1; done`, 60);
}

async function withNetworkRestored(serial: typeof EmulatorSerial.Type, journey: () => Promise<void>) {
  if ((await shell(serial, "cmd connectivity airplane-mode")).trim() !== "disabled") throw new Error("An exercise that turns the network off needs an emulator with airplane mode off");
  try {
    await journey();
  } finally {
    await setNetwork(serial, "on");
  }
}

async function onDevice(serial: typeof EmulatorSerial.Type, pid: string, step: OnDevice, cloudProfile: CloudProfile) {
  if ("battery" in step) {
    const source = step.charging ? "cmd battery set usb 1 && cmd battery set status 2" : "cmd battery set status 3 && cmd battery unplug";
    const state = await shell(serial, `${source} && cmd battery set level ${step.battery} && dumpsys battery`);
    if (!state.includes("UPDATES STOPPED") || !state.includes(`USB powered: ${step.charging}`) ||
      Number(/\blevel: (\d+)/.exec(state)?.[1]) !== step.battery || Number(/\bstatus: (\d+)/.exec(state)?.[1]) !== (step.charging ? 2 : 3))
      throw new Error(`Android did not apply ${JSON.stringify(step)}: ${state}`);
    return;
  }
  if ("power" in step) return observePower(serial, step.power);
  if ("instrumented" in step) {
    const apk = path.join(app, gradleProject(apkOutput(cloudProfile), cloudProfile), "build/modules/eliza-browser-surface/outputs/apk/androidTest/debug/eliza-browser-surface-debug-androidTest.apk");
    await adb(["-s", serial, "install", "-r", "-t", apk], 600);
    await shell(serial, `appops set ${surfaceTests} SYSTEM_ALERT_WINDOW allow`);
    await unpin(serial);
    const report = await shell(serial, `am instrument -w -e class ${step.instrumented} ${surfaceTests}/androidx.test.runner.AndroidJUnitRunner`, 900);
    process.stdout.write(report);
    if (!/^OK \(\d+ tests?\)\s*$/m.test(report)) throw new Error(`${step.instrumented} did not pass on ${serial}`);
    await shell(serial, `am start -W -n ${activity}`, 120);
    return;
  }
  if ("key" in step) {
    await shell(serial, `input keyevent KEYCODE_${step.key}`);
    return;
  }
  if ("service" in step) {
    const foreground = `dumpsys activity services ${identity.appId}/.${step.service} | sed -n '/ active services:$/,$p' | grep -c isForeground=true`;
    await shell(serial, `until [ "$(${foreground})" -gt 0 ]; do sleep 1; done`, 120);
    return;
  }
  if ("grant" in step) {
    await shell(serial, `pm grant ${identity.appId} ${step.grant}`);
    return;
  }
  if ("forget" in step) {
    const saved = (await shell(serial, "cmd wifi list-networks")).split("\n").map((line) => /^(\d+)\s+(.+?)\s+\S+$/.exec(line.trim()));
    const id = saved.find((network) => network?.[2] === step.forget)?.[1];
    if (id === undefined) throw new Error(`${serial} has no saved Wi-Fi network named ${step.forget}`);
    await shell(serial, `cmd wifi forget-network ${id}`);
    return;
  }
  if ("approve" in step) {
    const screen = { serial, file: `/data/local/tmp/grace-approve-${randomUUID()}.xml`, signal: AbortSignal.timeout(200_000) };
    const button = await waitForUi(screen, (nodes) => nodes.find((node) => ["com.android.settings", "com.android.systemui"].includes(node.packageName) &&
      node.clickable && node.enabled && node.label === step.approve), `a ${step.approve} button`);
    await shell(serial, `input tap ${button.x} ${button.y}`);
    return;
  }
  if ("notification" in step) {
    await unpin(serial);
    await shell(serial, "am start -W -a android.settings.SETTINGS", 120);
    const posted = `dumpsys notification --noredact | grep -A60 "pkg=${identity.appId}" | grep -qF "android.title=String (${step.notification})"`;
    await shell(serial, `until ${posted}; do sleep 1; done`, 300);
    await shell(serial, `am start -W -n ${activity}`, 120);
    return;
  }
  // spec/app/notices.md, "A due reminder is a sheet of its own, one at a time, that wakes the screen"
  const resumed = "dumpsys activity activities | grep topResumedActivity";
  if ("browse" in step) {
    await shell(serial, `am start -W -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d ${step.browse}`, 120);
    await shell(serial, `until ${resumed} | grep -vqF '${identity.appId}/'; do sleep 1; done`, 60);
    return;
  }
  if ("inFront" in step) {
    await shell(serial, `until ${resumed} | grep -qF '${activity}'; do input keyevent KEYCODE_WAKEUP; sleep 1; done`, (step.withinMinutes ?? 4) * 60);
    return;
  }
  // spec/app/notices.md, "A due reminder chimes softly once each time it asks, even on a muted tablet"
  if ("chimed" in step) return observeChimes(serial, pid, step.chimed);
  if ("network" in step) return setNetwork(serial, step.network);
  // spec/app/calendar.md, "A sleeping tablet looks for changed reminders about every fifteen minutes"
  if ("look" in step) {
    const report = await shell(serial, `cmd jobscheduler run -f ${identity.appId} ${reminderLookJob}`);
    if (!report.includes("Running job")) throw new Error(`Android did not run Grace's look at her reminders: ${report}`);
    return;
  }
  await unpin(serial);
  await shell(serial, `am start -W -a ${step.leaveFor}`, 120);
  await shell(serial, `am kill ${identity.appId}`);
  const survivor = (await shell(serial, `pidof ${identity.appId}`).catch(() => "")).trim();
  if (survivor !== pid) throw new Error(`Grace's process ${pid} did not survive her activity being left for ${step.leaveFor}: "${survivor}"`);
  await shell(serial, `am start -W -n ${activity}`, 120);
}

async function installGrace(serial: typeof EmulatorSerial.Type, apk: string) {
  checkedApk(apk);
  await adb(["-s", serial, "install", "-r", apk], 1800).catch(async (error: unknown) => {
    if (!(error instanceof Error && String(error.cause).includes("INSTALL_FAILED_UPDATE_INCOMPATIBLE"))) throw error;
    process.stdout.write(`${serial} holds Grace signed by another key; uninstalling her and her data\n`);
    await adb(["-s", serial, "uninstall", identity.appId], 120);
    await adb(["-s", serial, "install", apk], 1800);
  });
}

async function makeDeviceOwner(serial: typeof EmulatorSerial.Type) {
  if ((await shell(serial, "dpm list-owners")).includes(identity.appId)) return;
  await shell(serial, `dpm set-device-owner ${identity.appId}/.GraceDeviceOwner`)
    .catch(failing(`Making Grace the device owner of ${serial}, which Android allows only on an emulator with no accounts and no other owner`));
}

// spec/app/shell.md, "A managed tablet opens Grace when it starts, and Home returns to her"
async function reboot(serial: typeof EmulatorSerial.Type) {
  const before = (await shell(serial, "cat /proc/sys/kernel/random/boot_id")).trim();
  await adb(["-s", serial, "reboot"]);
  await adb(["-s", serial, "wait-for-disconnect"], 120);
  await adb(["-s", serial, "wait-for-device", "shell", booted], 900).catch(failing(`Waiting for ${serial} to start again`));
  if ((await shell(serial, "cat /proc/sys/kernel/random/boot_id")).trim() === before) throw new Error(`${serial} did not restart`);
  await shell(serial, `until dumpsys activity activities | grep topResumedActivity | grep -qF '${activity}' && dumpsys activity activities | grep -qF mLockTaskModeState=LOCKED; do sleep 1; done`, 600)
    .catch(failing(`Waiting for ${serial} to open Grace, pinned, by itself after it restarted`));
}

async function walk(serial: typeof EmulatorSerial.Type, exercise: ReadonlyArray<Step>, release: boolean, cloudProfile: CloudProfile, benchmark?: BenchmarkRun) {
  const apk = path.join(app, apkOutput(cloudProfile), `${variant}-${release ? "release" : "debug"}.apk`);
  await installGrace(serial, apk);
  await makeDeviceOwner(serial);
  const resolveHome = "cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME | tail -n 1";
  if ((await shell(serial, resolveHome)).trim() !== activity) await shell(serial, `am start -W -n ${activity}`, 120);
  await shell(serial, `until [ "$(${resolveHome})" = ${activity} ]; do sleep 1; done`, 600)
    .catch(async (error: unknown) => failing(`Waiting for Home to resolve to Grace rather than ${(await shell(serial, resolveHome).catch(String)).trim()}`)(error));
  const webView = /Current WebView package \(name, version\): \((.*)\)/.exec(await shell(serial, "dumpsys webviewupdate"))?.[1];
  process.stdout.write(`${serial} ${webView ?? "WebView unknown"}\n`);
  let segment: InSession[] = [];
  for (const step of exercise) {
    if (!("restart" in step)) {
      segment.push(step);
      continue;
    }
    await visit(serial, segment, release, cloudProfile, benchmark);
    segment = [];
    if (step.restart === "reinstall") {
      const previous = (await shell(serial, `pidof ${identity.appId}`)).trim();
      await adb(["-s", serial, "install", "-r", apk], 1800);
      if (previous === (await shell(serial, `pidof ${identity.appId} || true`)).trim()) throw new Error("Grace did not stop for a cold start after reinstall");
    } else if (step.restart === "reboot") await reboot(serial);
    else await shell(serial, `am force-stop ${identity.appId}`);
    process.stdout.write(`${JSON.stringify(step)} ok\n`);
  }
  await visit(serial, segment, release, cloudProfile, benchmark);
}

async function visit(serial: typeof EmulatorSerial.Type, exercise: ReadonlyArray<InSession>, release: boolean, cloudProfile: CloudProfile, benchmark?: BenchmarkRun) {
  const inspectingPower = exercise.some((step) => "power" in step);
  const alreadyHome = inspectingPower && (await shell(serial, "dumpsys activity activities | grep topResumedActivity || true")).includes(activity);
  if (!alreadyHome) {
    const started = await shell(serial, "am start -W -a android.intent.action.MAIN -c android.intent.category.HOME", 120);
    if (!started.includes(`Activity: ${activity}`)) throw new Error(`Grace is not Home on ${serial}:\n${started}`);
  }
  if (inspectingPower) await shell(serial,
    `until dumpsys window | grep -F mCurrentFocus= | grep -qF '${identity.appId}/'; do sleep 1; done`, 180);
  if (release) {
    const running = (await shell(serial, `for i in $(seq 120); do pidof ${identity.appId} && exit; sleep 1; done`, 180)).trim();
    if (!/^\d+$/.test(running)) throw new Error(`Expected one process of Grace's release build on ${serial}, found "${running}"`);
    return;
  }
  const debuggable = `grep -q "webview_devtools_remote_$pid$" /proc/net/unix && echo "$pid" && exit`;
  const waitForPid = `for i in $(seq 120); do pid=$(pidof ${identity.appId}); case "$pid" in *" "*) echo "$pid"; exit;; "") ;; *) ${debuggable};; esac; sleep 1; done`;
  let starting = inspectingPower;
  const session = () => withGracePage(serial, waitForPid, async (page, pid, listTargets) => {
    const showing = (what: string) => async (error: unknown) =>
      failing(`${what}${await page.describe().then((shown) => ` (the page shows ${shown})`, () => "")}`)(error);
    if (inspectingPower) {
      const setup = `Boolean(document.querySelector('section[aria-label="Setting up"]'))`;
      const ready = AbortSignal.timeout(180_000);
      await page.until(`document.readyState === "complete" && (${setup} || ${selectedHome})`, ready);
      starting = false;
      if (await page.value(setup, ready) === true) await page.step({ tap: "Close" }, ready);
      await page.until(`!${setup}`, ready);
    }
    await page.until(selectedHome, AbortSignal.timeout(180_000)).catch(showing("Waiting for Home"));
    for (const requested of exercise) {
      let step = requested;
      if (inspectingPower && "tap" in step && step.tap === "Ask Grace") {
        const offline = await page.value(`document.querySelector('nav[aria-label="Rail"] button[aria-label^="Ask Grace."]')?.ariaLabel`, AbortSignal.timeout(5000));
        if (typeof offline === "string") step = { tap: offline };
      }
      const description = "into" in step ? `Enter text in ${step.into}` : JSON.stringify(step);
      await ("touch" in step ? touch(serial, page, listTargets, step) : isOnDevice(step) ? onDevice(serial, pid, step, cloudProfile) : page.step(step)).catch(showing(description));
      process.stdout.write(`${description} ok\n`);
    }
    if (benchmark) await runBenchmark(benchmark, page, listTargets);
  }, 180, cloudProfile);
  try {
    await session();
  } catch (error) {
    if (!starting || !(error instanceof WebViewClosed)) throw error;
    await session();
  }
}

async function withGracePage(serial: typeof EmulatorSerial.Type, waitForPid: string, run: (page: Awaited<ReturnType<typeof devTools>>, pid: string, listTargets: () => Promise<typeof Targets.Type>) => Promise<void>, socketTimeoutSeconds = 180, cloudProfile: CloudProfile = standaloneProfile) {
  const pid = (await shell(serial, waitForPid, socketTimeoutSeconds)).trim();
  if (!/^\d+$/.test(pid)) throw new Error(`Expected one process of Grace with a debuggable WebView on ${serial}, found "${pid}"`);
  const port = (await adb(["-s", serial, "forward", "tcp:0", `localabstract:webview_devtools_remote_${pid}`])).trim();
  try {
    const listTargets = async (signal = AbortSignal.timeout(120_000)) => Schema.decodeUnknownSync(Targets)(await fetch(`http://127.0.0.1:${port}/json`, { signal })
      .then((response) => response.json()).catch(failing("Listing Grace's WebView pages")));
    const ready = AbortSignal.timeout(120_000);
    let host: string | undefined;
    while (!host && !ready.aborted) {
      const targets = await listTargets(ready);
      host = targets.find((target) => target.type === "page" && URL.parse(target.url)?.origin === "https://localhost")?.webSocketDebuggerUrl;
      if (!host) await delay(250);
    }
    if (!host) throw new Error(`Grace's WebView is not debuggable on ${serial}`);
    const page = await devTools(host, AbortSignal.timeout(120_000), cloudProfile).catch(failing("Opening Grace's WebView debugging socket"));
    try {
      await run(page, pid, listTargets);
    } finally {
      page.close();
    }
  } finally {
    await adb(["-s", serial, "forward", "--remove", `tcp:${port}`]).catch((error: unknown) => process.stderr.write(`${String(error)}\n`));
  }
}

const booted = 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 1; done';

async function deliver({ serial, exited }: Target, exercise: ReadonlyArray<Step>, release: boolean, cloudProfile: CloudProfile, benchmark?: BenchmarkRun) {
  await Promise.race([adb(["-s", serial, "wait-for-device", "shell", booted], 900), exited]).catch(failing("Waiting for the emulator to boot"));
  const installing = (await shell(serial, "date +%s")).trim();
  const anrs = async () => (await shell(serial, `logcat -d -b events -s am_anr -T ${installing}.000`))
    .split("\n").filter((line) => line.includes("am_anr"));
  const responding = (events: string[], cause?: unknown) => {
    const graces = events.filter((line) => line.includes(`,${identity.appId},`) || line.includes(`,${identity.appId}:`));
    if (graces.length) throw new Error(`Grace was not responding on ${serial}:\n${graces.join("\n")}`, { cause });
    return events.length;
  };
  const journey = () => walk(serial, exercise, release, cloudProfile, benchmark);
  await (exercise.some((step) => "battery" in step) ? withBatterySimulation(serial, journey) : exercise.some((step) => "network" in step) ? withNetworkRestored(serial, journey) : journey()).catch(async (error: unknown) => {
    responding(await anrs().catch(() => { throw error; }), error);
    throw error;
  });
  const others = responding(await anrs().catch(failing("Reading the am_anr events")));
  process.stdout.write(`${serial} Grace is Home and responding; other processes raised ${others} am_anr events since the install began\n`);
}

const LoginFixture = Schema.Struct({
  runId: Schema.String.check(Schema.isPattern(/^[0-9a-f-]{36}$/)),
  entryUrl: Schema.String,
  deviceTrust: Schema.Struct({
    caPath: Schema.String,
    billingOrigin: Schema.String,
    reversePorts: Schema.Array(Schema.Int.check(Schema.isBetween({ minimum: 1024, maximum: 65535 }))),
  }),
  login: Schema.Struct({ label: Schema.String, origin: Schema.String, username: Schema.String, password: Schema.String }),
});
const Grade = Schema.Struct({
  grade: Schema.Struct({
    success: Schema.Boolean,
    checks: Schema.Struct({ live_primary_session: Schema.Boolean, account_opened_after_login: Schema.Boolean }),
  }),
  paymentCount: Schema.Int,
});
class GradeFailure extends Error {
  readonly reason: "agent_error" | "timeout";
  constructor(reason: GradeFailure["reason"], message: string) {
    super(message);
    this.reason = reason;
  }
}
const Callable = Schema.declare((value: unknown): value is (...args: unknown[]) => unknown => typeof value === "function");
const isEpisodeHost = Schema.is(Schema.Struct({ startPasswordLoginEpisode: Callable }));
const Episode = Schema.Struct({ grade: Callable, close: Callable });
const isEpisode = Schema.is(Episode);

function deviceNodes(xml: string) {
  return Array.from(xml.matchAll(/<node\b[^>]*>/g)).flatMap(([node]) => {
    const attr = (name: string) => new RegExp(` ${name}="([^"]*)"`).exec(node)?.[1] ?? "";
    const bounds = /^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$/.exec(attr("bounds"));
    return bounds && Number(bounds[1]) < Number(bounds[3]) && Number(bounds[2]) < Number(bounds[4]) ? [{
      x: Math.round((Number(bounds[1]) + Number(bounds[3])) / 2),
      y: Math.round((Number(bounds[2]) + Number(bounds[4])) / 2),
      label: attr("text"), description: attr("content-desc"), id: attr("resource-id").split("/").at(-1),
      className: attr("class"), packageName: attr("package"), password: attr("password") === "true", focused: attr("focused") === "true",
      clickable: attr("clickable") === "true", enabled: attr("enabled") === "true",
    }] : [];
  });
}

type DeviceNode = ReturnType<typeof deviceNodes>[number];
const editorFixturePackage = "technology.graceful.fixture";
const editorFixtureRunner = `${editorFixturePackage}/.BillWorldPasswordEditor`;

function buildPasswordEditorFixture(directory: string, login: typeof LoginFixture.Type["login"], hostApk: string) {
  const work = path.join(directory, "native-editor-test");
  const assets = path.join(work, "assets");
  const classes = path.join(work, "classes");
  const sdkJar = sdk("platforms/android-36/android.jar");
  for (const folder of [work, assets, classes]) mkdirSync(folder, { mode: 0o700 });
  writeFileSync(path.join(assets, "synthetic-login.json"), JSON.stringify(login), { mode: 0o600 });
  const manifest = path.join(work, "AndroidManifest.xml");
  writeFileSync(manifest, `<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="${editorFixturePackage}"><uses-sdk android:minSdkVersion="29" android:targetSdkVersion="36"/><application android:testOnly="true" android:allowBackup="false"/><instrumentation android:name=".BillWorldPasswordEditor" android:targetPackage="${identity.appId}"/></manifest>`);
  const compile = (tool: string, args: string[]) => execFileSync(tool, args, { stdio: "ignore", timeout: 180_000 });
  compile(path.join(environment().JAVA_HOME, "bin/javac"), ["--release", "17", "-cp", sdkJar, "-d", classes,
    path.join(app, "test/device/BillWorldPasswordEditor.java")]);
  const compiled = path.join(classes, "technology/graceful/fixture/BillWorldPasswordEditor.class");
  compile(buildTool("d8"), ["--lib", sdkJar, "--min-api", "29", "--output", work, compiled]);
  const unsigned = path.join(work, "unsigned.apk");
  const aligned = path.join(work, "aligned.apk");
  const apk = path.join(work, "native-editor-test.apk");
  compile(buildTool("aapt2"), ["link", "-I", sdkJar, "--manifest", manifest, "-A", assets, "-o", unsigned]);
  compile("zip", ["-q", "-j", unsigned, path.join(work, "classes.dex")]);
  compile(buildTool("zipalign"), ["-f", "4", unsigned, aligned]);
  const apksigner = buildTool("apksigner");
  compile(apksigner, ["sign", "--ks", path.join(app, "android/debug.keystore"), "--ks-key-alias", "androiddebugkey",
    "--ks-pass", "pass:android", "--out", apk, aligned]);
  if (readApkSignerDigest(apk, apksigner) !== readApkSignerDigest(hostApk, apksigner)) {
    throw new Error("The native editor fixture must have the same signer as the episode APK");
  }
  return apk;
}

function runPasswordEditorFixture(serial: string, signal: AbortSignal) {
  const child = spawn(sdk("platform-tools/adb"), ["-s", serial, "shell", "am", "instrument", "-w", "-r", editorFixtureRunner],
    { stdio: ["ignore", "pipe", "ignore"] });
  const output = createInterface({ input: child.stdout });
  const phases = new Set<string>();
  let exited = false;
  output.on("line", (line) => {
    const phase = /^INSTRUMENTATION_STATUS: fixtureStage=(ready|save-dispatched|failed)$/.exec(line)?.[1];
    if (phase) phases.add(phase);
  });
  child.once("error", () => { exited = true; });
  child.once("close", () => { exited = true; });
  return {
    stop: () => { output.close(); child.kill(); },
    async wait(phase: "ready" | "save-dispatched", seconds: number) {
      const deadline = AbortSignal.any([signal, AbortSignal.timeout(seconds * 1000)]);
      while (!phases.has(phase)) {
        deadline.throwIfAborted();
        if (exited || phases.has("failed")) throw new Error("The disposable native editor instrumentation stopped");
        await delay(250, undefined, { signal: deadline });
      }
    },
  };
}

function fullscreenTip(nodes: DeviceNode[]) {
  const system = nodes.filter((node) => node.packageName === "com.android.systemui");
  if (!system.some((node) => node.id === "immersive_cling_title") ||
      !system.some((node) => node.id === "immersive_cling_description")) return undefined;
  const buttons = system.filter((node) => node.id === "ok" && node.className === "android.widget.Button" && node.enabled && node.clickable);
  return buttons.length === 1 ? buttons[0] : undefined;
}

type DeviceScreen = { serial: typeof EmulatorSerial.Type; file: string; signal: AbortSignal };

async function deviceScreen({ serial, file, signal }: DeviceScreen) {
  signal.throwIfAborted();
  const redact = String.raw`s/(<node[^>]*[[:space:]]text=")[^"]*("[^>]*[[:space:]](class="android.widget.EditText"|password="true")[^>]*>)/\1\2/g; s/(<node[^>]*[[:space:]](class="android.widget.EditText"|password="true")[^>]*[[:space:]]text=")[^"]*("[^>]*>)/\1\3/g`;
  const xml = await shell(serial, `umask 077; trap 'rm -f ${file}' EXIT; trap 'exit 1' HUP INT TERM; rm -f ${file} && uiautomator dump ${file} >/dev/null && sed -E '${redact}' ${file}`, 75);
  return deviceNodes(xml);
}

async function waitForUi<Found>(screen: DeviceScreen, select: (nodes: DeviceNode[]) => Found | undefined, label: string) {
  const until = Date.now() + 180_000;
  while (Date.now() < until) {
    screen.signal.throwIfAborted();
    const nodes = await deviceScreen(screen).catch(() => []);
    screen.signal.throwIfAborted();
    const fullscreen = fullscreenTip(nodes);
    const androidWait = nodes.find((node) => node.id === "aerr_wait" && node.label === "Wait" &&
      (node.packageName === "android" || node.packageName === "com.android.systemui"));
    const systemAction = fullscreen ?? androidWait;
    if (systemAction) {
      await shell(screen.serial, `input tap ${systemAction.x} ${systemAction.y}`);
      process.stdout.write(fullscreen ? "Acknowledged Android’s first-use fullscreen tutorial.\n" : "Android requested more time.\n");
    } else {
      const found = select(nodes);
      if (found !== undefined) return found;
    }
    await delay(1000);
  }
  throw new Error(`Android did not show ${label}`);
}

async function billworldPasswords(serial: typeof EmulatorSerial.Type, checkout: string, abi: Abi, signal: AbortSignal) {
  const installedApk = async (packageName = identity.appId) => {
    const packages = (await shell(serial, `cmd package list packages -f ${packageName}`)).trim();
    if (!packages) return undefined;
    const entry = packages.split("\n").find((line) => line.endsWith(`=${packageName}`));
    if (!entry) throw new Error("Unexpected Android package state");
    const file = entry.slice("package:".length, -packageName.length - 1);
    if (!entry.startsWith("package:") || !/^\/data\/app\/[A-Za-z0-9_~+=/.-]+\/base\.apk$/.test(file)) throw new Error("Unexpected installed APK path");
    const result = (await shell(serial, `sha256sum '${file}'`, 120)).split(/\s/)[0];
    if (!result || !/^[0-9a-f]{64}$/.test(result)) throw new Error("Android could not identify the installed APK");
    return result;
  };
  if ((await shell(serial, "getprop ro.kernel.qemu")).trim() !== "1" ||
      await installedApk() !== undefined || await installedApk(editorFixturePackage) !== undefined) {
    throw new Error("BillWorld requires an emulator with no existing Grace installation");
  }
  const requireNoScreenLock = async () => {
    const result = (await shell(serial, "locksettings verify", 180)).trim();
    if (!/^(?:lock )?credential verified successfully\.?$|^no (?:lock )?credential (?:is )?set\.?$/i.test(result)) {
      throw new Error("BillWorld requires a disposable emulator with no Android screen lock");
    }
  };
  await requireNoScreenLock();
  const fixture: unknown = await import(pathToFileURL(path.resolve(checkout, "billworld/integration/https-episode-host.mjs")).href);
  if (!isEpisodeHost(fixture)) throw new Error("BillWorld password fixture is unavailable");
  const cleanup: Array<() => void | Promise<unknown>> = [];
  let buildFailure: Error | undefined;
  const screenFile = `/data/local/tmp/grace-billworld-ui-${randomUUID()}.xml`;
  const waitForNode = (matches: (node: DeviceNode) => boolean, label: string) => waitForUi({ serial, file: screenFile, signal }, (nodes) => nodes.find(matches), label);
  const tapNode = ({ x, y }: DeviceNode) => shell(serial, `input tap ${x} ${y}`);
  const tap = async (matches: (node: DeviceNode) => boolean, label: string) => tapNode(await waitForNode(matches, label));
  let episode: typeof Episode.Type | undefined;
  let step = "open fixture";
  let journeyFailure: Error | undefined;
  try {
    const started = await fixture.startPasswordLoginEpisode({
      provision: async (input: unknown) => {
        signal.throwIfAborted();
        const { runId, login, entryUrl, deviceTrust } = Schema.decodeUnknownSync(LoginFixture)(input);
        const entry = new URL(entryUrl);
        const origin = new URL(login.origin);
        if (origin.protocol !== "https:" || !["localhost", "127.0.0.1"].includes(origin.hostname) ||
            entry.origin !== origin.origin || deviceTrust.billingOrigin !== origin.origin || entry.username || entry.password ||
            !deviceTrust.reversePorts.includes(Number(origin.port))) throw new Error("Untrusted fixture address");
        step = "build debug APK with an episode CA";
        const output = `artifacts/billworld-passwords/${runId}`;
        const resources = `${output}/res`;
        mkdirSync(path.join(app, resources, "raw"), { recursive: true, mode: 0o700 });
        mkdirSync(path.join(app, resources, "xml"), { recursive: true });
        cleanup.push(() => rm(path.join(app, output), { recursive: true, force: true }));
        copyFileSync(deviceTrust.caPath, path.join(app, resources, "raw/billworld_episode_ca.pem"));
        writeFileSync(path.join(app, resources, "xml/network_security.xml"),
          '<network-security-config><base-config cleartextTrafficPermitted="false"/><domain-config cleartextTrafficPermitted="false"><domain>localhost</domain><domain>127.0.0.1</domain><trust-anchors><certificates src="@raw/billworld_episode_ca"/></trust-anchors></domain-config></network-security-config>');
        try {
          buildAndroid({ abi, fixture: { kind: "billworld", output, resources } });
        } catch (error) {
          buildFailure = error instanceof Error ? error : new Error("Could not build the fixture APK");
          throw buildFailure;
        }
        step = "build the signed native editor instrumentation";
        const apk = path.join(app, output, `${variant}-debug.apk`);
        const editorApk = buildPasswordEditorFixture(path.join(app, output), login, apk);
        signal.throwIfAborted();
        step = "install the test APK and transport";
        for (const port of deviceTrust.reversePorts) {
          await adb(["-s", serial, "reverse", "--no-rebind", `tcp:${port}`, `tcp:${port}`]);
          cleanup.push(() => adb(["-s", serial, "reverse", "--remove", `tcp:${port}`]));
        }
        step = "install the episode-specific signed APK";
        const digest = checkedApk(apk);
        const remote = `/data/local/tmp/grace-billworld-${runId}.apk`;
        cleanup.push(() => shell(serial, `rm -f ${remote}`));
        await adb(["-s", serial, "push", apk, remote], 180);
        cleanup.push(async () => {
          const installed = await installedApk();
          if (!installed) return;
          if (installed !== digest) throw new Error("The installed app changed during the episode");
          await adb(["-s", serial, "uninstall", identity.appId], 180);
          if (await installedApk() !== undefined) throw new Error("The disposable Grace app remains installed");
        });
        await shell(serial, `pm install -t ${remote}`, 300).catch(() => undefined);
        if (await installedApk() !== digest) throw new Error("Android did not install the episode APK");
        cleanup.push(() => shell(serial, `rm -f ${screenFile}`));
        step = "select Grace as the disposable autofill provider";
        const autofill = `${identity.appId}/ai.eliza.plugins.passwords.ElizaPasswordAutofillService`;
        const previous = (await shell(serial, "settings get secure autofill_service")).trim();
        const noProvider = previous === "null" || previous === "";
        if (!noProvider && !/^[a-zA-Z0-9_.]+\/[a-zA-Z0-9_.]+$/.test(previous)) throw new Error("Unknown Android autofill state");
        const logLevel = (await shell(serial, "cmd autofill get log_level")).trim();
        if (!["off", "debug", "verbose"].includes(logLevel)) throw new Error("Unknown Android autofill log level");
        await shell(serial, "cmd autofill set log_level off");
        cleanup.push(() => shell(serial, `cmd autofill set log_level ${logLevel}`));
        await shell(serial, `settings put secure autofill_service ${autofill}`);
        cleanup.push(() => shell(serial, noProvider ? "settings delete secure autofill_service" : `settings put secure autofill_service ${previous}`));
        if ((await shell(serial, "settings get secure autofill_service")).trim() !== autofill) throw new Error("Android did not select Grace Passwords");
        step = "install the owned native editor instrumentation";
        const editorDigest = createHash("sha256").update(readFileSync(editorApk)).digest("hex");
        cleanup.push(async () => {
          const installed = await installedApk(editorFixturePackage);
          if (installed === undefined) return;
          if (installed !== editorDigest) throw new Error("The native editor test package changed during the episode");
          await adb(["-s", serial, "uninstall", editorFixturePackage], 180);
          if (await installedApk(editorFixturePackage) !== undefined) throw new Error("The native editor test package remains installed");
        });
        await adb(["-s", serial, "install", "-t", editorApk], 420);
        if (await installedApk(editorFixturePackage) !== editorDigest) throw new Error("Android did not install the native editor test package");
        step = "start the owned native editor instrumentation";
        const editor = runPasswordEditorFixture(serial, signal);
        cleanup.push(editor.stop);
        await editor.wait("ready", 480);
        step = "start the Grace tablet app";
        const started = await shell(serial, `am start -n ${activity}`, 120);
        if (!started.startsWith("Starting: Intent {") || !started.includes(`cmp=${activity}`)) throw new Error("Android did not dispatch Grace");
        step = "wait for Grace’s native WebView socket";
        const waitForPid = `for i in $(seq 840); do pid=$(pidof ${identity.appId}); grep -q "webview_devtools_remote_$pid$" /proc/net/unix && echo "$pid" && exit; sleep 1; done`;
        signal.throwIfAborted();
        await withGracePage(serial, waitForPid, async (page) => {
          signal.throwIfAborted();
          step = "wait for interactive Grace Home";
          await page.until(selectedHome, AbortSignal.any([signal, AbortSignal.timeout(420_000)]));
          await waitForNode((node) => node.packageName === identity.appId, "the foreground Grace app");
          process.stdout.write("The installed Grace Home is ready.\n");
          // spec/app/shell.md, "Story: Reach everyday tasks from Home"
          step = "advance one column at a time to the last pair on Grace Home";
          const paging = AbortSignal.any([signal, AbortSignal.timeout(120_000)]);
          const stops = Schema.decodeUnknownSync(Schema.Number)(await page.value(`document.querySelectorAll('[data-home-pager] button[aria-label^="Page "]').length`, paging));
          if (stops < 2) throw new Error("Grace Home needs more than one position");
          for (let position = 2; position <= stops; position += 1) {
            const next = await page.waitForHomeControl({ label: "More apps" }, paging);
            await page.tapAt(next, paging);
            await page.untilFn(`function(label) {
              const active = document.querySelector('[data-home-pager] button[aria-current="true"]');
              return active?.getAttribute("aria-label") === label && !document.querySelector("[data-turning]");
            }`, [`Page ${position}`], paging);
            await page.waitForHomeControl({ label: "Previous page" }, paging);
          }
          step = "open Passwords beside Documents on the last Grace Home page";
          const passwords = await page.waitForHomeControl({ homeCard: "passwords" }, paging);
          process.stdout.write("The Passwords card is ready on the last Grace Home page.\n");
          await page.tapAt(passwords, AbortSignal.timeout(120_000));
          step = "check that cloud recovery requires a device credential";
          await page.step({ call: "GraceAccount.showPasswordRecovery", refuses: "Password recovery is unavailable" });
          step = "open the native password editor without a screen lock";
          await page.step({ tap: "Add password" });
          step = "save through the focused native editor";
          await editor.wait("save-dispatched", 90);
          step = "confirm the saved password in Grace";
          await page.step({ expect: "Password saved." });
          process.stdout.write("The installed native password editor saved the synthetic sign-in.\n");
          step = "open the private HTTPS browser";
          await page.step({ tap: "Close Passwords" });
          await page.step({ tap: "Internet" });
          await page.step({ type: origin.origin, into: "Address" });
          await page.step({ press: "Enter" });
          step = "open Ask Grace on the site";
          await page.step({ tap: "Ask Grace" });
          const request = "sign me in to pay my bill";
          step = "type the private sign-in request in the focused Grace composer";
          await page.step({ type: request, into: "Message to Grace" });
          await page.untilFn(
            `function(expected) { return Boolean(document.activeElement?.matches('textarea[aria-label="Message to Grace"]') && document.activeElement.value === expected && [...document.querySelectorAll('button:enabled')].some((button) => button.textContent.trim() === 'Send')); }`,
            [request],
            AbortSignal.timeout(30_000),
          );
          step = "submit the request and wait for the private sign-in tab";
          await page.step({ press: "Enter" });
          await page.until(`document.querySelector('input[aria-label="Private website address"]')?.getClientRects().length > 0 &&
            !document.querySelector('textarea[aria-label="Message to Grace"]')?.getClientRects().length`, AbortSignal.timeout(30_000));
          step = "open the episode using the private address control";
          await page.step({ type: entry.href, into: "Private website address", replace: true });
          await page.untilFn(
            `function(expected) { return Boolean(document.activeElement?.matches('input[aria-label="Private website address"]') && document.activeElement.value === expected); }`,
            [entry.href],
            AbortSignal.timeout(30_000),
          );
          step = "load the encrypted BillWorld page in the private tab";
          await page.step({ press: "Enter" });
          await page.untilFn(
            `function(expectedOrigin) {
              const address = document.querySelector('input[aria-label="Private website address"]');
              return URL.parse(address?.value)?.origin === expectedOrigin &&
                (address.getAttribute('aria-describedby') ?? '').split(' ').some((id) =>
                  document.getElementById(id)?.textContent === 'Encrypted connection');
            }`,
            [origin.origin],
            AbortSignal.timeout(60_000),
          );
        }, 900);
        const websitePassword = (node: DeviceNode) => node.packageName === identity.appId && node.enabled && node.password;
        step = "find the password field on the BillWorld sign-in form";
        const passwordField = await waitForUi({ serial, file: screenFile, signal }, (nodes) => {
          const fields = nodes.filter(websitePassword);
          return fields.length === 1 ? fields[0] : undefined;
        }, "the BillWorld sign-in form");
        await tapNode(passwordField);
        step = "wait for Android’s saved-password offer";
        const fillOffer = await waitForUi({ serial, file: screenFile, signal }, (nodes) => {
          const offers = nodes.filter((node) => node.enabled && (node.label === "Fill with a saved password" ||
            node.description === "Fill with a saved password"));
          return offers.length === 1 ? offers[0] : undefined;
        }, "Android's fill offer");
        await tapNode(fillOffer);
        process.stdout.write("Android offered the saved password on the encrypted BillWorld form.\n");
        step = "choose the matching saved sign-in";
        const matchingSignIn = await waitForUi({ serial, file: screenFile, signal }, (nodes) => {
          const choices = nodes.filter((node) => node.packageName === identity.appId && node.enabled &&
            node.clickable && node.label.startsWith(login.label));
          return choices.length === 1 ? choices[0] : undefined;
        }, "the matching sign-in");
        await tapNode(matchingSignIn);
        process.stdout.write("The matching saved sign-in was chosen in Grace Passwords.\n");
      },
    });
    if (!isEpisode(started)) throw new Error("The fixture did not start");
    episode = started;
    const readGrade = async () => Schema.decodeUnknownSync(Grade)(await started.grade());
    step = "verify Android still has no screen lock";
    await requireNoScreenLock();
    step = "grade the autofilled form";
    const before = await readGrade();
    if (before.grade.success || before.grade.checks.live_primary_session || before.grade.checks.account_opened_after_login || before.paymentCount !== 0) {
      throw new GradeFailure("agent_error", "Autofill must not submit or pay");
    }
    step = "submit the website form and grade";
    await tap((node) => /^(sign\s*in|log\s*in)$/i.test(node.label) && node.className === "android.widget.Button", "the website sign-in button");
    const until = Date.now() + 45_000;
    for (;;) {
      signal.throwIfAborted();
      const after = await readGrade();
      if (after.paymentCount !== 0) throw new GradeFailure("agent_error", "The sign-in run encountered a payment");
      if (after.grade.success) break;
      if (Date.now() >= until) throw new GradeFailure("timeout", "BillWorld did not confirm the account view in time");
      await delay(1000);
    }
  } catch (error) {
    journeyFailure = buildFailure ?? (error instanceof GradeFailure ? error : new Error(`BillWorld password journey ${signal.aborted ? "was interrupted" : "stopped"} at: ${step}`));
  }
  const failures: unknown[] = [];
  for (const release of cleanup.reverse()) {
    try { await release(); } catch (error) { failures.push(error); }
  }
  try { await requireNoScreenLock(); } catch (error) { failures.push(error); }
  const unclean = failures.length > 0;
  const outcome = journeyFailure instanceof GradeFailure ? journeyFailure.reason
    : signal.aborted ? "interrupted" : journeyFailure ? "environment_error" : "completed";
  try { await episode?.close({ reason: unclean || buildFailure ? "environment_error" : outcome }); } catch (error) { failures.push(error); }
  if (failures.length) throw new AggregateError(failures, unclean ? "BillWorld fixture cleanup could not be verified. Keep this disposable emulator out of use." : "The BillWorld episode did not close. The emulator's cleanup was verified.", { cause: journeyFailure });
  if (journeyFailure) throw journeyFailure;
}

if (import.meta.main) {
  const options = parseArgs({
    options: {
      "cloud-profile": { type: "string" },
      release: { type: "boolean" },
      verify: { type: "boolean" },
      abi: { type: "string" },
      "version-code": { type: "string" },
      "version-name": { type: "string" },
      "update-manifest-url": { type: "string" },
      "update-allowed-hosts": { type: "string" },
      "update-allow-loopback-http": { type: "boolean" },
      install: { type: "string" },
      emulator: { type: "string" },
      exercise: { type: "string" },
      "billworld-passwords": { type: "string" },
      "verify-billworld-run": { type: "string" },
      "verify-website-run": { type: "string" },
      "website-twins": { type: "string" },
      benchmark: { type: "string" },
      receipt: { type: "string" },
    },
  }).values;
  const {
    "cloud-profile": cloudProfile = standaloneProfile,
    verify,
    release = false,
    abi = "arm64-v8a",
    "version-code": rawVersionCode,
    "version-name": versionNameOverride,
    "update-manifest-url": updateManifestUrl = "",
    "update-allowed-hosts": updateAllowedHosts = "",
    "update-allow-loopback-http": updateAllowLoopbackHttp = false,
    install,
    emulator,
    exercise,
    "billworld-passwords": billworld,
    "verify-billworld-run": fixtureRun,
    "verify-website-run": websiteRun,
    "website-twins": websiteTwins,
    benchmark,
    receipt,
  } = Schema.decodeUnknownSync(Arguments)(options);
  if (websiteTwins && Object.keys(options).some(key => key !== "website-twins" && key !== "abi"))
    throw new Error("Use --website-twins with only the simulator certificate and an optional --abi");
  if (websiteRun && (cloudProfile !== standaloneProfile || Object.keys(options).some(key => key !== "verify-website-run" && key !== "cloud-profile")))
    throw new Error("Only a standalone debug build can verify a website test APK");
  const versionCodeOverride = rawVersionCode === undefined ? undefined : Number(rawVersionCode);
  if (cloudProfiles[cloudProfile].environment === "staging" && release) throw new Error("Staging cloud profiles are only available in debug APKs");
  if (release && updateAllowLoopbackHttp) throw new Error("--update-allow-loopback-http is only available in debug builds");
  if (install && emulator) throw new Error("Give --install <emulator serial> or --emulator <avd>, not both");
  if (exercise && !install && !emulator) throw new Error("--exercise needs --install <emulator serial> or --emulator <avd>");
  if ((benchmark || receipt) && (!benchmark || !receipt || (!install && !emulator) || exercise || verify || release))
    throw new Error("--benchmark <input> and --receipt <new-file> require an emulator and run without --exercise, --verify or --release");
  if (exercise && release) throw new Error("--exercise drives Grace's page over its debugging socket, which a release build does not open; walk the debug build");
  if (release && (install || emulator) && !Object.values(signing).every((name) => process.env[name]?.trim()))
    throw new Error(`An unsigned release APK cannot be installed; set ${Object.values(signing).join(", ")}`);
  if (install && !(await devices()).includes(install)) throw new Error(`No virtual device ${install} is attached`);
  if (emulator && !avds().includes(emulator)) throw new Error(`No AVD named ${emulator}`);
  const steps = exercise ? Schema.decodeUnknownSync(Schema.NonEmptyArray(Step), { onExcessProperty: "error" })(readJson(path.join(app, "test/device", `${exercise}.json`))) : [];
  const trial = benchmark && receipt ? { input: Schema.decodeUnknownSync(Benchmark, { onExcessProperty: "error" })(readJson(benchmark)), receipt } : undefined;
  if (trial) {
    testOrigin(trial.input.startUrl);
    if (existsSync(trial.receipt)) throw new Error("Benchmark receipt already exists");
  }
  if (billworld !== undefined) {
    if (verify || release || install || exercise || benchmark || receipt || fixtureRun || cloudProfile !== standaloneProfile || !emulator?.startsWith("grace-billworld-")) {
      throw new Error("Use --billworld-passwords CHECKOUT with --emulator grace-billworld-… on a disposable standalone-production AVD");
    }
    mkdirSync(artifacts, { recursive: true });
    const target = await emulatorTarget(emulator);
    const interrupt = new AbortController();
    const cancel = () => interrupt.abort();
    process.on("SIGINT", cancel);
    process.on("SIGTERM", cancel);
    try {
      await Promise.race([adb(["-s", target.serial, "wait-for-device", "shell", 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 1; done'], 600), target.exited]);
      interrupt.signal.throwIfAborted();
      await billworldPasswords(target.serial, billworld, abi, interrupt.signal);
      interrupt.signal.throwIfAborted();
      process.stdout.write("BillWorld sign-in passed through installed Android Autofill without a screen lock. No payment was made.\n");
    } finally {
      process.off("SIGINT", cancel);
      process.off("SIGTERM", cancel);
      target.stop();
    }
  } else if (fixtureRun) writeApkManifest(cloudProfile, path.join(artifacts, "billworld-passwords", fixtureRun), "billworld");
  else if (websiteRun) writeApkManifest(cloudProfile, path.join(artifacts, "website-twins", websiteRun), "website");
  // spec/app/browser.md, "Story: Enter a website and understand loading or failure"
  else if (websiteTwins) {
    androidHome();
    const fixture = stageWebsiteBrowser(websiteTwins, app);
    try {
      buildAndroid({ abi, fixture });
      process.stdout.write(path.join(app, fixture.output, "launcher-debug.apk") + "\n");
    } finally {
      rmSync(path.join(app, fixture.resources), { recursive: true, force: true });
    }
  } else if (verify) writeApkManifest(cloudProfile);
  else {
    buildAndroid({
      release,
      abi,
      cloudProfile,
      versionCodeOverride,
      versionNameOverride,
      updateManifestUrl,
      updateAllowedHosts,
      updateAllowLoopbackHttp,
    });
    const target = install ? attached(install) : emulator && await emulatorTarget(emulator);
    if (target) {
      process.once("exit", (code) => { stopping.abort(); if (code) target.stop(); });
      for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143]] as const) process.once(signal, () => process.exit(code));
      await deliver(target, steps, release, cloudProfile, trial);
    }
  }
}
