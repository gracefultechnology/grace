// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/servicesHub.md, "Story: Track active concierge requests and inspect itemized quotes"; spec/companion/sharedCalendar.md, "Story: Share events with Tell Senior announcements, transport inference and delivery receipts"
import type { MedicationRoutine } from "@repo/concierge";
import type { ScrubDecision } from "@repo/platform";
import type {
  CareCircle,
  ChainedAuditRecord,
  DocumentVault,
  Emergency,
  FamilyCall,
  RemoteSession,
  SharedVault,
} from "@repo/shared";
import type { ApprovalCategory, ApprovalLineItem } from "@repo/ui";
import type { EventKind } from "../gen/companion__sharedCalendar.ts";
import type { ServiceDomain } from "../gen/companion__servicesHub.ts";
import type { CarePlanMode } from "../gen/companion__todayDigest.ts";

export interface RttTranscriptMessage {
  readonly seq: number;
  readonly sender: "Caregiver" | "Senior";
  readonly text: string;
}

export interface BreakGlassCapabilities {
  readonly readEmergencyMedical: boolean;
  readonly readDnrAndInsurance: boolean;
  readonly accessPasswordVault: boolean;
  readonly executeBillPay: boolean;
}

export interface ConciergeQuoteMeta {
  readonly category: ApprovalCategory;
  readonly title: string;
  readonly vendor: string;
  readonly quotedCents: number;
  readonly items: readonly ApprovalLineItem[];
  readonly anomalyLabel?: string;
  readonly privacyNote: string;
}

export interface HouseholdScheduleEntry {
  readonly id: string;
  readonly dayOffset: number;
  readonly timeLabel: string;
  readonly title: string;
  readonly location: string;
  readonly kind: EventKind;
  readonly transportLabel: string;
}

export interface CompanionSnapshot {
  readonly hydrated: boolean;
  readonly medication: MedicationRoutine;
  readonly careCircle: CareCircle;
  readonly vaultCrypto: SharedVault;
  readonly docVault: DocumentVault;
  readonly remoteSession: RemoteSession;
  readonly calling: FamilyCall;
  readonly emergency: Emergency;
  readonly breakGlass: BreakGlassCapabilities;
  readonly auditChain: readonly ChainedAuditRecord[];
  readonly auditVerified: boolean;
  readonly auditMerkleRootHex: string;
  readonly rttMessages: readonly RttTranscriptMessage[];
  readonly shamirArmed: boolean;
  readonly zoneTwoLastDecision: ScrubDecision;
  readonly quoteMeta: ConciergeQuoteMeta;
}

export const HOUSEHOLD_SCHEDULE_BASELINE: readonly HouseholdScheduleEntry[] = [
  {
    id: "sched-cardiology",
    dayOffset: 0,
    timeLabel: "10:30 AM",
    title: "Cardiology Follow-up",
    location: "Riverside Clinic",
    kind: "Appointment",
    transportLabel: "Family Driver",
  },
  {
    id: "sched-tea",
    dayOffset: 1,
    timeLabel: "3:00 PM",
    title: "Garden Tea Visit",
    location: "Home",
    kind: "FamilyVisit",
    transportLabel: "At Home",
  },
  {
    id: "sched-lab",
    dayOffset: 3,
    timeLabel: "9:00 AM",
    title: "Routine Blood Draw",
    location: "Downtown Lab",
    kind: "Appointment",
    transportLabel: "Taxi Ride",
  },
  {
    id: "sched-choir",
    dayOffset: 6,
    timeLabel: "2:00 PM",
    title: "Afternoon Social Club",
    location: "Community Center",
    kind: "Reminder",
    transportLabel: "Bus Route",
  },
];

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
  companion_session_initialized: "Companion session started",
  calendar_event_created: "Shared calendar event added",
  calendar_event_deleted: "Shared calendar event removed",
  concierge_quote_approved: "Concierge quote approved",
  concierge_quote_declined: "Concierge quote declined",
  senior_profile_renamed: "Display name updated",
  remote_session_stopped_safe_zone: "Screen sharing stopped",
  emergency_sos_triggered: "Emergency alert started",
  emergency_medical_break_glass_15m: "Emergency medical info opened",
  emergency_sos_resolved: "Emergency ended",
  vault_password_sealed: "Password saved to vault",
  vault_flagged_password_rotated: "Password updated",
  shamir_72h_recovery_initiated: "72-hour account recovery started",
  shamir_recovery_vetoed_instantly: "Account recovery cancelled",
  doc_secret_leak_quarantined: "Document held back due to sensitive password",
  doc_scanned_unverified: "Document added for review",
};

