import {
  asRecord,
  asString,
  bearerToken,
  createEmulatorServer,
  sendBytes,
  sendJson,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";

export interface ApnsDeliveryRecord {
  readonly apnsId: string;
  readonly deviceToken: string;
  readonly topic?: string;
  readonly pushType?: string;
  readonly payload: unknown;
}

export interface FcmDeliveryRecord {
  readonly messageName: string;
  readonly project: string;
  readonly target: string;
  readonly payload: unknown;
}

export interface PushEmulatorState {
  seq: number;
  apnsDeliveries: ApnsDeliveryRecord[];
  fcmDeliveries: FcmDeliveryRecord[];
  unregisteredTokens: string[];
}

export interface PushEmulatorOptions extends EmulatorOptions {
  readonly requireApnsAuth?: boolean;
  readonly requireFcmAuth?: boolean;
  readonly unregisteredTokens?: readonly string[];
}

const APNS_TOKEN_PATTERN = /^[0-9a-fA-F]{32,200}$/;

function makeUuid(seq: number): string {
  const hex = seq.toString(16).padStart(12, "0");
  return `00000000-0000-4000-8000-${hex}`;
}

export async function createPushEmulator(
  options: PushEmulatorOptions = {},
): Promise<RunningEmulator<PushEmulatorState>> {
  const requireApnsAuth = options.requireApnsAuth ?? false;
  const requireFcmAuth = options.requireFcmAuth ?? true;
  const seedUnregistered = options.unregisteredTokens ?? [];

  return createEmulatorServer<PushEmulatorState>({
    options,
    createInitial: () => ({
      seq: 0,
      apnsDeliveries: [],
      fcmDeliveries: [],
      unregisteredTokens: [...seedUnregistered],
    }),
    onControl: (req, res, ctx) => {
      const state = ctx.getState();
      if (req.method === "GET" && req.pathname === "/__control/deliveries") {
        sendJson(res, 200, {
          apnsDeliveries: state.apnsDeliveries,
          fcmDeliveries: state.fcmDeliveries,
        });
        return true;
      }
      if (req.method === "POST" && req.pathname === "/__control/unregistered") {
        const body = asRecord(req.body);
        const token = asString(body?.token);
        if (!token) {
          sendJson(res, 400, { error: "token_required" });
          return true;
        }
        if (!state.unregisteredTokens.includes(token)) state.unregisteredTokens.push(token);
        sendJson(res, 200, { ok: true, unregisteredTokens: state.unregisteredTokens });
        return true;
      }
      return false;
    },
    onRequest: (req, res, ctx) => {
      const state = ctx.getState();

      const apnsMatch = /^\/3\/device\/([^/]+)$/.exec(req.pathname);
      if (req.method === "POST" && apnsMatch?.[1]) {
        if (requireApnsAuth && !bearerToken(req.headers)) {
          sendJson(res, 403, { reason: "InvalidProviderToken" });
          return;
        }
        const token = decodeURIComponent(apnsMatch[1]);
        if (state.unregisteredTokens.includes(token) || token.toLowerCase().startsWith("dead")) {
          sendJson(res, 410, { reason: "Unregistered", timestamp: 1764000000000 });
          return;
        }
        if (!APNS_TOKEN_PATTERN.test(token)) {
          sendJson(res, 400, { reason: "BadDeviceToken" });
          return;
        }
        if (!asRecord(req.body)) {
          sendJson(res, 400, { reason: "PayloadEmpty" });
          return;
        }
        state.seq += 1;
        const apnsId = typeof req.headers["apns-id"] === "string" && req.headers["apns-id"].trim().length > 0
          ? req.headers["apns-id"].trim()
          : makeUuid(state.seq);
        const topic = typeof req.headers["apns-topic"] === "string" ? req.headers["apns-topic"] : undefined;
        const pushType = typeof req.headers["apns-push-type"] === "string" ? req.headers["apns-push-type"] : undefined;
        state.apnsDeliveries.push({
          apnsId,
          deviceToken: token,
          ...(topic ? { topic } : {}),
          ...(pushType ? { pushType } : {}),
          payload: req.body,
        });
        sendBytes(res, 200, Buffer.alloc(0), "application/json", { "apns-id": apnsId });
        return;
      }

      const fcmMatch = /^\/v1\/projects\/([^/]+)\/messages:send$/.exec(req.pathname);
      if (req.method === "POST" && fcmMatch?.[1]) {
        if (requireFcmAuth && !bearerToken(req.headers)) {
          sendJson(res, 401, {
            error: {
              code: 401,
              message: "Request had invalid authentication credentials.",
              status: "UNAUTHENTICATED",
            },
          });
          return;
        }
        const project = decodeURIComponent(fcmMatch[1]);
        const body = asRecord(req.body);
        const message = asRecord(body?.message);
        const target = asString(message?.token) ?? asString(message?.topic) ?? asString(message?.condition);
        if (!message || !target) {
          sendJson(res, 400, {
            error: {
              code: 400,
              message: "Invalid argument: message.token, message.topic, or message.condition is required",
              status: "INVALID_ARGUMENT",
            },
          });
          return;
        }
        if (state.unregisteredTokens.includes(target) || target.startsWith("unregistered-")) {
          sendJson(res, 404, {
            error: {
              code: 404,
              message: "Requested entity was not found.",
              status: "NOT_FOUND",
              details: [{ "@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError", errorCode: "UNREGISTERED" }],
            },
          });
          return;
        }
        state.seq += 1;
        const messageName = `projects/${project}/messages/emu-fcm-${String(state.seq)}`;
        state.fcmDeliveries.push({
          messageName,
          project,
          target,
          payload: message,
        });
        sendJson(res, 200, { name: messageName });
        return;
      }

      sendJson(res, 404, { error: `Unhandled Push route: ${req.method} ${req.pathname}` });
    },
  });
}
