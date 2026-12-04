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

export type BillPayRail = "portal" | "digital_check" | "physical_check";

export interface CheckbookPaymentRecord {
  readonly id: string;
  readonly paymentRef: string;
  readonly check_id?: string;
  readonly rail: BillPayRail;
  readonly idempotencyKey?: string;
  readonly amountCents?: number;
  readonly payee?: string;
  readonly status: "dispatched" | "in_process" | "mailed";
  readonly payload: Readonly<Record<string, unknown>>;
}

export interface CheckbookPlaidEmulatorState {
  seq: number;
  payments: Record<string, CheckbookPaymentRecord>;
  byIdempotencyKey: Record<string, string>;
  rollingAveragesCents: Record<string, number>;
  defaultRollingAverageCents: number;
}

export interface CheckbookPlaidEmulatorOptions extends EmulatorOptions {
  readonly requireAuth?: boolean;
  readonly defaultRollingAverageCents?: number;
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
      payments: {},
      byIdempotencyKey: {},
      rollingAveragesCents: {},
      defaultRollingAverageCents: defaultAvg,
    }),
    onRequest: (req, res, ctx) => {
      if (requireAuth && !bearerToken(req.headers)) {
        sendJson(res, 401, { error: "unauthorized", message: "Bearer token required" });
        return;
      }
      const state = ctx.getState();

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
        const idempotencyHeader = req.headers["idempotency-key"];
        const idempotencyKey = typeof idempotencyHeader === "string" && idempotencyHeader.trim() !== ""
          ? idempotencyHeader.trim()
          : undefined;
        const existingId = idempotencyKey ? state.byIdempotencyKey[idempotencyKey] : undefined;
        if (existingId) {
          const existing = state.payments[existingId];
          if (existing) {
            sendJson(res, 200, { ...existing, idempotentReplay: true });
            return;
          }
        }
        const body = asRecord(req.body) ?? {};
        state.seq += 1;
        const rail: BillPayRail =
          req.pathname === "/v3/payment/portal"
            ? "portal"
            : req.pathname === "/v3/check/digital"
              ? "digital_check"
              : "physical_check";
        const prefix = rail === "portal" ? "cb-portal" : rail === "digital_check" ? "cb-dchk" : "cb-pchk";
        const id = `${prefix}-${String(state.seq)}`;
        const status = rail === "portal" ? "dispatched" : rail === "digital_check" ? "in_process" : "mailed";
        const record: CheckbookPaymentRecord = {
          id,
          paymentRef: id,
          ...(rail === "portal" ? {} : { check_id: id }),
          rail,
          ...(idempotencyKey ? { idempotencyKey } : {}),
          ...(asNumber(body.amountCents) !== undefined ? { amountCents: asNumber(body.amountCents) } : {}),
          ...(asString(body.payee) ? { payee: asString(body.payee) } : {}),
          status,
          payload: body,
        };
        state.payments[id] = record;
        if (idempotencyKey) state.byIdempotencyKey[idempotencyKey] = id;
        sendJson(res, 200, record);
        return;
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
