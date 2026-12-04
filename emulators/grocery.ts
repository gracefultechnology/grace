import {
  asNumber,
  asRecord,
  asString,
  createEmulatorServer,
  sendJson,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";
import { checkOptionalBearer, readIdempotencyKey, replayIdempotentRecord } from "./shared.ts";

export interface GroceryOrderRecord {
  readonly order_id: string;
  readonly orderRef: string;
  readonly id: string;
  readonly idempotencyKey?: string;
  readonly merchant?: string;
  readonly totalCents?: number;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly status: "placed";
  readonly createdAt: string;
}

export interface GroceryEmulatorState {
  seq: number;
  orders: Record<string, GroceryOrderRecord>;
  byIdempotencyKey: Record<string, string>;
}

export interface GroceryEmulatorOptions extends EmulatorOptions {
  readonly requireAuth?: boolean;
}

export async function createGroceryEmulator(
  options: GroceryEmulatorOptions = {},
): Promise<RunningEmulator<GroceryEmulatorState>> {
  const requireAuth = options.requireAuth ?? true;

  return createEmulatorServer<GroceryEmulatorState>({
    options,
    createInitial: () => ({
      seq: 0,
      orders: {},
      byIdempotencyKey: {},
    }),
    onRequest: (req, res, ctx) => {
      if (!checkOptionalBearer(req, res, requireAuth, { error: "unauthorized", message: "Bearer token required" })) {
        return;
      }
      const state = ctx.getState();

      if (req.method === "GET" && req.pathname === "/v1/orders") {
        sendJson(res, 200, { orders: Object.values(state.orders) });
        return;
      }

      if (req.method === "POST" && req.pathname === "/v1/orders") {
        const idempotencyKey = readIdempotencyKey(req);
        if (replayIdempotentRecord(res, idempotencyKey, state.byIdempotencyKey, state.orders)) {
          return;
        }
        const body = asRecord(req.body) ?? {};
        state.seq += 1;
        const orderId = `groc-ord-${String(state.seq)}`;
        const record: GroceryOrderRecord = {
          order_id: orderId,
          orderRef: orderId,
          id: orderId,
          ...(idempotencyKey ? { idempotencyKey } : {}),
          ...(asString(body.merchant) ? { merchant: asString(body.merchant) } : {}),
          ...(asNumber(body.totalCents) !== undefined ? { totalCents: asNumber(body.totalCents) } : {}),
          payload: body,
          status: "placed",
          createdAt: new Date(1764000000000 + state.seq * 1000).toISOString(),
        };
        state.orders[orderId] = record;
        if (idempotencyKey) state.byIdempotencyKey[idempotencyKey] = orderId;
        sendJson(res, 200, record);
        return;
      }

      const getMatch = /^\/v1\/orders\/([^/]+)$/.exec(req.pathname);
      if (req.method === "GET" && getMatch && getMatch[1]) {
        const orderId = decodeURIComponent(getMatch[1]);
        const existing = state.orders[orderId];
        if (!existing) {
          sendJson(res, 404, { error: "order_not_found", orderId });
          return;
        }
        sendJson(res, 200, existing);
        return;
      }

      sendJson(res, 404, { error: `Unhandled Grocery route: ${req.method} ${req.pathname}` });
    },
  });
}
