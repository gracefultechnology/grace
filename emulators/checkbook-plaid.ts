import { createHmac } from "node:crypto";
import type { ServerResponse } from "node:http";
import {
  asNumber,
  asRecord,
  asString,
  bearerToken,
  createEmulatorServer,
  sendJson,
  type EmulatorOptions,
  type ParsedRequest,
  type RunningEmulator,
} from "vibestack/emulate";
import { SEED_PHASE2 } from "./seed-data.ts";
import {
  idempotencyFingerprint,
  readIdempotencyKey,
  readResponseJsonOrText,
  replayIdempotentRecord,
  type IdempotentRecordEntry,
} from "./shared.ts";

export type BillPayRail = "portal" | "digital_check" | "physical_check";

export type CheckbookPaymentStatus =
  | "dispatched"
  | "in_process"
  | "mailed"
  | "paid"
  | "voided"
  | "failed"
  | "returned";

export interface CheckbookPaymentRecord {
  readonly id: string;
  readonly paymentRef: string;
  readonly check_id?: string;
  readonly rail: BillPayRail;
  readonly idempotencyKey?: string;
  readonly amountCents?: number;
  readonly amount?: number;
  readonly payee?: string;
  readonly name?: string;
  readonly recipient?: string;
  readonly fundingTokenRef?: string;
  readonly created?: string;
  status: CheckbookPaymentStatus;
  readonly payload: Readonly<Record<string, unknown>>;
}

export interface PlaidItemRecord {
  readonly itemRef: string;
  readonly itemId: string;
  readonly accessToken: string;
}

export interface PlaidTransactionItem {
  readonly transaction_id: string;
  readonly amount: number;
  readonly date: string;
  readonly merchant_name?: string;
  readonly name: string;
  readonly pending: boolean;
}

export interface CheckbookPlaidEmulatorState {
  seq: number;
  payments: Record<string, CheckbookPaymentRecord>;
  byIdempotencyKey: Record<string, IdempotentRecordEntry>;
  rollingAveragesCents: Record<string, number>;
  defaultRollingAverageCents: number;
  plaidItems: Record<string, PlaidItemRecord>;
  plaidItemsByAccessToken: Record<string, PlaidItemRecord>;
  extraPlaidTransactions: Record<string, PlaidTransactionItem[]>;
}

export interface CheckbookPlaidEmulatorOptions extends EmulatorOptions {
  readonly requireAuth?: boolean;
  readonly defaultRollingAverageCents?: number;
  readonly checkbookPublishableKey?: string;
  readonly checkbookSecretKey?: string;
  readonly checkbookWebhookSecret?: string;
  readonly plaidClientId?: string;
  readonly plaidSecret?: string;
}

const DEFAULT_CHECKBOOK_WEBHOOK_SECRET = "emu-checkbook-webhook-secret";

const SEED_PLAID_PAGE_1: readonly PlaidTransactionItem[] = [
  {
    transaction_id: "plaid-tx-1",
    amount: 42.75,
    date: "2026-12-01",
    merchant_name: "Corner Market",
    name: "CORNER MARKET #104",
    pending: false,
  },
  {
    transaction_id: "plaid-tx-2",
    amount: 18.5,
    date: "2026-12-02",
    merchant_name: "City Bakery",
    name: "CITY BAKERY",
    pending: true,
  },
];

const SEED_PLAID_PAGE_2_ADDED: readonly PlaidTransactionItem[] = [
  {
    transaction_id: "plaid-tx-3",
    amount: 95.0,
    date: "2026-12-03",
    merchant_name: "Oak Electric",
    name: "OAK ELECTRIC AUTOPAY",
    pending: false,
  },
];

const SEED_PLAID_PAGE_2_MODIFIED: readonly PlaidTransactionItem[] = [
  {
    transaction_id: "plaid-tx-2",
    amount: 19.25,
    date: "2026-12-02",
    merchant_name: "City Bakery",
    name: "CITY BAKERY",
    pending: false,
  },
];

const SEED_PLAID_PAGE_2_REMOVED: readonly string[] = ["plaid-tx-removed-0"];

