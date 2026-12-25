// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"; spec/companion/servicesHub.md, "Story: OK what Margaret asked for from my phone, and see only what really happened"; spec/companion/notifications.md, "Story: Get a push only when something needs me, and never her private details"
import type { FamilyAlerts, GettingThere } from "../gen/app__calendar.ts";
import type { BillPayPolicy } from "../gen/concierge__billPayGuardrails.ts";
import {
  initial as emptyCalendar,
  receiptFor,
  type CalendarRole,
  type ExternalProvider,
  type SharedCalendar,
} from "../gen/companion__sharedCalendar.ts";
import type { DayRead, DigestActor } from "../gen/companion__todayDigest.ts";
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
      readonly accountId?: string;
      readonly memberId?: string;
      readonly householdId?: string;
      readonly sessionToken?: string;
      readonly pushDeviceId?: string;
    };

export type MediaKind = "RadioStation" | "VideoShow";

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
  readonly genre: string;
  readonly addedBy: string;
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

export interface SavedDetailItem {
  readonly id: string;
  readonly label: string;
  readonly value: string;
}

export type TabletTextSize = "Standard" | "Large" | "ExtraLarge";
export type TabletSpeechPace = "Slower" | "Normal" | "Faster";

export interface TabletAccessibilityPrefs {
  readonly textSize: TabletTextSize;
  readonly speechPace: TabletSpeechPace;
  readonly quietHoursEnabled: boolean;
  readonly quietHoursStart: string;
  readonly quietHoursEnd: string;
}

export interface CompanionHouseholdParityState {
  readonly savedDetails: readonly SavedDetailItem[];
  readonly accessibility: TabletAccessibilityPrefs;
}

export interface SavedHouseholdParity {
  readonly savedDetails: readonly SavedDetailItem[] | undefined;
  readonly accessibility: TabletAccessibilityPrefs | undefined;
  readonly aboutHer: CompanionAboutHerState | undefined;
}

export const INITIAL_HOUSEHOLD_PARITY: CompanionHouseholdParityState = {
  savedDetails: [],
  accessibility: {
    textSize: "Large",
    speechPace: "Normal",
    quietHoursEnabled: true,
    quietHoursStart: "21:00",
    quietHoursEnd: "07:00",
  },
};

export type BillCoSignStatus = "NeedsYourOk" | "Approved" | "Declined";

export interface BillCoSignItem {
  readonly id: string;
  readonly payee: string;
  readonly title: string;
  readonly amountCents: number;
  readonly dueLabel: string;
  readonly status: BillCoSignStatus;
}

export interface WebsiteBillReview {
  readonly householdId: string;
  readonly requestId: string;
  readonly expiresAt: number;
  readonly state: BillPayPolicy;
}

export interface CompanionBillState {
  readonly websiteReview?: WebsiteBillReview | undefined;
  readonly bills: readonly BillCoSignItem[];
  readonly billLimitCents: number;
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

export const INITIAL_ABOUT_HER: CompanionAboutHerState = {
  homeAddress: "",
  phoneNumber: "",
  doctorName: "",
  doctorPhone: "",
  pharmacyName: "",
  pharmacyPhone: "",
  allergies: "",
};

export interface CompanionNotificationPrefs {
  readonly quietOn: boolean;
  readonly quietZone?: string;
  readonly quietFrom: string;
  readonly quietTo: string;
  readonly pushPermission: "default" | "granted" | "denied";
  readonly pushTokenRegistered: boolean;
}

export interface CalendarScheduleItem {
  readonly way?: GettingThere;
  readonly id: string;
  readonly kind: "Appointment" | "FamilyVisit" | "OtherEvent";
  readonly title: string;
  readonly place: string;
  readonly date: string;
  readonly time: string;
  readonly author: string;
  readonly graceTells: boolean;
  readonly seenAtMin?: number;
  readonly movedRide?: MovedRide;
}

export interface MovedRide {
  readonly rideId: string;
  readonly date: string;
  readonly time: string;
}

const CALENDAR_ROLES: readonly CalendarRole[] = [
  "SeniorOwner",
  "PrimaryCaregiver",
  "CaregiverEditor",
  "CareHelper",
  "FamilyMember",
  "CalendarProvider",
];

/** @throws {never} */
export function storedAppointment(event: CalendarScheduleItem): SharedCalendar {
  return {
    ...emptyCalendar,
    phase: "ActiveEvent",
    author: CALENDAR_ROLES.find((role) => role === event.author) ?? "CalendarProvider",
    kind: event.kind,
    title: event.title,
    place: event.place,
    gettingThere: event.way ?? "NotChosen",
    graceTells: event.graceTells,
    graceReceipt: event.seenAtMin === undefined ? receiptFor(event.graceTells) : "SheSawIt",
    receiptAtMin: event.seenAtMin ?? 0,
  };
}

/** @throws {never} */
export function isDateAndTime(date: string, time: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    new Date(`${date}T00:00:00Z`).toJSON() === `${date}T00:00:00.000Z` &&
    /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)
  );
}

