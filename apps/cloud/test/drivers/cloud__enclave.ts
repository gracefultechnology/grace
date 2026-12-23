// spec/cloud/enclave.md, "Story: Route Zone-1 HIPAA enclave endpoints with BAA and sender admission"; spec/cloud/enclave.md, "Story: Keep a household's photos and papers in one place"
import { createHash } from "node:crypto";
import http from "node:http";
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
  handleProviderEventEnclaveWebhookWithGateway,
  readEnclaveGateway,
} from "../../src/enclaveRoutes.vibe";
import type { EnclaveDbClient, EnclaveDbQueryable, EnclaveEnv } from "../../src/enclaveSchemas.ts";
import { applyGraceMigrations } from "../../src/graceMigrations.vibe";

const DRIVER_CARRIER_SECRET = "driver-carrier-secret-fixture";
const DRIVER_SYSTEM_SECRET = "driver-system-secret-fixture";
const DRIVER_HOUSEHOLD = "hh_enclave_driver";
const DRIVER_PRIMARY_ACCOUNT = "acc_driver_primary";
const DRIVER_CONCIERGE_ACCOUNT = "acc_driver_concierge";
const DRIVER_ORIGIN = "https://enclave.driver.test";

function makeDriverEnv(stripeOrigin: string): EnclaveEnv {
  return {
    ENCLAVE_ZONE_MODE: "two-zone-hipaa",
    WEB_ORIGIN: "https://app.driver.test",
    PUBLIC_API_ORIGIN: "https://api.driver.test",
    ZONE1_BAA_EXECUTED: "true",
    TELNYX_BAA_EXECUTED: "true",
    GRACE_ENABLE_VIDEO_CALLING: "true",
    CARRIER_WEBHOOK_SECRET: DRIVER_CARRIER_SECRET,
    ENCLAVE_SYSTEM_SECRET: DRIVER_SYSTEM_SECRET,
    STRIPE_API_URL: stripeOrigin,
    STRIPE_API_KEY: "driver-stripe-fixture",
    S3_ENDPOINT_URL: stripeOrigin,
    S3_API_KEY: "AKIADRIVER:driver-s3-fixture",
  };
}

