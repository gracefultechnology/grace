import { createHmac } from "node:crypto";
import {
  asNumber,
  asRecord,
  asString,
  bearerToken,
  sendJson,
  type RunningEmulator,
} from "vibestack/emulate";
import {
  createRideDispatchEmulator,
  idempotencyFingerprint,
  readFormOrJson,
  readIdempotencyKey,
  readResponseJsonOrText,
  replayIdempotentRecord,
  requestOrigin,
  type IdempotentRecordEntry,
  type RideDispatchEmulatorOptions,
  type RideDispatchEmulatorState,
  type RideDispatchTrip,
} from "./shared.ts";

export type UberHealthTrip = RideDispatchTrip;
export type UberHealthEmulatorState = RideDispatchEmulatorState;

export interface UberHealthEmulatorOptions extends RideDispatchEmulatorOptions {
  readonly clientId?: string;
  readonly clientSecret?: string;
}

interface UberVendorEstimate {
  readonly product_id: string;
  readonly fare_id: string;
  readonly fare_value: number;
  readonly fare_low: number;
  readonly fare_high: number;
  readonly currency_code: string;
  readonly pickup_estimate: number;
  readonly expires_at: string;
}

interface UberVendorTrip {
  readonly request_id: string;
  status: string;
  readonly eta: number;
  readonly fare_cents: number;
  readonly idempotency_key?: string;
  readonly driver: {
    readonly first_name: string;
  };
  readonly vehicle: {
    readonly make: string;
    readonly model: string;
    readonly license_plate: string;
  };
}

interface UberVendorState {
  seq: number;
  tokens: Set<string>;
  estimates: Record<string, UberVendorEstimate>;
  trips: Record<string, UberVendorTrip>;
  byIdempotencyKey: Record<string, IdempotentRecordEntry>;
}

const DEFAULT_UBER_CLIENT_SECRET = "emu-uber-health-client-secret";

function createVendorState(): UberVendorState {
  return {
    seq: 0,
    tokens: new Set<string>(),
    estimates: {},
    trips: {},
    byIdempotencyKey: {},
  };
}

const hasPlaces = (body: Readonly<Record<string, unknown>>): boolean =>
  [body.pickup, body.dropoff].every((place) => {
    const point = asRecord(place);
    return asNumber(point?.latitude) !== undefined && asNumber(point?.longitude) !== undefined;
  });