export interface CompanionCalendarMeta {
  readonly calendarRevision?: number;
  readonly activeEventId?: string;
  readonly remoteEvent?: CalendarScheduleItem | null;
  readonly activeDate: string;
  readonly activeTime: string;
  readonly extraEvents: readonly CalendarScheduleItem[];
  readonly reminders: readonly CompanionReminder[];
  readonly activeReminderId: string;
  readonly remindersRevision?: number;
  readonly reminderDay?: string;
  readonly tabletZone?: string;
  readonly familyAlerts: FamilyAlerts;
  readonly storedProvider?: ExternalProvider | undefined;
  readonly neverConnectedTold?: boolean;
}

export type ReminderRepeat = "Daily" | "OnDays" | "Once";

export type ReminderOutcome = "Upcoming" | "Done" | "Skipped" | "Snoozed" | "Reminded" | "Missed";

export interface CompanionReminder {
  readonly id: string;
  readonly title: string;
  readonly time: string;
  readonly startDate?: string;
  readonly countsFrom?: number;
  readonly outcomeDate?: string;
  readonly history?: Readonly<Record<string, "Done" | "Skipped" | "Missed">>;
  readonly repeats: ReminderRepeat;
  readonly days: readonly number[];
  readonly notes: string;
  readonly photoRef: string;
  readonly tellFamily: boolean;
  readonly outcome: ReminderOutcome;
  readonly markedByCaregiver?: boolean;
  readonly snoozes: number;
  readonly snoozedUntilIso: string;
}

// spec/app/calendar.md, "Telling the family is offered only while an alert can reach them"
/** @throws {never} */
export function familyAlertsReason(alerts: FamilyAlerts): string | undefined {
  switch (alerts) {
    case "AlertsOn":
      return undefined;
    case "NoPhoneForAlerts":
      return "No phone is set up to get these alerts yet.";
    case "AlertsTurnedOff":
      return "Missed reminders is turned off in Notifications.";
    case "AlertsNotOpen":
      return "Grace can’t send these alerts yet.";
    case "AlertsUnknown":
      return "Can’t check right now if an alert would arrive.";
  }
}

/** @throws {never} */
export function formatDateIso(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** @throws {never} */
export function reminderOnDay(reminder: CompanionReminder, day: string): boolean {
  if (reminder.startDate && day < reminder.startDate) return false;
  if (reminder.repeats === "Once") return day === (reminder.startDate ?? reminder.outcomeDate ?? formatDateIso(new Date()));
  return reminder.repeats === "Daily" || reminder.days.includes(new Date(`${day}T12:00:00`).getDay());
}

/** @throws {never} */
export function reminderForDay(item: CompanionReminder, today: string): CompanionReminder {
  if (item.repeats === "Once" || !item.outcomeDate || item.outcomeDate === today) return item;
  const { outcomeDate: _day, markedByCaregiver: _marked, ...plan } = item;
  return { ...plan, outcome: item.history?.[today] ?? "Upcoming", snoozes: 0, snoozedUntilIso: "" };
}

export const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** @throws {never} */
export function reminderScheduleWords(reminder: Pick<CompanionReminder, "repeats" | "days" | "time" | "startDate">): string {
  const at = reminder.time.trim() === "" ? "" : ` at ${formatClockTime(reminder.time)}`;
  switch (reminder.repeats) {
    case "Daily":
      return `Every day${at}`;
    case "Once":
      return `Once${reminder.startDate ? ` on ${reminder.startDate}` : ""}${at}`;
    case "OnDays":
      return `${reminder.days.map((day) => WEEKDAY_NAMES[day] ?? "").filter(Boolean).join(", ")}${at}`;
  }
}

/** @throws {never} */
export function formatClockTime(raw: string): string {
  const minute = parseClockMinute(raw);
  return minute === undefined ? raw.trim() : formatShortMinute(minute);
}

/** @throws {never} */
export function parseClockMinute(raw: string): number | undefined {
  const match = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(raw.trim());
  if (!match) return undefined;
  const rawHour = Number(match[1]);
  const minute = Number(match[2] ?? 0);
  const period = match[3]?.toLowerCase();
  if ((period === undefined && match[2] === undefined) || minute > 59 || rawHour > 23 || (period !== undefined && (rawHour < 1 || rawHour > 12))) return undefined;
  const hour = period === undefined ? rawHour : (rawHour % 12) + (period === "pm" ? 12 : 0);
  return hour * 60 + minute;
}

/** @throws {never} */
export function clockInputValue(minuteOfDay: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.trunc(minuteOfDay)));
  return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
}

