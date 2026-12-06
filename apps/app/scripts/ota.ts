// spec/app/updates.md, "Story: Keep Grace and Grace OS up to date safely"
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { Effect, Schema } from "effect";
import * as elizaOs from "@elizaos/os";
import type { UpstreamElizaOsExtensions } from "./eliza-os-upstream.d.ts";

const appRoot = path.resolve(import.meta.dirname, "..");
const channelsPath = path.resolve(appRoot, "aosp/ota-channels.json");
const osExt: UpstreamElizaOsExtensions = elizaOs;

const OtaChannelsSchema = Schema.Struct({
  schemaVersion: Schema.Literal(1),
  apk: Schema.Struct({
    releaseSchema: Schema.NonEmptyString,
    indexSchema: Schema.NonEmptyString,
    variant: Schema.NonEmptyString,
    packageName: Schema.NonEmptyString,
    releaseSignerSha256: Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/)),
    debugSignerSha256: Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/)),
    channels: Schema.Record(
      Schema.String,
      Schema.Struct({
        manifestUrl: Schema.NonEmptyString,
        allowedHosts: Schema.Array(Schema.NonEmptyString),
      }),
    ),
  }),
  os: Schema.Struct({
    schema: Schema.Literal(1),
    targets: Schema.Record(
      Schema.String,
      Schema.Struct({
        product: Schema.NonEmptyString,
        device: Schema.NonEmptyString,
        manifestUrl: Schema.NonEmptyString,
        allowedHosts: Schema.Array(Schema.NonEmptyString),
      }),
    ),
  }),
});

export function loadOtaChannels() {
  return Schema.decodeUnknownSync(OtaChannelsSchema)(JSON.parse(fs.readFileSync(channelsPath, "utf8")));
}

function parseHosts(raw: string | undefined, fallback: readonly string[]): readonly string[] {
  if (!raw) return fallback;
  return raw.split(",").map((entry) => entry.trim()).filter(Boolean);
}

function requireExtension<K extends keyof UpstreamElizaOsExtensions>(name: K): NonNullable<UpstreamElizaOsExtensions[K]> {
  const fn = osExt[name];
  if (!fn) {
    throw new Error(`@elizaos/os export "${String(name)}" is unavailable in this vendor/eliza checkout`);
  }
  return fn;
}

function writeOutput(outFile: string | undefined, value: unknown): void {
  const rendered = `${JSON.stringify(value, null, 2)}\n`;
  if (outFile) {
    fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
    fs.writeFileSync(path.resolve(outFile), rendered);
  } else {
    process.stdout.write(rendered);
  }
}

async function buildApkManifestCommand(argv: string[]): Promise<void> {
  const channels = loadOtaChannels();
  const { values } = parseArgs({
    args: argv,
    options: {
      apk: { type: "string" },
      "apk-url": { type: "string" },
      "version-code": { type: "string" },
      "version-name": { type: "string" },
      channel: { type: "string", default: "stable" },
      schema: { type: "string" },
      variant: { type: "string" },
      signer: { type: "string" },
      "debug-signer": { type: "boolean", default: false },
      hosts: { type: "string" },
      "min-sdk": { type: "string" },
      "release-notes": { type: "string" },
      out: { type: "string" },
      "allow-loopback-http": { type: "boolean", default: false },
    },
  });
  if (!values.apk || !values["apk-url"] || !values["version-code"] || !values["version-name"]) {
    throw new Error("build-apk-manifest requires --apk, --apk-url, --version-code, and --version-name");
  }
  const channelEntry = channels.apk.channels[values.channel ?? "stable"];
  const allowedHosts = parseHosts(values.hosts, channelEntry?.allowedHosts ?? []);
  const signerSha256 = (values.signer ?? (values["debug-signer"] ? channels.apk.debugSignerSha256 : channels.apk.releaseSignerSha256)).toLowerCase();
  const versionCode = Number(values["version-code"]);
  const hashArtifactFile = requireExtension("hashArtifactFile");
  const buildApkReleaseManifest = requireExtension("buildApkReleaseManifest");
  const hashed = await Effect.runPromise(hashArtifactFile(path.resolve(values.apk)));
  const schema = values.schema ?? channels.apk.releaseSchema;
  const variant = values.variant ?? channels.apk.variant;
  const manifest = await Effect.runPromise(
    buildApkReleaseManifest(
      {
        schema,
        variant,
        versionCode,
        versionName: values["version-name"],
        apkUrl: values["apk-url"],
        sha256: hashed.sha256,
        sizeBytes: hashed.sizeBytes,
        signerSha256,
        ...(values["min-sdk"] ? { minSdk: Number(values["min-sdk"]) } : {}),
        publishedAt: new Date().toISOString(),
        ...(values["release-notes"] ? { releaseNotes: values["release-notes"] } : {}),
      },
      {
        allowedHosts,
        pinnedSignerSha256: signerSha256,
        expectedSchema: schema,
        expectedVariant: variant,
        allowLoopbackHttp: values["allow-loopback-http"],
      },
    ),
  );
  writeOutput(values.out, manifest);
}

