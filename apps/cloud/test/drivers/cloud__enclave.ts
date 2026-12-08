// spec/cloud/enclave.md, "Story: Route Zone-1 HIPAA enclave endpoints with BAA and sender admission"
import { createHmac } from "node:crypto";
import { NodeFileSystem } from "@effect/platform-node";
import { Store, storeLayer } from "@elizaos/cloud-worker";
import { OutboundVoiceProvider } from "@repo/concierge";
import { Effect, Layer, ManagedRuntime } from "effect";
import { effectDriver } from "vibestack/testing";
import type { Filed } from "../../gen/_conformance.ts";
import type { Driver, Options } from "../../gen/cloud__enclave.conformance.ts";
import type { EnclaveHttpActor, Event } from "../../gen/cloud__enclave.ts";
import {
  type EnclaveDependencies,
  enclaveMachineLayer,
  handleCarrierEnclaveWebhookWithGateway,
  handleEnclaveRequestWithGateway,
  handleMealMeEnclaveWebhookWithGateway,
  readEnclaveGateway,
} from "../../src/enclaveRoutes.vibe";
import type { EnclaveDbClient, EnclaveDbQueryable, EnclaveEnv } from "../../src/enclaveSchemas.ts";
import { applyGraceMigrations } from "../../src/graceMigrations.vibe";

const DRIVER_CARRIER_SECRET = "driver-carrier-secret-fixture";
const DRIVER_MEALME_WEBHOOK_SECRET = "driver-mealme-webhook-secret-fixture";
const DRIVER_SYSTEM_SECRET = "driver-system-secret-fixture";
const DRIVER_HOUSEHOLD = "hh_enclave_driver";
const DRIVER_PRIMARY_ACCOUNT = "acc_driver_primary";
const DRIVER_CONCIERGE_ACCOUNT = "acc_driver_concierge";
const DRIVER_ORIGIN = "https://enclave.driver.test";

const DRIVER_ENV: EnclaveEnv = {
  ENCLAVE_ZONE_MODE: "two-zone-hipaa",
  WEB_ORIGIN: "https://app.driver.test",
  PUBLIC_API_ORIGIN: "https://api.driver.test",
  ZONE1_BAA_EXECUTED: "true",
  TELNYX_BAA_EXECUTED: "true",
  CARRIER_WEBHOOK_SECRET: DRIVER_CARRIER_SECRET,
  MEALME_WEBHOOK_SECRET: DRIVER_MEALME_WEBHOOK_SECRET,
  MEALME_API_URL: "https://mealme.driver.test",
  MEALME_API_KEY: "driver-mealme-api-key",
  ENCLAVE_SYSTEM_SECRET: DRIVER_SYSTEM_SECRET,
  STRIPE_API_URL: "https://stripe.driver.test",
  STRIPE_API_KEY: "driver-stripe-fixture",
};

