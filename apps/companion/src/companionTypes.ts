// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"; spec/companion/servicesHub.md, "Story: OK what Margaret asked for from my phone, and see only what really happened"
import type { CarePlanMode, DigestActor } from "../gen/companion__todayDigest.ts";

export type CaregiverRole = Exclude<DigestActor, "SeniorOwner" | "TabletHost" | "CloudRelay">;

export type HouseholdArea =
  | "today"
  | "circle"
  | "vault"
  | "documents"
  | "calendar"
  | "services"
  | "calling"
  | "media"
  | "notifications";

export type HouseholdSession =
  | { readonly kind: "NotConnected" }
  | {
      readonly kind: "Connected";
      readonly role: CaregiverRole;
      readonly areas: readonly HouseholdArea[];
    };

export type MediaKind = "PhotoClip" | "RadioStation" | "VideoShow";

export interface SentMediaItem {
  readonly id: string;
  readonly kind: MediaKind;
  readonly title: string;
  readonly detail: string;
  readonly durationSec: number;
  readonly tabletReported: boolean;
}

export interface RadioStationItem {
  readonly id: string;
  readonly name: string;
  readonly streamUrl: string;
  readonly tabletReported: boolean;
}

export interface CompanionMediaState {
  readonly items: readonly SentMediaItem[];
  readonly stations: readonly RadioStationItem[];
}

export type BillCoSignStatus = "NeedsYourOk" | "Approved" | "Declined";

export interface BillCoSignItem {
  readonly id: string;
  readonly payee: string;
  readonly title: string;
  readonly amountCents: number;
  readonly dueLabel: string;
  readonly status: BillCoSignStatus;
}

export interface CompanionBillState {
  readonly bills: readonly BillCoSignItem[];
}

export type CoSignTarget =
  | { readonly kind: "ride"; readonly id: string }
  | { readonly kind: "order"; readonly id: string }
  | { readonly kind: "hire"; readonly jobId: string; readonly proId: string }
  | { readonly kind: "bill"; readonly id: string };

export const NOT_CONNECTED = "Not connected to a household yet.";

export const PRIMARY_ROLES = ["PrimaryCaregiver"] as const;
export const EDITOR_ROLES = ["PrimaryCaregiver", "CaregiverEditor"] as const;
export const FAMILY_ROLES = ["PrimaryCaregiver", "CaregiverEditor", "FamilyMember"] as const;
export const ALL_CAREGIVER_ROLES = ["PrimaryCaregiver", "CaregiverEditor", "FamilyMember", "CareHelper"] as const;

/** @throws {never} */
export function areaConnected(session: HouseholdSession, area: HouseholdArea): boolean {
  return session.kind === "Connected" && session.areas.includes(area);
}

/** @throws {never} */
export function roleIn<R extends CaregiverRole>(
  session: HouseholdSession,
  area: HouseholdArea,
  allowed: readonly R[],
): R | undefined {
  if (session.kind !== "Connected" || !session.areas.includes(area)) return undefined;
  return allowed.find((role) => role === session.role);
}

/** @throws {never} */
export function memberIdForRole(role: CaregiverRole): string {
  switch (role) {
    case "PrimaryCaregiver":
      return "primary";
    case "CaregiverEditor":
      return "editor1";
    case "FamilyMember":
      return "family1";
    case "CareHelper":
      return "helper1";
  }
}

/** @throws {never} */
export function callerIdForRole(role: CaregiverRole): string {
  switch (role) {
    case "PrimaryCaregiver":
      return "susan";
    case "CaregiverEditor":
      return "david";
    case "FamilyMember":
      return "lily";
    case "CareHelper":
      return "eve";
  }
}

/** @throws {never} */
export function newId(): string {
  return crypto.randomUUID();
}

/** @throws {never} */
export function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/** @throws {never} */
export function formatWholeDollars(cents: number): string {
  const whole = Math.round(cents / 100);
  return `$${whole}`;
}

/** @throws {never} */
export function formatMinuteOfDay(minuteOfDay: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.trunc(minuteOfDay)));
  const hour24 = Math.floor(clamped / 60);
  const minute = clamped % 60;
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${String(minute).padStart(2, "0")} ${period}`;
}

/** @throws {never} */
export function careModeLabel(mode: CarePlanMode): string {
  switch (mode) {
    case "Independent":
      return "Independent";
    case "Collaborative":
      return "Together";
    case "ManagedMemorySupport":
      return "Managed";
  }
}

/** @throws {never} */
export function isYoutubeUrl(raw: string): boolean {
  const parsed = URL.parse(raw.trim());
  if (parsed === null) return false;
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
  const host = parsed.hostname.toLowerCase();
  return host === "youtube.com" || host === "www.youtube.com" || host === "m.youtube.com" || host === "youtu.be";
}

const AUDIT_ACTION_LABELS: Readonly<Record<string, string>> = {
  remote_session_stopped_safe_zone: "Screen sharing stopped",
  remote_session_stopped_sla_breach: "Screen sharing stop was slow or unconfirmed",
  doc_switches_changed: "Document sharing changed",
  "circle.invite": "Invited someone to the circle",
  "circle.revoke": "Removed someone from the circle",
  "circle.changeCarePlan": "Care plan changed",
  "circle.chooseCallsHer": "Updated name for her",
  "circle.closeHomeHazard": "Home problem marked dealt with",
  "circle.closeHelpAlert": "Help ask marked dealt with",
  "calling.takeControl": "Took screen control",
  "calling.stopSeeing": "Stopped viewing screen",
  "services.approve": "Approved a request",
  "services.decline": "Said not now to a request",
};

/** @throws {never} */
export function formatAuditAction(actionCode: string): string {
  return AUDIT_ACTION_LABELS[actionCode] ?? actionCode.replaceAll("_", " ");
}
