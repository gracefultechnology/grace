import { createHmac } from "node:crypto";
import {
  asNumber,
  asRecord,
  asString,
  bearerToken,
  createEmulatorServer,
  escapeHtml,
  sendHtml,
  sendJson,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";
import {
  createSeedStripeCustomers,
  createSeedStripeSubscriptions,
  type SeedStripeCustomer,
  type SeedStripeSubscription,
} from "./seed-data.ts";
import { readFormOrJson, requestOrigin } from "./shared.ts";

export type StripeCustomer = SeedStripeCustomer;
export type StripeSubscription = SeedStripeSubscription;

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
  readonly webhookSecret?: string;
  readonly fetchImpl?: typeof fetch;
}

export function computeStripeSignatureHeader(payload: string, secret: string, timestamp = 1764000000): string {
  const sig = createHmac("sha256", secret).update(`${String(timestamp)}.${payload}`).digest("hex");
  return `t=${String(timestamp)},v1=${sig}`;
}

export async function createStripeEmulator(
  options: StripeEmulatorOptions = {},
): Promise<RunningEmulator<StripeEmulatorState>> {
  const defaultPriceId = options.priceId ?? "price_grace_plus_monthly";
  const defaultProductId = options.productId ?? "prod_grace_plus";
  const defaultWebhookSecret = options.webhookSecret ?? "whsec_emu_test_secret";

  return createEmulatorServer<StripeEmulatorState>({
    options,
    createInitial: () => ({
      seq: 10,
      customers: createSeedStripeCustomers(),
      subscriptions: createSeedStripeSubscriptions(defaultPriceId),
      checkoutSessions: {},
    }),
    onControl: async (req, res, ctx) => {
      if (req.method === "POST" && req.pathname === "/__control/webhook") {
        const body = asRecord(req.body);
        const targetUrl = asString(body?.targetUrl);
        if (!targetUrl) {
          sendJson(res, 400, { ok: false, error: "targetUrl is required" });
          return true;
        }
        const state = ctx.getState();
        state.seq += 1;
        const eventType = asString(body?.type) ?? "checkout.session.completed";
        const secret = asString(body?.secret) ?? defaultWebhookSecret;
        const payloadObj = {
          id: `evt_emu_${String(state.seq)}`,
          object: "event",
          type: eventType,
          created: Math.floor(Date.now() / 1000),
          data: {
            object: asRecord(body?.object) ?? {
              id: `sub_emu_${String(state.seq)}`,
              customer: "cus_emu_1",
              status: eventType === "customer.subscription.deleted" ? "canceled" : "active",
            },
          },
        };
        const rawPayload = JSON.stringify(payloadObj);
        const signature = computeStripeSignatureHeader(rawPayload, secret);
        const fetchImpl = options.fetchImpl ?? globalThis.fetch;
        const headers: Record<string, string> = {
          "content-type": "application/json",
          "stripe-signature": signature,
        };
        if (req.explicitNamespace) headers["x-vibestack-namespace"] = req.explicitNamespace;
        const delivered = await fetchImpl(targetUrl, {
          method: "POST",
          headers,
          body: rawPayload,
        });
        const responseText = await delivered.text();
        sendJson(res, 200, {
          ok: delivered.ok,
          status: delivered.status,
          signature,
          event: payloadObj,
          responseBody: responseText,
        });
        return true;
      }
      return false;
    },
    onRequest: (req, res, ctx) => {
      if (options.requireAuth && !bearerToken(req.headers)) {
        sendJson(res, 401, { error: { message: "Invalid API Key provided", type: "invalid_request_error" } });
        return;
      }
      const state = ctx.getState();
      const params = readFormOrJson(req.body, req.rawBody);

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

      const origin = requestOrigin(req);
      if (req.method === "POST" && req.pathname === "/v1/checkout/sessions") {
        state.seq += 1;
        const id = `cs_test_${String(state.seq)}`;
        const subId = `sub_emu_${String(state.seq)}`;
        const customer = params.customer ?? "cus_emu_1";
        const mode = params.mode ?? "subscription";
        const session: StripeCheckoutSession = {
          id,
          url: `${origin}/c/pay/${id}`,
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
          url: `${origin}/p/session/${id}`,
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

      const checkoutComplete = /^\/(?:checkout\/pay|c\/pay)\/([^/]+)$/.exec(req.pathname);
      if (req.method === "GET" && checkoutComplete) {
        const id = checkoutComplete[1] ?? "";
        const existing = state.checkoutSessions[id];
        if (existing) {
          state.checkoutSessions[id] = { ...existing, status: "complete" };
        }
        if ((req.headers.accept ?? "").includes("text/html")) {
          sendHtml(
            res,
            200,
            `<!doctype html><html><head><title>Stripe Checkout</title></head><body><main><h1>Checkout complete</h1><p>Session ${escapeHtml(id)}</p></main></body></html>`,
          );
          return;
        }
        sendJson(res, 200, { ok: true, id, status: "complete" });
        return;
      }

      const portalPage = /^\/(?:billing\/portal|p\/session)\/([^/]+)$/.exec(req.pathname);
      if (req.method === "GET" && portalPage) {
        const portalId = asString(portalPage[1]) ?? "";
        if ((req.headers.accept ?? "").includes("text/html")) {
          sendHtml(
            res,
            200,
            `<!doctype html><html><head><title>Stripe Billing Portal</title></head><body><main><h1>Manage subscription</h1><p>Portal ${escapeHtml(portalId)}</p></main></body></html>`,
          );
          return;
        }
        sendJson(res, 200, { ok: true, portal: portalId });
        return;
      }

      sendJson(res, 404, { error: { message: `Unhandled Stripe route: ${req.method} ${req.pathname}`, type: "invalid_request_error" } });
    },
  });
}
