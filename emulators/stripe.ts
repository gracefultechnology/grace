import { createHmac } from "node:crypto";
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

export interface StripeCustomer {
  readonly id: string;
  readonly email: string;
  readonly name: string;
}

export interface StripeSubscription {
  readonly id: string;
  readonly customer: string;
  readonly status: "active" | "canceled" | "trialing";
  readonly priceId: string;
  readonly cancel_at_period_end: boolean;
}

export interface StripeCheckoutSession {
  readonly id: string;
  readonly url: string;
  readonly customer: string;
  readonly mode: string;
  readonly status: "open" | "complete";
  readonly subscription?: string;
}

export interface StripeEmulatorState {
  seq: number;
  customers: Record<string, StripeCustomer>;
  subscriptions: Record<string, StripeSubscription>;
  checkoutSessions: Record<string, StripeCheckoutSession>;
}

export interface StripeEmulatorOptions extends EmulatorOptions {
  readonly requireAuth?: boolean;
  readonly priceId?: string;
  readonly productId?: string;
}

export function computeStripeSignatureHeader(payload: string, secret: string, timestamp = 1764000000): string {
  const sig = createHmac("sha256", secret).update(`${String(timestamp)}.${payload}`).digest("hex");
  return `t=${String(timestamp)},v1=${sig}`;
}

function readParams(json: unknown, rawBody: string): Record<string, string> {
  const out: Record<string, string> = {};
  const rec = asRecord(json);
  if (rec) {
    for (const [k, v] of Object.entries(rec)) {
      if (typeof v === "string") out[k] = v;
      else if (typeof v === "number" || typeof v === "boolean") out[k] = String(v);
    }
    return out;
  }
  const form = new URLSearchParams(rawBody);
  for (const [k, v] of form.entries()) out[k] = v;
  return out;
}

