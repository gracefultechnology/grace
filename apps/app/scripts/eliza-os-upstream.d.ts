import type { Effect } from "effect";

export interface UpstreamLauncherAccess {
  readonly listener: string;
  readonly dndAccess: boolean;
  readonly powerSaveExempt: boolean;
}

export interface UpstreamImageProvisioningOverlayOptions {
  readonly mode: "StageProduction" | "StageDevelopment";
  readonly hostValues: string;
  readonly module?: string;
  readonly overlayable?: string;
  readonly resource?: string;
}

export type UpstreamVerifiedBootTarget = "pixel10a" | "pixel10" | "pixel_tablet";

export interface UpstreamStageVerifiedBootOptions {
  readonly target: UpstreamVerifiedBootTarget;
  readonly vendorDirectory: string;
  readonly productName: string;
  readonly stockFirmwareAvbmeta?: string;
  readonly aosp?: string;
}

export interface UpstreamApkReleaseManifest {
  readonly schema: string;
  readonly variant: string;
  readonly versionCode: number;
  readonly versionName: string;
  readonly apkUrl: string;
  readonly sha256: string;
  readonly sizeBytes: number;
  readonly signerSha256: string;
  readonly minSdk?: number;
  readonly publishedAt?: string;
  readonly releaseNotes?: string;
}

export interface UpstreamApkManifestPolicy {
  readonly allowedHosts: readonly string[];
  readonly pinnedSignerSha256: string;
  readonly expectedSchema?: string;
  readonly expectedVariant?: string;
  readonly currentVersionCode?: number;
  readonly allowLoopbackHttp?: boolean;
}

export interface UpstreamOsOtaManifest {
  readonly schema: 1;
  readonly product: string;
  readonly device: string;
  readonly url: string;
  readonly sha256: string;
  readonly sizeBytes: number;
  readonly buildFingerprint: string;
  readonly buildTimestamp: number;
}

export interface UpstreamOsManifestPolicy {
  readonly allowedHosts: readonly string[];
  readonly product: string;
  readonly device: string;
  readonly minBuildTimestamp?: number;
  readonly currentBuildFingerprint?: string;
  readonly allowLoopbackHttp?: boolean;
}

export interface UpstreamChannelVerificationReport<T> {
  readonly ok: boolean;
  readonly manifestUrl: string;
  readonly manifest?: T;
  readonly artifactVerified: boolean;
  readonly rangeSupported?: boolean;
  readonly problems: readonly string[];
}

export interface UpstreamOtaDoctorReport {
  readonly healthy: boolean;
  readonly checks: readonly {
    readonly name: string;
    readonly ok: boolean;
    readonly problems: readonly string[];
  }[];
}

export interface UpstreamLocalOtaServerOptions {
  readonly apk?: {
    readonly schema: string;
    readonly variant: string;
    readonly versionCode: number;
    readonly versionName: string;
    readonly signerSha256: string;
    readonly bytes: Uint8Array;
    readonly filename?: string;
    readonly corruptDigest?: boolean;
  };
  readonly os?: {
    readonly product: string;
    readonly device: string;
    readonly buildFingerprint: string;
    readonly buildTimestamp: number;
    readonly bytes: Uint8Array;
    readonly filename?: string;
    readonly corruptDigest?: boolean;
  };
  readonly ignoreRange?: boolean;
  readonly failStatus?: number;
  readonly redirectArtifactTo?: string;
}

export interface UpstreamLocalOtaServerHandle {
  readonly host: string;
  readonly port: number;
  readonly baseUrl: string;
  readonly apkManifestUrl: string | undefined;
  readonly osManifestUrl: string | undefined;
  readonly apkManifest: UpstreamApkReleaseManifest | undefined;
  readonly osManifest: UpstreamOsOtaManifest | undefined;
  readonly close: () => Promise<void>;
}

export interface UpstreamEnrollmentRequest {
  readonly checkout: string;
  readonly descriptor: string;
  readonly channel: {
    readonly manifestUrl: string;
    readonly hosts: readonly string[];
    readonly product: string;
    readonly device: string;
    readonly otaCertificateSha256: string;
  };
  readonly certificate: string;
  readonly productMakefileSha256: string;
  readonly receipt: string;
  readonly execute: boolean;
  readonly aosp?: string;
}

export interface UpstreamElizaOsExtensions {
  readonly writeLauncherAccess?: (
    output: string,
    packageName: string,
    tree: string,
    access: UpstreamLauncherAccess,
  ) => Effect.Effect<readonly string[], unknown, unknown>;
  readonly writeImageCapability?: (
    output: string,
    packageName: string,
  ) => Effect.Effect<readonly string[], unknown, unknown>;
  readonly writeImageProvisioningOverlay?: (
    output: string,
    packageName: string,
    options: UpstreamImageProvisioningOverlayOptions,
  ) => Effect.Effect<readonly string[], unknown, unknown>;
  readonly writeDefaultLocationMode?: (
    output: string,
    mode?: number,
  ) => Effect.Effect<readonly string[], unknown, unknown>;
  readonly stageVerifiedBoot?: (
    sourceRoot: string,
    features: string,
    options: UpstreamStageVerifiedBootOptions,
  ) => Effect.Effect<{ readonly target: UpstreamVerifiedBootTarget; readonly codename: string; readonly written: readonly string[] }, unknown, unknown>;
  readonly enrollUpdater?: (
    request: UpstreamEnrollmentRequest,
  ) => Effect.Effect<unknown, unknown, unknown>;
  readonly buildApkReleaseManifest?: (
    input: UpstreamApkReleaseManifest,
    policy: UpstreamApkManifestPolicy,
  ) => Effect.Effect<UpstreamApkReleaseManifest, unknown>;
  readonly buildOsOtaManifest?: (
    input: UpstreamOsOtaManifest,
    policy: UpstreamOsManifestPolicy,
  ) => Effect.Effect<UpstreamOsOtaManifest, unknown>;
  readonly hashArtifactFile?: (
    filePath: string,
  ) => Effect.Effect<{ readonly sha256: string; readonly sizeBytes: number }, unknown>;
  readonly verifyApkChannel?: (options: {
    readonly manifestUrl: string;
    readonly policy: UpstreamApkManifestPolicy;
    readonly verifyArtifact?: boolean;
    readonly checkRange?: boolean;
    readonly timeoutMs?: number;
  }) => Effect.Effect<UpstreamChannelVerificationReport<UpstreamApkReleaseManifest>, unknown>;
  readonly verifyOsChannel?: (options: {
    readonly manifestUrl: string;
    readonly policy: UpstreamOsManifestPolicy;
    readonly verifyArtifact?: boolean;
    readonly checkRange?: boolean;
    readonly timeoutMs?: number;
  }) => Effect.Effect<UpstreamChannelVerificationReport<UpstreamOsOtaManifest>, unknown>;
  readonly otaDoctor?: (options: {
    readonly apk?: {
      readonly manifestUrl: string;
      readonly policy: UpstreamApkManifestPolicy;
      readonly verifyArtifact?: boolean;
      readonly checkRange?: boolean;
      readonly timeoutMs?: number;
    };
    readonly os?: {
      readonly manifestUrl: string;
      readonly policy: UpstreamOsManifestPolicy;
      readonly verifyArtifact?: boolean;
      readonly checkRange?: boolean;
      readonly timeoutMs?: number;
    };
  }) => Effect.Effect<UpstreamOtaDoctorReport, unknown>;
  readonly startLocalOtaServer?: (
    options: UpstreamLocalOtaServerOptions,
  ) => Effect.Effect<UpstreamLocalOtaServerHandle, unknown>;
}
