import { Effect, Layer, Schema } from "effect";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished } from "vitest";
import { page } from "vitest/browser";
import { Schemas as CompanionSchemas } from "../gen/companion.effect.vibe";
import { Schemas as CallingSchemas } from "../gen/shared__calling.effect.vibe";
import { initial as billPayInitial, type BillPayPolicy } from "../gen/concierge__billPayGuardrails.ts";
import { initial as deliveriesInitial, type Deliveries } from "../gen/concierge__groceryAndErrands.ts";
import { initial as servicesInitial } from "../gen/concierge__homeServices.ts";
import { initial as ridesInitial } from "../gen/concierge__ridePlanning.ts";
import { initial as circleInitial, roleOf, statusOf, type CareCircle } from "../gen/shared__careCircle.ts";
import { App } from "../src/App.tsx";
import { testSender } from "../src/actors.auth.vibe";
import {
  CallingMachine,
  createCompanionRuntime,
  type CompanionOptions,
  type CompanionRuntime,
} from "../src/companion.vibe";
import { mintEnclaveAck } from "../src/enclaveAck.ts";
import {
  EnclaveClient,
  EnclaveRequestError,
  type EnclaveAuditChainRecord,
  type EnclaveCallingActionPayload,
  type EnclaveCallingSnapshot,
  type EnclaveConciergeVoiceActionPayload,
  type EnclaveReminderActionPayload,
  type EnclaveRemindersSnapshot,
} from "../src/enclaveClient.vibe";
import { readHouseholdParity, type VoiceCallPhase } from "../src/enclaveWireSchemas.ts";
import type { WebsiteBillReview } from "../src/companionTypes.ts";
import { primeCompanion } from "../src/useCompanion.ts";
import { savedCircle } from "./nativeBridge.fixture.ts";

export type TestCallingSnapshot = Omit<EnclaveCallingSnapshot, "enclaveAck">;

export interface TestEnclaveOverrides {
  readonly circle?: CareCircle;
  readonly deliveries?: Deliveries;
  readonly bills?: BillPayPolicy;
  readonly billsDown?: () => boolean;
  readonly websiteBill?: WebsiteBillReview;
  readonly onWebsiteBill?: (requestId: string, approve: boolean) => WebsiteBillReview;
  readonly auditRecords?: readonly EnclaveAuditChainRecord[];
  readonly seniorName?: string;
  readonly digestData?: () => Readonly<Record<string, unknown>>;
  readonly calendarData?: Readonly<Record<string, unknown>>;
  readonly reminders?: () => EnclaveRemindersSnapshot | undefined;
  readonly onSyncReminders?: (payload: EnclaveReminderActionPayload) => EnclaveRemindersSnapshot;
  readonly b2bProduct?: string;
  readonly b2bItems?: readonly { readonly id: string; readonly question: string; readonly answer: string }[];
  readonly fetchCalling?: () => TestCallingSnapshot;
  readonly onSyncCalling?: (payload: EnclaveCallingActionPayload) => TestCallingSnapshot | EnclaveRequestError | void;
  readonly onVoice?: (payload: EnclaveConciergeVoiceActionPayload) => VoiceCallPhase;
}

