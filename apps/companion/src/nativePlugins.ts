// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/index.md, "Calling, photo and notification permission bridge calls are declared as checked NativeCall instances"; spec/companion/vaultManager.md, "Face ID on a verified phone opens the switches, and a failed attestation closes them at once"; spec/companion/notifications.md, "Each source has one push kind, and only a problem at home, her ask and her missed call come through in quiet hours"
import { Camera, CameraResultType, CameraSource } from "@capacitor/camera";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { Effect, Option, Schema } from "effect";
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
import { vaultDeriveArgon2Key } from "../gen/companion__vaultManager.effect.vibe";
import type { AttestationStatus } from "../gen/companion__vaultManager.ts";
import { ALL_HOUSEHOLD_AREAS, type HouseholdSession } from "./companionTypes.ts";
import { invokeNativeCall } from "./kinds/nativeBridge.vibe";

export type ActiveViewerMode = "ViewOnly" | "CoPilotPointer" | "ActiveTakeover";

export type CallMedia = "VoiceOnly" | "VideoCall";

export interface GraceCallPlugin {
  readonly startTrustedCall: (options: {
    readonly callId: string;
    readonly media: CallMedia;
  }) => Promise<{ readonly accepted: boolean; readonly callId: string; readonly channel: "LiveKitBaaSfu" }>;
  readonly answerCall?: (options: {
    readonly callId: string;
  }) => Promise<{ readonly accepted: boolean; readonly callId: string }>;
  readonly sendRttMessage?: (options: {
    readonly callId: string;
    readonly text: string;
  }) => Promise<{ readonly delivered: boolean; readonly seq: number }>;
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
  readonly sealSecretPayload?: (options: {
    readonly itemId: string;
    readonly epoch: number;
    readonly secretPayload: string;
  }) => Promise<{ readonly sealedRef: string; readonly epoch: number }>;
  readonly storeSession?: (options: { readonly sessionJson: string }) => Promise<{ readonly stored: boolean }>;
  readonly loadSession?: () => Promise<{ readonly sessionJson: string | null }>;
  readonly clearSession?: () => Promise<{ readonly cleared: boolean }>;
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
  readonly requestPermission: (options?: { readonly prompt: boolean }) => Promise<{
    readonly granted: boolean;
    readonly pushToken?: string;
    readonly deviceId?: string;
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

export interface CompanionCameraBridge {
  readonly getPhoto: () => Promise<{ readonly photoRef: string }>;
}

export interface CompanionNativeBridge {
  readonly call: GraceCallPlugin;
  readonly vault: GraceVaultPlugin;
  readonly alerts: GraceAlertsPlugin;
  readonly camera: CompanionCameraBridge;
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

function createBrowserGraceCallPlugin(): GraceCallPlugin {
  let activeSession = 0;
  let rttSeq = 0;
  return {
    startTrustedCall: ({ callId }) => Promise.resolve({ accepted: true, callId, channel: "LiveKitBaaSfu" }),
    answerCall: ({ callId }) => Promise.resolve({ accepted: true, callId }),
    sendRttMessage: () => {
      rttSeq += 1;
      return Promise.resolve({ delivered: true, seq: rttSeq });
    },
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
    requestPermission: async (options) => {
      const api = typeof globalThis !== "undefined" && "Notification" in globalThis ? globalThis.Notification : undefined;
      if (api === undefined) return { granted: false };
      if (api.permission === "granted") return { granted: true };
      if (api.permission === "denied" || options?.prompt === false) return { granted: false };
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

interface NativeGraceVoipPlugin {
  readonly startTrustedCall: GraceCallPlugin["startTrustedCall"];
  readonly answerCall?: NonNullable<GraceCallPlugin["answerCall"]>;
  readonly sendRttMessage?: NonNullable<GraceCallPlugin["sendRttMessage"]>;
  readonly endCall: GraceCallPlugin["endCall"];
}

interface NativeGraceRtcPlugin {
  readonly getCapabilities: GraceCallPlugin["getCapabilities"];
  readonly openViewerSession: GraceCallPlugin["openViewerSession"];
  readonly stopViewerSession: GraceCallPlugin["stopViewerSession"];
}

const registeredPlugins = {
  call: registerPlugin<GraceCallPlugin>("GraceCall"),
  voip: registerPlugin<NativeGraceVoipPlugin>("GraceVoip"),
  rtc: registerPlugin<NativeGraceRtcPlugin>("GraceRtc"),
  vault: registerPlugin<GraceVaultPlugin>("GraceVault"),
  alerts: registerPlugin<GraceAlertsPlugin>("GraceAlerts"),
  scanner: registerPlugin<GraceScannerPlugin>("GraceScanner"),
};

function createNativeSplitCallBridge(
  voip: NativeGraceVoipPlugin,
  rtc: NativeGraceRtcPlugin,
): GraceCallPlugin {
  return {
    startTrustedCall: (options) => voip.startTrustedCall(options),
    ...(voip.answerCall !== undefined ? { answerCall: voip.answerCall } : {}),
    ...(voip.sendRttMessage !== undefined ? { sendRttMessage: voip.sendRttMessage } : {}),
    endCall: (options) => voip.endCall(options),
    setMic: ({ on }) => Promise.resolve({ on }),
    setCamera: ({ on }) => Promise.resolve({ on }),
    getCapabilities: () => rtc.getCapabilities(),
    openViewerSession: (options) => rtc.openViewerSession(options),
    stopViewerSession: (options) => rtc.stopViewerSession(options),
  };
}

/** @throws {never} */
export function createCompanionNativeBridge(native = Capacitor.isNativePlatform()): CompanionNativeBridge {
  const vault =
    native && Capacitor.isPluginAvailable("GraceVault")
      ? registeredPlugins.vault
      : unavailable("GraceVault", registeredPlugins.vault);
  const call =
    native && Capacitor.isPluginAvailable("GraceCall")
      ? registeredPlugins.call
      : native && Capacitor.isPluginAvailable("GraceVoip") && Capacitor.isPluginAvailable("GraceRtc")
        ? createNativeSplitCallBridge(registeredPlugins.voip, registeredPlugins.rtc)
        : createBrowserGraceCallPlugin();
  const alerts =
    native && Capacitor.isPluginAvailable("GraceAlerts")
      ? registeredPlugins.alerts
      : createBrowserGraceAlertsPlugin();
  const scanner =
    native && Capacitor.isPluginAvailable("GraceScanner")
      ? registeredPlugins.scanner
      : unavailable("GraceScanner", registeredPlugins.scanner);
  return {
    call,
    vault,
    alerts,
    camera: createCompanionCameraBridge(native),
    scanner,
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
      const { keyHex } = await Effect.runPromise(
        invokeNativeCall(vaultDeriveArgon2Key, () =>
          bridge.vault.deriveArgon2Key({
            passphraseHex: bytesToHex(passBytes),
            nonceHex: bytesToHex(nonce),
            memory: profile.memory,
            passes: profile.passes,
            parallelism: profile.parallelism,
          }),
        ).pipe(
          Effect.catchTag("NativeCallError", (err) =>
            Effect.fail(
              err.reason === "This isn't available on this device."
                ? new NativePluginUnavailable(err.plugin)
                : new Error(err.reason),
            ),
          ),
        ),
      );
      return hexToBytes(keyHex);
    },
  };
}

/** @throws {never} */
export function createCompanionCryptoBackend(bridge: CompanionNativeBridge): CryptoBackend {
  return createCryptoBackend(makeVaultCryptoDelegate(bridge));
}

const LEGACY_SESSION_STORAGE_KEY = "grace.companion.session.v1";
const SESSION_STORAGE_KEY = "grace.companion.session.v2";
const NEVER_CONNECTED_TOLD_KEY = "grace.companion.never-connected-told.v1";

const PersistedSessionSchema = Schema.Struct({
  schemaVersion: Schema.Number,
  kind: Schema.Literal("Connected"),
  role: Schema.Literals(["PrimaryCaregiver", "CaregiverEditor", "FamilyMember", "CareHelper"]),
  areas: Schema.Array(
    Schema.Literals(["today", "circle", "vault", "documents", "calendar", "services", "calling", "media", "notifications"]),
  ),
  accountId: Schema.optionalKey(Schema.String),
  memberId: Schema.optionalKey(Schema.String),
  callerId: Schema.optionalKey(Schema.String),
  householdId: Schema.optionalKey(Schema.String),
  sessionToken: Schema.optionalKey(Schema.String),
  pushDeviceId: Schema.optionalKey(Schema.String),
});

function clearLegacyLocalStorageSession(): void {
  try {
    if (typeof globalThis.localStorage !== "undefined") {
      globalThis.localStorage.removeItem(LEGACY_SESSION_STORAGE_KEY);
    }
  } catch {
    return;
  }
}

/** @throws {never} */
export function decodePersistedSessionJson(raw: string | null | undefined, expectedAccountId?: string): HouseholdSession {
  if (raw === null || raw === undefined || raw.trim() === "") return { kind: "NotConnected" };
  const decoded = Schema.decodeUnknownOption(Schema.fromJsonString(PersistedSessionSchema))(raw);
  if (Option.isNone(decoded)) return { kind: "NotConnected" };
  const v = decoded.value;
  if (v.schemaVersion !== 2) return { kind: "NotConnected" };
  const savedAccountId = v.accountId?.trim() ?? "";
  const savedHouseholdId = v.householdId?.trim() ?? "";
  const savedMemberId = v.memberId?.trim() ?? "";
  if (savedAccountId === "" || savedHouseholdId === "" || savedMemberId === "") {
    return { kind: "NotConnected" };
  }
  if (expectedAccountId !== undefined && expectedAccountId.trim() !== "" && savedAccountId !== expectedAccountId.trim()) {
    return { kind: "NotConnected" };
  }
  return {
    kind: "Connected",
    role: v.role,
    areas: v.areas.length > 0 ? v.areas : ALL_HOUSEHOLD_AREAS,
    accountId: savedAccountId,
    memberId: savedMemberId,
    householdId: savedHouseholdId,
    ...(v.callerId !== undefined ? { callerId: v.callerId } : {}),
    ...(v.sessionToken !== undefined ? { sessionToken: v.sessionToken } : {}),
    ...(v.pushDeviceId?.trim() ? { pushDeviceId: v.pushDeviceId } : {}),
  };
}

/** @throws {never} */
export function loadPersistedSession(expectedAccountId?: string): HouseholdSession {
  try {
    clearLegacyLocalStorageSession();
    const raw = typeof globalThis.localStorage !== "undefined" ? globalThis.localStorage.getItem(SESSION_STORAGE_KEY) : null;
    if (raw === null || raw.trim() === "") return { kind: "NotConnected" };
    const session = decodePersistedSessionJson(raw, expectedAccountId);
    if (session.kind === "NotConnected") {
      globalThis.localStorage.removeItem(SESSION_STORAGE_KEY);
      return { kind: "NotConnected" };
    }
    return session;
  } catch {
    return { kind: "NotConnected" };
  }
}

/** @throws {never} */
export function persistSession(session: HouseholdSession): void {
  try {
    clearLegacyLocalStorageSession();
    if (typeof globalThis.localStorage === "undefined") return;
    if (session.kind === "NotConnected") {
      globalThis.localStorage.removeItem(SESSION_STORAGE_KEY);
      globalThis.localStorage.removeItem(NEVER_CONNECTED_TOLD_KEY);
      return;
    }
    const { sessionToken: _omittedToken, ...browserSafe } = session;
    void _omittedToken;
    globalThis.localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ schemaVersion: 2, ...browserSafe }),
    );
  } catch {
    return;
  }
}

// spec/companion/sharedCalendar.md, "A calendar an earlier version called connected is corrected once"
/** @throws {never} */
export function neverConnectedTold(householdId: string): boolean {
  try {
    return typeof globalThis.localStorage !== "undefined" && globalThis.localStorage.getItem(NEVER_CONNECTED_TOLD_KEY) === householdId;
  } catch {
    return false;
  }
}

/** @throws {never} */
export function rememberNeverConnectedTold(householdId: string): void {
  try {
    if (typeof globalThis.localStorage !== "undefined") globalThis.localStorage.setItem(NEVER_CONNECTED_TOLD_KEY, householdId);
  } catch {
    return;
  }
}

/** @throws {never} */
export function openBrowserNavigationUrl(url: string): void {
  if (typeof globalThis.location !== "undefined" && typeof globalThis.location.assign === "function") {
    globalThis.location.assign(url);
  }
}

/** @throws {never} */
export function encodeNativePersistedSession(session: Extract<HouseholdSession, { readonly kind: "Connected" }>, serializedToken?: string): string {
  return JSON.stringify({
    schemaVersion: 2,
    kind: "Connected",
    role: session.role,
    areas: session.areas,
    ...(session.accountId !== undefined ? { accountId: session.accountId } : {}),
    ...(session.memberId !== undefined ? { memberId: session.memberId } : {}),
    ...(session.callerId !== undefined ? { callerId: session.callerId } : {}),
    ...(session.householdId !== undefined ? { householdId: session.householdId } : {}),
    ...(session.pushDeviceId !== undefined ? { pushDeviceId: session.pushDeviceId } : {}),
    ...(serializedToken !== undefined && serializedToken !== "" ? { sessionToken: serializedToken } : {}),
  });
}
