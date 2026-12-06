import {
  asNumber,
  asRecord,
  asString,
  asStringArray,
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
  requireBearerAndList,
  type IdempotentRecordEntry,
} from "./shared.ts";

export type GroceryOrderStatus =
  | "placed"
  | "shopping"
  | "substitution_requested"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export interface GroceryOrderRecord {
  readonly order_id: string;
  readonly orderRef: string;
  readonly id: string;
  readonly idempotencyKey?: string;
  readonly merchant?: string;
  readonly channel?: string;
  readonly totalCents?: number;
  readonly deliveryNote?: string;
  readonly substitution?: string;
  readonly householdId?: string;
  readonly deliveryAddress?: string;
  readonly itemSkus?: readonly string[];
  readonly payload: Readonly<Record<string, unknown>>;
  status: GroceryOrderStatus;
  readonly createdAt: string;
  cancelledAt?: string;
}

export interface GroceryEmulatorState {
  seq: number;
  orders: Record<string, GroceryOrderRecord>;
  byIdempotencyKey: Record<string, IdempotentRecordEntry>;
}

export interface GroceryEmulatorOptions extends EmulatorOptions {
  readonly requireAuth?: boolean;
}

const GROCERY_PROGRESSION: readonly GroceryOrderStatus[] = [
  "placed",
  "shopping",
  "substitution_requested",
  "out_for_delivery",
  "delivered",
];

function createSeedGroceryOrders(): Record<string, GroceryOrderRecord> {
  return {
    [SEED_PHASE2.grocery.orderId]: {
      order_id: SEED_PHASE2.grocery.orderId,
      orderRef: SEED_PHASE2.grocery.orderId,
      id: SEED_PHASE2.grocery.orderId,
      merchant: SEED_PHASE2.grocery.channel,
      channel: SEED_PHASE2.grocery.channel,
      totalCents: SEED_PHASE2.grocery.totalCents,
      deliveryNote: "Leave inside covered front porch",
      substitution: "AskCaregiver",
      householdId: SEED_PHASE2.householdId,
      deliveryAddress: SEED_PHASE2.grocery.deliveryAddress,
      itemSkus: [...SEED_PHASE2.grocery.itemSkus],
      payload: {
        channel: SEED_PHASE2.grocery.channel,
        totalCents: SEED_PHASE2.grocery.totalCents,
        deliveryNote: "Leave inside covered front porch",
        substitution: "AskCaregiver",
        householdId: SEED_PHASE2.householdId,
      },
      status: "placed",
      createdAt: new Date(1764000000000).toISOString(),
    },
  };
}

export async function createGroceryEmulator(
  options: GroceryEmulatorOptions = {},
): Promise<RunningEmulator<GroceryEmulatorState>> {
  const requireAuth = options.requireAuth ?? true;

  return createEmulatorServer<GroceryEmulatorState>({
    options,
    createInitial: () => ({
      seq: 0,
      orders: createSeedGroceryOrders(),
      byIdempotencyKey: {},
    }),
    onControl: (req, res, ctx) => {
      if (req.method !== "POST" || req.pathname !== "/__control/advance") return false;
      const body = asRecord(req.body);
      const orderId = asString(body?.orderId) ?? asString(body?.orderRef) ?? asString(body?.id);
      if (!orderId) {
        sendJson(res, 400, { error: "orderId_required" });
        return true;
      }
      const order = ctx.getState().orders[orderId];
      if (!order) {
        sendJson(res, 404, { error: "order_not_found", orderId });
        return true;
      }
      if (order.status === "cancelled" || order.status === "delivered") {
        sendJson(res, 409, { error: "order_already_terminal", orderId, status: order.status });
        return true;
      }
      const requested = asString(body?.status) as GroceryOrderStatus | undefined;
      if (requested && GROCERY_PROGRESSION.includes(requested)) {
        order.status = requested;
      } else {
        const idx = GROCERY_PROGRESSION.indexOf(order.status);
        order.status = GROCERY_PROGRESSION[Math.min(idx + 1, GROCERY_PROGRESSION.length - 1)] ?? "delivered";
      }
      sendJson(res, 200, order);
      return true;
    },
    onRequest: (req, res, ctx) => {
      const state = ctx.getState();
      if (requireBearerAndList(req, res, requireAuth, "/v1/orders", "orders", state.orders)) {
        return;
      }

      if (req.method === "POST" && req.pathname === "/v1/orders") {
        const body = asRecord(req.body) ?? {};
        const idempotencyKey = readIdempotencyKey(req);
        const fingerprint = idempotencyFingerprint("grocery:POST:/v1/orders", body);
        if (replayIdempotentRecord(res, idempotencyKey, fingerprint, state.byIdempotencyKey, state.orders)) {
          return;
        }
        const totalCents = asNumber(body.totalCents);
        if (body.totalCents !== undefined && (totalCents === undefined || !Number.isInteger(totalCents) || totalCents <= 0)) {
          sendJson(res, 400, { error: "invalid_total_cents" });
          return;
        }
        state.seq += 1;
        const orderId = `groc-ord-${String(state.seq)}`;
        const channel = asString(body.channel);
        const merchant = asString(body.merchant) ?? channel;
        const deliveryNote = asString(body.deliveryNote);
        const substitution = asString(body.substitution);
        const householdId = asString(body.householdId);
        const deliveryAddress = asString(body.deliveryAddress);
        const itemSkus = asStringArray(body.itemSkus);
        const record: GroceryOrderRecord = {
          order_id: orderId,
          orderRef: orderId,
          id: orderId,
          ...(idempotencyKey ? { idempotencyKey } : {}),
          ...(merchant ? { merchant } : {}),
          ...(channel ? { channel } : {}),
          ...(totalCents !== undefined ? { totalCents } : {}),
          ...(deliveryNote ? { deliveryNote } : {}),
          ...(substitution ? { substitution } : {}),
          ...(householdId ? { householdId } : {}),
          ...(deliveryAddress ? { deliveryAddress } : {}),
          ...(itemSkus ? { itemSkus } : {}),
          payload: body,
          status: "placed",
          createdAt: new Date(1764000000000 + state.seq * 1000).toISOString(),
        };
        state.orders[orderId] = record;
        if (idempotencyKey) state.byIdempotencyKey[idempotencyKey] = { id: orderId, fingerprint };
        sendJson(res, 200, record);
        return;
      }

      const cancelMatch = /^\/v1\/orders\/([^/]+)\/cancel$/.exec(req.pathname);
      if (req.method === "POST" && cancelMatch && cancelMatch[1]) {
        const orderId = decodeURIComponent(cancelMatch[1]);
        const existing = state.orders[orderId];
        if (!existing) {
          sendJson(res, 404, { error: "order_not_found", orderId });
          return;
        }
        if (existing.status === "cancelled" || existing.status === "delivered") {
          sendJson(res, 409, { error: "order_not_cancellable", orderId, status: existing.status });
          return;
        }
        existing.status = "cancelled";
        existing.cancelledAt = new Date(1764000000000 + (state.seq + 1) * 1000).toISOString();
        sendJson(res, 200, { order_id: orderId, orderRef: orderId, cancelled: true, status: existing.status });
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
