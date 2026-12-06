// spec/app/updates.md, "Story: Keep Grace and Grace OS up to date safely"
import fs from "node:fs";
import path from "node:path";
import { createHash, X509Certificate } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import os from "node:os";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { Effect, type Layer, Schema } from "effect";
import * as elizaOs from "@elizaos/os";
import { isAndroidExecutableForAbi } from "@elizaos/os/android/android-runtime-inventory.mjs";
import { createDevelopmentLauncherDescriptor, stageLauncher, validateDescriptor } from "@elizaos/os/aosp/stage-launcher-overlay.ts";
import { buildTool as tool, checkedApk, identity as capacitor, readApkEntries, readApkSignerDigest, releaseSignerSha256 } from "./android.ts";
import { loadOtaChannels } from "./ota.ts";
import type { UpstreamElizaOsExtensions, UpstreamVerifiedBootTarget } from "./eliza-os-upstream.d.ts";

const { appId, appName } = capacitor;
const identity = { brand: appName.toLowerCase(), moduleName: appName, packageName: appId };
const appRoot = path.resolve(import.meta.dirname, "..");
const productDir = path.resolve(appRoot, "aosp");
const upstreamAospDir = path.resolve(appRoot, "../../vendor/eliza/packages/os/aosp");
const defaultStagedRoot = path.resolve(appRoot, "artifacts/aosp");
const capabilitiesValuesPath = path.resolve(appRoot, "android/res/values/aosp-capabilities.xml");

const GRACE_DEFAULT_PERMISSIONS = [
  "android.permission.POST_NOTIFICATIONS",
  "android.permission.RECORD_AUDIO",
  "android.permission.CAMERA",
  "android.permission.ACCESS_COARSE_LOCATION",
  "android.permission.ACCESS_FINE_LOCATION",
];
const GRACE_PRIVILEGED_PERMISSIONS = ["android.permission.INSTALL_SELF_UPDATES"];

const TargetName = Schema.Literals(["cuttlefish_x86_64", "cuttlefish_arm64", "pixel10a", "pixel10", "pixel_tablet"]);
type TargetName = typeof TargetName.Type;

interface TargetConfig {
  readonly target: TargetName;
  readonly abi: "x86_64" | "arm64-v8a";
  readonly device: string;
  readonly productName: string;
  readonly model: string;
  readonly releaseConfig: string;
  readonly characteristics: "tablet" | "phone";
  readonly isPixel: boolean;
  readonly descriptorFile: string;
  readonly cuttlefishBase?: string;
}

const TARGETS: Readonly<Record<TargetName, TargetConfig>> = {
  cuttlefish_x86_64: {
    target: "cuttlefish_x86_64",
    abi: "x86_64",
    device: "vsoc_x86_64_only",
    productName: "grace_cf_x86_64_tablet",
    model: "Grace Cuttlefish x86_64 tablet",
    releaseConfig: "cp2a",
    characteristics: "tablet",
    isPixel: false,
    descriptorFile: "cuttlefish.json",
    cuttlefishBase: "device/google/cuttlefish/vsoc_x86_64_only/phone/aosp_cf.mk",
  },
  cuttlefish_arm64: {
    target: "cuttlefish_arm64",
    abi: "arm64-v8a",
    device: "vsoc_arm64",
    productName: "grace_cf_arm64_tablet",
    model: "Grace Cuttlefish arm64 tablet",
    releaseConfig: "cp2a",
    characteristics: "tablet",
    isPixel: false,
    descriptorFile: "cuttlefish.json",
    cuttlefishBase: "device/google/cuttlefish/vsoc_arm64/phone/aosp_cf.mk",
  },
  pixel10a: {
    target: "pixel10a",
    abi: "arm64-v8a",
    device: "stallion",
    productName: "grace_stallion_phone",
    model: "Grace Pixel 10a",
    releaseConfig: "cp3a",
    characteristics: "phone",
    isPixel: true,
    descriptorFile: "pixel10a.json",
  },
  pixel10: {
    target: "pixel10",
    abi: "arm64-v8a",
    device: "frankel",
    productName: "grace_frankel_phone",
    model: "Grace Pixel 10",
    releaseConfig: "cp3a",
    characteristics: "phone",
    isPixel: true,
    descriptorFile: "pixel10.json",
  },
  pixel_tablet: {
    target: "pixel_tablet",
    abi: "arm64-v8a",
    device: "tangorpro",
    productName: "grace_tangorpro_tablet",
    model: "Grace Pixel Tablet",
    releaseConfig: "cp3a",
    characteristics: "tablet",
    isPixel: true,
    descriptorFile: "pixel-tablet.json",
  },
};

