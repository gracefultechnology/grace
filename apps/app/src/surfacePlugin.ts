// spec/app/surface.md, "Story: Use the website under Grace's controls"; spec/app/shell.md, "Story: Reach everyday tasks from Home"
// The Capacitor bindings of the plugins MainActivity registers. Their types are the plugins' own
// (definitions.ts); none of their runtime code is bundled. Beside them, what the WebView itself knows of the network.
import { Capacitor, registerPlugin } from "@capacitor/core";
import type { ClefDecisionRequest, ClefDecisionResponse } from "@elizaos/cloud";
import { Effect, Schema } from "effect";
import type { PluginListenerHandle } from "@capacitor/core";
import { type AccountClient, accountPlugin } from "./accountPlugin.ts";
import type { FilesClient } from "./filesPlugin.ts";
import type { WebsiteFieldChanged } from "./nativePage.schema.ts";
import type { KnownSecretRedactionResult, LocalPiiPort } from "./localPiiSession.ts";
import { createPasswordsClient, type ElizaPasswordsPlugin, type ElizaSurfaceManagerPlugin, type PasswordsClient, type WiFiPlugin } from "@elizaos/os-bridges";

export type { AccountClient } from "./accountPlugin.ts";
export type { FilesClient } from "./filesPlugin.ts";
export type { ElizaSurfaceManagerPlugin as SurfacePlugin, WiFiPlugin } from "@elizaos/os-bridges";

export type DesktopCloudConfig = {
  readonly url: string;
  readonly key: string;
  readonly model?: string;
  readonly apiOrigin?: string;
};

export type DesktopGuideDecision = (
  request: Extract<ClefDecisionRequest, { kind: "choice" }>,
  signal?: AbortSignal,
) => Promise<ClefDecisionResponse>;

export type PasswordVaultClient = Pick<
  PasswordsClient,
  "status" | "unlock" | "lock" | "list" | "anySaved" | "openEditor" | "remove" | "reveal" | "copy" | "openAutofillSettings"
> & {
  readonly redactKnownSecrets?: (text: string) => Promise<KnownSecretRedactionResult>;
};

export type PrivateVerificationApp = "email" | "messages";
export type PrivateViewKind = "vault" | "browser" | "account" | "remoteRedacted";
export type RemoteKillTrigger = "StopSafeZonePill" | "HardwareVolumeChord1s" | "LocalVoiceStopCommand";
export type RemoteKillSwitchEvent = { readonly trigger: RemoteKillTrigger; readonly teardownMs: number };
export type FilePickerEvent = { readonly open: boolean };
export type GraceInFrontEvent = { readonly inFront: boolean };
type PrivateViewEvents = { readonly remoteKillSwitch: RemoteKillSwitchEvent; readonly filePickerChanged: FilePickerEvent; readonly graceInFrontChanged: GraceInFrontEvent };

export type PrivateViewPlugin = {
  matchingLogin?(input: { origin: string }): Promise<unknown>;
  redactKnownSecrets?(input: { text: string }): Promise<KnownSecretRedactionResult>;
  managePaymentCards?(options?: { dismiss: boolean }): Promise<void>;
  protect(input: { view: PrivateViewKind; active: boolean }): Promise<void>;
  setHostSurface?(input: { transparent: boolean }): Promise<void>;
  terminateRemoteSession?(input: { trigger: RemoteKillTrigger }): Promise<{ teardownMs: number }>;
  addListener?<Name extends keyof PrivateViewEvents>(event: Name, listener: (event: PrivateViewEvents[Name]) => void): Promise<PluginListenerHandle>;
};

export type RemoteSessionStatus = {
  readonly active: boolean;
  readonly paused: boolean;
  readonly pauseReason: string;
  readonly videoCallingEnabled: boolean;
  readonly remoteControlEnabled: boolean;
  readonly remoteAgentInstalled: boolean;
  readonly lastTeardownMs: number;
  readonly lastKillTrigger: string;
};

