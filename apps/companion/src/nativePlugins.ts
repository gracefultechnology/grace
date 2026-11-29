// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/remoteHelp.md, "Launching or upgrading remote screen help requires a fresh biometric step-up and authorized role"; spec/companion/vaultManager.md, "Biometric unlock and verified attestation gate every vault session and password mutation"; spec/companion/notifications.md, "Push payloads carry only opaque categories and hold PHI inside the enclave until device unlock"
import { Capacitor, registerPlugin } from "@capacitor/core";
import {
  MOBILE_FLOOR_ARGON2_PROFILE,
  bytesToHex,
  createCryptoBackend,
  hexToBytes,
  scanForLeakedSecrets,
  sha256Bytes,
  utf8ToBytes,
  type Argon2Profile,
  type CallMedia,
  type CryptoBackend,
  type NativeCryptoDelegate,
  type SecretScanResult,
} from "@repo/shared";
import type { AlertTier, PushChannel } from "../gen/companion__notifications.ts";
import type { RemoteMode } from "../gen/companion__remoteHelp.ts";
import type { AttestationStatus } from "../gen/companion__vaultManager.ts";

export type ActiveViewerMode = Exclude<RemoteMode, "NoRemoteMode">;

export interface GraceVoipPlugin {
  readonly startTrustedCall: (options: {
    readonly callId: string;
    readonly media: CallMedia;
  }) => Promise<{ readonly accepted: boolean; readonly callId: string; readonly channel: "LiveKitBaaSfu" }>;
  readonly answerCall: (options: {
    readonly callId: string;
  }) => Promise<{ readonly connected: boolean; readonly callId: string }>;
  readonly sendRttMessage: (options: {
    readonly callId: string;
    readonly text: string;
  }) => Promise<{ readonly delivered: boolean; readonly seq: number }>;
  readonly startDropIn: (options: {
    readonly callId: string;
    readonly countdownSec: number;
  }) => Promise<{ readonly armed: boolean; readonly countdownSec: number }>;
  readonly endCall: (options: { readonly callId: string }) => Promise<{ readonly ended: boolean }>;
}

export interface GraceRtcPlugin {
  readonly getCapabilities: () => Promise<{ readonly viewerOnly: true; readonly dataChannelClient: true }>;
  readonly openViewerSession: (options: {
    readonly mode: ActiveViewerMode;
    readonly preAuthorized: boolean;
  }) => Promise<{ readonly sessionId: string; readonly viewerOnly: true }>;
  readonly upgradeViewerMode: (options: {
    readonly mode: ActiveViewerMode;
  }) => Promise<{ readonly mode: ActiveViewerMode }>;
  readonly sendPointerCoord: (options: {
    readonly x: number;
    readonly y: number;
    readonly viewportEpoch: number;
  }) => Promise<{ readonly acknowledged: boolean }>;
  readonly sendTakeoverTap: (options: {
    readonly x: number;
    readonly y: number;
    readonly viewportEpoch: number;
  }) => Promise<{ readonly acknowledged: boolean }>;
  readonly stopViewerSession: (options: {
    readonly reason: string;
  }) => Promise<{ readonly stopped: boolean; readonly teardownMs: number }>;
}

export interface GraceVaultPlugin {
  readonly verifyDeviceAttestation: () => Promise<{
    readonly status: AttestationStatus;
    readonly provider: "AppAttest" | "PlayIntegrity" | "WebPreview";
  }>;
  readonly authenticateBiometric: (options: {
    readonly reason: string;
  }) => Promise<{ readonly verified: boolean; readonly verifiedAtEpochSec: number }>;
  readonly sealSecretPayload: (options: {
    readonly itemId: string;
    readonly epoch: number;
    readonly secretPayload: string;
  }) => Promise<{ readonly sealedRef: string; readonly epoch: number }>;
  readonly deriveArgon2Key: (options: {
    readonly passphraseHex: string;
    readonly nonceHex: string;
    readonly memory: number;
    readonly passes: number;
    readonly parallelism: number;
  }) => Promise<{ readonly keyHex: string }>;
}

export interface GraceScannerPlugin {
  readonly scanDocumentText: (options: {
    readonly docId: string;
    readonly extractedText: string;
  }) => Promise<{
    readonly docId: string;
    readonly scan: SecretScanResult;
    readonly ocrResult: "ExtractedUnverified" | "QuarantinedSecret";
  }>;
}