const chromium = {
  packageName: "org.chromium.chrome",
  versionCode: "807200079",
  versionName: "156.0.8072.0",
  sha256: "750b839d8b7fd3dd3ca43268cc5a8c4ac3ab57ae051a2b1b2814984f5b8c9cc1",
  signerSha256: "32a2fc74d731105859e5a85df16d95f102d85b22099b8064c5d8915c61dad1e0",
};

const Arguments = Schema.Struct({
  apk: Schema.NonEmptyString,
  target: Schema.optional(TargetName),
  browser: Schema.optional(Schema.NonEmptyString),
  development: Schema.Boolean,
  output: Schema.optional(Schema.NonEmptyString),
  channel: Schema.optional(Schema.NonEmptyString),
  "ota-manifest": Schema.optional(Schema.NonEmptyString),
  "ota-hosts": Schema.optional(Schema.NonEmptyString),
  "ota-cert": Schema.optional(Schema.NonEmptyString),
  "ota-enabled": Schema.Boolean,
  "aosp-source": Schema.optional(Schema.NonEmptyString),
});

const osExt: UpstreamElizaOsExtensions = elizaOs;

async function loadNodeServicesLayer(): Promise<Layer.Layer<unknown>> {
  const upstreamPkg = path.resolve(appRoot, "../../vendor/eliza/packages/os/package.json");
  const resolver = createRequire(pathToFileURL(upstreamPkg).href);
  const modPath = resolver.resolve("@effect/platform-node/NodeServices");
  const mod = (await import(pathToFileURL(modPath).href)) as { readonly layer: Layer.Layer<unknown> };
  return mod.layer;
}

async function runWithNodeServices<A>(eff: Effect.Effect<A, unknown, unknown>, nodeLayer: Layer.Layer<unknown>): Promise<A> {
  return Effect.runPromise(Effect.provide(eff, nodeLayer));
}

function copyTreeFiltered(source: string, destination: string, transform?: (relPath: string, content: string) => { path: string; content: string }): void {
  fs.mkdirSync(destination, { recursive: true });
  for (const entry of fs.readdirSync(source, { recursive: true, encoding: "utf8" }).sort()) {
    const srcPath = path.join(source, entry);
    const stat = fs.lstatSync(srcPath);
    if (stat.isDirectory()) continue;
    const rel = entry.split(path.sep).join("/");
    if (rel.startsWith("verified-boot/")) continue;
    const raw = fs.readFileSync(srcPath);
    if (transform) {
      const rendered = transform(rel, raw.toString("utf8"));
      const dstPath = path.join(destination, ...rendered.path.split("/"));
      fs.mkdirSync(path.dirname(dstPath), { recursive: true });
      fs.writeFileSync(dstPath, rendered.content, { mode: stat.mode & 0o777 });
    } else {
      const dstPath = path.join(destination, entry);
      fs.mkdirSync(path.dirname(dstPath), { recursive: true });
      fs.writeFileSync(dstPath, raw, { mode: stat.mode & 0o777 });
    }
  }
}