export type NativeRemoteActionInput = {
  readonly kind: "tap" | "longPress" | "drag" | "scroll" | "typeText" | "pressKey" | "navigate";
  readonly actionId?: string;
  readonly normalized?: boolean;
  readonly x?: number;
  readonly y?: number;
  readonly x2?: number;
  readonly y2?: number;
  readonly dx?: number;
  readonly dy?: number;
  readonly durationMs?: number;
  readonly text?: string;
  readonly keyCode?: number | string;
  readonly navigateTarget?: string;
  readonly safeZoneRect?: readonly [number, number, number, number];
};

export type RemoteSessionTerminatedEvent = {
  readonly trigger: string;
  readonly teardownMs: number;
  readonly slaMet: boolean;
};

export type RemoteActionResultEvent = {
  readonly actionId: string;
  readonly accepted: boolean;
  readonly reason: string;
  readonly elapsedMs: number;
};

export type ScreenCapturePlugin = {
  startRemoteSession(input: {
    readonly videoCallingEnabled: boolean;
    readonly remoteControlEnabled: boolean;
    readonly sessionToken?: string;
    readonly width?: number;
    readonly height?: number;
    readonly dpi?: number;
  }): Promise<RemoteSessionStatus & { readonly sessionToken?: string; readonly width?: number; readonly height?: number }>;
  stopRemoteSession(input?: { readonly trigger?: string }): Promise<{ readonly stopped: boolean; readonly trigger: string; readonly teardownMs: number; readonly slaMet: boolean }>;
  injectRemoteAction(input: NativeRemoteActionInput): Promise<{ readonly accepted: boolean; readonly actionId: string; readonly kind: string; readonly reason?: string }>;
  getRemoteSessionStatus(): Promise<RemoteSessionStatus>;
  pauseForProtectedScreen(input: { readonly paused: boolean; readonly reason?: string }): Promise<RemoteSessionStatus>;
  addListener?(event: "remoteSessionTerminated", listener: (event: RemoteSessionTerminatedEvent) => void): Promise<PluginListenerHandle>;
  addListener?(event: "remoteActionResult", listener: (event: RemoteActionResultEvent) => void): Promise<PluginListenerHandle>;
  addListener?(event: "remoteSessionStatus", listener: (event: RemoteSessionStatus) => void): Promise<PluginListenerHandle>;
};

export type WebsiteFieldPlugin = {
  expectWebsite(input: { owner: string; session: string; epoch: number; id: string }): Promise<void>;
  websiteField(input: { id: string }): Promise<unknown>;
  addListener(event: "websiteFieldChanged", listener: (event: typeof WebsiteFieldChanged.Encoded) => void): Promise<PluginListenerHandle>;
};

export type PrivateViewClient = PrivateViewPlugin & {
  openVerificationApp(input: { app: PrivateVerificationApp }): Promise<void>;
};