export interface GraceAlertsPlugin {
  readonly dispatchOpaquePush: (options: {
    readonly eventId: string;
    readonly channel: PushChannel;
    readonly category: string;
    readonly criticalFlag: boolean;
    readonly pairedCallId: string;
  }) => Promise<{ readonly delivered: boolean; readonly tierHint: AlertTier | "VoipCall" }>;
  readonly setQuietHours: (options: { readonly active: boolean }) => Promise<{ readonly active: boolean }>;
  readonly fetchUnlockedEnclaveSummary: (options: {
    readonly eventId: string;
  }) => Promise<{ readonly unlocked: boolean; readonly detailRef: string }>;
}

export interface CompanionNativeBridge {
  readonly isNative: boolean;
  readonly voip: GraceVoipPlugin;
  readonly rtc: GraceRtcPlugin;
  readonly vault: GraceVaultPlugin;
  readonly scanner: GraceScannerPlugin;
  readonly alerts: GraceAlertsPlugin;
}

const nativeGraceVoip = registerPlugin<GraceVoipPlugin>("GraceVoip");
const nativeGraceRtc = registerPlugin<GraceRtcPlugin>("GraceRtc");
const nativeGraceVault = registerPlugin<GraceVaultPlugin>("GraceVault");
const nativeGraceScanner = registerPlugin<GraceScannerPlugin>("GraceScanner");
const nativeGraceAlerts = registerPlugin<GraceAlertsPlugin>("GraceAlerts");

function rejectUnavailableNative(plugin: string): Promise<never> {
  return Promise.reject(new Error(`Native plugin ${plugin} is unavailable; refusing insecure fallback`));
}

function createUnavailableVoipPlugin(): GraceVoipPlugin {
  return {
    startTrustedCall: () => rejectUnavailableNative("GraceVoip"),
    answerCall: () => rejectUnavailableNative("GraceVoip"),
    sendRttMessage: () => rejectUnavailableNative("GraceVoip"),
    startDropIn: () => rejectUnavailableNative("GraceVoip"),
    endCall: () => rejectUnavailableNative("GraceVoip"),
  };
}

function createUnavailableRtcPlugin(): GraceRtcPlugin {
  return {
    getCapabilities: () => rejectUnavailableNative("GraceRtc"),
    openViewerSession: () => rejectUnavailableNative("GraceRtc"),
    upgradeViewerMode: () => rejectUnavailableNative("GraceRtc"),
    sendPointerCoord: () => rejectUnavailableNative("GraceRtc"),
    sendTakeoverTap: () => rejectUnavailableNative("GraceRtc"),
    stopViewerSession: () => rejectUnavailableNative("GraceRtc"),
  };
}

function createUnavailableVaultPlugin(): GraceVaultPlugin {
  return {
    verifyDeviceAttestation: () => rejectUnavailableNative("GraceVault"),
    authenticateBiometric: () => rejectUnavailableNative("GraceVault"),
    sealSecretPayload: () => rejectUnavailableNative("GraceVault"),
    deriveArgon2Key: () => rejectUnavailableNative("GraceVault"),
  };
}

function createUnavailableScannerPlugin(): GraceScannerPlugin {
  return {
    scanDocumentText: () => rejectUnavailableNative("GraceScanner"),
  };
}

function createUnavailableAlertsPlugin(): GraceAlertsPlugin {
  return {
    dispatchOpaquePush: () => rejectUnavailableNative("GraceAlerts"),
    setQuietHours: () => rejectUnavailableNative("GraceAlerts"),
    fetchUnlockedEnclaveSummary: () => rejectUnavailableNative("GraceAlerts"),
  };
}

function deriveWebPreviewKeyHex(passphraseHex: string, nonceHex: string, passes: number): string {
  const seed = utf8ToBytes(`grace-companion-kdf-v1:${passphraseHex}:${nonceHex}`);
  let digest = sha256Bytes(seed);
  const rounds = Math.max(3, Math.min(passes, 12));
  for (let i = 0; i < rounds; i++) {
    digest = sha256Bytes(digest);
  }
  return bytesToHex(digest);
}

