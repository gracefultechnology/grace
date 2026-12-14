import {
  asRecord,
  asString,
  bearerToken,
  createEmulatorServer,
  sendJson,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";
import { SEED_PHASE2 } from "./seed-data.ts";

export interface TelnyxCallActionLog {
  readonly action: string;
  readonly payload: Readonly<Record<string, unknown>>;
}

export interface TelnyxCallRecord {
  readonly callControlId: string;
  readonly callSessionId: string;
  readonly connectionId: string;
  readonly from: string;
  readonly to: string;
  readonly record: string;
  status: "active" | "held" | "bridged" | "ended";
  holdMonitorActive: boolean;
  bridgedParticipant?: string;
  bridgedSfuUrl?: string;
  readonly spokenPayloads: string[];
  readonly actions: TelnyxCallActionLog[];
}

export interface TelnyxEmulatorState {
  seq: number;
  calls: Record<string, TelnyxCallRecord>;
  webhooksDispatched: number;
}

export interface TelnyxEmulatorOptions extends EmulatorOptions {
  readonly requireAuth?: boolean;
  readonly defaultCarrierWebhookSecret?: string;
}

function createInitialCalls(): Record<string, TelnyxCallRecord> {
  return {
    [SEED_PHASE2.voice.telnyxCallControlId]: {
      callControlId: SEED_PHASE2.voice.telnyxCallControlId,
      callSessionId: "sess_telnyx_seed_1",
      connectionId: "conn-emu-1",
      from: SEED_PHASE2.voice.poolDid,
      to: SEED_PHASE2.voice.calleeNumber,
      record: "none",
      status: "active",
      holdMonitorActive: false,
      spokenPayloads: [],
      actions: [],
    },
  };
}

export async function createTelnyxEmulator(
  options: TelnyxEmulatorOptions = {},
): Promise<RunningEmulator<TelnyxEmulatorState>> {
  const requireAuth = options.requireAuth ?? true;
  const defaultSecret = options.defaultCarrierWebhookSecret ?? "emu-carrier-webhook-secret";

  return createEmulatorServer<TelnyxEmulatorState>({
    options,
    createInitial: () => ({
      seq: 0,
      calls: createInitialCalls(),
      webhooksDispatched: 0,
    }),
    onControl: async (req, res, ctx) => {
      if (req.method === "POST" && req.pathname === "/__control/inbound-webhook") {
        const body = asRecord(req.body);
        const targetUrl = asString(body?.targetUrl);
        if (!targetUrl) {
          sendJson(res, 400, { error: "targetUrl_required" });
          return true;
        }
        const secret = asString(body?.carrierSecret) ?? defaultSecret;
        const rawPayload = asRecord(body?.payload);
        const householdId = asString(body?.householdId)
          ?? asString(rawPayload?.householdId)
          ?? SEED_PHASE2.householdId;
        const payload: Record<string, unknown> = rawPayload
          ? {
              action: asString(rawPayload.action) ?? "inbound",
              inboundKind: asString(rawPayload.inboundKind) ?? "ColdUnmatchedInbound",
              ...rawPayload,
            }
          : {
              action: "inbound",
              inboundKind: "ColdUnmatchedInbound",
              poolDid: SEED_PHASE2.voice.poolDid,
              callerRef: "+15135550199",
            };
        const upstream = await fetch(targetUrl, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-grace-carrier-secret": secret,
            ...(householdId ? { "x-grace-household-id": householdId } : {}),
          },
          body: JSON.stringify(payload),
        });
        const text = await upstream.text();
        let parsed: unknown;
        try {
          parsed = JSON.parse(text) as unknown;
        } catch {
          parsed = text;
        }
        ctx.getState().webhooksDispatched += 1;
        sendJson(res, 200, {
          ok: upstream.ok,
          status: upstream.status,
          body: parsed,
        });
        return true;
      }
      return false;
    },
    onRequest: (req, res, ctx) => {
      if (requireAuth && !bearerToken(req.headers)) {
        sendJson(res, 401, { errors: [{ code: "10009", title: "Authentication failed" }] });
        return;
      }
      const state = ctx.getState();

      if (req.method === "GET" && req.pathname === "/v2/calls") {
        sendJson(res, 200, { data: Object.values(state.calls) });
        return;
      }

      if (req.method === "POST" && req.pathname === "/v2/calls") {
        const body = asRecord(req.body);
        const connectionId = asString(body?.connection_id);
        const from = asString(body?.from);
        const to = asString(body?.to);
        const record = asString(body?.record) ?? "none";
        if (!connectionId || !from || !to) {
          sendJson(res, 422, { errors: [{ code: "10015", title: "connection_id, from, and to are required" }] });
          return;
        }
        if (record !== "none") {
          sendJson(res, 400, { errors: [{ code: "grace_zero_audio", title: "Raw audio recording must remain disabled" }] });
          return;
        }
        state.seq += 1;
        const callControlId = `v3_telnyx_call_${String(state.seq)}`;
        const callSessionId = `sess_telnyx_${String(state.seq)}`;
        state.calls[callControlId] = {
          callControlId,
          callSessionId,
          connectionId,
          from,
          to,
          record,
          status: "active",
          holdMonitorActive: false,
          spokenPayloads: [],
          actions: [],
        };
        sendJson(res, 200, {
          data: {
            call_control_id: callControlId,
            call_session_id: callSessionId,
            is_alive: true,
            from,
            to,
            record: "none",
          },
        });
        return;
      }

      const actionMatch = /^\/v2\/calls\/([^/]+)\/actions\/(speak|transcription_stop|transcription_start|hold|unhold|bridge|hangup)$/.exec(
        req.pathname,
      );
      if (req.method === "POST" && actionMatch && actionMatch[1] && actionMatch[2]) {
        const callRef = decodeURIComponent(actionMatch[1]);
        const action = actionMatch[2];
        const call = state.calls[callRef];
        if (!call) {
          sendJson(res, 404, { errors: [{ code: "90018", title: "Call does not exist" }] });
          return;
        }
        if (call.status === "ended") {
          sendJson(res, 409, { errors: [{ code: "90019", title: "Call has already ended" }] });
          return;
        }
        const payload = asRecord(req.body) ?? {};
        if (action === "speak") {
          const text = asString(payload.payload)?.trim();
          if (!text) {
            sendJson(res, 422, { errors: [{ code: "10015", title: "payload is required for speak action" }] });
            return;
          }
          call.spokenPayloads.push(text);
        } else if (action === "transcription_stop") {
          call.holdMonitorActive = true;
        } else if (action === "transcription_start") {
          call.holdMonitorActive = false;
        } else if (action === "hold") {
          call.status = "held";
        } else if (action === "unhold") {
          call.status = "active";
        } else if (action === "bridge") {
          const peerId = asString(payload.call_control_id)?.trim();
          if (!peerId) {
            sendJson(res, 422, { errors: [{ code: "10015", title: "call_control_id is required for bridge action" }] });
            return;
          }
          call.status = "bridged";
          call.bridgedParticipant = peerId;
          call.bridgedSfuUrl = asString(payload.sfu_url);
        } else if (action === "hangup") {
          call.status = "ended";
        }
        call.actions.push({ action, payload });
        sendJson(res, 200, {
          data: {
            result: "ok",
            call_control_id: callRef,
            action,
            status: call.status,
            hold_monitor_active: call.holdMonitorActive,
          },
        });
        return;
      }

      const getMatch = /^\/v2\/calls\/([^/]+)$/.exec(req.pathname);
      if (req.method === "GET" && getMatch && getMatch[1]) {
        const callRef = decodeURIComponent(getMatch[1]);
        const call = state.calls[callRef];
        if (!call) {
          sendJson(res, 404, { errors: [{ code: "90018", title: "Call does not exist" }] });
          return;
        }
        sendJson(res, 200, { data: call });
        return;
      }

      sendJson(res, 404, { error: `Unhandled Telnyx route: ${req.method} ${req.pathname}` });
    },
  });
}