export function makeCompanionTestEnclave(overrides: TestEnclaveOverrides = {}) {
  const auditRecords = overrides.auditRecords ?? [];
  const defaultLivekit = {
    url: "wss://livekit.grace.example",
    roomName: "room-margaret",
    token: "lk-test-tok",
  };
  return Layer.sync(EnclaveClient, () => {
    let circle = overrides.circle ?? circleInitial;
    let parity: Readonly<Record<string, unknown>> = {};
    return {
      appendAudit: () => Effect.void,
      fetchAuditChain: () => Effect.succeed(auditRecords),
      fetchAuditChainDetails: () =>
        Effect.succeed({
          records: auditRecords,
          verified: true,
          retentionMinDays: 2192,
          headHashHex: auditRecords.at(-1)?.entryHashHex ?? "hash0",
        }),
      changeCarePlan: () => Effect.void,
      fetchCircle: () =>
        Effect.sync(() => {
          const state = circle;
          return {
            householdId: "household-1",
            carePlan: state.carePlan,
            members: state.knownIds.map((id) => ({ memberId: id, role: roleOf(state, id), status: statusOf(state, id) })),
            state,
            parity: readHouseholdParity(parity),
            enclaveAck: mintEnclaveAck("/api/product/enclave/circle"),
          };
        }),
      syncCircleAction: (payload) =>
        Effect.sync(() => {
          circle = savedCircle(circle, payload);
          if (payload.section !== undefined) parity = { ...parity, [payload.section]: payload.data };
          return {
            householdId: "household-1",
            action: payload.action,
            inviteToken: payload.action === "invite" ? "tok-real" : undefined,
            enclaveAck: mintEnclaveAck("/api/product/enclave/circle"),
          };
        }),
      lookupInvite: (code) =>
        Effect.succeed({
          code,
          inviteToken: `tok-${code}`,
          inviteId: `inv-${code}`,
          householdId: "household-1",
          invitedBy: "Susan",
          firstName: "Margaret",
          memberId: "primary",
          role: "PrimaryCaregiver",
          grants: Schema.decodeUnknownSync(CompanionSchemas.ValidGrants)({
            call: true,
            screen: true,
            help: true,
            calendar: true,
            alerts: true,
          }),
        }),
      fetchPairing: () =>
        Effect.succeed({
          householdId: "household-1",
          revision: 1,
          data: {},
          enclaveAck: mintEnclaveAck("/api/product/enclave/companion/pairing"),
        }),
      syncPairing: () => Effect.succeed(mintEnclaveAck("/api/product/enclave/companion/pairing")),
      fetchDigest: () =>
        Effect.sync(() => ({
          householdId: "household-1",
          revision: 1,
          seniorName: overrides.seniorName ?? "",
          online: true,
          batteryPct: 88,
          data: overrides.digestData?.() ?? {},
          enclaveAck: mintEnclaveAck("/api/product/enclave/companion/digest"),
        })),
      fetchCalendar: () =>
        Effect.succeed({
          householdId: "household-1",
          revision: 1,
          data: overrides.calendarData ?? {},
          enclaveAck: mintEnclaveAck("/api/product/enclave/companion/calendar"),
        }),
      syncCalendar: () => Effect.succeed(mintEnclaveAck("/api/product/enclave/companion/calendar")),
      fetchReminders: () =>
        Effect.suspend(() => {
          const read: EnclaveRemindersSnapshot | undefined = overrides.reminders
            ? overrides.reminders()
            : { serverNowMs: Date.now(), reminders: [] };
          return read === undefined
            ? Effect.fail(new EnclaveRequestError({ endpoint: "/api/product/enclave/reminders", status: 503, reason: "Unreachable" }))
            : Effect.succeed({ ...read, enclaveAck: mintEnclaveAck("/api/product/enclave/reminders") });
        }),
      syncReminders: (payload) =>
        Effect.sync(() => {
          const saved = overrides.onSyncReminders?.(payload);
          return saved === undefined ? undefined : { ...saved, enclaveAck: mintEnclaveAck("/api/product/enclave/reminders") };
        }),
      fetchCalling: () =>
        Effect.sync(() => ({
          ...(overrides.fetchCalling?.() ?? { householdId: "household-1", state: undefined }),
          enclaveAck: mintEnclaveAck("/api/product/enclave/calling"),
        })),
      syncCalling: (payload) =>
        Effect.suspend(() => {
          const custom = overrides.onSyncCalling?.(payload);
          if (custom instanceof EnclaveRequestError) return Effect.fail(custom);
          return Effect.succeed({
            ...(custom ?? { householdId: "household-1", state: undefined, livekit: defaultLivekit }),
            enclaveAck: mintEnclaveAck("/api/product/enclave/calling"),
          });
        }),
      fetchDocuments: () =>
        Effect.succeed({ items: [], enclaveAck: mintEnclaveAck("/api/product/enclave/documents") }),
      syncDocumentSwitches: () => Effect.succeed(mintEnclaveAck("/api/product/enclave/documents")),
      fetchNotifications: () =>
        Effect.succeed({
          householdId: "household-1",
          revision: 0,
          data: {},
          enclaveAck: mintEnclaveAck("/api/product/enclave/companion/notifications"),
        }),
      syncNotifications: () => Effect.succeed(mintEnclaveAck("/api/product/enclave/companion/notifications")),
      registerPushToken: () => Effect.void,
      syncMedia: (payload) => Effect.succeed({ id: "data" in payload ? payload.data.id : payload.id, tabletReported: false }),
      fetchShows: () => Effect.succeed({ shows: [], onTablet: [] }),
      fetchStations: () =>
        Effect.succeed({
          revision: 1,
          stations: [{ id: "wqxr", name: "WQXR New York", genre: "classical", streamUrl: "https://stream.wqxr.org/wqxr", addedBy: "" }],
          onTablet: ["wqxr"],
        }),
      saveStations: (_action, expectedRevision, stations) => Effect.succeed({ revision: expectedRevision + 1, stations, onTablet: ["wqxr"] }),
      fetchRides: () =>
        Effect.sync(() => ({ householdId: "household-1", state: ridesInitial, enclaveAck: mintEnclaveAck("/api/product/enclave/concierge/rides") })),
      syncRide: () => Effect.succeed(mintEnclaveAck("/api/product/enclave/concierge/rides")),
      fetchDeliveries: () =>
        Effect.sync(() => ({
          householdId: "household-1",
          state: overrides.deliveries ?? deliveriesInitial,
          enclaveAck: mintEnclaveAck("/api/product/enclave/concierge/grocery"),
        })),
      syncDelivery: () => Effect.succeed(mintEnclaveAck("/api/product/enclave/concierge/grocery")),
      fetchHomeServices: () =>
        Effect.sync(() => ({
          householdId: "household-1",
          state: servicesInitial,
          enclaveAck: mintEnclaveAck("/api/product/enclave/concierge/home-services"),
        })),
      syncHomeService: () => Effect.succeed(mintEnclaveAck("/api/product/enclave/concierge/home-services")),
      fetchBills: () =>
        Effect.suspend(() => overrides.billsDown?.() === true
          ? Effect.fail(new EnclaveRequestError({ endpoint: "/api/product/enclave/concierge/bill-pay", status: 503, reason: "Unreachable" }))
          : Effect.succeed({
              householdId: "household-1",
              state: overrides.bills ?? billPayInitial,
              websiteReview: overrides.websiteBill,
              enclaveAck: mintEnclaveAck("/api/product/enclave/concierge/bill-pay"),
            })),
      reviewWebsiteBill: (id, approve) => overrides.onWebsiteBill
        ? Effect.succeed(overrides.onWebsiteBill(id, approve))
        : Effect.die("No website bill expected"),
      syncBillDecision: () => Effect.succeed(mintEnclaveAck("/api/product/enclave/concierge/bill-pay")),
      syncMedications: () => Effect.void,
      fetchEnclaveHealth: () => Effect.succeed({ status: "ok", zoneMode: "two-zone-hipaa", rlsEnforced: true }),
      fetchEnclaveSessionHealth: () =>
        Effect.succeed({
          status: "ok",
          zoneMode: "two-zone-hipaa",
          householdId: "household-1",
          memberId: "primary",
          actorRole: "PrimaryCaregiver",
          raw: { status: "ok", zoneMode: "two-zone-hipaa", rlsEnforced: true },
        }),
      fetchB2bQuestionnaire: () =>
        Effect.succeed({
          product: overrides.b2bProduct ?? "Grace",
          nonSamd: true,
          zoneMode: "two-zone-hipaa",
          wormRetentionDays: 2192,
          items: overrides.b2bItems ?? [],
        }),
      fetchConciergeVoice: () => Effect.succeed({ phase: "Idle" }),
      syncConciergeVoice: (payload) => Effect.sync(() => ({ phase: overrides.onVoice?.(payload) ?? "CallIdle" })),
      fetchHumanDesk: () =>
        Effect.succeed({ householdId: "household-1", state: { fido2Verified: true, vdiVerified: true, jitGranted: true } }),
      syncHumanDesk: () => Effect.succeed({ ok: true }),
      shredHousehold: () => Effect.succeed({ hdekStatus: "HdekDestroyed", wormAuditPreserved: true }),
    };
  });
}

