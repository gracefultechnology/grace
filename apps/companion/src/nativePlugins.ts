// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/remoteHelp.md, "Taking control needs a fresh biometric check, and every help mode stays within both role and access"; spec/companion/vaultManager.md, "Biometric unlock and verified attestation gate every vault session and password mutation"; spec/companion/notifications.md, "Push payloads carry only opaque categories and hold PHI inside the enclave until device unlock"
import { Capacitor, registerPlugin } from "@capacitor/core";
import {
  MOBILE_FLOOR_ARGON2_PROFILE,
  bytesToHex,
  createCryptoBackend,
  hexToBytes,
  utf8ToBytes,
  type Argon2Profile,
  type CryptoBackend,
  type NativeCryptoDelegate,
} from "@repo/shared";
import type { RemoteMode } from "../gen/companion__remoteHelp.ts";
import type { AttestationStatus } from "../gen/companion__vaultManager.ts";

export type ActiveViewerMode = Exclude<RemoteMode, "NoRemoteMode">;

export type CallMedia = "VoiceOnly" | "VideoCall";

export interface GraceVoipPlugin {
  readonly startTrustedCall: (options: {
    readonly callId: string;
    readonly media: CallMedia;
  }) => Promise<{ readonly accepted: boolean; readonly callId: string; readonly channel: "LiveKitBaaSfu" }>;
  readonly sendRttMessage: (options: {
    readonly callId: string;
    readonly text: string;
  }) => Promise<{ readonly delivered: boolean; readonly seq: number }>;
  readonly endCall: (options: { readonly callId: string }) => Promise<{ readonly ended: boolean }>;
}

export interface GraceRtcPlugin {
  readonly getCapabilities: () => Promise<{ readonly viewerOnly: true; readonly dataChannelClient: true }>;
  readonly openViewerSession: (options: {
    readonly mode: ActiveViewerMode;
  }) => Promise<{ readonly sessionId: string; readonly viewerOnly: true }>;
  readonly stopViewerSession: (options: {
    readonly reason: string;
  }) => Promise<{ readonly stopped: boolean; readonly teardownMs: number }>;
}

export interface GraceVaultPlugin {
  readonly verifyDeviceAttestation: () => Promise<{
    readonly status: AttestationStatus;
    readonly provider: "AppAttest" | "PlayIntegrity";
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
  readonly scanDocument: (options: { readonly docId: string }) => Promise<{
    readonly docId: string;
    readonly ocrResult: "ExtractedUnverified" | "QuarantinedSecret";
  }>;
}

export interface GraceAlertsPlugin {
  readonly setQuietHours: (options: { readonly active: boolean }) => Promise<{ readonly active: boolean }>;
}

export interface CompanionNativeBridge {
  readonly voip: GraceVoipPlugin;
  readonly rtc: GraceRtcPlugin;
  readonly vault: GraceVaultPlugin;
  readonly scanner: GraceScannerPlugin;
  readonly alerts: GraceAlertsPlugin;
}

export class NativePluginUnavailable extends Error {
  override readonly name = "NativePluginUnavailable";

  constructor(plugin: string) {
    super(`Native plugin ${plugin} is unavailable; refusing insecure fallback`);
  }
}

function unavailable<P extends object>(plugin: string, registered: P): P {
  return new Proxy(registered, {
    get: () => () => Promise.reject(new NativePluginUnavailable(plugin)),
  });
}

const registeredPlugins = {
  voip: registerPlugin<GraceVoipPlugin>("GraceVoip"),
  rtc: registerPlugin<GraceRtcPlugin>("GraceRtc"),
  vault: registerPlugin<GraceVaultPlugin>("GraceVault"),
  scanner: registerPlugin<GraceScannerPlugin>("GraceScanner"),
  alerts: registerPlugin<GraceAlertsPlugin>("GraceAlerts"),
};

/** @throws {never} */
export function createCompanionNativeBridge(native = Capacitor.isNativePlatform()): CompanionNativeBridge {
  const available = <P extends object>(name: string, registered: P): P =>
    native && Capacitor.isPluginAvailable(name) ? registered : unavailable(name, registered);
  return {
    voip: available("GraceVoip", registeredPlugins.voip),
    rtc: available("GraceRtc", registeredPlugins.rtc),
    vault: available("GraceVault", registeredPlugins.vault),
    scanner: available("GraceScanner", registeredPlugins.scanner),
    alerts: available("GraceAlerts", registeredPlugins.alerts),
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