/** @throws {never} */
export function formatAuditAction(actionCode: string): string {
  const known = AUDIT_ACTION_LABELS[actionCode];
  if (known) return known;
  if (actionCode.startsWith("care_plan_")) return "Care plan updated";
  if (actionCode.startsWith("vault_mode_")) return "Tablet password setting updated";
  if (actionCode.startsWith("member_revoked_")) return "Caregiver access removed";
  if (actionCode.startsWith("push_")) return "Private notification sent";
  return actionCode.replaceAll("_", " ");
}

/** @throws {never} */
export function quoteMetaForDomain(domain: ServiceDomain, spendThresholdCents: number): ConciergeQuoteMeta {
  switch (domain) {
    case "BillPayment": {
      const quotedCents = 14500;
      return {
        category: "bill",
        title: "Water & Electric Bill",
        vendor: "Civic Utilities",
        quotedCents,
        items: [
          { id: "water", label: "Water & Sewer (Monthly)", amount: "$52.00" },
          { id: "electric", label: "Electric Delivery & Usage", amount: "$93.00" },
        ],
        anomalyLabel:
          quotedCents > spendThresholdCents
            ? `45% above average · Over ${formatCents(spendThresholdCents)} limit`
            : "45% above average",
        privacyNote: "Card details stay private and are never stored on the device.",
      };
    }
    case "GroceryOrder": {
      const quotedCents = 7850;
      return {
        category: "grocery",
        title: "Weekly Fresh Groceries",
        vendor: "Greenleaf Market",
        quotedCents,
        items: [
          { id: "produce", label: "Fresh fruit, oatmeal & greens", amount: "$34.50" },
          { id: "pantry", label: "Low-sodium soup & dairy", amount: "$29.00" },
          { id: "delivery", label: "Curbside drop-off & service fee", amount: "$15.00" },
        ],
        anomalyLabel:
          quotedCents > spendThresholdCents ? `Over ${formatCents(spendThresholdCents)} limit` : undefined,
        privacyNote: "No health or dietary notes are shared with the store.",
      };
    }
    case "RideTrip": {
      const quotedCents = 2800;
      return {
        category: "ride",
        title: "Round-Trip Clinic Ride",
        vendor: "Uber Health",
        quotedCents,
        items: [
          { id: "outbound", label: "Outbound with 15 min boarding buffer", amount: "$14.00" },
          { id: "return", label: "Flexible return trip", amount: "$14.00" },
        ],
        anomalyLabel:
          quotedCents > spendThresholdCents ? `Over ${formatCents(spendThresholdCents)} limit` : undefined,
        privacyNote: "Driver sees pickup notes only; medical details stay private.",
      };
    }
    case "HomeHandyman":
      return {
        category: "home-service",
        title: "Grab-Bar & Hallway Light Repair",
        vendor: "Neighborhood Trusted Pro",
        quotedCents: 4400,
        items: [
          { id: "parts", label: "Stainless grab bar & fixtures", amount: "$19.00" },
          { id: "labor", label: "Vetted technician visit (1 hr)", amount: "$25.00" },
        ],
        anomalyLabel: "Requires caregiver approval",
        privacyNote: "Address and phone stay hidden until you approve this quote.",
      };
    case "RxRefill": {
      const quotedCents = 1500;
      return {
        category: "pharmacy",
        title: "Pharmacy Refill Coordination",
        vendor: "Oakwood Pharmacy",
        quotedCents,
        items: [{ id: "copay", label: "Estimated copay", amount: "$15.00" }],
        anomalyLabel:
          quotedCents > spendThresholdCents ? `Over ${formatCents(spendThresholdCents)} limit` : undefined,
        privacyNote: "Only the prescription reference is checked; personal identity stays private.",
      };
    }
    case "ClinicBooking":
      return {
        category: "appointment",
        title: "Clinic Appointment Scheduling",
        vendor: "Riverside Clinic",
        quotedCents: 0,
        items: [{ id: "booking", label: "Standard clinic appointment", amount: "$0.00" }],
        privacyNote: "Grace introduces itself as an automated assistant on calls.",
      };
  }
}
