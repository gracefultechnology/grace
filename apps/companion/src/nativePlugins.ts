// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/index.md, "Calling, photo and notification permission bridge calls are declared as checked NativeCall instances"; spec/companion/vaultManager.md, "Face ID on a verified phone opens the switches, and a failed attestation closes them at once"; spec/companion/notifications.md, "Each source has one push kind, and only a problem at home, her ask and her missed call come through in quiet hours"
import { Camera, CameraResultType, CameraSource } from "@capacitor/camera";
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
import type { AttestationStatus } from "../gen/companion__vaultManager.ts";

export type ActiveViewerMode = "ViewOnly" | "CoPilotPointer" | "ActiveTakeover";

export type CallMedia = "VoiceOnly" | "VideoCall";

export interface GraceCallPlugin {
  readonly startTrustedCall: (options: {
    readonly callId: string;
    readonly media: CallMedia;
  }) => Promise<{ readonly accepted: boolean; readonly callId: string; readonly channel: "LiveKitBaaSfu" }>;
  readonly endCall: (options: { readonly callId: string }) => Promise<{ readonly ended: boolean }>;
  readonly setMic: (options: { readonly callId: string; readonly on: boolean }) => Promise<{ readonly on: boolean }>;
  readonly setCamera: (options: { readonly callId: string; readonly on: boolean }) => Promise<{ readonly on: boolean }>;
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
  readonly deriveArgon2Key: (options: {
    readonly passphraseHex: string;
    readonly nonceHex: string;
    readonly memory: number;
    readonly passes: number;
    readonly parallelism: number;
  }) => Promise<{ readonly keyHex: string }>;
}

export interface GraceAlertsPlugin {
  readonly setQuietHours: (options: { readonly active: boolean }) => Promise<{ readonly active: boolean }>;
  readonly requestPermission: () => Promise<{ readonly granted: boolean }>;
}

export interface CompanionCameraBridge {
  readonly getPhoto: () => Promise<{ readonly photoRef: string }>;
}

export interface CompanionNativeBridge {
  readonly call: GraceCallPlugin;
  readonly vault: GraceVaultPlugin;
  readonly alerts: GraceAlertsPlugin;
  readonly camera: CompanionCameraBridge;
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

function createBrowserGraceCallPlugin(): GraceCallPlugin {
  let activeSession = 0;
  return {
    startTrustedCall: ({ callId }) => Promise.resolve({ accepted: true, callId, channel: "LiveKitBaaSfu" }),
    endCall: () => Promise.resolve({ ended: true }),
    setMic: ({ on }) => Promise.resolve({ on }),
    setCamera: ({ on }) => Promise.resolve({ on }),
    getCapabilities: () => Promise.resolve({ viewerOnly: true, dataChannelClient: true }),
    openViewerSession: () => {
      activeSession += 1;
      return Promise.resolve({ sessionId: `web-viewer-${activeSession}`, viewerOnly: true });
    },
    stopViewerSession: () => Promise.resolve({ stopped: true, teardownMs: 24 }),
  };
}

function createBrowserGraceAlertsPlugin(): GraceAlertsPlugin {
  return {
    setQuietHours: ({ active }) => Promise.resolve({ active }),
    requestPermission: async () => {
      const api = typeof globalThis !== "undefined" && "Notification" in globalThis ? globalThis.Notification : undefined;
      if (api === undefined) return { granted: false };
      if (api.permission === "granted") return { granted: true };
      if (api.permission === "denied") return { granted: false };
      if (typeof api.requestPermission !== "function") return { granted: false };
      try {
        const result = await api.requestPermission();
        return { granted: result === "granted" };
      } catch {
        return { granted: false };
      }
    },
  };
}

function createCompanionCameraBridge(native: boolean): CompanionCameraBridge {
  return {
    getPhoto: async () => {
      if (native && Capacitor.isPluginAvailable("Camera")) {
        const photo = await Camera.getPhoto({
          quality: 80,
          allowEditing: false,
          resultType: CameraResultType.DataUrl,
          source: CameraSource.Prompt,
        });
        const ref = photo.dataUrl ?? photo.webPath ?? "";
        if (ref !== "") return { photoRef: ref };
      }
      if (typeof document === "undefined") return { photoRef: "" };
      return await new Promise<{ readonly photoRef: string }>((resolve) => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "image/*";
        input.onchange = () => {
          const file = input.files?.[0];
          if (!file) {
            resolve({ photoRef: "" });
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            resolve({ photoRef: typeof reader.result === "string" ? reader.result : file.name });
          };
          reader.onerror = () => resolve({ photoRef: "" });
          reader.readAsDataURL(file);
        };
        input.click();
      });
    },
  };
}

const registeredPlugins = {
  call: registerPlugin<GraceCallPlugin>("GraceCall"),
  vault: registerPlugin<GraceVaultPlugin>("GraceVault"),
  alerts: registerPlugin<GraceAlertsPlugin>("GraceAlerts"),
};

/** @throws {never} */
export function createCompanionNativeBridge(native = Capacitor.isNativePlatform()): CompanionNativeBridge {
  const vault =
    native && Capacitor.isPluginAvailable("GraceVault")
      ? registeredPlugins.vault
      : unavailable("GraceVault", registeredPlugins.vault);
  const call =
    native && Capacitor.isPluginAvailable("GraceCall")
      ? registeredPlugins.call
      : createBrowserGraceCallPlugin();
  const alerts =
    native && Capacitor.isPluginAvailable("GraceAlerts")
      ? registeredPlugins.alerts
      : createBrowserGraceAlertsPlugin();
  return {
    call,
    vault,
    alerts,
    camera: createCompanionCameraBridge(native),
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