function stagePixelDeviceTree(target: TargetConfig, pending: string): void {
  const source = path.join(upstreamAospDir, "devices", target.target);
  if (!fs.existsSync(source)) throw new Error(`Missing upstream Pixel device tree for ${target.target}`);
  const dest = path.join(pending, target.device);
  const pixelModule = "GracePixelConfig";
  const pixelPkg = "technology.graceful.grace.pixelconfig";
  const pixelMime = "vnd.android.cursor.dir/vnd.grace.pixel-flags";
  copyTreeFiltered(source, dest, (rel, content) => {
    let rendered = content
      .replaceAll("@VENDOR_DIRECTORY@", identity.brand)
      .replaceAll("@PIXEL_CONFIG_MODULE@", pixelModule);
    if (rel.startsWith("vendor-config/")) {
      rendered = rendered
        .replaceAll("PixelConfig", pixelModule)
        .replaceAll("ai.eliza.hardware.pixelconfig", pixelPkg)
        .replaceAll("vnd.android.cursor.dir/vnd.eliza.pixel-flags", pixelMime);
    }
    const nextPath = rel.replace("src/ai/eliza/hardware/pixelconfig/", `src/${pixelPkg.replaceAll(".", "/")}/`);
    return { path: nextPath, content: rendered };
  });
}

function stageVerifiedBootTemplates(target: TargetConfig, pending: string): readonly string[] {
  const templateDir = path.join(upstreamAospDir, "devices", target.target, "verified-boot");
  if (!fs.existsSync(templateDir)) return [];
  const dest = path.join(pending, "verified-boot");
  fs.mkdirSync(dest, { recursive: true });
  const written: string[] = [];
  for (const name of ["BoardConfig.mk", "Android.mk"]) {
    const file = path.join(templateDir, name);
    if (!fs.existsSync(file)) continue;
    const rendered = fs.readFileSync(file, "utf8")
      .replaceAll("@VENDOR_DIRECTORY@", identity.brand)
      .replaceAll("@PRODUCT_NAME@", target.productName);
    fs.writeFileSync(path.join(dest, name), rendered);
    written.push(`verified-boot/${name}`);
  }
  const avbmeta = path.join(templateDir, "stock-firmware.avbmeta");
  if (fs.existsSync(avbmeta)) {
    fs.copyFileSync(avbmeta, path.join(dest, "stock-firmware.avbmeta"));
    written.push("verified-boot/stock-firmware.avbmeta");
  }
  fs.appendFileSync(
    path.join(pending, "product.mk"),
    `\nPRODUCT_ALLOWED_ANDROIDMK_FILES += vendor/${identity.brand}/verified-boot/Android.mk\n`,
  );
  return written;
}

function renderProductMakefile(target: TargetConfig, options: { readonly hasBrowser: boolean; readonly hasSystemUpdater: boolean }): string {
  const characteristics = target.characteristics === "tablet" ? "tablet,nosdcard" : "nosdcard";
  const lines = [
    target.isPixel
      ? `USE_STOCK_KERNEL := true\n$(call inherit-product, vendor/google_devices/${target.device}/${target.device}.mk)`
      : `$(call inherit-product, ${target.cuttlefishBase ?? ""})`,
    `$(call inherit-product, vendor/${identity.brand}/product.mk)`,
    ...(options.hasBrowser ? [`$(call inherit-product, vendor/${identity.brand}/browser/browser.mk)`] : []),
    `PRODUCT_NAME := ${target.productName}`,
    `PRODUCT_DEVICE := ${target.device}`,
    `PRODUCT_BRAND := ${appName}`,
    `PRODUCT_MANUFACTURER := ${appName}`,
    `PRODUCT_MODEL := ${target.model}`,
    `PRODUCT_CHARACTERISTICS := ${characteristics}`,
    `PRODUCT_PACKAGE_OVERLAYS += vendor/${identity.brand}/overlay`,
    `PRODUCT_PRODUCT_PROPERTIES += persist.sys.timezone=America/New_York`,
    ...(target.isPixel ? [] : ["PRODUCT_VIRTUAL_AB_COMPRESSION_METHOD := lz4"]),
    ...(options.hasSystemUpdater ? [`$(call inherit-product, vendor/${identity.brand}/system-updater/product.mk)`] : []),
  ];
  return `${lines.join("\n")}\n`;
}

