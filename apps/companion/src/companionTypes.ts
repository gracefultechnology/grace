// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"; spec/companion/servicesHub.md, "Story: OK what Margaret asked for from my phone, and see only what really happened"; spec/companion/notifications.md, "Story: Get a push only when something needs me, and never her private details"
import type { DigestActor } from "../gen/companion__todayDigest.ts";
import type { CareCircle } from "../gen/shared__careCircle.ts";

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

export const ALL_HOUSEHOLD_AREAS: readonly HouseholdArea[] = [
  "today",
  "circle",
  "vault",
  "documents",
  "calendar",
  "services",
  "calling",
  "media",
  "notifications",
];

export type HouseholdSession =
  | { readonly kind: "NotConnected" }
  | {
      readonly kind: "Connected";
      readonly role: CaregiverRole;
      readonly areas: readonly HouseholdArea[];
      readonly memberId?: string;
      readonly callerId?: string;
      readonly householdId?: string;
      readonly sessionToken?: string;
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

export interface CompanionAuditRecord {
  readonly seq: number;
  readonly householdId: string;
  readonly category: string;
  readonly resultKind: string;
  readonly actor: string;
  readonly actionCode: string;
  readonly timestampIso: string;
  readonly prevHashHex: string;
  readonly entryHashHex: string;
}

export interface CompanionActivityLogState {
  readonly records: readonly CompanionAuditRecord[] | undefined;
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

export type ApplicationCoSignStatus = "NeedsYourOk" | "WaitingForHerTap" | "Submitted" | "Declined";

export interface ApplicationCoSignItem {
  readonly caseId: string;
  readonly programId: string;
  readonly programName: string;
  readonly agencyName: string;
  readonly summary: string;
  readonly status: ApplicationCoSignStatus;
}

export interface CompanionBillState {
  readonly bills: readonly BillCoSignItem[];
  readonly applications: readonly ApplicationCoSignItem[];
  readonly billLimitCents: number;
  readonly askNewPayee: boolean;
}

export interface BenefitProgramSummary {
  readonly id: string;
  readonly name: string;
  readonly status: string;
}

export interface CompanionBenefitsState {
  readonly connected: boolean;
  readonly activeCases: number;
  readonly eligibleCount: number;
  readonly nextQuestion: string;
  readonly programs: readonly BenefitProgramSummary[];
}

export interface CompanionAboutHerState {
  readonly homeAddress: string;
  readonly phoneNumber: string;
  readonly doctorName: string;
  readonly doctorPhone: string;
  readonly pharmacyName: string;
  readonly pharmacyPhone: string;
  readonly allergies: string;
}

export interface CompanionNotificationPrefs {
  readonly quietFrom: string;
  readonly quietTo: string;
  readonly pushPermission: "default" | "granted" | "denied";
  readonly pushTokenRegistered: boolean;
}

export interface CalendarScheduleItem {
  readonly id: string;
  readonly kind: "Appointment" | "FamilyVisit" | "Reminder";
  readonly title: string;
  readonly place: string;
  readonly date: string;
  readonly time: string;
  readonly author: string;
  readonly graceTells: boolean;
}

export interface CompanionCalendarMeta {
  readonly activeDate: string;
  readonly activeTime: string;
  readonly extraEvents: readonly CalendarScheduleItem[];
}

export interface LiveKitConnection {
  readonly url: string;
  readonly roomName: string;
  readonly token: string;
}

export interface CompanionCallMediaState {
  readonly livekit: LiveKitConnection | null;
  readonly lastCoords: { readonly x: number; readonly y: number } | null;
}

export interface SavedPaymentMethod {
  readonly id: string;
  readonly brand: string;
  readonly last4: string;
  readonly expMonth?: number;
  readonly expYear?: number;
  readonly isDefault?: boolean;
}

export type DropoffPreference = "LeaveAtDoor" | "HandToMe" | "RingBell" | "CallOnArrival" | "MeetOutside";

/** @throws {never} */
export function normalizeDropoffPreference(raw: unknown): DropoffPreference {
  if (raw === "HandToMe" || raw === "RingBell" || raw === "CallOnArrival" || raw === "MeetOutside" || raw === "LeaveAtDoor") {
    return raw;
  }
  return "LeaveAtDoor";
}

export interface CompanionUiMetaState {
  readonly calendarEventWhenMin: number | undefined;
  readonly entryTitles: Readonly<Record<number, string>>;
  readonly serviceHomeAddress: string;
  readonly deliveryAddress: string;
  readonly dropoffPreference: DropoffPreference;
  readonly deliveryNote: string;
  readonly accessCodeSaved: boolean;
  readonly paymentMethods: readonly SavedPaymentMethod[];
  readonly preferredGroceryStoreId: string;
  readonly preferredMealStoreId: string;
  readonly benefitsConnected: boolean;
  readonly benefitsActiveCases: number;
  readonly unlockedAlertDetail: string | undefined;
}

export const INITIAL_UI_META: CompanionUiMetaState = {
  calendarEventWhenMin: undefined,
  entryTitles: {},
  serviceHomeAddress: "",
  deliveryAddress: "",
  dropoffPreference: "LeaveAtDoor",
  deliveryNote: "",
  accessCodeSaved: false,
  paymentMethods: [],
  preferredGroceryStoreId: "store-safeway-1",
  preferredMealStoreId: "store-homestead-1",
  benefitsConnected: false,
  benefitsActiveCases: 0,
  unlockedAlertDetail: undefined,
};

export type CoSignTarget =
  | { readonly kind: "ride"; readonly id: string }
  | { readonly kind: "order"; readonly id: string }
  | { readonly kind: "hire"; readonly jobId: string; readonly proId: string }
  | { readonly kind: "bill"; readonly id?: string }
  | { readonly kind: "application"; readonly caseId: string };

export const NOT_CONNECTED = "Not connected to a household yet.";

export const PRIMARY_ROLES = ["PrimaryCaregiver"] as const;
export const EDITOR_ROLES = ["PrimaryCaregiver", "CaregiverEditor"] as const;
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
export function resolveMemberId(session: HouseholdSession, circle?: CareCircle): string {
  if (session.kind !== "Connected") return "";
  if (session.memberId !== undefined && session.memberId.trim() !== "") return session.memberId.trim();
  if (circle !== undefined) {
    const matched = circle.knownIds.find(
      (id) =>
        id !== "senior" &&
        id !== "graceHelp" &&
        circle.roles[id] === session.role &&
        circle.statuses[id] === "ActiveMember",
    );
    if (matched !== undefined) return matched;
  }
  return memberIdForRole(session.role);
}

/** @throws {never} */
export function resolveCallerId(session: HouseholdSession, circle?: CareCircle): string {
  if (session.kind !== "Connected") return "";
  if (session.callerId !== undefined && session.callerId.trim() !== "") return session.callerId.trim();
  if (session.memberId !== undefined && session.memberId.trim() !== "") {
    const known = circle?.knownIds.includes(session.memberId.trim()) ?? false;
    if (known) return session.memberId.trim();
  }
  return callerIdForRole(session.role);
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
export function formatShortMinute(minuteOfDay: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.trunc(minuteOfDay)));
  const hour24 = Math.floor(clamped / 60);
  const minute = clamped % 60;
  const period = hour24 >= 12 ? "pm" : "am";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return minute === 0 ? `${hour12} ${period}` : `${hour12}:${String(minute).padStart(2, "0")} ${period}`;
}

/** @throws {never} */
export function formatLockScreenCopy(category: string, atMin: number, seniorLabel: string): string {
  const who = seniorLabel.trim() || "She";
  const possessive = seniorLabel.trim() ? `${seniorLabel.trim()}'s` : "her";
  switch (category) {
    case "home_problem":
      return "Grace: something at home needs you";
    case "she_asked":
      return `${who} asked for help`;
    case "missed_call":
      return `Missed call from ${seniorLabel.trim() || "her"}`;
    case "missed_reminder":
      return `${who} hasn't answered her ${formatShortMinute(atMin)} reminder`;
    case "tablet_unreachable":
      return `Can't reach ${possessive} tablet since ${formatShortMinute(atMin)}`;
    case "needs_ok":
      return "Something needs your OK";
    case "stuck":
      return `${who} may need help on her tablet`;
    case "ride_update":
      return "Ride or delivery update";
    case "grocery_substitution_needed":
      return "Shopper asked about a grocery swap";
    case "grocery_order_update":
      return "Grocery delivery update";
    case "join_answered":
      return `${who} answered your join request`;
    case "incoming_call":
      return `${who} is calling`;
    default:
      return "Grace notification";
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

/** @throws {never} */
export function formatDocumentTitle(docId: string): string {
  const trimmed = docId.trim();
  if (trimmed === "") return "Document";
  return trimmed
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/** @throws {never} */
export function formatVendorChannel(channel: string): string {
  switch (channel) {
    case "MealMeGrocery":
      return "MealMe Grocery";
    case "MealMeMeals":
      return "MealMe Meals";
    case "KrogerCart":
      return "Kroger";
    case "InstacartList":
      return "Instacart";
    case "MealSite":
      return "Meal delivery";
    default:
      return channel;
  }
}

/** @throws {never} */
export function formatStoreName(storeId: string): string {
  switch (storeId.trim()) {
    case "store-safeway-1":
      return "Safeway";
    case "store-wholefoods-1":
      return "Whole Foods Market";
    case "store-hillside-1":
      return "Hillside Neighborhood Market";
    case "store-homestead-1":
      return "Homestead Kitchen & Soup";
    case "store-maplediner-1":
      return "Maple Street Diner";
    case "":
      return "Store";
    default:
      return storeId
        .trim()
        .replace(/^store[-_]/i, "")
        .replace(/[-_]+/g, " ")
        .replace(/\b\w/g, (char) => char.toUpperCase());
  }
}

/** @throws {never} */
export function formatDropoffPreference(pref: string): string {
  switch (pref.trim()) {
    case "LeaveAtDoor":
      return "Leave at door";
    case "HandToMe":
      return "Hand to her";
    case "RingBell":
      return "Ring the bell";
    case "CallOnArrival":
      return "Call when arriving";
    case "MeetOutside":
      return "Meet outside";
    default:
      return pref.trim() || "Leave at door";
  }
}

/** @throws {never} */
export function formatSignedCents(cents: number): string {
  if (cents === 0) return "$0.00";
  const sign = cents > 0 ? "+" : "-";
  return `${sign}${formatCents(Math.abs(cents))}`;
}

/** @throws {never} */
export function formatServiceCategory(category: string): string {
  switch (category) {
    case "YardWork":
      return "Yard work";
    default:
      return category;
  }
}

/** @throws {never} */
export function formatProName(proId: string): string {
  const trimmed = proId.trim();
  if (trimmed === "") return "Service provider";
  return trimmed
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

const AUDIT_ACTION_LABELS: Readonly<Record<string, string>> = {
  doc_switches_changed: "Document sharing changed",
  "documents.updateScopes": "Document sharing changed",
  "circle.invite": "Invited someone to the circle",
  "circle.revoke": "Removed someone from the circle",
  "circle.changeCarePlan": "Care plan changed",
  "circle.chooseCallsHer": "Updated name for her",
  "circle.closeHomeHazard": "Home problem marked dealt with",
  "circle.closeHelpAlert": "Help ask marked dealt with",
  "calling.takeControl": "Took screen control",
  "calling.stopSeeing": "Stopped viewing screen",
  "calling.event": "Updated call state",
  "services.approve": "Approved a request",
  "services.decline": "Said not now to a request",
  "services.resolve_substitution": "Answered a grocery substitution",
  "services.standing_order": "Updated recurring grocery reminder",
  "privacy.hdek.crypto_shred": "Household encryption key shredded",
};

const AUDIT_ACTOR_LABELS: Readonly<Record<string, string>> = {
  AuditSenior: "Tablet owner",
  AuditPrimaryCaregiver: "Primary caregiver",
  AuditCaregiverEditor: "Caregiver",
  AuditFamilyMember: "Family member",
  AuditCareHelper: "Care helper",
  AuditConcierge: "Concierge",
  AuditEnclaveService: "Grace Enclave",
};

/** @throws {never} */
export function formatAuditAction(actionCode: string): string {
  return AUDIT_ACTION_LABELS[actionCode] ?? actionCode.replaceAll("_", " ").replaceAll(".", " · ");
}

/** @throws {never} */
export function formatAuditActor(actor: string): string {
  return AUDIT_ACTOR_LABELS[actor] ?? actor;
}

/** @throws {never} */
export function formatIsoTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** @throws {never} */
export function hashPhotoFile(file: { readonly name: string; readonly size: number; readonly lastModified: number }): string {
  const clean = file.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "photo";
  return `photo-${clean}-${file.size}-${file.lastModified}`;
}