export async function createStripeEmulator(
  options: StripeEmulatorOptions = {},
): Promise<RunningEmulator<StripeEmulatorState>> {
  const defaultPriceId = options.priceId ?? "price_grace_plus_monthly";
  const defaultProductId = options.productId ?? "prod_grace_plus";

  return createEmulatorServer<StripeEmulatorState>({
    options,
    createInitial: () => ({
      seq: 1,
      customers: {
        cus_emu_1: { id: "cus_emu_1", email: "margaret@example.invalid", name: "Margaret Hill" },
      },
      subscriptions: {},
      checkoutSessions: {},
    }),
    onRequest: (req, res, ctx) => {
      if (options.requireAuth && !bearerToken(req.headers)) {
        sendJson(res, 401, { error: { message: "Invalid API Key provided", type: "invalid_request_error" } });
        return;
      }
      const state = ctx.getState();
      const params = readParams(req.body, req.rawBody);

      if (req.method === "GET" && req.pathname === "/v1/prices") {
        sendJson(res, 200, {
          object: "list",
          data: [
            {
              id: defaultPriceId,
              object: "price",
              active: true,
              currency: "usd",
              unit_amount: 1900,
              recurring: { interval: "month" },
              product: defaultProductId,
            },
          ],
        });
        return;
      }

      if (req.method === "GET" && req.pathname === "/v1/products") {
        sendJson(res, 200, {
          object: "list",
          data: [{ id: defaultProductId, object: "product", active: true, name: "Grace Plus" }],
        });
        return;
      }

      if (req.method === "POST" && req.pathname === "/v1/customers") {
        state.seq += 1;
        const id = `cus_emu_${String(state.seq)}`;
        const customer: StripeCustomer = {
          id,
          email: params.email ?? "member@example.invalid",
          name: params.name ?? "Grace Member",
        };
        state.customers[id] = customer;
        sendJson(res, 200, { object: "customer", ...customer });
        return;
      }

      if (req.method === "GET" && req.pathname === "/v1/customers") {
        sendJson(res, 200, { object: "list", data: Object.values(state.customers) });
        return;
      }

      const origin = req.headers.host ? `http://${req.headers.host}` : req.url.origin;
      if (req.method === "POST" && req.pathname === "/v1/checkout/sessions") {
        state.seq += 1;
        const id = `cs_test_${String(state.seq)}`;
        const subId = `sub_emu_${String(state.seq)}`;
        const customer = params.customer ?? "cus_emu_1";
        const mode = params.mode ?? "subscription";
        const session: StripeCheckoutSession = {
          id,
          url: `${origin}/checkout/pay/${id}`,
          customer,
          mode,
          status: "open",
          subscription: subId,
        };
        state.checkoutSessions[id] = session;
        state.subscriptions[subId] = {
          id: subId,
          customer,
          status: "active",
          priceId: params["line_items[0][price]"] ?? defaultPriceId,
          cancel_at_period_end: false,
        };
        sendJson(res, 200, { object: "checkout.session", ...session });
        return;
      }

      const checkoutMatch = /^\/v1\/checkout\/sessions\/([^/]+)$/.exec(req.pathname);
      if (req.method === "GET" && checkoutMatch) {
        const session = state.checkoutSessions[checkoutMatch[1] ?? ""];
        if (!session) {
          sendJson(res, 404, { error: { message: "No such checkout session", type: "invalid_request_error" } });
          return;
        }
        sendJson(res, 200, { object: "checkout.session", ...session });
        return;
      }

      if (req.method === "POST" && req.pathname === "/v1/billing_portal/sessions") {
        state.seq += 1;
        const id = `bps_emu_${String(state.seq)}`;
        sendJson(res, 200, {
          id,
          object: "billing_portal.session",
          customer: params.customer ?? "cus_emu_1",
          url: `${origin}/billing/portal/${id}`,
          return_url: params.return_url ?? origin,
        });
        return;
      }

      if (req.method === "GET" && req.pathname === "/v1/subscriptions") {
        sendJson(res, 200, { object: "list", data: Object.values(state.subscriptions) });
        return;
      }

      const subMatch = /^\/v1\/subscriptions\/([^/]+)$/.exec(req.pathname);
      if (subMatch) {
        const subId = subMatch[1] ?? "";
        const sub = state.subscriptions[subId];
        if (!sub) {
          sendJson(res, 404, { error: { message: "No such subscription", type: "invalid_request_error" } });
          return;
        }
        if (req.method === "GET") {
          sendJson(res, 200, { object: "subscription", ...sub });
          return;
        }
        if (req.method === "DELETE") {
          const canceled: StripeSubscription = { ...sub, status: "canceled", cancel_at_period_end: true };
          state.subscriptions[subId] = canceled;
          sendJson(res, 200, { object: "subscription", ...canceled });
          return;
        }
        if (req.method === "POST") {
          const cancelEnd = params.cancel_at_period_end === "true";
          const updated: StripeSubscription = {
            ...sub,
            cancel_at_period_end: cancelEnd,
            status: asNumber(params.trial_end) !== undefined ? "trialing" : sub.status,
          };
          state.subscriptions[subId] = updated;
          sendJson(res, 200, { object: "subscription", ...updated });
          return;
        }
      }

      const checkoutComplete = /^\/checkout\/pay\/([^/]+)$/.exec(req.pathname);
      if (req.method === "GET" && checkoutComplete) {
        const id = checkoutComplete[1] ?? "";
        const existing = state.checkoutSessions[id];
        if (existing) {
          state.checkoutSessions[id] = { ...existing, status: "complete" };
        }
        sendJson(res, 200, { ok: true, id, status: "complete" });
        return;
      }

      const portalPage = /^\/billing\/portal\/([^/]+)$/.exec(req.pathname);
      if (req.method === "GET" && portalPage) {
        sendJson(res, 200, { ok: true, portal: asString(portalPage[1]) ?? "" });
        return;
      }

      sendJson(res, 404, { error: { message: `Unhandled Stripe route: ${req.method} ${req.pathname}`, type: "invalid_request_error" } });
    },
  });
}