function renderAndroidProducts(target: TargetConfig): string {
  return [
    `PRODUCT_MAKEFILES := $(LOCAL_DIR)/${target.productName}.mk`,
    "COMMON_LUNCH_CHOICES := \\",
    `    ${target.productName}-${target.releaseConfig}-userdebug \\`,
    `    ${target.productName}-${target.releaseConfig}-user`,
    "",
  ].join("\n");
}

function writePowerSaveFallback(pending: string): void {
  const file = `launcher-access-${appId}.xml`;
  const dir = path.join(pending, "launcher-access/sysconfig");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, file),
    `<?xml version="1.0" encoding="utf-8"?>\n<config>\n    <allow-in-power-save package="${appId}" />\n</config>\n`,
  );
  fs.appendFileSync(
    path.join(pending, "product.mk"),
    `\nlauncher_access_dir := $(patsubst %/,%,$(dir $(lastword $(filter %/product.mk,$(MAKEFILE_LIST)))))/launcher-access\nPRODUCT_COPY_FILES += $(launcher_access_dir)/sysconfig/${file}:$(TARGET_COPY_OUT_PRODUCT)/etc/sysconfig/${file}\n`,
  );
}

function writeImageCapabilityFallback(pending: string): void {
  const feature = `${appId}.aosp_image`;
  const dir = path.join(pending, "image-capability");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, `${feature}.xml`),
    `<?xml version="1.0" encoding="utf-8"?>\n<permissions>\n    <feature name="${feature}" version="1" />\n</permissions>\n`,
  );
  fs.appendFileSync(
    path.join(pending, "product.mk"),
    `\nimage_capability_dir := $(patsubst %/,%,$(dir $(lastword $(filter %/product.mk,$(MAKEFILE_LIST)))))/image-capability\nPRODUCT_COPY_FILES += $(image_capability_dir)/${feature}.xml:$(TARGET_COPY_OUT_PRODUCT)/etc/permissions/${feature}.xml\n`,
  );
}

function writeImageProvisioningFallback(pending: string): void {
  const dir = path.join(pending, "image-capabilities");
  fs.mkdirSync(path.join(dir, "res/values"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, "Android.bp"),
    `runtime_resource_overlay {\n    name: "GraceImageProvisioningOverlay",\n    product_specific: true,\n    sdk_version: "current",\n}\n`,
  );
  fs.writeFileSync(
    path.join(dir, "AndroidManifest.xml"),
    `<?xml version="1.0" encoding="utf-8"?>\n<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="${appId}.imagecapabilities">\n    <overlay android:targetPackage="${appId}" android:targetName="GraceAospImageCapability" android:isStatic="true" android:priority="10" />\n    <application android:hasCode="false" />\n</manifest>\n`,
  );
  fs.writeFileSync(
    path.join(dir, "res/values/capabilities.xml"),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources><bool name="grace_aosp_image_capability">true</bool></resources>\n`,
  );
  fs.appendFileSync(path.join(pending, "product.mk"), "\nPRODUCT_PACKAGES += GraceImageProvisioningOverlay\n");
}

function writeLocationDefaultFallback(pending: string): void {
  const dir = path.join(pending, "location-defaults/overlay/frameworks/base/packages/SettingsProvider/res/values");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "defaults.xml"),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <integer name="def_location_mode">3</integer>\n</resources>\n`,
  );
  fs.appendFileSync(
    path.join(pending, "product.mk"),
    "\nlocation_defaults_dir := $(patsubst %/,%,$(dir $(lastword $(filter %/product.mk,$(MAKEFILE_LIST)))))/location-defaults\nPRODUCT_PACKAGE_OVERLAYS += $(location_defaults_dir)/overlay\n",
  );
}

