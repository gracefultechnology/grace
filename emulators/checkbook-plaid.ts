import type { ServerResponse } from "node:http";
import {
  asNumber,
  asRecord,
  asString,
  bearerToken,
  createEmulatorServer,
  sendJson,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";
import { SEED_PHASE2 } from "./seed-data.ts";
import {
  idempotencyFingerprint,
  readIdempotencyKey,
  replayIdempotentRecord,
  type IdempotentRecordEntry,
} from "./shared.ts";

export type BillPayRail = "portal" | "digital_check" | "physical_check";

export interface CheckbookPaymentRecord {
  readonly id: string;
  readonly paymentRef: string;
  readonly check_id?: string;
  readonly rail: BillPayRail;
  readonly idempotencyKey?: string;
  readonly amountCents?: number;
  readonly payee?: string;
  readonly fundingTokenRef?: string;
  status: "dispatched" | "in_process" | "mailed" | "voided";
  readonly payload: Readonly<Record<string, unknown>>;
}

export interface CheckbookPlaidEmulatorState {
  seq: number;
  payments: Record<string, CheckbookPaymentRecord>;
  byIdempotencyKey: Record<string, IdempotentRecordEntry>;
  rollingAveragesCents: Record<string, number>;
  defaultRollingAverageCents: number;
}

export interface CheckbookPlaidEmulatorOptions extends EmulatorOptions {
  readonly requireAuth?: boolean;
  readonly defaultRollingAverageCents?: number;
}

function voidPaymentRecord(res: ServerResponse, id: string, existing: CheckbookPaymentRecord): void {
  if (existing.status === "voided") {
    sendJson(res, 409, { error: "payment_already_voided", id });
    return;
  }
  existing.status = "voided";
  sendJson(res, 200, { id, paymentRef: id, voided: true, status: existing.status });
}

export async function createCheckbookPlaidEmulator(
  options: CheckbookPlaidEmulatorOptions = {},
): Promise<RunningEmulator<CheckbookPlaidEmulatorState>> {
  const requireAuth = options.requireAuth ?? true;
  const defaultAvg = options.defaultRollingAverageCents ?? 14250;

  return createEmulatorServer<CheckbookPlaidEmulatorState>({
    options,
    createInitial: () => ({
      seq: 0,
      payments: {
        [SEED_PHASE2.billPay.portalPaymentId]: {
          id: SEED_PHASE2.billPay.portalPaymentId,
          paymentRef: SEED_PHASE2.billPay.portalPaymentId,
          rail: "portal",
          amountCents: SEED_PHASE2.billPay.portalAmountCents,
          payee: SEED_PHASE2.billPay.portalPayeeRef,
          fundingTokenRef: "tok-checking-1",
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
    }),
    onControl: (req, res, ctx) => {
      if (req.method !== "POST" || req.pathname !== "/__control/rolling-average") return false;
      const body = asRecord(req.body);
      const householdId = asString(body?.householdId)?.trim();
      const cents = asNumber(body?.rollingAverageCents);
      if (!householdId || cents === undefined || !Number.isInteger(cents) || cents < 0) {
        sendJson(res, 400, { error: "invalid_rolling_average" });
        return true;
      }
      ctx.getState().rollingAveragesCents[householdId] = cents;
      sendJson(res, 200, { ok: true, householdId, rollingAverageCents: cents });
      return true;
    },
    onRequest: (req, res, ctx) => {
      const state = ctx.getState();
      const authHeader = typeof req.headers.authorization === "string" ? req.headers.authorization.trim() : "";
      const hasCheckbookKeySecret = /^[^:\s]+:[^:\s]+$/.test(authHeader);
      if (requireAuth && !bearerToken(req.headers) && !hasCheckbookKeySecret) {
        sendJson(res, 401, { error: "unauthorized", message: "Authorization header required" });
        return;
      }
      if (req.method === "GET" && req.pathname === "/v3/payments") {
        sendJson(res, 200, { payments: Object.values(state.payments) });
        return;
      }

      if (
        req.method === "POST" &&
        (req.pathname === "/v3/payment/portal" ||
          req.pathname === "/v3/check/digital" ||
          req.pathname === "/v3/check/physical")
      ) {
        const body = asRecord(req.body) ?? {};
        const rail: BillPayRail =
          req.pathname === "/v3/payment/portal"
            ? "portal"
            : req.pathname === "/v3/check/digital"
              ? "digital_check"
              : "physical_check";
        const idempotencyKey = readIdempotencyKey(req);
        const fingerprint = idempotencyFingerprint(`checkbook:${rail}:${req.pathname}`, body);
        if (replayIdempotentRecord(res, idempotencyKey, fingerprint, state.byIdempotencyKey, state.payments)) {
          return;
        }
        const amountCents = asNumber(body.amountCents);
        if (body.amountCents !== undefined && (amountCents === undefined || !Number.isInteger(amountCents) || amountCents <= 0)) {
          sendJson(res, 400, { error: "invalid_amount_cents" });
          return;
        }
        const fundingTokenRef = asString(body.fundingTokenRef);
        if (rail === "portal" && body.fundingTokenRef !== undefined && (!fundingTokenRef || fundingTokenRef.trim() === "")) {
          sendJson(res, 400, { error: "invalid_funding_token_ref" });
          return;
        }
        const payee = asString(body.payeeRef) ?? asString(body.recipient) ?? asString(body.payee);
        state.seq += 1;
        const prefix = rail === "portal" ? "cb-portal" : rail === "digital_check" ? "cb-dchk" : "cb-pchk";
        const id = `${prefix}-${String(state.seq)}`;
        const status = rail === "portal" ? "dispatched" : rail === "digital_check" ? "in_process" : "mailed";
        const record: CheckbookPaymentRecord = {
          id,
          paymentRef: id,
          ...(rail === "portal" ? {} : { check_id: id }),
          rail,
          ...(idempotencyKey ? { idempotencyKey } : {}),
          ...(amountCents !== undefined ? { amountCents } : {}),
          ...(payee ? { payee } : {}),
          ...(fundingTokenRef ? { fundingTokenRef } : {}),
          status,
          payload: body,
        };
        state.payments[id] = record;
        if (idempotencyKey) state.byIdempotencyKey[idempotencyKey] = { id, fingerprint };
        sendJson(res, 200, record);
        return;
      }

      const voidMatch = /^\/v3\/payments\/([^/]+)\/void$/.exec(req.pathname);
      if (req.method === "POST" && voidMatch && voidMatch[1]) {
        const id = decodeURIComponent(voidMatch[1]);
        const existing = state.payments[id];
        if (!existing) {
          sendJson(res, 404, { error: "payment_not_found", id });
          return;
        }
        voidPaymentRecord(res, id, existing);
        return;
      }

      const paymentMatch = /^\/v3\/payments\/([^/]+)$/.exec(req.pathname);
      if (paymentMatch && paymentMatch[1]) {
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

      if (req.method === "POST" && req.pathname === "/v1/rolling-average") {
        const body = asRecord(req.body);
        const householdId = asString(body?.householdId) ?? "default-household";
        const cents = state.rollingAveragesCents[householdId] ?? state.defaultRollingAverageCents;
        sendJson(res, 200, {
          householdId,
          rollingAverageCents: cents,
          rolling_average_cents: cents,
        });
        return;
      }

      sendJson(res, 404, { error: `Unhandled Checkbook/Plaid route: ${req.method} ${req.pathname}` });
    },
  });
}
