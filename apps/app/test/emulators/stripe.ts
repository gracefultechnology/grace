import { createHmac } from "node:crypto";
import {
  asNumber,
  asRecord,
  asString,
  createEmulatorServer,
  escapeHtml,
  ownGet,
  sendHtml,
  sendJson,
  sendRedirect,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";

export interface StripeCheckoutSession {
  readonly id: string;
  readonly object: "checkout.session";
  readonly mode: string;
  readonly customer: string;
  readonly status: "open" | "complete" | "expired";
  readonly payment_status: "unpaid" | "paid";
  readonly success_url: string;
  readonly cancel_url: string;
  readonly url: string;
  readonly subscription: string | null;
  readonly metadata: Readonly<Record<string, string>>;
}

export interface StripePortalSession {
  readonly id: string;
  readonly object: "billing_portal.session";
  readonly customer: string;
  readonly return_url: string;
  readonly url: string;
}

export interface StripeRecordedWebhook {
  readonly id: string;
  readonly type: string;
  readonly payload: string;
  readonly signature: string;
  readonly deliveredStatus?: number;
}

export interface StripeEmulatorState {
  nextId: number;
  checkoutSessions: Record<string, StripeCheckoutSession>;
  idempotencyKeys: Record<string, string>;
  portalSessions: Record<string, StripePortalSession>;
  subscriptions: Record<string, { readonly id: string; readonly customer: string; readonly status: "active" | "canceled" }>;
  webhooks: StripeRecordedWebhook[];
}

export interface StripeEmulatorInit {
  readonly webhookSecret?: string;
  readonly options?: EmulatorOptions;
}

export function signStripeWebhook(payload: string, secret: string, timestamp = Math.floor(Date.now() / 1000)): string {
  const digest = createHmac("sha256", secret).update(`${timestamp}.${payload}`, "utf8").digest("hex");
  return `t=${timestamp},v1=${digest}`;
}

function readStringMetadata(raw: unknown): Record<string, string> {
  const rec = asRecord(raw);
  if (!rec) return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(rec)) {
    if (typeof value === "string") out[key] = value;
  }
  return out;
}

function wantsJson(headers: Readonly<Record<string, string>>): boolean {
  return (ownGet(headers, "accept") ?? "").includes("application/json");
}

function originOf(headers: Readonly<Record<string, string>>, fallback: string): string {
  const host = ownGet(headers, "host");
  return host ? `http://${host}` : fallback;
}

