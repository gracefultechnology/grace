// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/vaultManager.md, "Face ID on a verified phone opens the switches, and a failed attestation closes them at once"; spec/companion/notifications.md, "Each source has one push kind, and only a problem at home, her ask and her missed call come through in quiet hours"
import { Capacitor, registerPlugin } from "@capacitor/core";
import { Option, Schema } from "effect";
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
import { ALL_HOUSEHOLD_AREAS, type HouseholdSession } from "./companionTypes.ts";

export type ActiveViewerMode = "ViewOnly" | "CoPilotPointer" | "ActiveTakeover";

export type CallMedia = "VoiceOnly" | "VideoCall";

export interface GraceVoipPlugin {
  readonly startTrustedCall: (options: {
    readonly callId: string;
    readonly media: CallMedia;
  }) => Promise<{ readonly accepted: boolean; readonly callId: string; readonly channel: "LiveKitBaaSfu" }>;
  readonly answerCall?: (options: {
    readonly callId: string;
  }) => Promise<{ readonly accepted: boolean; readonly callId: string }>;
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

export interface GraceAlertsPlugin {
  readonly setQuietHours: (options: { readonly active: boolean }) => Promise<{ readonly active: boolean }>;
  readonly requestPermission?: () => Promise<{
    readonly granted: boolean;
    readonly pushToken?: string;
    readonly platform?: "ios" | "android" | "web";
  }>;
}

export interface GraceScannerPlugin {
  readonly capturePhoto: (options?: { readonly source?: "camera" | "library" }) => Promise<{
    readonly photoHash: string;
    readonly mimeType: string;
    readonly label?: string;
  }>;
}

export interface CompanionNativeBridge {
  readonly voip: GraceVoipPlugin;
  readonly rtc: GraceRtcPlugin;
  readonly vault: GraceVaultPlugin;
  readonly alerts: GraceAlertsPlugin;
  readonly scanner?: GraceScannerPlugin;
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
  alerts: registerPlugin<GraceAlertsPlugin>("GraceAlerts"),
  scanner: registerPlugin<GraceScannerPlugin>("GraceScanner"),
};

/** @throws {never} */
export function createCompanionNativeBridge(native = Capacitor.isNativePlatform()): CompanionNativeBridge {
  const available = <P extends object>(name: string, registered: P): P =>
    native && Capacitor.isPluginAvailable(name) ? registered : unavailable(name, registered);
  return {
    voip: available("GraceVoip", registeredPlugins.voip),
    rtc: available("GraceRtc", registeredPlugins.rtc),
    vault: available("GraceVault", registeredPlugins.vault),
    alerts: available("GraceAlerts", registeredPlugins.alerts),
    scanner: available("GraceScanner", registeredPlugins.scanner),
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

const SESSION_STORAGE_KEY = "grace.companion.session.v1";

const PersistedSessionSchema = Schema.Struct({
  kind: Schema.Literal("Connected"),
  role: Schema.Literals(["PrimaryCaregiver", "CaregiverEditor", "FamilyMember", "CareHelper"]),
  areas: Schema.Array(
    Schema.Literals(["today", "circle", "vault", "documents", "calendar", "services", "calling", "media", "notifications"]),
  ),
  memberId: Schema.optionalKey(Schema.String),
  callerId: Schema.optionalKey(Schema.String),
  householdId: Schema.optionalKey(Schema.String),
  sessionToken: Schema.optionalKey(Schema.String),
});

/** @throws {never} */
export function loadPersistedSession(): HouseholdSession {
  try {
    const raw = typeof globalThis.localStorage !== "undefined" ? globalThis.localStorage.getItem(SESSION_STORAGE_KEY) : null;
    if (raw === null || raw.trim() === "") return { kind: "NotConnected" };
    const decoded = Schema.decodeUnknownOption(Schema.fromJsonString(PersistedSessionSchema))(raw);
    if (Option.isNone(decoded)) return { kind: "NotConnected" };
    const v = decoded.value;
    return {
      kind: "Connected",
      role: v.role,
      areas: v.areas.length > 0 ? v.areas : ALL_HOUSEHOLD_AREAS,
      ...(v.memberId !== undefined ? { memberId: v.memberId } : {}),
      ...(v.callerId !== undefined ? { callerId: v.callerId } : {}),
      ...(v.householdId !== undefined ? { householdId: v.householdId } : {}),
      ...(v.sessionToken !== undefined ? { sessionToken: v.sessionToken } : {}),
    };
  } catch {
    return { kind: "NotConnected" };
  }
}

/** @throws {never} */
export function persistSession(session: HouseholdSession): void {
  try {
    if (typeof globalThis.localStorage === "undefined") return;
    if (session.kind === "NotConnected") {
      globalThis.localStorage.removeItem(SESSION_STORAGE_KEY);
      return;
    }
    globalThis.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    return;
  }
}

export async function promptNotificationPermission(
  bridge: CompanionNativeBridge,
): Promise<{ readonly granted: boolean; readonly pushToken?: string; readonly platform: "ios" | "android" | "web" }> {
  if (bridge.alerts.requestPermission !== undefined) {
    try {
      const nativeResult = await bridge.alerts.requestPermission();
      return {
        granted: nativeResult.granted,
        ...(nativeResult.pushToken !== undefined ? { pushToken: nativeResult.pushToken } : {}),
        platform: nativeResult.platform ?? "ios",
      };
    } catch {
      void 0;
    }
  }
  if (typeof globalThis.Notification !== "undefined") {
    if (globalThis.Notification.permission === "granted") {
      return { granted: true, platform: "web" };
    }
    if (typeof globalThis.Notification.requestPermission === "function") {
      const result = await globalThis.Notification.requestPermission();
      return { granted: result === "granted", platform: "web" };
    }
  }
  return { granted: false, platform: "web" };
}
