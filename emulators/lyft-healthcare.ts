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

export interface LyftHealthcareTrip {
  readonly trip_id: string;
  readonly tripRef: string;
  readonly id: string;
  readonly provider: string;
  readonly pickupTimeMin: number;
  readonly mobilityClass: string;
  readonly driverNote: string;
  status: "dispatched" | "cancelled";
  readonly createdAt: string;
  cancelledAt?: string;
}

export interface LyftHealthcareEmulatorState {
  seq: number;
  trips: Record<string, LyftHealthcareTrip>;
}

export interface LyftHealthcareEmulatorOptions extends EmulatorOptions {
  readonly requireAuth?: boolean;
}

export async function createLyftHealthcareEmulator(
  options: LyftHealthcareEmulatorOptions = {},
): Promise<RunningEmulator<LyftHealthcareEmulatorState>> {
  const requireAuth = options.requireAuth ?? true;

  return createEmulatorServer<LyftHealthcareEmulatorState>({
    options,
    createInitial: () => ({
      seq: 0,
      trips: {},
    }),
    onRequest: (req, res, ctx) => {
      if (requireAuth && !bearerToken(req.headers)) {
        sendJson(res, 401, { error: "unauthorized", message: "Bearer token required" });
        return;
      }
      const state = ctx.getState();

      if (req.method === "GET" && req.pathname === "/v1/trips") {
        sendJson(res, 200, { trips: Object.values(state.trips) });
        return;
      }

      if (req.method === "POST" && req.pathname === "/v1/trips") {
        const body = asRecord(req.body);
        const pickupTimeMin = asNumber(body?.pickupTimeMin) ?? 15;
        const mobilityClass = asString(body?.mobilityClass) ?? "Standard";
        const driverNote = asString(body?.driverNote) ?? "";
        const provider = asString(body?.provider) ?? "LyftConcierge";
        if (!Number.isInteger(pickupTimeMin) || pickupTimeMin <= 0) {
          sendJson(res, 400, { error: "invalid_pickup_time" });
          return;
        }
        state.seq += 1;
        const tripRef = `lyft-trip-${String(state.seq)}`;
        const trip: LyftHealthcareTrip = {
          trip_id: tripRef,
          tripRef,
          id: tripRef,
          provider,
          pickupTimeMin,
          mobilityClass,
          driverNote,
          status: "dispatched",
          createdAt: new Date(1764000000000 + state.seq * 1000).toISOString(),
        };
        state.trips[tripRef] = trip;
        sendJson(res, 200, trip);
        return;
      }

      const cancelMatch = /^\/v1\/trips\/([^/]+)\/cancel$/.exec(req.pathname);
      if (req.method === "POST" && cancelMatch) {
        const tripRef = decodeURIComponent(cancelMatch[1]!);
        const existing = state.trips[tripRef];
        if (!existing) {
          sendJson(res, 404, { error: "trip_not_found", tripRef });
          return;
        }
        existing.status = "cancelled";
        existing.cancelledAt = new Date(1764000000000 + (state.seq + 1) * 1000).toISOString();
        sendJson(res, 200, {
          trip_id: tripRef,
          tripRef,
          cancelled: true,
          status: existing.status,
        });
        return;
      }

      const getMatch = /^\/v1\/trips\/([^/]+)$/.exec(req.pathname);
      if (req.method === "GET" && getMatch) {
        const tripRef = decodeURIComponent(getMatch[1]!);
        const existing = state.trips[tripRef];
        if (!existing) {
          sendJson(res, 404, { error: "trip_not_found", tripRef });
          return;
        }
        sendJson(res, 200, existing);
        return;
      }

      sendJson(res, 404, { error: `Unhandled Lyft Healthcare route: ${req.method} ${req.pathname}` });
    },
  });
}