async function run(): Promise<void> {
  const { values } = parseArgs({
    options: {
      apk: { type: "string" },
      target: { type: "string" },
      browser: { type: "string" },
      development: { type: "boolean", default: false },
      output: { type: "string" },
      channel: { type: "string" },
      "ota-manifest": { type: "string" },
      "ota-hosts": { type: "string" },
      "ota-cert": { type: "string" },
      "ota-enabled": { type: "boolean", default: false },
      "aosp-source": { type: "string" },
    },
  });
  const args = Schema.decodeUnknownSync(Arguments, { onExcessProperty: "error" })(values);
  const target = TARGETS[args.target ?? "cuttlefish_x86_64"];
  const apkSha256 = checkedApk(args.apk);

  const requiredRuntime = `lib/${target.abi}/libeliza_node.so`;
  const nodeRuntimes = readApkEntries(args.apk).filter((entry: string) => /^lib\/[^/]+\/libeliza_node\.so$/.test(entry));
  if (!nodeRuntimes.includes(requiredRuntime)) {
    throw new Error(`The ${target.target} launcher requires ${requiredRuntime}, found ${nodeRuntimes.join(", ") || "none"}`);
  }
  const executable = execFileSync("unzip", ["-p", args.apk, requiredRuntime], { maxBuffer: 256 * 1024 * 1024 });
  if (!isAndroidExecutableForAbi(executable, target.abi)) {
    throw new Error(`The Eliza Node executable in ${args.apk} is not a valid ${target.abi} Android binary`);
  }

  const pin = args.development
    ? createDevelopmentLauncherDescriptor({ identity, apk: args.apk, apksigner: tool("apksigner"), development: args.development })
    : { schemaVersion: 1 as const, ...identity, apkSha256, certificateSha256: releaseSignerSha256() };
  const descriptor = validateDescriptor({
    ...pin,
    partition: "product",
    defaultPermissions: GRACE_DEFAULT_PERMISSIONS,
    privilegedPermissions: GRACE_PRIVILEGED_PERMISSIONS,
  });

  const stagedRoot = args.output ? path.resolve(args.output) : defaultStagedRoot;
  const output = path.join(stagedRoot, `grace-${target.target}-${descriptor.apkSha256.slice(0, 12)}`);
  const pending = path.join(stagedRoot, `pending-${target.target}`);
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "grace-aosp-"));
  const nodeLayer = await loadNodeServicesLayer();
  let verifiedBootFiles: readonly string[] = [];
  let otaEnrolled = false;

  try {
    fs.rmSync(pending, { recursive: true, force: true });
    fs.rmSync(output, { recursive: true, force: true });
    fs.mkdirSync(stagedRoot, { recursive: true });
    fs.writeFileSync(path.join(scratch, "launcher.json"), JSON.stringify(descriptor));

    stageLauncher({
      descriptor: path.join(scratch, "launcher.json"),
      apk: args.apk,
      output: pending,
      aapt: tool("aapt"),
      apksigner: tool("apksigner"),
      development: args.development,
      nativeAbi: target.abi,
      nativeInstall: "soong",
      provisioning: { assistant: false },
    });

    const manifestTree = execFileSync(tool("aapt"), ["dump", "xmltree", path.join(pending, "Launcher.apk"), "AndroidManifest.xml"], { encoding: "utf8" });

    if (osExt.writeLauncherAccess) {
      await runWithNodeServices(
        osExt.writeLauncherAccess(pending, appId, manifestTree, { listener: "", dndAccess: false, powerSaveExempt: true }),
        nodeLayer,
      );
    } else {
      writePowerSaveFallback(pending);
    }

    if (osExt.writeImageCapability) {
      await runWithNodeServices(osExt.writeImageCapability(pending, appId), nodeLayer);
    } else {
      writeImageCapabilityFallback(pending);
    }

    if (osExt.writeDefaultLocationMode) {
      await runWithNodeServices(osExt.writeDefaultLocationMode(pending, 3), nodeLayer);
    } else {
      writeLocationDefaultFallback(pending);
    }

    if (!args.development) {
      const hostValues = fs.readFileSync(capabilitiesValuesPath, "utf8");
      if (osExt.writeImageProvisioningOverlay) {
        await runWithNodeServices(
          osExt.writeImageProvisioningOverlay(pending, appId, {
            mode: "StageProduction",
            hostValues,
            module: "GraceImageProvisioningOverlay",
            overlayable: "GraceAospImageCapability",
            resource: "grace_aosp_image_capability",
          }),
          nodeLayer,
        );
      } else {
        writeImageProvisioningFallback(pending);
      }
    }

    const hasBrowser = args.browser !== undefined;
    if (args.browser !== undefined) {
      const browserDir = path.join(pending, "browser");
      fs.mkdirSync(browserDir);
      if (!fs.lstatSync(args.browser).isFile()) throw new Error("The Chromium APK must be a regular file");
      const browserApk = path.join(browserDir, "Chromium.apk");
      fs.copyFileSync(args.browser, browserApk);
      if (createHash("sha256").update(fs.readFileSync(browserApk)).digest("hex") !== chromium.sha256) {
        throw new Error("The Chromium APK differs from the reviewed x86_64 build");
      }
      const badging = execFileSync(tool("aapt"), ["dump", "badging", browserApk], { encoding: "utf8" });
      const expected = `package: name='${chromium.packageName}' versionCode='${chromium.versionCode}' versionName='${chromium.versionName}'`;
      if (!badging.startsWith(expected) || readApkSignerDigest(browserApk, tool("apksigner")) !== chromium.signerSha256) {
        throw new Error("The browser package, version or signer differs from the reviewed Chromium build");
      }
      fs.writeFileSync(
        path.join(browserDir, "Android.bp"),
        `android_app_import {\n    name: "GraceChromium",\n    apk: "Chromium.apk",\n    presigned: true,\n    preprocessed: true,\n    product_specific: true,\n    dex_preopt: { enabled: false },\n}\n`,
      );
      fs.writeFileSync(path.join(browserDir, "browser.mk"), "PRODUCT_PACKAGES_DEBUG += GraceChromium\n");
    }

    fs.cpSync(path.join(productDir, "overlay"), path.join(pending, "overlay"), { recursive: true });
    fs.copyFileSync(path.join(productDir, target.descriptorFile), path.join(pending, "product-descriptor.json"));

    if (target.isPixel) {
      stagePixelDeviceTree(target, pending);
      if (args["aosp-source"] && osExt.stageVerifiedBoot) {
        const vb = await runWithNodeServices(
          osExt.stageVerifiedBoot(args["aosp-source"], pending, {
            target: target.target as UpstreamVerifiedBootTarget,
            vendorDirectory: identity.brand,
            productName: target.productName,
            aosp: upstreamAospDir,
          }),
          nodeLayer,
        );
        verifiedBootFiles = vb.written;
      } else {
        verifiedBootFiles = stageVerifiedBootTemplates(target, pending);
      }
      const updaterSource = path.join(upstreamAospDir, "system-updater");
      if (fs.existsSync(updaterSource)) {
        fs.cpSync(updaterSource, path.join(pending, "system-updater"), { recursive: true });
      }
    }

    fs.writeFileSync(
      path.join(pending, `${target.productName}.mk`),
      renderProductMakefile(target, { hasBrowser, hasSystemUpdater: target.isPixel }),
    );
    fs.writeFileSync(path.join(pending, "AndroidProducts.mk"), renderAndroidProducts(target));

    if (target.isPixel && (args["ota-enabled"] || args["ota-manifest"] !== undefined || args["ota-cert"] !== undefined)) {
      if (!args["ota-cert"]) throw new Error("OS OTA enrollment requires --ota-cert <releasekey.x509.pem>");
      const channels = loadOtaChannels();
      const targetChannel = channels.os.targets[target.target];
      if (!targetChannel) throw new Error(`No OS OTA channel entry for ${target.target}`);
      const manifestUrl = args["ota-manifest"] ?? targetChannel.manifestUrl;
      const hosts = args["ota-hosts"]
        ? args["ota-hosts"].split(",").map((host) => host.trim()).filter(Boolean)
        : [...targetChannel.allowedHosts];
      const certBytes = fs.readFileSync(args["ota-cert"]);
      const certSha256 = new X509Certificate(certBytes).fingerprint256.replaceAll(":", "").toLowerCase();
      if (!osExt.enrollUpdater) throw new Error("enrollUpdater is unavailable in this @elizaos/os checkout");
      const enrollCheckout = path.join(scratch, "enroll-checkout");
      const enrollVendor = path.join(enrollCheckout, "vendor", identity.brand);
      fs.mkdirSync(path.dirname(enrollVendor), { recursive: true });
      fs.cpSync(pending, enrollVendor, { recursive: true });
      const makefilePath = path.join(enrollVendor, `${target.productName}.mk`);
      const makefileSha = createHash("sha256").update(fs.readFileSync(makefilePath)).digest("hex");
      const receiptPath = path.join(enrollVendor, "system-update-enrollment-receipt.json");
      await runWithNodeServices(
        osExt.enrollUpdater({
          checkout: enrollCheckout,
          descriptor: path.join(productDir, target.descriptorFile),
          channel: {
            manifestUrl,
            hosts,
            product: target.productName,
            device: target.device,
            otaCertificateSha256: certSha256,
          },
          certificate: path.resolve(args["ota-cert"]),
          productMakefileSha256: makefileSha,
          receipt: receiptPath,
          execute: true,
          aosp: upstreamAospDir,
        }),
        nodeLayer,
      );
      fs.cpSync(path.join(enrollVendor, "system-update-enrollment"), path.join(pending, "system-update-enrollment"), { recursive: true });
      fs.copyFileSync(makefilePath, path.join(pending, `${target.productName}.mk`));
      fs.copyFileSync(receiptPath, path.join(pending, "system-update-enrollment-receipt.json"));
      otaEnrolled = true;
    }

    const summary = {
      schemaVersion: 1,
      target: target.target,
      productName: target.productName,
      device: target.device,
      abi: target.abi,
      characteristics: target.characteristics,
      development: args.development,
      installDirectory: `/product/priv-app/${identity.moduleName}`,
      defaultPermissions: GRACE_DEFAULT_PERMISSIONS,
      privilegedPermissions: GRACE_PRIVILEGED_PERMISSIONS,
      powerSaveExempt: true,
      locationMode: 3,
      imageCapabilityFeature: `${appId}.aosp_image`,
      imageProvisioningOverlay: !args.development,
      systemUpdater: target.isPixel,
      otaEnrolled,
      verifiedBootFiles,
      channel: args.channel ?? null,
    };
    fs.writeFileSync(path.join(pending, "staging-summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
    fs.renameSync(pending, output);
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
    fs.rmSync(pending, { recursive: true, force: true });
  }

  const listing = fs.readdirSync(output, { recursive: true, encoding: "utf8" })
    .filter((file) => fs.statSync(path.join(output, file)).isFile())
    .sort();
  process.stdout.write(
    `${output}\n${listing.map((file) => `  ${file} ${fs.statSync(path.join(output, file)).size}`).join("\n")}\nTarget ${target.target} (${target.productName}, ${target.abi}, ${target.characteristics}, /product/priv-app/${identity.moduleName})\n`,
  );
}

await run();
