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
import type { ServiceDomain } from "../gen/companion__servicesHub.ts";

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
  readonly kind: "Appointment" | "FamilyVisit" | "Reminder";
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
  readonly statusMessage: string;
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
export function quoteMetaForDomain(domain: ServiceDomain, spendThresholdCents: number): ConciergeQuoteMeta {
  switch (domain) {
    case "BillPayment":
      return {
        category: "bill",
        title: "Municipal Water & Electric Bill",
        vendor: "Civic Utilities Portal",
        quotedCents: 14500,
        items: [
          { id: "water", label: "Water & Sewer (Monthly)", amount: "$52.00" },
          { id: "electric", label: "Electric Delivery & Usage", amount: "$93.00" },
        ],
        anomalyLabel: `45% above avg · Over ${formatCents(spendThresholdCents)} cap`,
        privacyNote: "Zero card PAN stored; funding uses tokenized Checkbook/Portal rail with Zone-2 Plaid average check.",
      };
    case "GroceryOrder":
      return {
        category: "grocery",
        title: "Weekly Fresh Groceries Basket",
        vendor: "Greenleaf Market (Instacart)",
        quotedCents: 7850,
        items: [
          { id: "produce", label: "Fresh fruit, oatmeal & greens", amount: "$34.50" },
          { id: "pantry", label: "Low-sodium soup & dairy", amount: "$29.00" },
          { id: "delivery", label: "Curbside drop-off & service fee", amount: "$15.00" },
        ],
        anomalyLabel: `Over ${formatCents(spendThresholdCents)} cap`,
        privacyNote: "Clinical dietary notes stripped before Zone-2 merchant submission.",
      };
    case "RideTrip":
      return {
        category: "ride",
        title: "Round-Trip Clinic Ride (Walker Buffer)",
        vendor: "Uber Health (BAA)",
        quotedCents: 2800,
        items: [
          { id: "outbound", label: "Outbound + 15m boarding buffer", amount: "$14.00" },
          { id: "return", label: "Flexible Ready-to-Go-Home leg", amount: "$14.00" },
        ],
        privacyNote: "Driver receives curbside mobility note only; appointment diagnosis stays isolated in Zone 1.",
      };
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
        anomalyLabel: "Home vendor requires caregiver co-sign",
        privacyNote: "Street address and phone stay withheld until PrimaryCaregiver approves this quote.",
      };
    case "RxRefill":
      return {
        category: "ride",
        title: "T-7 Day Pharmacy Refill Coordination",
        vendor: "Oakwood Pharmacy",
        quotedCents: 1500,
        items: [{ id: "copay", label: "Verified maintenance copay", amount: "$15.00" }],
        privacyNote: "RxNorm label lookup sends only numeric RxCUI with zero patient identity.",
      };
    case "ClinicBooking":
      return {
        category: "ride",
        title: "Outpatient Check-In Scheduling",
        vendor: "Riverside Clinic Desk",
        quotedCents: 0,
        items: [{ id: "booking", label: "Standard clinic appointment slot", amount: "$0.00" }],
        privacyNote: "Outbound shared pool call discloses Grace assistant within 3 seconds.",
      };
  }
}