function checkbookVendorStatus(status: CheckbookPaymentStatus): string {
  switch (status) {
    case "in_process":
    case "dispatched":
      return "IN_PROCESS";
    case "mailed":
      return "MAILED";
    case "paid":
      return "PAID";
    case "voided":
      return "VOID";
    case "failed":
      return "FAILED";
    case "returned":
      return "RETURNED";
  }
}

function toGracePlaidTx(tx: PlaidTransactionItem) {
  return {
    transactionRef: tx.transaction_id,
    amountCents: Math.round(tx.amount * 100),
    date: tx.date,
    ...(tx.merchant_name !== undefined ? { merchantName: tx.merchant_name } : {}),
    pending: tx.pending,
  };
}

function validatePlaidVendorAuth(
  req: ParsedRequest,
  body: Readonly<Record<string, unknown>>,
  options: CheckbookPlaidEmulatorOptions,
): boolean {
  const clientId = asString(body.client_id)?.trim() ?? req.headers["plaid-client-id"]?.trim() ?? "";
  const secret = asString(body.secret)?.trim() ?? req.headers["plaid-secret"]?.trim() ?? "";
  if (clientId.length === 0 || secret.length === 0) return false;
  if (options.plaidClientId !== undefined && clientId !== options.plaidClientId) return false;
  if (options.plaidSecret !== undefined && secret !== options.plaidSecret) return false;
  return true;
}

function voidPaymentRecord(res: ServerResponse, id: string, existing: CheckbookPaymentRecord, vendorFormat = false): void {
  if (existing.status === "voided") {
    sendJson(res, 409, { error: "payment_already_voided", id });
    return;
  }
  existing.status = "voided";
  sendJson(res, 200, { id, paymentRef: id, voided: true, status: vendorFormat ? "VOID" : existing.status });
}

function toCheckbookVendorRecord(record: CheckbookPaymentRecord) {
  return {
    id: record.id,
    amount: record.amount ?? (record.amountCents !== undefined ? Number((record.amountCents / 100).toFixed(2)) : 0),
    status: checkbookVendorStatus(record.status),
    name: record.name ?? record.payee ?? "Payee",
    recipient: record.recipient ?? record.payee ?? "recipient@example.com",
    created: record.created ?? new Date(1764000000000).toISOString(),
    ...(record.idempotencyKey ? { idempotency_key: record.idempotencyKey } : {}),
  };
}

function syncPlaidBatch(
  cursor: string,
  extra: readonly PlaidTransactionItem[],
): {
  readonly added: readonly PlaidTransactionItem[];
  readonly modified: readonly PlaidTransactionItem[];
  readonly removed: readonly string[];
  readonly nextCursor: string;
  readonly hasMore: boolean;
} {
  if (cursor === "") {
    return {
      added: [...SEED_PLAID_PAGE_1, ...extra],
      modified: [],
      removed: [],
      nextCursor: "cursor-1",
      hasMore: true,
    };
  }
  if (cursor === "cursor-1") {
    return {
      added: [...SEED_PLAID_PAGE_2_ADDED],
      modified: [...SEED_PLAID_PAGE_2_MODIFIED],
      removed: [...SEED_PLAID_PAGE_2_REMOVED],
      nextCursor: "cursor-2",
      hasMore: false,
    };
  }
  return { added: [], modified: [], removed: [], nextCursor: cursor, hasMore: false };
}

function issuePlaidItem(state: CheckbookPlaidEmulatorState): PlaidItemRecord {
  state.seq += 1;
  const record: PlaidItemRecord = {
    itemRef: `plaid-item-${String(state.seq)}`,
    itemId: `item-sandbox-${String(state.seq)}`,
    accessToken: `access-sandbox-${String(state.seq)}`,
  };
  state.plaidItems[record.itemRef] = record;
  state.plaidItemsByAccessToken[record.accessToken] = record;
  return record;
}

function handlePlaidVendorRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: CheckbookPlaidEmulatorState,
  requireAuth: boolean,
  options: CheckbookPlaidEmulatorOptions,
): boolean {
  if (
    req.method !== "POST" ||
    (req.pathname !== "/link/token/create" &&
      req.pathname !== "/item/public_token/exchange" &&
      req.pathname !== "/transactions/sync")
  ) {
    return false;
  }
  const body = asRecord(req.body) ?? {};
  if (requireAuth && !validatePlaidVendorAuth(req, body, options)) {
    sendJson(res, 400, {
      error_type: "INVALID_INPUT",
      error_code: "INVALID_API_KEYS",
      error_message: "invalid client_id or secret provided",
    });
    return true;
  }
  state.seq += 1;
  const requestId = `plaid-req-${String(state.seq)}`;
  if (req.pathname === "/link/token/create") {
    const clientUserId = asString(asRecord(body.user)?.client_user_id)?.trim();
    if (!clientUserId) {
      sendJson(res, 400, { error_type: "INVALID_REQUEST", error_code: "MISSING_FIELDS", error_message: "user.client_user_id is required" });
      return true;
    }
    sendJson(res, 200, {
      link_token: `link-sandbox-${clientUserId}-${String(state.seq)}`,
      expiration: new Date(Date.now() + 4 * 3_600_000).toISOString(),
      request_id: requestId,
    });
    return true;
  }
  if (req.pathname === "/item/public_token/exchange") {
    const publicToken = asString(body.public_token)?.trim();
    if (!publicToken || publicToken.includes("invalid")) {
      sendJson(res, 400, { error_type: "INVALID_INPUT", error_code: "INVALID_PUBLIC_TOKEN", error_message: "invalid public token" });
      return true;
    }
    const record = issuePlaidItem(state);
    sendJson(res, 200, { access_token: record.accessToken, item_id: record.itemId, request_id: requestId });
    return true;
  }
  const accessToken = asString(body.access_token)?.trim();
  const item = accessToken ? state.plaidItemsByAccessToken[accessToken] : undefined;
  if (!accessToken || (!item && !accessToken.startsWith("access-sandbox-"))) {
    sendJson(res, 400, { error_type: "INVALID_INPUT", error_code: "INVALID_ACCESS_TOKEN", error_message: "invalid access token" });
    return true;
  }
  const batch = syncPlaidBatch(asString(body.cursor)?.trim() ?? "", item ? (state.extraPlaidTransactions[item.itemId] ?? []) : []);
  sendJson(res, 200, {
    added: batch.added,
    modified: batch.modified,
    removed: batch.removed.map((transaction_id) => ({ transaction_id })),
    next_cursor: batch.nextCursor,
    has_more: batch.hasMore,
    request_id: requestId,
  });
  return true;
}

function handleGracePlaidRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: CheckbookPlaidEmulatorState,
): boolean {
  if (req.method === "POST" && req.pathname === "/v1/rolling-average") {
    const householdId = asString(asRecord(req.body)?.householdId) ?? "default-household";
    const cents = state.rollingAveragesCents[householdId] ?? state.defaultRollingAverageCents;
    sendJson(res, 200, { householdId, rollingAverageCents: cents, rolling_average_cents: cents });
    return true;
  }
  if (req.method === "POST" && req.pathname === "/v1/link/token") {
    const householdRef = asString(asRecord(req.body)?.householdRef)?.trim();
    if (!householdRef) {
      sendJson(res, 400, { error: "household_ref_required", retryable: false });
      return true;
    }
    state.seq += 1;
    sendJson(res, 200, {
      linkToken: `link-emu-${householdRef}-${String(state.seq)}`,
      expiration: new Date(Date.now() + 4 * 3_600_000).toISOString(),
    });
    return true;
  }
  if (req.method === "POST" && req.pathname === "/v1/item/exchange") {
    const publicToken = asString(asRecord(req.body)?.publicToken)?.trim();
    if (!publicToken || publicToken.includes("invalid")) {
      sendJson(res, 400, { error: "invalid_public_token", retryable: false });
      return true;
    }
    const record = issuePlaidItem(state);
    sendJson(res, 200, { itemRef: record.itemRef });
    return true;
  }
  if (req.method === "POST" && req.pathname === "/v1/transactions/sync") {
    const body = asRecord(req.body) ?? {};
    const itemRef = asString(body.itemRef)?.trim();
    const item = itemRef ? state.plaidItems[itemRef] : undefined;
    if (!itemRef || !item) {
      sendJson(res, 400, { error: "invalid_item_ref", retryable: false });
      return true;
    }
    const batch = syncPlaidBatch(asString(body.cursor)?.trim() ?? "", state.extraPlaidTransactions[item.itemId] ?? []);
    sendJson(res, 200, {
      added: batch.added.map(toGracePlaidTx),
      modified: batch.modified.map(toGracePlaidTx),
      removed: batch.removed,
      nextCursor: batch.nextCursor,
      hasMore: batch.hasMore,
    });
    return true;
  }
  return false;
}