const DRIVER_DEPS: EnclaveDependencies = {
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
  readonly env: EnclaveEnv;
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
  const stripeServer = http.createServer((req, res) => {
    req.resume();
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ id: "cus_driver_1" }));
  });
  await new Promise<void>((resolve, reject) => {
    stripeServer.once("error", reject);
    stripeServer.listen(0, "127.0.0.1", () => resolve());
  });
  const addr = stripeServer.address();
  const stripePort = typeof addr === "object" && addr !== null ? addr.port : 0;
  const env = makeDriverEnv(`http://127.0.0.1:${String(stripePort)}`);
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
            "INSERT INTO grace_care_circle_members (household_id, member_id, actor_role, member_status, invited_by, account_key, display_name, can_view_screen, can_control_screen) VALUES ($1, 'senior', 'SeniorOwner', 'ActiveMember', 'seed', 'acc_driver_senior', 'Margaret', FALSE, FALSE)",
            [DRIVER_HOUSEHOLD],
          );
          yield* tx.query(
            "INSERT INTO grace_care_circle_members (household_id, member_id, actor_role, member_status, invited_by, account_key, display_name, can_view_screen, can_control_screen) VALUES ($1, 'primary', 'PrimaryCaregiver', 'ActiveMember', 'seed', $2, 'Susan', TRUE, TRUE)",
            [DRIVER_HOUSEHOLD, DRIVER_PRIMARY_ACCOUNT],
          );
          yield* tx.query(
            "INSERT INTO grace_care_circle_members (household_id, member_id, actor_role, member_status, invited_by, account_key, display_name, can_view_screen, can_control_screen) VALUES ($1, 'concierge', 'ConciergeAgent', 'ActiveMember', 'seed', $2, 'Desk', FALSE, FALSE)",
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
    dispose: async () => {
      stripeServer.close();
      stripeServer.closeAllConnections();
      await runtime.dispose();
    },
    db,
    store,
    env,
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
          "INSERT INTO grace_care_circle_members (household_id, member_id, actor_role, member_status, invited_by, account_key, display_name, can_view_screen, can_control_screen) VALUES ($1, 'primary', 'PrimaryCaregiver', 'ActiveMember', 'seed', $2, 'Susan', TRUE, TRUE)",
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

const DRIVER_FILE = new TextEncoder().encode("driver file");
const DRIVER_FILE_HASH = createHash("sha256").update(DRIVER_FILE).digest("hex");

async function seedHouseholdFile(harness: DriverHarness, mediaId: string): Promise<void> {
  await harness.run(
    harness.store.transaction(
      Effect.fn(function* (tx) {
        yield* tx.query(
          "INSERT INTO grace_household_media (household_id, media_id, sender_member_id, kind, name, content_type, byte_count, sha256_hex, state) VALUES ($1, $2, 'primary', 'HouseholdPhoto', 'Lake.jpg', 'image/jpeg', $3, $4, 'MediaExpected')",
          [DRIVER_HOUSEHOLD, mediaId, DRIVER_FILE.byteLength, DRIVER_FILE_HASH],
        );
      }),
    ),
  );
}

async function seedProviderOperation(harness: DriverHarness, opId: string, providerRef: string, key: string): Promise<void> {
  const opState = {
    phase: "OpAccepted",
    approvalRevision: 1,
    amountCents: 2500,
    idempotencyKey: key,
    providerRef,
    attempts: 1,
    evidenceRef: "",
    statusRank: 1,
    appliedEvents: 0,
    ignoredEvents: 0,
    manuallyResolved: false,
  };
  await harness.run(
    harness.store.transaction(
      Effect.fn(function* (tx) {
        yield* tx.query(
          "INSERT INTO grace_provider_operations (operation_id, household_id, vertical, action, subject_id, provider, approval_revision, amount_cents, quote_ref, anchor_hash, idempotency_key, provider_ref, correlation_id, phase, state_json, evidence_json, last_error) VALUES ($1, $2, 'bill-pay', 'dispatchPayment', 'utility', 'Checkbook', 1, 2500, 'CheckbookDigital:tok', $3, $4, $5, $6, 'OpAccepted', $7::jsonb, '{}'::jsonb, '')",
          [opId, DRIVER_HOUSEHOLD, `anchor-${opId}`, key, providerRef, `corr-${opId}`, JSON.stringify(opState)],
        );
      }),
    ),
  );
}

async function signHmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return Buffer.from(sig).toString("hex");
}

const recordedReceipts = new Map<string, readonly Filed[]>();