export type GraceDesktopHost = {
  readonly surface: ElizaSurfaceManagerPlugin;
  readonly cloud: DesktopCloudConfig;
  readonly guideDecision?: DesktopGuideDecision;
  readonly vault?: PasswordVaultClient;
  readonly files?: FilesClient;
  readonly privateView?: PrivateViewClient;
  readonly screenCapture?: ScreenCapturePlugin;
  readonly account?: AccountClient;
  readonly localPii?: LocalPiiPort;
  readonly allowExtraOrigins?: readonly string[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isOptionalFunction(value: unknown): boolean {
  return value === undefined || typeof value === "function";
}

function isStringArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

function isDesktopCloud(value: unknown): value is DesktopCloudConfig {
  return isRecord(value) &&
    typeof value.url === "string" &&
    value.url.length > 0 &&
    typeof value.key === "string" &&
    (value.model === undefined || typeof value.model === "string") &&
    (value.apiOrigin === undefined || typeof value.apiOrigin === "string");
}

function isSurfacePlugin(value: unknown): value is ElizaSurfaceManagerPlugin {
  return isRecord(value) &&
    typeof value.addListener === "function" &&
    typeof value.reconcileOwner === "function" &&
    typeof value.createSurface === "function" &&
    typeof value.setBounds === "function" &&
    typeof value.setOcclusionRects === "function" &&
    typeof value.presentSurface === "function" &&
    typeof value.navigate === "function" &&
    typeof value.destroySurface === "function" &&
    typeof value.controlPage === "function" &&
    typeof value.readPage === "function";
}

function isPasswordVaultClient(value: unknown): value is PasswordVaultClient {
  return isRecord(value) &&
    typeof value.status === "function" &&
    typeof value.unlock === "function" &&
    typeof value.lock === "function" &&
    typeof value.list === "function" &&
    typeof value.anySaved === "function" &&
    typeof value.openEditor === "function" &&
    typeof value.remove === "function" &&
    typeof value.reveal === "function" &&
    typeof value.copy === "function" &&
    typeof value.openAutofillSettings === "function";
}

function isFilesClient(value: unknown): value is FilesClient {
  return isRecord(value) &&
    typeof value.open === "function" &&
    typeof value.close === "function" &&
    typeof value.list === "function" &&
    typeof value.preview === "function" &&
    typeof value.content === "function" &&
    typeof value.saveAttachments === "function" &&
    typeof value.remove === "function" &&
    typeof value.restore === "function" &&
    typeof value.forget === "function" &&
    isOptionalFunction(value.pick) &&
    isOptionalFunction(value.capture) &&
    isOptionalFunction(value.commit) &&
    isOptionalFunction(value.addListener) &&
    isOptionalFunction(value.attachmentImport) &&
    isOptionalFunction(value.cancelAttachmentImport) &&
    isOptionalFunction(value.stageAttachmentImport);
}

function isPrivateViewClient(value: unknown): value is PrivateViewClient {
  return isRecord(value) &&
    typeof value.protect === "function" &&
    typeof value.openVerificationApp === "function" &&
    isOptionalFunction(value.setHostSurface);
}

function isAccountClient(value: unknown): value is AccountClient {
  return isRecord(value) &&
    typeof value.status === "function" &&
    typeof value.beginSignIn === "function" &&
    typeof value.signOut === "function" &&
    typeof value.cleanupLegacySignIn === "function" &&
    typeof value.addListener === "function";
}

function isLocalPiiPort(value: unknown): value is LocalPiiPort {
  return isRecord(value) &&
    typeof value.warmPii === "function" &&
    typeof value.unloadPii === "function" &&
    isOptionalFunction(value.createSession) &&
    isOptionalFunction(value.redactKnownSecrets);
}

function isGraceDesktopHost(value: unknown): value is GraceDesktopHost {
  return isRecord(value) &&
    isSurfacePlugin(value.surface) &&
    isDesktopCloud(value.cloud) &&
    isOptionalFunction(value.guideDecision) &&
    (value.vault === undefined || isPasswordVaultClient(value.vault)) &&
    (value.files === undefined || isFilesClient(value.files)) &&
    (value.privateView === undefined || isPrivateViewClient(value.privateView)) &&
    (value.account === undefined || isAccountClient(value.account)) &&
    (value.localPii === undefined || isLocalPiiPort(value.localPii)) &&
    (value.allowExtraOrigins === undefined || isStringArray(value.allowExtraOrigins));
}

/** @throws {never} */
export function desktopHost(): GraceDesktopHost | undefined {
  if (typeof window === "undefined") return undefined;
  const candidate: unknown = Reflect.get(window, "__graceDesktopHost");
  return isGraceDesktopHost(candidate) ? candidate : undefined;
}

/** The plugin on Android; elsewhere (Vite in a browser) there is no native page under the interface. */
export const devicePlugin = Capacitor.isNativePlatform() ? registerPlugin<ElizaSurfaceManagerPlugin>("ElizaSurfaceManager") : undefined;

export const passwordClient = Capacitor.isPluginAvailable("ElizaPasswords")
  ? createPasswordsClient(registerPlugin<ElizaPasswordsPlugin>("ElizaPasswords")) : undefined;

export const androidHost = Capacitor.isNativePlatform();
export const paymentCardsAvailable = Capacitor.getPlatform() === "android" && Capacitor.isPluginAvailable("GracePrivateView");
export const privateViewPlugin = androidHost ? registerPlugin<PrivateViewClient & WebsiteFieldPlugin>("GracePrivateView") : undefined;
export const screenCapturePlugin = androidHost && Capacitor.isPluginAvailable("GraceScreenCapture")
  ? registerPlugin<ScreenCapturePlugin>("GraceScreenCapture")
  : undefined;

/** @throws {never} */
export function activePrivateView(): PrivateViewClient | undefined {
  return privateViewPlugin ?? desktopHost()?.privateView;
}

/** @throws {never} */
export function activeScreenCapture(): ScreenCapturePlugin | undefined {
  return screenCapturePlugin ?? desktopHost()?.screenCapture;
}

/** @throws {never} */
export function activeAccountPlugin(): AccountClient | undefined {
  return accountPlugin ?? desktopHost()?.account;
}

export type PasswordBackupPlugin = {
  addListener(event: "passwordOwnerChanged", changed: () => void): Promise<PluginListenerHandle>;
  passwordBackupStatus(): Promise<{ ready: boolean }>;
  openBackupRecovery(): Promise<{ status: "opened" | "unavailable" }>;
  dismissPasswordRecovery?(): Promise<void>;
  unlinkedPasswords?(): Promise<boolean>;
  linkPasswords?(): Promise<"opened" | "signInNeeded">;
};

const backupReady = Schema.decodeUnknownSync(Schema.Struct({ ready: Schema.Boolean }));
const passwordLink = Schema.decodeUnknownSync(Schema.Struct({ unlinked: Schema.Boolean }));
const passwordLinking = Schema.decodeUnknownSync(Schema.Struct({ status: Schema.Literals(["opened", "signInNeeded"]) }));
const recoveryAccount = accountPlugin;
export const passwordBackupPlugin: PasswordBackupPlugin | undefined = recoveryAccount && {
  addListener: (_event, changed) => recoveryAccount.addListener("sessionChanged", changed),
  passwordBackupStatus: async () => backupReady(await recoveryAccount.passwordRecoveryStatus()),
  openBackupRecovery: async () => { await recoveryAccount.showPasswordRecovery(); return { status: "opened" }; },
  dismissPasswordRecovery: () => recoveryAccount.dismissPasswordRecovery(),
  unlinkedPasswords: async () => passwordLink(await recoveryAccount.passwordLinkStatus()).unlinked,
  linkPasswords: async () => passwordLinking(await recoveryAccount.linkPasswords()).status,
};

/** The Wi-Fi plugin, which only the launcher registers; elsewhere the WebView's own online state is all there is. */
export const wifiPlugin = Capacitor.isPluginAvailable("ElizaWiFi") ? registerPlugin<WiFiPlugin>("ElizaWiFi") : undefined;

/** This renderer's identity. Native refuses commands from an older epoch, so a reloaded renderer, whose
 * time origin is later, claims a newer one. */
export const identity = { owner: "grace-browser", session: crypto.randomUUID(), epoch: Math.floor(performance.timeOrigin * 1000) };

/** The WebView's own view of the network (app.vibe, connectivity): whether it has one, whether the interface is hidden, and
 * the targets of their change events. */
export const webView = {
  online: Effect.sync(() => (typeof navigator === "undefined" ? true : navigator.onLine)),
  hidden: () => (typeof document === "undefined" ? false : document.hidden),
  get window(): Window & typeof globalThis { return globalThis.window; },
  get document(): Document { return globalThis.document; },
};

export function supportsPointerHover() {
  return typeof window !== "undefined" && window.matchMedia("(any-hover: hover)").matches
}
