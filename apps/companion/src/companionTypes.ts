// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/servicesHub.md, "Story: Track active concierge requests and inspect itemized quotes"; spec/companion/sharedCalendar.md, "Story: Share events with Tell Senior announcements, transport inference and delivery receipts"
import type { ServiceDomain } from "../gen/companion__servicesHub.ts";
import type { CarePlanMode, DigestActor } from "../gen/companion__todayDigest.ts";

export type CaregiverRole = Exclude<DigestActor, "SeniorOwner" | "TabletHost">;
export type CallMedia = "VoiceOnly" | "VideoCall";

export type HouseholdArea =
  | "today"
  | "circle"
  | "vault"
  | "documents"
  | "remote"
  | "calls"
  | "emergency"
  | "services"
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

/** @throws {never} */
export function serviceLabel(domain: ServiceDomain): string {
  switch (domain) {
    case "BillPayment":
      return "Bill Pay";
    case "GroceryOrder":
      return "Groceries";
    case "RideTrip":
      return "Rides";
    case "RxRefill":
      return "Refills";
    case "ClinicBooking":
      return "Appointments";
    case "HomeHandyman":
      return "Home Services";
  }
}

const AUDIT_ACTION_LABELS: Readonly<Record<string, string>> = {
  remote_session_stopped_safe_zone: "Screen sharing stopped",
  remote_session_stopped_sla_breach: "Screen sharing stop was slow or unconfirmed",
  vault_password_sealed: "Password saved to vault",
  vault_flagged_password_rotated: "Password updated",
};

/** @throws {never} */
export function formatAuditAction(actionCode: string): string {
  return AUDIT_ACTION_LABELS[actionCode] ?? actionCode.replaceAll("_", " ");
}