function asEnclaveHttpActor(value: unknown): EnclaveHttpActor | undefined {
  return value === "SignedInSession" || value === "CarrierWebhook" || value === "ProviderAdapter" ? value : undefined;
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
    case "announceMedia":
      return makeJson("POST", "/api/product/enclave/media", {
        action: "announce",
        mediaId: `announced-${String(seq)}`,
        kind: "HouseholdPhoto",
        name: "Lake.jpg",
        contentType: "image/jpeg",
        bytes: DRIVER_FILE.byteLength,
        sha256: DRIVER_FILE_HASH,
      });
    case "storeMediaContent": {
      const mediaId = `stored-${String(seq)}-file`;
      await seedHouseholdFile(harness, mediaId);
      const url = new URL(`${DRIVER_ORIGIN}/api/product/enclave/media/content?mediaId=${mediaId}`);
      return { request: new Request(url, { method: "PUT", body: DRIVER_FILE }), url, account: DRIVER_PRIMARY_ACCOUNT, isCarrierRoute: false };
    }
    case "removeMedia": {
      const mediaId = `removed-${String(seq)}-file`;
      await seedHouseholdFile(harness, mediaId);
      return makeJson("DELETE", `/api/product/enclave/media?mediaId=${mediaId}`);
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
          poolDid: "+15135550101",
          destinationRef: `+1513555${String(seq % 10000).padStart(4, "0")}`,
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
    case "syncCompanionStations":
      return makeJson("POST", "/api/product/enclave/companion/stations", { action: "save", data: { stations: [{ id: `s_${String(seq)}`, name: "WQXR New York", genre: "classical", streamUrl: "https://stream.wqxr.org/wqxr", addedBy: "Susan" }] } });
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
    case "mutateConciergeOperations": {
      const opId = `drv-op-${String(seq)}`;
      const ref = `cb-drv-${String(seq)}`;
      await seedProviderOperation(harness, opId, ref, `key-${opId}`);
      return makeJson(
        "POST",
        "/api/product/enclave/concierge/operations",
        { action: "resolveManual", operationId: opId, confirmed: true, providerRef: ref, evidenceRef: `ev-${String(seq)}` },
        { "x-grace-system-secret": DRIVER_SYSTEM_SECRET },
      );
    }
    case "deliverProviderEvent": {
      const opId = `drv-ev-op-${String(seq)}`;
      const ref = `cb-ev-${String(seq)}`;
      await seedProviderOperation(harness, opId, ref, `key-${opId}`);
      const payload = {
        provider: "Checkbook",
        eventId: `evt-drv-${String(seq)}`,
        providerRef: ref,
        eventType: "check.paid",
        status: "paid",
        occurredAt: new Date().toISOString(),
      };
      const rawBody = JSON.stringify(payload);
      const ts = String(Math.floor(Date.now() / 1000));
      const path = "/api/product/enclave/concierge/provider-events";
      const bodyHash = createHash("sha256").update(rawBody, "utf8").digest("hex");
      const sig = `sha256=${await signHmacSha256Hex(DRIVER_SYSTEM_SECRET, `POST\n${path}\n${ts}\n${bodyHash}`)}`;
      const url = new URL(`${DRIVER_ORIGIN}${path}`);
      const request = new Request(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-grace-system-actor": "ProviderAdapter",
          "x-grace-system-timestamp": ts,
          "x-grace-system-signature": sig,
        },
        body: rawBody,
      });
      return { request, url, account: DRIVER_PRIMARY_ACCOUNT, isCarrierRoute: false };
    }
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
  "uploadDocument",
  "deleteDocument",
  "announceMedia",
  "storeMediaContent",
  "removeMedia",
  "mutateVaultEnvelopes",
  "mutateVaultRecovery",
  "mutateConciergeTasks",
  "mutateConciergeVoice",
  "deliverCarrierVoiceWebhook",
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
  "syncCompanionStations",
  "syncCompanionPushToken",
  "mutateReminders",
  "mutateWellness",
  "mutateDeviceHardening",
  "mutateComplianceB2b",
  "mutateConciergeOperations",
  "deliverProviderEvent",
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
  if (actor === "ProviderAdapter" && event.type !== "deliverProviderEvent") {
    return Effect.succeed("refused" as const);
  }
  if (actor === "SignedInSession" && (event.type === "deliverCarrierVoiceWebhook" || event.type === "deliverProviderEvent")) {
    return Effect.succeed("refused" as const);
  }
  return Effect.promise(() => getDriverHarness()).pipe(
    Effect.flatMap((harness) =>
      Effect.promise(() => buildHttpCallForEvent(harness, event)).pipe(
        Effect.flatMap((call) => {
          if (actor === "CarrierWebhook") {
            return handleCarrierEnclaveWebhookWithGateway(call.request, harness.env, harness.db, DRIVER_HOUSEHOLD);
          }
          if (actor === "ProviderAdapter") {
            return handleProviderEventEnclaveWebhookWithGateway(call.request, harness.env, harness.db);
          }
          return handleEnclaveRequestWithGateway(
            call.request,
            call.url,
            harness.env,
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
    uploadDocument: ["/api/product/enclave/documents"],
    deleteDocument: ["/api/product/enclave/documents"],
    announceMedia: ["/api/product/enclave/media"],
    storeMediaContent: ["/api/product/enclave/media/content"],
    removeMedia: ["/api/product/enclave/media"],
    mutateVaultEnvelopes: ["/api/product/enclave/vault/envelopes"],
    mutateVaultRecovery: ["/api/product/enclave/vault/recovery"],
    mutateConciergeTasks: ["/api/product/enclave/concierge/tasks"],
    mutateConciergeVoice: ["/api/product/enclave/concierge/voice"],
    deliverCarrierVoiceWebhook: ["/api/product/enclave/concierge/voice/carrier"],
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
    syncCompanionStations: ["/api/product/enclave/companion/stations"],
    syncCompanionPushToken: ["/api/product/enclave/companion/push-token"],
    mutateReminders: ["/api/product/enclave/reminders"],
    mutateWellness: ["/api/product/enclave/wellness"],
    mutateDeviceHardening: ["/api/product/enclave/device/hardening"],
    mutateComplianceB2b: ["/api/product/enclave/compliance/b2b-questionnaire"],
    mutateConciergeOperations: ["/api/product/enclave/concierge/operations"],
    deliverProviderEvent: ["/api/product/enclave/concierge/provider-events"],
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