/** @throws {never} */
export function tabletTimeLabel(minuteOfDay: number): string {
  return formatMinuteOfDay(minuteOfDay).toLowerCase();
}

/** @throws {never} */
export function reminderOutcomeWords(reminder: Pick<CompanionReminder, "outcome">): string {
  switch (reminder.outcome) {
    case "Done":
      return "Done";
    case "Skipped":
      return "Not today";
    case "Snoozed":
      return "Snoozed";
    case "Reminded":
      return "Reminded";
    case "Missed":
      return "Missed";
    case "Upcoming":
      return "Upcoming";
  }
}

export interface LiveKitConnection {
  readonly url: string;
  readonly roomName: string;
  readonly token: string;
  readonly transport?: "livekit" | "emulator";
}

export interface CompanionCallMediaState {
  readonly livekit: LiveKitConnection | null;
  readonly lastCoords: { readonly x: number; readonly y: number } | null;
  readonly nativeCallId: string | null;
  readonly remoteControlEnabled: boolean;
}

export interface TodaySource {
  readonly kind: "ReminderItem" | "AppointmentItem";
  readonly id: string;
  readonly day: string;
  readonly title: string;
  readonly minuteOfDay: number;
  readonly went: ReminderOutcome;
  readonly caregiverMarked: boolean;
  readonly tellFamily: boolean;
  readonly asksAgainMin: number | undefined;
}

export interface CompanionUiMetaState {
  readonly calendarEventWhenMin: number | undefined;
  readonly digestRevision?: number;
  readonly dayRead: DayRead;
  readonly todayEntries: Readonly<Record<number, TodaySource>>;
  readonly servicesRead: boolean;
  readonly serviceHomeAddress: string;
  readonly unlockedAlertDetail: string | undefined;
}

export const INITIAL_UI_META: CompanionUiMetaState = {
  calendarEventWhenMin: undefined,
  dayRead: "DayNotReadYet",
  todayEntries: {},
  servicesRead: false,
  serviceHomeAddress: "",
  unlockedAlertDetail: undefined,
};

export type CoSignTarget =
  | { readonly kind: "ride"; readonly id: string }
  | { readonly kind: "order"; readonly id: string }
  | { readonly kind: "hire"; readonly jobId: string; readonly proId: string }
  | { readonly kind: "bill"; readonly id?: string };

export const NOT_CONNECTED = "Not connected to a household yet.";

export const PRIMARY_ROLES = ["PrimaryCaregiver"] as const;
export const EDITOR_ROLES = ["PrimaryCaregiver", "CaregiverEditor"] as const;
export const REMINDER_ROLES = ["PrimaryCaregiver", "CaregiverEditor", "CareHelper"] as const;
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
export function newId(): string {
  return crypto.randomUUID();
}

/** @throws {never} */
export function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/** @throws {never} */
export function formatOrderTotal(order: { readonly totalCents: number }): string {
  return order.totalCents > 0 ? formatCents(order.totalCents) : "priced at the store";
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
  const localTime = new Date(atMin * 60_000);
  const minute = atMin >= 1440 ? localTime.getHours() * 60 + localTime.getMinutes() : atMin;
  const possessive = seniorLabel.trim() ? `${seniorLabel.trim()}'s` : "her";
  switch (category) {
    case "home_problem":
      return "Grace: something at home needs you";
    case "she_asked":
      return `${who} asked for help`;
    case "missed_call":
      return `Missed call from ${seniorLabel.trim() || "her"}`;
    case "missed_reminder":
      return `${who} hasn't answered her ${formatShortMinute(minute)} reminder`;
    case "tablet_unreachable":
      return atMin === 0 ? `Can't reach ${possessive} tablet` : `Can't reach ${possessive} tablet since ${formatShortMinute(minute)}`;
    case "needs_ok":
      return "Something needs your OK";
    case "stuck":
      return `${who} may need help on her tablet`;
    case "ride_update":
      return "Ride or delivery update";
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