function handleCheckbookPaymentCreate(
  req: ParsedRequest,
  res: ServerResponse,
  state: CheckbookPlaidEmulatorState,
): void {
  const body = asRecord(req.body) ?? {};
  const rail: BillPayRail =
    req.pathname === "/v3/payment/portal"
      ? "portal"
      : req.pathname === "/v3/check/digital"
        ? "digital_check"
        : "physical_check";
  const idempotencyKey = readIdempotencyKey(req);
  const fingerprint = idempotencyFingerprint(`checkbook:${rail}:${req.pathname}`, body);
  if (replayIdempotentRecord(res, idempotencyKey, fingerprint, state.byIdempotencyKey, state.payments)) return;

  const vendorShaped = body.amount !== undefined && body.amountCents === undefined;
  let amountCents = asNumber(body.amountCents);
  let amountDollars = asNumber(body.amount);
  if (body.amountCents !== undefined && (amountCents === undefined || !Number.isInteger(amountCents) || amountCents <= 0)) {
    sendJson(res, 400, { error: "invalid_amount_cents" });
    return;
  }
  if (vendorShaped) {
    if (amountDollars === undefined || !Number.isFinite(amountDollars) || amountDollars <= 0) {
      sendJson(res, 400, { error: "invalid_amount" });
      return;
    }
    amountCents = Math.round(amountDollars * 100);
  } else if (amountCents !== undefined) {
    amountDollars = Number((amountCents / 100).toFixed(2));
  }
  const fundingTokenRef = asString(body.fundingTokenRef);
  if (rail === "portal" && body.fundingTokenRef !== undefined && (!fundingTokenRef || fundingTokenRef.trim() === "")) {
    sendJson(res, 400, { error: "invalid_funding_token_ref" });
    return;
  }
  const payeeObj = asRecord(body.payee);
  const name = asString(body.name) ?? asString(payeeObj?.name) ?? asString(body.payeeRef) ?? asString(body.recipient);
  const recipient = asString(body.recipient) ?? asString(payeeObj?.email) ?? asString(body.payeeRef);
  const payee = asString(body.payeeRef) ?? asString(body.recipient) ?? asString(body.payee) ?? name;
  state.seq += 1;
  const prefix = rail === "portal" ? "cb-portal" : rail === "digital_check" ? "cb-dchk" : "cb-pchk";
  const id = `${prefix}-${String(state.seq)}`;
  const status: CheckbookPaymentStatus =
    rail === "portal" ? "dispatched" : rail === "digital_check" ? "in_process" : "mailed";
  const record: CheckbookPaymentRecord = {
    id,
    paymentRef: id,
    ...(rail === "portal" ? {} : { check_id: id }),
    rail,
    ...(idempotencyKey ? { idempotencyKey } : {}),
    ...(amountCents !== undefined ? { amountCents } : {}),
    ...(amountDollars !== undefined ? { amount: amountDollars } : {}),
    ...(payee ? { payee } : {}),
    ...(name ? { name } : {}),
    ...(recipient ? { recipient } : {}),
    ...(fundingTokenRef ? { fundingTokenRef } : {}),
    created: new Date(1764000000000 + state.seq * 1000).toISOString(),
    status,
    payload: body,
  };
  state.payments[id] = record;
  if (idempotencyKey) state.byIdempotencyKey[idempotencyKey] = { id, fingerprint };
  sendJson(res, 200, vendorShaped ? toCheckbookVendorRecord(record) : record);
}

