// spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"
import { Capacitor, type PluginListenerHandle, registerPlugin } from "@capacitor/core";
import type { TabletMailAuthority } from "../gen/app__setup.ts";
import type { TabletGoogleRead } from "./cloudRequests.vibe";
import type { MicrosoftPlugin } from "./microsoftPlugin.ts";

export type AccountStatus =
  | { kind: "signedIn"; voiceDisclosureScope: string; mailLease?: TabletMailAuthority; mailLeaseUpgrade?: "required" | "signInPending" | "acknowledgmentPending" }
  | { kind: "signedOut"; legacySignInNeedsCleanup?: true };

export type TabletAccountRequest =
  | { action: "profile" }
  | { action: "billing" | "plans"; accountId: string }
  | { action: "checkout"; accountId: string; idempotencyKey: string }
  | { action: "redeem"; accountId: string; code: string; idempotencyKey: string };

export type TabletEnclaveRequest = {
  accountId: string;
  method: "GET" | "POST" | "DELETE";
  path: string;
  body?: Record<string, unknown>;
};

export type TabletGoogleConsent = {
  accountId: string;
  mail: boolean;
  calendar: boolean;
  sendMail: boolean;
  trashMail: boolean;
  writeCalendar: boolean;
};

interface AccountPlugin extends Partial<MicrosoftPlugin> {
  status(): Promise<AccountStatus>;
  accountRequest?(request: TabletAccountRequest): Promise<unknown>;
  openPaymentPage?(request: { url: string }): Promise<void>;
  enclaveRequest?(request: TabletEnclaveRequest): Promise<unknown>;
  connectGoogle?(request: TabletGoogleConsent): Promise<unknown>;
  disconnectGoogle?(request: { accountId: string }): Promise<void>;
  closeGoogle?(): Promise<void>;
  beginSignIn(): Promise<void>;
  openAccountPage?(): Promise<void>;
  signInMethods?(): Promise<unknown>;
  sendSignInCode?(request: { address: string }): Promise<unknown>;
  verifySignInCode?(request: { address: string; code: string }): Promise<unknown>;
  cancelSignInCode?(): Promise<void>;
  beginLeaseUpgrade?(): Promise<void>;
  cancelLeaseUpgrade?(): Promise<void>;
  readGoogle?(input: TabletMailAuthority & { route: TabletGoogleRead; query: Record<string, string> }): Promise<unknown>;
  signOut(): Promise<void>;
  cleanupLegacySignIn(): Promise<void>;
  passwordRecoveryStatus(): Promise<unknown>;
  showPasswordRecovery(): Promise<void>;
  dismissPasswordRecovery(): Promise<void>;
  passwordLinkStatus(): Promise<unknown>;
  linkPasswords(): Promise<unknown>;
  browserGuideLease(): Promise<unknown>;
  inboxArrival(input: { lease: string; cursor?: string }): Promise<unknown>;
  chooseBrowserLink(input: { lease: string; goal: string; candidates: readonly { id: string; label: string }[] }): Promise<unknown>;
  speechDisclosure(): Promise<AccountStatus>;
  prepareSpeech?(input: Pick<Extract<AccountStatus, { kind: "signedIn" }>, "voiceDisclosureScope">): Promise<unknown>;
  startSpeech(): Promise<unknown>;
  stopSpeech(input: { sessionId: string }): Promise<void>;
  addListener(event: "sessionChanged", listener: (status: AccountStatus) => void): Promise<PluginListenerHandle>;
}

export type AccountBridge = Pick<AccountPlugin, "status" | "accountRequest" | "openPaymentPage" | "enclaveRequest" | "beginSignIn" | "openAccountPage" | "signInMethods" | "sendSignInCode" | "verifySignInCode" | "cancelSignInCode" | "beginLeaseUpgrade" | "cancelLeaseUpgrade" | "connectGoogle" | "closeGoogle" | "disconnectGoogle" | "readGoogle" | "signOut" | "cleanupLegacySignIn" | "addListener">;

export type AccountClient = AccountBridge & Partial<Omit<AccountPlugin, keyof AccountBridge>>;

export const accountPlugin = Capacitor.isPluginAvailable("GraceAccount") ? registerPlugin<AccountPlugin>("GraceAccount") : undefined;

export function hasDesktopHost(): boolean {
  return typeof window !== "undefined" && Reflect.get(window, "__graceDesktopHost") !== undefined;
}

export interface ReminderPlugin {
  syncTabletReminders?(input: { account: string; preservePlans?: true; alarms: readonly { at: number; weekly: boolean; fixed?: true }[] }): Promise<void>;
  clearTabletDue?(): Promise<void>;
  chimeDue?(): Promise<void>;
  keepDueChime?(input: { on: boolean }): Promise<void>;
  enableManagedReminders(): Promise<void>;
  managedDue(): Promise<unknown>;
  dismissManagedDue(input: { id: string }): Promise<unknown>;
  openManagedDue(input: { id: string }): Promise<void>;
  addListener(event: "managedDueChanged" | "tabletDue", listener: () => void): Promise<PluginListenerHandle>;
}

export const reminderPlugin = Capacitor.isPluginAvailable("GraceReminders")
  ? registerPlugin<ReminderPlugin>("GraceReminders") : undefined;

export function accountReadResponse(status: number, body: string) {
  return new Response(status === 204 || status === 205 || status === 304 ? null : body, { status });
}