async function buildOsManifestCommand(argv: string[]): Promise<void> {
  const channels = loadOtaChannels();
  const { values } = parseArgs({
    args: argv,
    options: {
      target: { type: "string", default: "pixel_tablet" },
      ota: { type: "string" },
      url: { type: "string" },
      fingerprint: { type: "string" },
      timestamp: { type: "string" },
      product: { type: "string" },
      device: { type: "string" },
      hosts: { type: "string" },
      out: { type: "string" },
      "allow-loopback-http": { type: "boolean", default: false },
    },
  });
  if (!values.ota || !values.url || !values.fingerprint || !values.timestamp) {
    throw new Error("build-os-manifest requires --ota, --url, --fingerprint, and --timestamp");
  }
  const targetEntry = channels.os.targets[values.target ?? "pixel_tablet"];
  const product = values.product ?? targetEntry?.product;
  const device = values.device ?? targetEntry?.device;
  if (!product || !device) {
    throw new Error(`Unknown OS target "${values.target ?? ""}"; pass --product and --device`);
  }
  const allowedHosts = parseHosts(values.hosts, targetEntry?.allowedHosts ?? []);
  const hashArtifactFile = requireExtension("hashArtifactFile");
  const buildOsOtaManifest = requireExtension("buildOsOtaManifest");
  const hashed = await Effect.runPromise(hashArtifactFile(path.resolve(values.ota)));
  const manifest = await Effect.runPromise(
    buildOsOtaManifest(
      {
        schema: 1,
        product,
        device,
        url: values.url,
        sha256: hashed.sha256,
        sizeBytes: hashed.sizeBytes,
        buildFingerprint: values.fingerprint,
        buildTimestamp: Number(values.timestamp),
      },
      {
        allowedHosts,
        product,
        device,
        allowLoopbackHttp: values["allow-loopback-http"],
      },
    ),
  );
  writeOutput(values.out, manifest);
}

async function verifyOrDoctorCommand(kindMode: "verify" | "doctor", argv: string[]): Promise<void> {
  const channels = loadOtaChannels();
  const { values } = parseArgs({
    args: argv,
    options: {
      kind: { type: "string", default: "apk" },
      channel: { type: "string", default: "stable" },
      target: { type: "string", default: "pixel_tablet" },
      "manifest-url": { type: "string" },
      "os-manifest-url": { type: "string" },
      hosts: { type: "string" },
      schema: { type: "string" },
      variant: { type: "string" },
      signer: { type: "string" },
      "debug-signer": { type: "boolean", default: false },
      product: { type: "string" },
      device: { type: "string" },
      "verify-artifact": { type: "boolean", default: false },
      "check-range": { type: "boolean", default: false },
      "allow-loopback-http": { type: "boolean", default: false },
    },
  });
  const channelEntry = channels.apk.channels[values.channel ?? "stable"];
  const targetEntry = channels.os.targets[values.target ?? "pixel_tablet"];
  const signerSha256 = (values.signer ?? (values["debug-signer"] ? channels.apk.debugSignerSha256 : channels.apk.releaseSignerSha256)).toLowerCase();
  const common = { verifyArtifact: values["verify-artifact"], checkRange: values["check-range"] };
  const buildApkCheck = (manifestUrl: string) => ({
    manifestUrl,
    policy: {
      allowedHosts: parseHosts(values.hosts, channelEntry?.allowedHosts ?? []),
      pinnedSignerSha256: signerSha256,
      expectedSchema: values.schema ?? channels.apk.releaseSchema,
      expectedVariant: values.variant ?? channels.apk.variant,
      allowLoopbackHttp: values["allow-loopback-http"],
    },
    ...common,
  });
  const buildOsCheck = (manifestUrl: string) => ({
    manifestUrl,
    policy: {
      allowedHosts: parseHosts(values.hosts, targetEntry?.allowedHosts ?? []),
      product: values.product ?? targetEntry?.product ?? "",
      device: values.device ?? targetEntry?.device ?? "",
      allowLoopbackHttp: values["allow-loopback-http"],
    },
    ...common,
  });

  if (kindMode === "verify") {
    const report = values.kind === "os"
      ? await Effect.runPromise(requireExtension("verifyOsChannel")(buildOsCheck(values["manifest-url"] ?? values["os-manifest-url"] ?? targetEntry?.manifestUrl ?? "")))
      : await Effect.runPromise(requireExtension("verifyApkChannel")(buildApkCheck(values["manifest-url"] ?? channelEntry?.manifestUrl ?? "")));
    writeOutput(undefined, report);
    if (!report.ok) process.exitCode = 1;
    return;
  }

  const otaDoctor = requireExtension("otaDoctor");
  const apkUrl = values.kind === "os" ? undefined : (values["manifest-url"] ?? channelEntry?.manifestUrl);
  const osUrl = values.kind === "apk" ? values["os-manifest-url"] : (values["os-manifest-url"] ?? values["manifest-url"] ?? targetEntry?.manifestUrl);
  const report = await Effect.runPromise(
    otaDoctor({
      ...(apkUrl ? { apk: buildApkCheck(apkUrl) } : {}),
      ...(osUrl && targetEntry ? { os: buildOsCheck(osUrl) } : {}),
    }),
  );
  writeOutput(undefined, report);
  if (!report.healthy) process.exitCode = 1;
}

