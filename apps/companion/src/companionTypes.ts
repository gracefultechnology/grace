// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"
import type { CarePlanMode, DigestActor } from "../gen/companion__todayDigest.ts";

export type CaregiverRole = Exclude<DigestActor, "SeniorOwner" | "TabletHost" | "CloudRelay">;

export type HouseholdArea =
  | "today"
  | "circle"
  | "vault"
  | "documents"
  | "calendar";

export type HouseholdSession =
  | { readonly kind: "NotConnected" }
  | {
      readonly kind: "Connected";
      readonly role: CaregiverRole;
      readonly areas: readonly HouseholdArea[];
    };

export const NOT_CONNECTED = "Not connected to a household yet.";

export const PRIMARY_ROLES = ["PrimaryCaregiver"] as const;
export const EDITOR_ROLES = ["PrimaryCaregiver", "CaregiverEditor"] as const;
export const FAMILY_ROLES = ["PrimaryCaregiver", "CaregiverEditor", "FamilyMember"] as const;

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
export function newId(): string {
  return crypto.randomUUID();
}

/** @throws {never} */
export function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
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
      return "Collaborative";
    case "ManagedMemorySupport":
      return "Managed Care";
  }
}

const AUDIT_ACTION_LABELS: Readonly<Record<string, string>> = {
  remote_session_stopped_safe_zone: "Screen sharing stopped",
  remote_session_stopped_sla_breach: "Screen sharing stop was slow or unconfirmed",
  doc_switches_changed: "Document sharing changed",
};

/** @throws {never} */
export function formatAuditAction(actionCode: string): string {
  return AUDIT_ACTION_LABELS[actionCode] ?? actionCode.replaceAll("_", " ");
}