async function handleCheckbookControl(
  req: ParsedRequest,
  res: ServerResponse,
  state: CheckbookPlaidEmulatorState,
  options: CheckbookPlaidEmulatorOptions,
): Promise<boolean> {
  if (req.method === "POST" && req.pathname === "/__control/rolling-average") {
    const body = asRecord(req.body);
    const householdId = asString(body?.householdId)?.trim();
    const cents = asNumber(body?.rollingAverageCents);
    if (!householdId || cents === undefined || !Number.isInteger(cents) || cents < 0) {
      sendJson(res, 400, { error: "invalid_rolling_average" });
      return true;
    }
    state.rollingAveragesCents[householdId] = cents;
    sendJson(res, 200, { ok: true, householdId, rollingAverageCents: cents });
    return true;
  }
  if (req.method === "POST" && req.pathname === "/__control/send-webhook") {
    const body = asRecord(req.body) ?? {};
    const targetUrl = asString(body.targetUrl)?.trim();
    const checkId = asString(body.checkId)?.trim();
    if (!targetUrl || !checkId) {
      sendJson(res, 400, { error: "targetUrl_and_checkId_required" });
      return true;
    }
    const rawStatus = asString(body.status)?.trim() || "PAID";
    const existing = state.payments[checkId];
    if (existing) {
      const lowered = rawStatus.toLowerCase();
      if (lowered === "void") existing.status = "voided";
      else if (lowered === "in_process" || lowered === "mailed" || lowered === "paid" || lowered === "voided" || lowered === "failed" || lowered === "returned") {
        existing.status = lowered;
      }
    }
    const nonce = asString(body.nonce)?.trim() || String(Math.floor(Date.now() / 1000));
    const webhookSecret = asString(body.webhookSecret) ?? options.checkbookWebhookSecret ?? DEFAULT_CHECKBOOK_WEBHOOK_SECRET;
    const rawBody = JSON.stringify({
      event: asString(body.event)?.trim() || "check.update",
      timestamp: asString(body.timestamp)?.trim() || new Date().toISOString(),
      data: {
        id: checkId,
        amount: existing?.amount ?? 42.5,
        currency: "USD",
        status: rawStatus,
        recipient: existing?.recipient ?? "payee@example.com",
        name: existing?.name ?? "Sample Payee",
        created: existing?.created ?? new Date(1764000000000).toISOString(),
      },
    });
    const computedSig = createHmac("sha256", webhookSecret).update(`${rawBody}${nonce}`, "utf8").digest("hex");
    const signatureHeader = asString(body.signatureOverride) ?? `nonce=${nonce},signature=${computedSig}`;
    const response = await fetch(targetUrl, {
      method: "POST",
      headers: { "content-type": "application/json", signature: signatureHeader },
      body: rawBody,
    });
    const result = await readResponseJsonOrText(response);
    sendJson(res, 200, { ok: result.ok, status: result.status, body: result.data, nonce, signature: signatureHeader });
    return true;
  }
  return false;
}