async function demoServerCommand(argv: string[]): Promise<void> {
  const channels = loadOtaChannels();
  const { values } = parseArgs({
    args: argv,
    options: {
      apk: { type: "string" },
      "version-code": { type: "string", default: "2000" },
      "version-name": { type: "string", default: "0.2.0" },
      signer: { type: "string" },
      "debug-signer": { type: "boolean", default: true },
      "os-ota": { type: "string" },
      target: { type: "string", default: "pixel_tablet" },
      fingerprint: { type: "string", default: "Grace/grace_tangorpro_tablet/tangorpro:17/CP3A.261005.002.A1/1001:user/release-keys" },
      timestamp: { type: "string", default: "1796515200" },
      "self-check": { type: "boolean", default: false },
    },
  });
  if (!values.apk && !values["os-ota"]) {
    throw new Error("demo-server requires --apk <file> and/or --os-ota <file>");
  }
  const startLocalOtaServer = requireExtension("startLocalOtaServer");
  const signerSha256 = (values.signer ?? (values["debug-signer"] ? channels.apk.debugSignerSha256 : channels.apk.releaseSignerSha256)).toLowerCase();
  const targetEntry = channels.os.targets[values.target ?? "pixel_tablet"];
  const handle = await Effect.runPromise(
    startLocalOtaServer({
      ...(values.apk
        ? {
            apk: {
              schema: channels.apk.releaseSchema,
              variant: channels.apk.variant,
              versionCode: Number(values["version-code"]),
              versionName: values["version-name"] ?? "0.2.0",
              signerSha256,
              bytes: new Uint8Array(fs.readFileSync(path.resolve(values.apk))),
              filename: path.basename(values.apk),
            },
          }
        : {}),
      ...(values["os-ota"] && targetEntry
        ? {
            os: {
              product: targetEntry.product,
              device: targetEntry.device,
              buildFingerprint: values.fingerprint ?? "Grace/grace_tangorpro_tablet/tangorpro:17/CP3A/1001:user/release-keys",
              buildTimestamp: Number(values.timestamp),
              bytes: new Uint8Array(fs.readFileSync(path.resolve(values["os-ota"]))),
              filename: path.basename(values["os-ota"]),
            },
          }
        : {}),
    }),
  );

  if (values["self-check"]) {
    try {
      const otaDoctor = requireExtension("otaDoctor");
      const report = await Effect.runPromise(
        otaDoctor({
          ...(handle.apkManifestUrl
            ? {
                apk: {
                  manifestUrl: handle.apkManifestUrl,
                  policy: {
                    allowedHosts: ["127.0.0.1"],
                    pinnedSignerSha256: signerSha256,
                    expectedSchema: channels.apk.releaseSchema,
                    expectedVariant: channels.apk.variant,
                    allowLoopbackHttp: true,
                  },
                  verifyArtifact: true,
                  checkRange: true,
                },
              }
            : {}),
          ...(handle.osManifestUrl && targetEntry
            ? {
                os: {
                  manifestUrl: handle.osManifestUrl,
                  policy: {
                    allowedHosts: ["127.0.0.1"],
                    product: targetEntry.product,
                    device: targetEntry.device,
                    allowLoopbackHttp: true,
                  },
                  verifyArtifact: true,
                  checkRange: true,
                },
              }
            : {}),
        }),
      );
      writeOutput(undefined, {
        baseUrl: handle.baseUrl,
        apkManifestUrl: handle.apkManifestUrl,
        osManifestUrl: handle.osManifestUrl,
        doctor: report,
      });
      if (!report.healthy) process.exitCode = 1;
    } finally {
      await handle.close();
    }
    return;
  }

  writeOutput(undefined, {
    baseUrl: handle.baseUrl,
    apkManifestUrl: handle.apkManifestUrl,
    osManifestUrl: handle.osManifestUrl,
  });
  await new Promise<void>((resolve) => {
    const stop = () => {
      void handle.close().finally(resolve);
    };
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  });
}

if (import.meta.main) {
  const [command, ...rest] = process.argv.slice(2);
  switch (command) {
    case "build-apk-manifest":
      await buildApkManifestCommand(rest);
      break;
    case "build-os-manifest":
      await buildOsManifestCommand(rest);
      break;
    case "verify-channel":
      await verifyOrDoctorCommand("verify", rest);
      break;
    case "doctor":
      await verifyOrDoctorCommand("doctor", rest);
      break;
    case "demo-server":
      await demoServerCommand(rest);
      break;
    default:
      throw new Error(
        "Usage: ota <build-apk-manifest|build-os-manifest|verify-channel|doctor|demo-server> [options]",
      );
  }
}