function createWebFallbackBridge(): CompanionNativeBridge {
  let rttCounter = 0;
  let rtcCounter = 0;
  let sealedCounter = 0;

  return {
    isNative: false,
    voip: {
      startTrustedCall: ({ callId }) =>
        Promise.resolve({ accepted: true, callId, channel: "LiveKitBaaSfu" }),
      answerCall: ({ callId }) => Promise.resolve({ connected: true, callId }),
      sendRttMessage: () => {
        rttCounter += 1;
        return Promise.resolve({ delivered: true, seq: rttCounter });
      },
      startDropIn: ({ countdownSec }) => Promise.resolve({ armed: true, countdownSec }),
      endCall: () => Promise.resolve({ ended: true }),
    },
    rtc: {
      getCapabilities: () => Promise.resolve({ viewerOnly: true, dataChannelClient: true }),
      openViewerSession: () => {
        rtcCounter += 1;
        return Promise.resolve({ sessionId: `rtc-viewer-${rtcCounter}`, viewerOnly: true });
      },
      upgradeViewerMode: ({ mode }) => Promise.resolve({ mode }),
      sendPointerCoord: () => Promise.resolve({ acknowledged: true }),
      sendTakeoverTap: () => Promise.resolve({ acknowledged: true }),
      stopViewerSession: () => Promise.resolve({ stopped: true, teardownMs: 38 }),
    },
    vault: {
      verifyDeviceAttestation: () =>
        Promise.resolve({ status: "AttestationVerified", provider: "WebPreview" }),
      authenticateBiometric: () =>
        Promise.resolve({ verified: true, verifiedAtEpochSec: Math.floor(Date.now() / 1000) }),
      sealSecretPayload: ({ itemId, epoch }) => {
        sealedCounter += 1;
        return Promise.resolve({ sealedRef: `sealed-${itemId}-e${epoch}-${sealedCounter}`, epoch });
      },
      deriveArgon2Key: ({ passphraseHex, nonceHex, passes }) =>
        Promise.resolve({ keyHex: deriveWebPreviewKeyHex(passphraseHex, nonceHex, passes) }),
    },
    scanner: {
      scanDocumentText: ({ docId, extractedText }) => {
        const scan = scanForLeakedSecrets(extractedText);
        return Promise.resolve({
          docId,
          scan,
          ocrResult: scan.secretDetected ? "QuarantinedSecret" : "ExtractedUnverified",
        });
      },
    },
    alerts: {
      dispatchOpaquePush: ({ channel, criticalFlag }) =>
        Promise.resolve({
          delivered: true,
          tierHint:
            channel === "VoipPushKit"
              ? "VoipCall"
              : criticalFlag
                ? "EmergencyCritical"
                : "ClinicalAlert",
        }),
      setQuietHours: ({ active }) => Promise.resolve({ active }),
      fetchUnlockedEnclaveSummary: ({ eventId }) =>
        Promise.resolve({ unlocked: true, detailRef: `enclave-detail-${eventId}` }),
    },
  };
}

/** @throws {never} */
export function createCompanionNativeBridge(native = Capacitor.isNativePlatform()): CompanionNativeBridge {
  if (!native) return createWebFallbackBridge();
  return {
    isNative: true,
    voip: Capacitor.isPluginAvailable("GraceVoip") ? nativeGraceVoip : createUnavailableVoipPlugin(),
    rtc: Capacitor.isPluginAvailable("GraceRtc") ? nativeGraceRtc : createUnavailableRtcPlugin(),
    vault: Capacitor.isPluginAvailable("GraceVault") ? nativeGraceVault : createUnavailableVaultPlugin(),
    scanner: Capacitor.isPluginAvailable("GraceScanner") ? nativeGraceScanner : createUnavailableScannerPlugin(),
    alerts: Capacitor.isPluginAvailable("GraceAlerts") ? nativeGraceAlerts : createUnavailableAlertsPlugin(),
  };
}

function makeVaultCryptoDelegate(bridge: CompanionNativeBridge): NativeCryptoDelegate {
  return {
    async kdf(
      passphrase: Uint8Array | string,
      nonce: Uint8Array,
      profile: Argon2Profile = MOBILE_FLOOR_ARGON2_PROFILE,
    ): Promise<Uint8Array> {
      const passBytes = typeof passphrase === "string" ? utf8ToBytes(passphrase) : passphrase;
      const { keyHex } = await bridge.vault.deriveArgon2Key({
        passphraseHex: bytesToHex(passBytes),
        nonceHex: bytesToHex(nonce),
        memory: profile.memory,
        passes: profile.passes,
        parallelism: profile.parallelism,
      });
      return hexToBytes(keyHex);
    },
  };
}

/** @throws {never} */
export function createCompanionCryptoBackend(bridge: CompanionNativeBridge): CryptoBackend {
  return createCryptoBackend(makeVaultCryptoDelegate(bridge));
}