export async function createCheckbookPlaidEmulator(
  options: CheckbookPlaidEmulatorOptions = {},
): Promise<RunningEmulator<CheckbookPlaidEmulatorState>> {
  const requireAuth = options.requireAuth ?? true;
  const defaultAvg = options.defaultRollingAverageCents ?? 14250;

  return createEmulatorServer<CheckbookPlaidEmulatorState>({
    options,
    createInitial: () => {
      const seededItem: PlaidItemRecord = {
        itemRef: "plaid-item-seed-1",
        itemId: "item-sandbox-seed-1",
        accessToken: "access-sandbox-seed-1",
      };
      return {
        seq: 0,
        payments: {
          [SEED_PHASE2.billPay.portalPaymentId]: {
            id: SEED_PHASE2.billPay.portalPaymentId,
            paymentRef: SEED_PHASE2.billPay.portalPaymentId,
            rail: "portal",
            amountCents: SEED_PHASE2.billPay.portalAmountCents,
            amount: Number((SEED_PHASE2.billPay.portalAmountCents / 100).toFixed(2)),
            payee: SEED_PHASE2.billPay.portalPayeeRef,
            name: SEED_PHASE2.billPay.portalPayeeRef,
            recipient: SEED_PHASE2.billPay.portalPayeeRef,
            fundingTokenRef: "tok-checking-1",
            created: new Date(1764000000000).toISOString(),
            status: "dispatched",
            payload: {
              payeeRef: SEED_PHASE2.billPay.portalPayeeRef,
              amountCents: SEED_PHASE2.billPay.portalAmountCents,
              fundingTokenRef: "tok-checking-1",
            },
          },
        },
        byIdempotencyKey: {},
        rollingAveragesCents: { ...SEED_PHASE2.billPay.plaidRollingAveragesCents },
        defaultRollingAverageCents: defaultAvg,
        plaidItems: { [seededItem.itemRef]: seededItem },
        plaidItemsByAccessToken: { [seededItem.accessToken]: seededItem },
        extraPlaidTransactions: {},
      };
    },
    onControl: (req, res, ctx) => handleCheckbookControl(req, res, ctx.getState(), options),
    onRequest: (req, res, ctx) => {
      const state = ctx.getState();
      if (handlePlaidVendorRoutes(req, res, state, requireAuth, options)) return;

      const authHeader = typeof req.headers.authorization === "string" ? req.headers.authorization.trim() : "";
      const hasCheckbookKeySecret = /^[^:\s]+:[^:\s]+$/.test(authHeader);
      const expectedCheckbookAuth =
        options.checkbookPublishableKey !== undefined && options.checkbookSecretKey !== undefined
          ? `${options.checkbookPublishableKey}:${options.checkbookSecretKey}`
          : undefined;
      if (hasCheckbookKeySecret && expectedCheckbookAuth !== undefined && authHeader !== expectedCheckbookAuth) {
        sendJson(res, 401, { error: "unauthorized", message: "Invalid Checkbook API key pair" });
        return;
      }
      if (requireAuth && !bearerToken(req.headers) && !hasCheckbookKeySecret) {
        sendJson(res, 401, { error: "unauthorized", message: "Authorization header required" });
        return;
      }

      if (req.method === "GET" && req.pathname === "/v3/payments") {
        const keyFilter = req.query.idempotencyKey?.trim();
        const payments = keyFilter
          ? Object.values(state.payments).filter((p) => p.idempotencyKey === keyFilter)
          : Object.values(state.payments);
        sendJson(res, 200, { payments });
        return;
      }
      if (req.method === "GET" && req.pathname === "/v3/check") {
        const keyFilter = (req.query.idempotency_key ?? req.query.idempotencyKey)?.trim();
        const checks = Object.values(state.payments)
          .filter((p) => p.rail !== "portal" && (!keyFilter || p.idempotencyKey === keyFilter))
          .map(toCheckbookVendorRecord);
        sendJson(res, 200, { checks });
        return;
      }
      const checkMatch = /^\/v3\/check\/([^/]+)$/.exec(req.pathname);
      if (checkMatch?.[1] && checkMatch[1] !== "digital" && checkMatch[1] !== "physical") {
        const id = decodeURIComponent(checkMatch[1]);
        const existing = state.payments[id];
        if (!existing) {
          sendJson(res, 404, { error: "check_not_found", id });
          return;
        }
        if (req.method === "GET") {
          sendJson(res, 200, toCheckbookVendorRecord(existing));
          return;
        }
        if (req.method === "DELETE") {
          voidPaymentRecord(res, id, existing, true);
          return;
        }
      }
      if (
        req.method === "POST" &&
        (req.pathname === "/v3/payment/portal" ||
          req.pathname === "/v3/check/digital" ||
          req.pathname === "/v3/check/physical")
      ) {
        handleCheckbookPaymentCreate(req, res, state);
        return;
      }
      const voidMatch = /^\/v3\/payments\/([^/]+)\/void$/.exec(req.pathname);
      if (req.method === "POST" && voidMatch?.[1]) {
        const id = decodeURIComponent(voidMatch[1]);
        const existing = state.payments[id];
        if (!existing) sendJson(res, 404, { error: "payment_not_found", id });
        else voidPaymentRecord(res, id, existing);
        return;
      }
      const paymentMatch = /^\/v3\/payments\/([^/]+)$/.exec(req.pathname);
      if (paymentMatch?.[1]) {
        const id = decodeURIComponent(paymentMatch[1]);
        const existing = state.payments[id];
        if (!existing) {
          sendJson(res, 404, { error: "payment_not_found", id });
          return;
        }
        if (req.method === "GET") {
          sendJson(res, 200, existing);
          return;
        }
        if (req.method === "DELETE") {
          voidPaymentRecord(res, id, existing);
          return;
        }
      }
      if (handleGracePlaidRoutes(req, res, state)) return;
      sendJson(res, 404, { error: `Unhandled Checkbook/Plaid route: ${req.method} ${req.pathname}` });
    },
  });
}