export async function renderCompanionRuntime(
  runtime: CompanionRuntime,
  initialPath?: string,
  resetHistory = false,
) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const primed = await primeCompanion(runtime);
  const root = createRoot(container);
  await act(() => {
    root.render(<App companion={primed} {...(initialPath !== undefined ? { initialPath } : {})} />);
    return Promise.resolve();
  });
  onTestFinished(async () => {
    await act(() => {
      root.unmount();
      return Promise.resolve();
    });
    container.remove();
    await runtime.dispose();
    if (resetHistory && typeof window !== "undefined" && typeof window.history?.replaceState === "function") {
      window.history.replaceState(null, "", "/");
    }
  });
  return runtime;
}

export async function mountCompanionApp(options: CompanionOptions = {}, initialPath = "/") {
  const runtime = createCompanionRuntime(options);
  return renderCompanionRuntime(runtime, initialPath, true);
}

export async function placeAndAnswerIncomingCall(runtime: CompanionRuntime) {
  await runtime.runPromise(
    Effect.flatMap(CallingMachine, (m) =>
      m.send(
        {
          type: "placeCall",
          callee: "susan",
          wantsScreen: false,
          privateContext: Schema.decodeUnknownSync(CallingSchemas.SecretCallContext)("hi"),
        },
        testSender("Tablet"),
      ),
    ),
  );
  await expect.element(page.getByRole("button", { name: "Answer" })).toBeVisible();
  await page.getByRole("button", { name: "Answer" }).click();
}

export async function takeScreenControlAndTap() {
  await page.getByRole("button", { name: "Take control" }).click();
  await expect.element(page.getByRole("button", { name: "Give back control" })).toBeVisible();
  await page.getByRole("button", { name: /Tap Margaret's screen/ }).click();
}