const DRIVER_DEPS: EnclaveDependencies = {
  externalFetch: (input) => {
    const urlStr = input instanceof URL ? input.toString() : typeof input === "string" ? input : input.url;
    if (urlStr.includes("/account/orders")) {
      const parsed = new URL(urlStr);
      const orderId = parsed.searchParams.get("order_id") ?? "mm-driver-ord-1";
      return Promise.resolve(
        new Response(
          JSON.stringify({
            orders: [
              {
                order_id: orderId,
                store_id: "store-driver-1",
                menu_id: "menu-driver-1",
                user_id: "hhdriver1",
                pickup: false,
                status: "in_progress",
                stage: "store_confirmed",
                tracking_link: "https://track.mealme.test/driver",
                eta_timestamp: 1764003600,
                timestamp: 1764000000,
                store_confirmed_timestamp: 1764000100,
                is_ready: false,
                total_with_tip: 2500,
                final_quote: {
                  store: "Driver Market",
                  store_address: "124 Maple Lane",
                  store_id: "store-driver-1",
                  quote_id: "q-driver-1",
                  items: [],
                  tip: 300,
                  total_with_tip: 2500,
                  added_fees: 0,
                  misc_fees: [],
                  marked_total_with_tip: 2500,
                  est_weight_buffer_cents: 0,
                  quote_expires_at: 1764000600,
                  quote: {
                    subtotal: 2000,
                    delivery_fee_cents: 0,
                    service_fee_cents: 100,
                    small_order_fee_cents: 0,
                    sales_tax_cents: 100,
                    delivery_time_min: 25,
                    delivery_time_max: 40,
                    total_without_tips: 2200,
                    expected_time_of_arrival: 1764002400,
                    scheduled: false,
                    marked_subtotal: 2000,
                    marked_total_without_tips: 2200,
                  },
                },
                refunded_amount: 0,
                receipt_url: null,
                cancelation_reason: null,
                customer_order_id: null,
                tracking: {
                  driver_latitude: null,
                  driver_longitude: null,
                  driver_name: null,
                  driver_phone: null,
                  vehicle: null,
                  dropoff_photo_url: null,
                  completion_timestamp: null,
                },
                pending_substitution: null,
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    }
    return Promise.resolve(
      new Response(JSON.stringify({ id: "cus_driver_1" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
  },
  cryptoShredPort: {
    shredHousehold: () => Promise.resolve({ kmsScheduledDeletion: true, s3ObjectsPurged: true }),
  },
  voiceProvider: Layer.succeed(OutboundVoiceProvider, {
    dialFromSharedPool: (req) =>
      Effect.succeed({
        callRef: `driver-call-${req.destinationRef}`,
        poolDid: req.poolDid,
        attestation: req.attestation,
        brandedReason: req.brandedReason,
      }),
    playDisclosure: (callRef, disclosureText) =>
      Effect.succeed({ callRef, disclosed: true as const, disclosureText }),
    setHoldMonitor: (callRef, active) =>
      Effect.succeed({ callRef, holdMonitorActive: active }),
    bridgeConference: (callRef, participantRef) =>
      Effect.succeed({ callRef, participantRef, bridged: true as const }),
    leaveVoicemail: (callRef, message) =>
      Effect.succeed({ callRef, message }),
    hangup: (callRef) =>
      Effect.succeed({ callRef, ended: true as const }),
  }),
};

interface DriverHarness {
  readonly run: <A, E>(eff: Effect.Effect<A, E, Store>) => Promise<A>;
  readonly dispose: () => Promise<void>;
  readonly db: EnclaveDbClient;
  readonly store: Store.Shape;
  stepCounter: number;
  voiceActive: boolean;
  quietHoursActive: boolean;
}

let harnessPromise: Promise<DriverHarness> | undefined;

function createGraceAppDbClient(store: Store.Shape): EnclaveDbClient {
  return {
    query: (text, values = []) =>
      Effect.runPromise(
        store.transaction(
          Effect.fn(function* (tx) {
            const rows = yield* tx.query(text, values);
            return { rows };
          }),
        ),
      ),
    withTransaction: (fn) =>
      Effect.runPromise(
        store.transaction(
          Effect.fn(function* (tx) {
            yield* tx.query("SET LOCAL ROLE grace_app");
            const queryable: EnclaveDbQueryable = {
              query: (sql, params = []) =>
                Effect.runPromise(
                  Effect.gen(function* () {
                    const rows = yield* tx.query(sql, params);
                    return { rows };
                  }),
                ),
            };
            return yield* Effect.tryPromise(() => fn(queryable));
          }),
        ),
      ),
  };
}

async function initDriverHarness(): Promise<DriverHarness> {
  const runtime = ManagedRuntime.make(
    Layer.mergeAll(
      NodeFileSystem.layer,
      storeLayer({ kind: "pglite", file: undefined }),
    ),
  );
  const store = await runtime.runPromise(
    Effect.gen(function* () {
      yield* applyGraceMigrations(Date.now());
      const s = yield* Store;
      yield* s.transaction(
        Effect.fn(function* (tx) {
          yield* tx.query(
            "INSERT INTO grace_households (household_id, account_key) VALUES ($1, $2)",
            [DRIVER_HOUSEHOLD, DRIVER_PRIMARY_ACCOUNT],
          );
          yield* tx.query(
            "INSERT INTO grace_household_keys (household_id, kms_key_arn) VALUES ($1, $2)",
            [DRIVER_HOUSEHOLD, `alias/grace-hdek-${DRIVER_HOUSEHOLD}`],
          );
          yield* tx.query(
            "INSERT INTO grace_care_circle_members (household_id, member_id, actor_role, member_status, invited_by, account_key, display_name, access_level, benefits_access) VALUES ($1, 'senior', 'SeniorOwner', 'ActiveMember', 'seed', 'acc_driver_senior', 'Margaret', 'CallOnly', TRUE)",
            [DRIVER_HOUSEHOLD],
          );
          yield* tx.query(
            "INSERT INTO grace_care_circle_members (household_id, member_id, actor_role, member_status, invited_by, account_key, display_name, access_level, benefits_access) VALUES ($1, 'primary', 'PrimaryCaregiver', 'ActiveMember', 'seed', $2, 'Susan', 'HelpOnScreen', TRUE)",
            [DRIVER_HOUSEHOLD, DRIVER_PRIMARY_ACCOUNT],
          );
          yield* tx.query(
            "INSERT INTO grace_care_circle_members (household_id, member_id, actor_role, member_status, invited_by, account_key, display_name, access_level, benefits_access) VALUES ($1, 'concierge', 'ConciergeAgent', 'ActiveMember', 'seed', $2, 'Desk', 'CallOnly', FALSE)",
            [DRIVER_HOUSEHOLD, DRIVER_CONCIERGE_ACCOUNT],
          );
        }),
      );
      return s;
    }),
  );
  const db = createGraceAppDbClient(store);
  return {
    run: (eff) => runtime.runPromise(eff),
    dispose: () => runtime.dispose(),
    db,
    store,
    stepCounter: 0,
    voiceActive: false,
    quietHoursActive: false,
  };
}

function getDriverHarness(): Promise<DriverHarness> {
  if (harnessPromise === undefined) {
    harnessPromise = initDriverHarness();
  }
  return harnessPromise;
}

async function seedEphemeralHousehold(harness: DriverHarness, seq: number): Promise<{ readonly householdId: string; readonly account: string }> {
  const householdId = `hh_driver_shred_${String(seq)}`;
  const account = `acc_driver_shred_${String(seq)}`;
  await harness.run(
    harness.store.transaction(
      Effect.fn(function* (tx) {
        yield* tx.query("INSERT INTO grace_households (household_id, account_key) VALUES ($1, $2)", [householdId, account]);
        yield* tx.query("INSERT INTO grace_household_keys (household_id, kms_key_arn) VALUES ($1, $2)", [householdId, `alias/grace-hdek-${householdId}`]);
        yield* tx.query(
          "INSERT INTO grace_care_circle_members (household_id, member_id, actor_role, member_status, invited_by, account_key, display_name, access_level, benefits_access) VALUES ($1, 'primary', 'PrimaryCaregiver', 'ActiveMember', 'seed', $2, 'Susan', 'HelpOnScreen', TRUE)",
          [householdId, account],
        );
      }),
    ),
  );
  return { householdId, account };
}

async function seedDeletableDocument(harness: DriverHarness, documentId: string): Promise<void> {
  await harness.run(
    harness.store.transaction(
      Effect.fn(function* (tx) {
        yield* tx.query(
          "INSERT INTO grace_documents (household_id, document_id, doc_category, visibility_scope, ciphertext_blob) VALUES ($1, $2, 'GeneralDocument', 'SeniorAndCaregiver', decode('deadbeef', 'hex'))",
          [DRIVER_HOUSEHOLD, documentId],
        );
      }),
    ),
  );
}

const recordedReceipts = new Map<string, readonly Filed[]>();

function asEnclaveHttpActor(value: unknown): EnclaveHttpActor | undefined {
  return value === "SignedInSession" || value === "CarrierWebhook" || value === "MealMeWebhook" ? value : undefined;
}

interface BuiltHttpCall {
  readonly request: Request;
  readonly url: URL;
  readonly account: string;
  readonly isCarrierRoute: boolean;
}

async function buildHttpCallForEvent(harness: DriverHarness, event: Event): Promise<BuiltHttpCall> {
  harness.stepCounter += 1;
  const seq = harness.stepCounter;
  const makeJson = (
    method: "POST" | "DELETE",
    path: string,
    body?: unknown,
    extraHeaders?: Readonly<Record<string, string>>,
    account = DRIVER_PRIMARY_ACCOUNT,
    isCarrierRoute = false,
  ): BuiltHttpCall => {
    const url = new URL(`${DRIVER_ORIGIN}${path}`);
    const headers: Record<string, string> = {
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(extraHeaders ?? {}),
    };
    const request = new Request(url, {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { request, url, account, isCarrierRoute };
  };

  switch (event.type) {
    case "appendAudit":
      return makeJson("POST", "/api/product/enclave/audit", {
        category: "Auth",
        resultKind: "AllowAudit",
        actionCode: `driver.audit.${String(seq)}`,
      });
    case "admitPhiRoute":
      return makeJson("POST", "/api/product/enclave/phi/route", { endpoint: "AwsRdsPostgres" });
    case "dispatchZoneTwo":
      return makeJson("POST", "/api/product/enclave/zone2/dispatch", {
        vendor: "StripeVendor",
        payload: { householdId: "hh_opaque_driver", planCode: "grace_care_plus" },
      });
    case "shredHousehold": {
      const target = await seedEphemeralHousehold(harness, seq);
      return makeJson(
        "POST",
        "/api/product/enclave/privacy/shred",
        { confirmHouseholdId: target.householdId },
        undefined,
        target.account,
      );
    }
    case "mutateCircle":
      return makeJson("POST", "/api/product/enclave/circle", {
        action: "invite",
        memberId: `member_${String(seq)}`,
        name: `Member ${String(seq)}`,
        role: "FamilyMember",
      });
    case "mutateCalling":
      return makeJson("POST", "/api/product/enclave/calling", { action: "syncCircle" }, { "x-grace-system-secret": DRIVER_SYSTEM_SECRET });
    case "mutateBenefits":
      return makeJson("POST", "/api/product/enclave/benefits", {
        action: "setFact",
        key: "HouseholdSize",
        value: { tag: "Count", n: 1 },
      });
    case "uploadDocument":
      return makeJson("POST", "/api/product/enclave/documents", {
        action: "ingest",
        documentId: `doc_${String(seq)}`,
        docCategory: "GeneralDocument",
        visibilityScope: "SeniorAndCaregiver",
        ciphertextHex: "deadbeef",
      });
    case "deleteDocument": {
      const docId = `del_${String(seq)}`;
      await seedDeletableDocument(harness, docId);
      return makeJson("DELETE", `/api/product/enclave/documents?documentId=${encodeURIComponent(docId)}`);
    }
    case "mutateVaultEnvelopes":
      return makeJson("POST", "/api/product/enclave/vault/envelopes", {
        kind: "sealedItem",
        itemId: `item_${String(seq)}`,
        origin: "https://bank.driver.test",
        epoch: 1,
        dekIvHex: "ab".repeat(12),
        wrappedDekHex: "ab".repeat(16),
        wrappedDekTagHex: "ab".repeat(16),
        itemIvHex: "ab".repeat(12),
        ciphertextHex: "deadbeef",
        authTagHex: "ab".repeat(16),
      });
    case "mutateVaultRecovery":
      return makeJson("POST", "/api/product/enclave/vault/recovery", {
        action: "escrow",
        enclaveShareCiphertextHex: "ab".repeat(16),
        enclaveShareCommitmentHex: "a".repeat(64),
      });
    case "mutateConciergeTasks":
      return makeJson("POST", "/api/product/enclave/concierge/tasks", {
        action: "intake",
        taskId: `task_${String(seq)}`,
        vaultSlice: "RideSlice",
        budgetCapCents: 5000,
      });
    case "mutateConciergeVoice": {
      if (harness.voiceActive) {
        return makeJson("POST", "/api/product/enclave/concierge/voice", { action: "end" }, undefined, DRIVER_CONCIERGE_ACCOUNT);
      }
      return makeJson(
        "POST",
        "/api/product/enclave/concierge/voice",
        {
          action: "dial",
          poolDid: "+15550100001",
          destinationRef: `+1555010${String(seq).padStart(4, "0")}`,
          brandedReason: "Appointment Confirmation",
        },
        undefined,
        DRIVER_CONCIERGE_ACCOUNT,
      );
    }
    case "deliverCarrierVoiceWebhook":
      return makeJson(
        "POST",
        "/api/product/enclave/concierge/voice/carrier",
        { action: "inbound", inboundKind: "ColdUnmatchedInbound" },
        { "x-grace-carrier-secret": DRIVER_CARRIER_SECRET },
        DRIVER_PRIMARY_ACCOUNT,
        true,
      );
    case "deliverMealMeWebhook": {
      const payload = {
        order_id: `mm-driver-${String(seq)}`,
        event: "store_confirmed",
        household_id: DRIVER_HOUSEHOLD,
      };
      const raw = JSON.stringify(payload);
      const sig = `sha256=${createHmac("sha256", DRIVER_MEALME_WEBHOOK_SECRET).update(raw, "utf8").digest("hex")}`;
      return makeJson(
        "POST",
        "/api/product/enclave/concierge/grocery/webhook",
        payload,
        { "x-mealme-signature": sig, "x-grace-household-id": DRIVER_HOUSEHOLD },
        DRIVER_PRIMARY_ACCOUNT,
        false,
      );
    }
    case "mutateConciergeRides":
      return makeJson("POST", "/api/product/enclave/concierge/rides", {
        action: "configureRides",
        fareCapCents: 5000,
        askEveryTime: false,
        mobility: "Standard",
        riderPhone: "MobilePhone",
      });
    case "mutateConciergeGrocery":
      return makeJson("POST", "/api/product/enclave/concierge/grocery", {
        action: "configureGroceryPolicy",
        spendCapCents: 10000,
        askEveryTime: false,
        policy: "PickSimilar",
      });
    case "mutateConciergeMedications":
      return makeJson("POST", "/api/product/enclave/concierge/medications", {
        action: "addMedicine",
        medId: `med_${String(seq)}`,
        name: "Lisinopril",
        rxCui: "314076",
        daysSupply: 30,
        refillsLeft: 2,
        controlled: false,
        expectedCopay: 1000,
      });
    case "mutateConciergeBillPay":
      return makeJson("POST", "/api/product/enclave/concierge/bill-pay", {
        action: "configureBillPolicy",
        autoLimitCents: 15000,
        askEveryTime: false,
        carePlan: "Independent",
      });
    case "mutateConciergeHomeServices":
      return makeJson("POST", "/api/product/enclave/concierge/home-services", {
        action: "setServiceCap",
        serviceCapCents: 20000,
        askEveryTime: false,
      });
    case "mutateConciergeHumanDesk":
      return makeJson(
        "POST",
        "/api/product/enclave/concierge/human-desk",
        {
          action: "evaluateAccess",
          target: "TaskContextVault",
          reqAgent: "agent-1",
          reqTicket: "t1",
        },
        { "x-grace-system-secret": DRIVER_SYSTEM_SECRET },
        DRIVER_CONCIERGE_ACCOUNT,
      );
    case "syncCompanionDigest":
      return makeJson("POST", "/api/product/enclave/companion/digest", { action: "save", data: { seq, online: true, batteryPct: 95 } });
    case "syncCompanionCalendar":
      return makeJson("POST", "/api/product/enclave/companion/calendar", { action: "save", data: { seq } });
    case "syncCompanionServices":
      return makeJson("POST", "/api/product/enclave/companion/services", { action: "save", data: { seq } });
    case "syncCompanionNotifications":
      return makeJson("POST", "/api/product/enclave/companion/notifications", { action: "save", data: { seq } });
    case "syncCompanionPairing":
      return makeJson("POST", "/api/product/enclave/companion/pairing", { action: "save", data: { seq } });
    case "syncCompanionMedia":
      return makeJson("POST", "/api/product/enclave/companion/media", { action: "save", data: { id: `m_${String(seq)}`, tabletReported: false } });
    case "syncCompanionPushToken":
      return makeJson("POST", "/api/product/enclave/companion/push-token", {
        deviceId: "drv-dev",
        platform: "apns",
        token: `drv-tok-${String(seq)}`,
      });
    case "mutateReminders":
      return makeJson("POST", "/api/product/enclave/reminders", {
        action: "upsert",
        reminder: {
          id: `rem_${String(seq)}`,
          title: "Morning walk",
          timeIso: "2026-12-06T09:00:00Z",
        },
      });
    case "mutateWellness":
      return makeJson("POST", "/api/product/enclave/wellness", {
        action: "setQuietHours",
        active: !harness.quietHoursActive,
      });
    case "mutateDeviceHardening":
      return makeJson("POST", "/api/product/enclave/device/hardening", {
        action: "enroll",
        deviceId: `tablet-${String(seq)}`,
        platform: "StockAndroidTablet",
      });
    case "mutateComplianceB2b":
      return makeJson(
        "POST",
        "/api/product/enclave/compliance/b2b-questionnaire",
        { action: "setChannel", channel: "ConsumerD2c" },
        { "x-grace-system-secret": DRIVER_SYSTEM_SECRET },
      );
  }
}

const refusalTags = new Set(["NoEnclaveRoute", "NotAnEvent", "NotThisSender", "Rejected"]);

const knownEventTypes = new Set<string>([
  "appendAudit",
  "admitPhiRoute",
  "dispatchZoneTwo",
  "shredHousehold",
  "mutateCircle",
  "mutateCalling",
  "mutateBenefits",
  "uploadDocument",
  "deleteDocument",
  "mutateVaultEnvelopes",
  "mutateVaultRecovery",
  "mutateConciergeTasks",
  "mutateConciergeVoice",
  "deliverCarrierVoiceWebhook",
  "deliverMealMeWebhook",
  "mutateConciergeRides",
  "mutateConciergeGrocery",
  "mutateConciergeMedications",
  "mutateConciergeBillPay",
  "mutateConciergeHomeServices",
  "mutateConciergeHumanDesk",
  "syncCompanionDigest",
  "syncCompanionCalendar",
  "syncCompanionServices",
  "syncCompanionNotifications",
  "syncCompanionPairing",
  "syncCompanionMedia",
  "syncCompanionPushToken",
  "mutateReminders",
  "mutateWellness",
  "mutateDeviceHardening",
  "mutateComplianceB2b",
]);

function parseDriverEvent(payload: unknown): Event | undefined {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) return undefined;
  const type = (payload as Record<string, unknown>).type;
  if (typeof type !== "string" || !knownEventTypes.has(type)) return undefined;
  return { type } as Event;
}

function executeEnclaveStep(instanceKey: string, payload: unknown, sender?: unknown) {
  recordedReceipts.set(instanceKey, []);
  const actor = asEnclaveHttpActor(sender);
  if (actor === undefined) return Effect.succeed("refused" as const);
  const event = parseDriverEvent(payload);
  if (event === undefined) return Effect.succeed("refused" as const);
  if (actor === "CarrierWebhook" && event.type !== "deliverCarrierVoiceWebhook") {
    return Effect.succeed("refused" as const);
  }
  if (actor === "MealMeWebhook" && event.type !== "deliverMealMeWebhook") {
    return Effect.succeed("refused" as const);
  }
  if (actor === "SignedInSession" && (event.type === "deliverCarrierVoiceWebhook" || event.type === "deliverMealMeWebhook")) {
    return Effect.succeed("refused" as const);
  }
  return Effect.promise(() => getDriverHarness()).pipe(
    Effect.flatMap((harness) =>
      Effect.promise(() => buildHttpCallForEvent(harness, event)).pipe(
        Effect.flatMap((call) => {
          if (actor === "CarrierWebhook") {
            return handleCarrierEnclaveWebhookWithGateway(call.request, DRIVER_ENV, harness.db, DRIVER_HOUSEHOLD);
          }
          if (actor === "MealMeWebhook") {
            return handleMealMeEnclaveWebhookWithGateway(call.request, call.url, DRIVER_ENV, harness.db, DRIVER_DEPS);
          }
          return handleEnclaveRequestWithGateway(
            call.request,
            call.url,
            DRIVER_ENV,
            harness.db,
            { account: call.account },
            DRIVER_DEPS,
          );
        }),
        Effect.map(({ response, receipts }) => {
          if (response.status >= 200 && response.status < 300) {
            if (event.type === "mutateConciergeVoice") {
              harness.voiceActive = !harness.voiceActive;
            }
            if (event.type === "mutateWellness") {
              harness.quietHoursActive = !harness.quietHoursActive;
            }
            recordedReceipts.set(instanceKey, receipts);
            return "accepted" as const;
          }
          return "refused" as const;
        }),
      ),
    ),
    Effect.catchIf(
      (error) => refusalTags.has(error._tag),
      () => Effect.succeed("refused" as const),
    ),
  );
}

export const options: Options = {
  keys: ["enclave"],
  walks: 8,
  steps: 30,
  receipts: {
    appendAudit: ["/api/product/enclave/audit", "worm-audit-append"],
    admitPhiRoute: ["/api/product/enclave/phi/route", "phi-access"],
    dispatchZoneTwo: ["/api/product/enclave/zone2/dispatch", "zone2-dispatch"],
    shredHousehold: ["/api/product/enclave/privacy/shred", "crypto-shred-kms", "crypto-shred-s3"],
    mutateCircle: ["/api/product/enclave/circle"],
    mutateCalling: ["/api/product/enclave/calling"],
    mutateBenefits: ["/api/product/enclave/benefits"],
    uploadDocument: ["/api/product/enclave/documents"],
    deleteDocument: ["/api/product/enclave/documents"],
    mutateVaultEnvelopes: ["/api/product/enclave/vault/envelopes"],
    mutateVaultRecovery: ["/api/product/enclave/vault/recovery"],
    mutateConciergeTasks: ["/api/product/enclave/concierge/tasks"],
    mutateConciergeVoice: ["/api/product/enclave/concierge/voice"],
    deliverCarrierVoiceWebhook: ["/api/product/enclave/concierge/voice/carrier"],
    deliverMealMeWebhook: ["/api/product/enclave/concierge/grocery/webhook"],
    mutateConciergeRides: ["/api/product/enclave/concierge/rides"],
    mutateConciergeGrocery: ["/api/product/enclave/concierge/grocery"],
    mutateConciergeMedications: ["/api/product/enclave/concierge/medications"],
    mutateConciergeBillPay: ["/api/product/enclave/concierge/bill-pay"],
    mutateConciergeHomeServices: ["/api/product/enclave/concierge/home-services"],
    mutateConciergeHumanDesk: ["/api/product/enclave/concierge/human-desk"],
    syncCompanionDigest: ["/api/product/enclave/companion/digest"],
    syncCompanionCalendar: ["/api/product/enclave/companion/calendar"],
    syncCompanionServices: ["/api/product/enclave/companion/services"],
    syncCompanionNotifications: ["/api/product/enclave/companion/notifications"],
    syncCompanionPairing: ["/api/product/enclave/companion/pairing"],
    syncCompanionMedia: ["/api/product/enclave/companion/media"],
    syncCompanionPushToken: ["/api/product/enclave/companion/push-token"],
    mutateReminders: ["/api/product/enclave/reminders"],
    mutateWellness: ["/api/product/enclave/wellness"],
    mutateDeviceHardening: ["/api/product/enclave/device/hardening"],
    mutateComplianceB2b: ["/api/product/enclave/compliance/b2b-questionnaire"],
  },
};

const baseDriver = effectDriver(enclaveMachineLayer, {
  dispatch: (key, event, by) => executeEnclaveStep(key, event, by),
  receive: (key, raw, by) => executeEnclaveStep(key, raw, by),
  observe: () => readEnclaveGateway(),
  observeReceipts: (key) => Effect.sync(() => recordedReceipts.get(key) ?? []),
});

export const driver: Driver & AsyncDisposable = {
  ...baseDriver,
  async [Symbol.asyncDispose]() {
    await baseDriver[Symbol.asyncDispose]();
    if (harnessPromise !== undefined) {
      const harness = await harnessPromise;
      harnessPromise = undefined;
      await harness.dispose();
    }
  },
};