export async function startStripeEmulator(
  init: StripeEmulatorInit = {},
): Promise<RunningEmulator<StripeEmulatorState>> {
  const webhookSecret = init.webhookSecret ?? "whsec_grace_fixture_secret";
  let serverOrigin = "http://127.0.0.1";

  const emulator = await createEmulatorServer<StripeEmulatorState>({
    options: init.options,
    createInitial: () => ({
      nextId: 1,
      checkoutSessions: {},
      idempotencyKeys: {},
      portalSessions: {},
      subscriptions: {},
      webhooks: [],
    }),
    onControl: async (req, res, ctx) => {
      if (req.method !== "POST" || req.pathname !== "/__control/webhook") return false;
      const body = asRecord(req.body);
      const eventType = asString(body?.type) ?? "checkout.session.completed";
      const dataObject = asRecord(body?.data) ?? {};
      const timestamp = asNumber(body?.timestamp) ?? Math.floor(Date.now() / 1000);
      const state = ctx.getState();
      const id = `evt_test_${state.nextId}`;
      state.nextId += 1;
      const event = { id, object: "event", type: eventType, created: timestamp, data: { object: dataObject } };
      const payload = JSON.stringify(event);
      const signature = signStripeWebhook(payload, webhookSecret, timestamp);
      const targetUrl = asString(body?.targetUrl);
      let deliveredStatus: number | undefined;
      if (targetUrl) {
        const delivery = await fetch(targetUrl, {
          method: "POST",
          headers: { "content-type": "application/json", "stripe-signature": signature },
          body: payload,
        });
        deliveredStatus = delivery.status;
      }
      const recorded: StripeRecordedWebhook = {
        id,
        type: eventType,
        payload,
        signature,
        ...(deliveredStatus !== undefined ? { deliveredStatus } : {}),
      };
      state.webhooks.push(recorded);
      sendJson(res, 200, { ok: true, header: "stripe-signature", webhook: recorded });
      return true;
    },
    onRequest: (req, res, ctx) => {
      const state = ctx.getState();
      const base = originOf(req.headers, serverOrigin);

      if (req.method === "POST" && req.pathname === "/v1/checkout/sessions") {
        const idempotencyKey = ownGet(req.headers, "idempotency-key");
        if (idempotencyKey) {
          const existingId = ownGet(state.idempotencyKeys, idempotencyKey);
          const existing = existingId ? ownGet(state.checkoutSessions, existingId) : undefined;
          if (existing) {
            sendJson(res, 200, existing);
            return;
          }
        }
        const successUrl = asString(req.params.success_url) ?? `${base}/checkout-outcome.paid.html`;
        const cancelUrl = asString(req.params.cancel_url) ?? `${base}/checkout-outcome.canceled.html`;
        const customer = asString(req.params.customer) ?? `cus_test_${state.nextId}`;
        const mode = asString(req.params.mode) ?? "subscription";
        const id = `cs_test_${state.nextId}`;
        state.nextId += 1;
        const session: StripeCheckoutSession = {
          id,
          object: "checkout.session",
          mode,
          customer,
          status: "open",
          payment_status: "unpaid",
          success_url: successUrl,
          cancel_url: cancelUrl,
          url: `${base}/c/pay/${id}`,
          subscription: null,
          metadata: readStringMetadata(req.params.metadata),
        };
        state.checkoutSessions[id] = session;
        if (idempotencyKey) state.idempotencyKeys[idempotencyKey] = id;
        sendJson(res, 200, session);
        return;
      }

      const checkoutRead = /^\/v1\/checkout\/sessions\/([^/]+)$/.exec(req.pathname);
      if (req.method === "GET" && checkoutRead?.[1]) {
        const session = ownGet(state.checkoutSessions, checkoutRead[1]);
        if (!session) {
          sendJson(res, 404, { error: { type: "invalid_request_error", message: "No such checkout session" } });
          return;
        }
        sendJson(res, 200, session);
        return;
      }

      const checkoutPage = /^\/c\/pay\/([^/]+)$/.exec(req.pathname);
      if (req.method === "GET" && checkoutPage?.[1]) {
        const session = ownGet(state.checkoutSessions, checkoutPage[1]);
        if (!session) {
          sendJson(res, 404, { error: "checkout_session_not_found" });
          return;
        }
        const safeId = escapeHtml(session.id);
        sendHtml(
          res,
          200,
          `<!doctype html><meta charset="utf-8"><title>Stripe Checkout</title><h1>Stripe Checkout</h1><p>${safeId}</p><form method="post" action="/c/pay/${safeId}/complete"><button type="submit">Pay</button></form><form method="post" action="/c/pay/${safeId}/cancel"><button type="submit">Cancel</button></form>`,
        );
        return;
      }

      const checkoutAction = /^\/c\/pay\/([^/]+)\/(complete|cancel)$/.exec(req.pathname);
      if (req.method === "POST" && checkoutAction?.[1] && checkoutAction[2]) {
        const session = ownGet(state.checkoutSessions, checkoutAction[1]);
        if (!session) {
          sendJson(res, 404, { error: "checkout_session_not_found" });
          return;
        }
        if (checkoutAction[2] === "complete") {
          let updated = session;
          if (session.status === "open") {
            const subId = `sub_test_${state.nextId}`;
            state.nextId += 1;
            state.subscriptions[subId] = { id: subId, customer: session.customer, status: "active" };
            updated = { ...session, status: "complete", payment_status: "paid", subscription: subId };
            state.checkoutSessions[session.id] = updated;
          }
          if (wantsJson(req.headers)) {
            sendJson(res, 200, updated);
          } else {
            sendRedirect(res, updated.success_url, undefined, 303);
          }
          return;
        }
        const updated = session.status === "open" ? { ...session, status: "expired" as const } : session;
        state.checkoutSessions[session.id] = updated;
        if (wantsJson(req.headers)) {
          sendJson(res, 200, updated);
        } else {
          sendRedirect(res, updated.cancel_url, undefined, 303);
        }
        return;
      }

      if (req.method === "POST" && req.pathname === "/v1/billing_portal/sessions") {
        const customer = asString(req.params.customer);
        if (!customer) {
          sendJson(res, 400, { error: { type: "invalid_request_error", message: "Missing required param: customer" } });
          return;
        }
        const returnUrl = asString(req.params.return_url) ?? `${base}/#account`;
        const id = `bps_test_${state.nextId}`;
        state.nextId += 1;
        const session: StripePortalSession = {
          id,
          object: "billing_portal.session",
          customer,
          return_url: returnUrl,
          url: `${base}/p/session/${id}`,
        };
        state.portalSessions[id] = session;
        sendJson(res, 200, session);
        return;
      }

      const portalPage = /^\/p\/session\/([^/]+)$/.exec(req.pathname);
      if (req.method === "GET" && portalPage?.[1]) {
        const session = ownGet(state.portalSessions, portalPage[1]);
        if (!session) {
          sendJson(res, 404, { error: "portal_session_not_found" });
          return;
        }
        sendHtml(
          res,
          200,
          `<!doctype html><meta charset="utf-8"><title>Stripe Billing Portal</title><h1>Billing Portal</h1><a href="${escapeHtml(session.return_url)}">Return to Grace</a>`,
        );
        return;
      }

      sendJson(res, 404, { error: "not_found", path: req.pathname });
    },
  });

  serverOrigin = emulator.origin;
  return emulator;
}