export async function createUberHealthEmulator(
  options: UberHealthEmulatorOptions = {},
): Promise<RunningEmulator<UberHealthEmulatorState>> {
  const requireAuth = options.requireAuth ?? true;
  const vendors = new WeakMap<UberHealthEmulatorState, UberVendorState>();
  const vendorOf = (state: UberHealthEmulatorState): UberVendorState => {
    const vendor = vendors.get(state) ?? createVendorState();
    vendors.set(state, vendor);
    return vendor;
  };

  return createRideDispatchEmulator(
    {
      label: "Uber Health",
      tripPrefix: "uber-trip",
      defaultProvider: "UberHealth",
      onExtraControl: async (req, res, state) => {
        if (req.method !== "POST" || req.pathname !== "/__control/send-webhook") return false;
        const vendor = vendorOf(state);
        const body = asRecord(req.body) ?? {};
        const targetUrl = asString(body.targetUrl)?.trim();
        const requestId = asString(body.requestId)?.trim();
        if (!targetUrl || !requestId) {
          sendJson(res, 400, { error: "targetUrl_and_requestId_required" });
          return true;
        }
        const status = asString(body.status)?.trim() || "accepted";
        const existing = vendor.trips[requestId];
        if (existing) {
          existing.status = status;
        }
        const eventId = asString(body.eventId)?.trim() || `uber-evt-${String(++vendor.seq)}`;
        const eventTime = asNumber(body.eventTime) ?? Math.floor(Date.now() / 1000);
        const secret = asString(body.clientSecret) ?? options.clientSecret ?? DEFAULT_UBER_CLIENT_SECRET;
        const payload = {
          event_id: eventId,
          event_time: eventTime,
          event_type: asString(body.eventType)?.trim() || "guests.trips.status_changed",
          resource_href: `${requestOrigin(req)}/v1/health/trips/${encodeURIComponent(requestId)}`,
          meta: {
            resource_id: requestId,
            status,
            user_id: "uber-guest-1",
            org_uuid: "uber-org-1",
          },
        };
        const rawBody = JSON.stringify(payload);
        const signature =
          asString(body.signatureOverride) ??
          createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
        const response = await fetch(targetUrl, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-uber-signature": signature,
            "x-environment": "sandbox",
          },
          body: rawBody,
        });
        const result = await readResponseJsonOrText(response);
        sendJson(res, 200, {
          ok: result.ok,
          status: result.status,
          body: result.data,
          eventId,
          signature,
        });
        return true;
      },
      onExtraRequest: (req, res, state) => {
        const vendor = vendorOf(state);
        if (req.method === "POST" && req.pathname === "/oauth/v2/token") {
          const fields = readFormOrJson(req.body, req.rawBody);
          const grantType = fields.grant_type?.trim();
          const clientId = fields.client_id?.trim();
          const clientSecret = fields.client_secret?.trim();
          const scope = fields.scope?.trim() || "";
          if (grantType !== "client_credentials" || !clientId || !clientSecret) {
            sendJson(res, 400, { error: "invalid_request" });
            return true;
          }
          if (
            (options.clientId !== undefined && clientId !== options.clientId) ||
            (options.clientSecret !== undefined && clientSecret !== options.clientSecret)
          ) {
            sendJson(res, 401, { error: "invalid_client" });
            return true;
          }
          if (scope !== "health.sandbox" && scope !== "health") {
            sendJson(res, 400, { error: "invalid_scope" });
            return true;
          }
          vendor.seq += 1;
          const accessToken = `uber-oauth-token-${String(vendor.seq)}`;
          vendor.tokens.add(accessToken);
          sendJson(res, 200, {
            access_token: accessToken,
            token_type: "Bearer",
            expires_in: 3600,
            scope,
          });
          return true;
        }

        if (!req.pathname.startsWith("/v1/health/")) return false;

        const token = bearerToken(req.headers);
        if (requireAuth && (!token || (vendor.tokens.size > 0 && !vendor.tokens.has(token)))) {
          sendJson(res, 401, { code: "unauthorized", message: "Invalid Uber OAuth bearer token" });
          return true;
        }

        if (req.method === "POST" && req.pathname === "/v1/health/trips/estimates") {
          const body = asRecord(req.body) ?? {};
          if (!hasPlaces(body)) {
            sendJson(res, 400, { code: "invalid_location", message: "pickup and dropoff coordinates required" });
            return true;
          }
          const estimates = ["uberx-health-standard", "uberwav-health"].map((productId): UberVendorEstimate => {
            vendor.seq += 1;
            const fareId = `uber-fare-${String(vendor.seq)}`;
            const estimate = {
              product_id: productId,
              fare_id: fareId,
              fare_value: 24.5,
              fare_low: 22.0,
              fare_high: 28.5,
              currency_code: "USD",
              pickup_estimate: 6,
              expires_at: new Date(Date.now() + 300_000).toISOString(),
            };
            vendor.estimates[fareId] = estimate;
            return estimate;
          });
          sendJson(res, 200, { trip_estimates: estimates });
          return true;
        }

        if (req.method === "GET" && req.pathname === "/v1/health/trips") {
          const keyFilter = (req.query.idempotency_key ?? req.query.idempotencyKey)?.trim();
          const trips = keyFilter
            ? Object.values(vendor.trips).filter((trip) => trip.idempotency_key === keyFilter)
            : Object.values(vendor.trips);
          sendJson(res, 200, { trips });
          return true;
        }

        if (req.method === "POST" && req.pathname === "/v1/health/trips") {
          const body = asRecord(req.body) ?? {};
          const idempotencyKey = readIdempotencyKey(req);
          const fingerprint = idempotencyFingerprint("uber-health-vendor:POST:/v1/health/trips", body);
          if (replayIdempotentRecord(res, idempotencyKey, fingerprint, vendor.byIdempotencyKey, vendor.trips)) {
            return true;
          }
          if (!hasPlaces(body)) {
            sendJson(res, 400, { code: "invalid_location", message: "pickup and dropoff coordinates required" });
            return true;
          }
          const guest = asRecord(body.guest);
          const firstName = asString(guest?.first_name)?.trim();
          const phoneNumber = asString(guest?.phone_number)?.trim();
          if (!firstName || !phoneNumber) {
            sendJson(res, 400, { code: "invalid_guest", message: "guest.first_name and guest.phone_number required" });
            return true;
          }
          vendor.seq += 1;
          const requestId = `uber-req-${String(vendor.seq)}`;
          const fareId = asString(body.fare_id);
          const matchedEstimate = fareId ? vendor.estimates[fareId] : undefined;
          const fareCents = matchedEstimate ? Math.round(matchedEstimate.fare_value * 100) : 2450;
          const trip: UberVendorTrip = {
            request_id: requestId,
            status: "processing",
            eta: matchedEstimate?.pickup_estimate ?? 6,
            fare_cents: fareCents,
            ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {}),
            driver: { first_name: "Marcus" },
            vehicle: { make: "Toyota", model: "Camry", license_plate: "OH-GRC-412" },
          };
          vendor.trips[requestId] = trip;
          if (idempotencyKey) {
            vendor.byIdempotencyKey[idempotencyKey] = { id: requestId, fingerprint };
          }
          sendJson(res, 200, trip);
          return true;
        }

        const tripMatch = /^\/v1\/health\/trips\/([^/]+)$/.exec(req.pathname);
        if (tripMatch && tripMatch[1]) {
          const requestId = decodeURIComponent(tripMatch[1]);
          const existing = vendor.trips[requestId];
          if (!existing) {
            sendJson(res, 404, { code: "not_found", message: "Trip not found" });
            return true;
          }
          if (req.method === "GET") {
            sendJson(res, 200, existing);
            return true;
          }
          if (req.method === "DELETE") {
            if (existing.status === "rider_canceled" || existing.status === "completed") {
              sendJson(res, 409, { code: "not_cancellable", status: existing.status });
              return true;
            }
            existing.status = "rider_canceled";
            sendJson(res, 200, {
              request_id: requestId,
              status: "rider_canceled",
              cancellation_fee_cents: 0,
            });
            return true;
          }
        }

        sendJson(res, 404, { code: "not_found", message: `Unhandled Uber Health vendor route: ${req.method} ${req.pathname}` });
        return true;
      },
    },
    options,
  );
}
