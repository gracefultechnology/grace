import { createHmac } from "node:crypto";
import {
  acceptWebSocket,
  asBoolean,
  asRecord,
  asString,
  bearerToken,
  createEmulatorServer,
  sendJson,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";
import { SEED_PHASE2 } from "./seed-data.ts";

export interface LiveKitRoom {
  readonly sid: string;
  readonly name: string;
  readonly participants: string[];
  readonly mutedTracks: Record<string, boolean>;
  readonly createdAt: number;
}

export interface LiveKitEmulatorState {
  seq: number;
  rooms: Record<string, LiveKitRoom>;
  tokensIssued: number;
  wsSessions: number;
  signalingEvents: string[];
}

export interface LiveKitEmulatorOptions extends EmulatorOptions {
  readonly requireAuth?: boolean;
  readonly jwtSecret?: string;
}

interface ActiveLiveKitPeer {
  readonly identity: string;
  readonly sendText: (payload: string) => void;
}

function encodeJwt(payload: Record<string, unknown>, secret: string): string {
  const headerB64 = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" }), "utf8").toString("base64url");
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sigB64 = createHmac("sha256", secret).update(`${headerB64}.${payloadB64}`).digest("base64url");
  return `${headerB64}.${payloadB64}.${sigB64}`;
}

function decodeJwtPayload(token: string): Record<string, unknown> | undefined {
  const parts = token.split(".");
  const payloadB64 = parts.length === 3 ? (parts[1] ?? "") : token;
  if (!payloadB64) return undefined;
  try {
    const raw = Buffer.from(payloadB64, "base64url").toString("utf8");
    return asRecord(JSON.parse(raw) as unknown);
  } catch {
    return undefined;
  }
}

export async function createLiveKitEmulator(
  options: LiveKitEmulatorOptions = {},
): Promise<RunningEmulator<LiveKitEmulatorState>> {
  const requireAuth = options.requireAuth ?? true;
  const jwtSecret = options.jwtSecret ?? "emu-livekit-baa-secret";
  const roomPeers = new Map<string, Set<ActiveLiveKitPeer>>();

  return createEmulatorServer<LiveKitEmulatorState>({
    options,
    createInitial: () => ({
      seq: 1,
      rooms: {
        [SEED_PHASE2.voice.livekitRoomName]: {
          sid: "RM_emu_seed_1",
          name: SEED_PHASE2.voice.livekitRoomName,
          participants: ["margaret", "susan"],
          mutedTracks: {},
          createdAt: 1764000000,
        },
      },
      tokensIssued: 0,
      wsSessions: 0,
      signalingEvents: [],
    }),
    onRequest: (req, res, ctx) => {
      const state = ctx.getState();

      if (req.method === "GET" && (req.pathname === "/" || req.pathname === "/health" || req.pathname === "/rtc/validate")) {
        sendJson(res, 200, { ok: true, service: "livekit-baa-emulator", rooms: Object.keys(state.rooms).length });
        return;
      }

      if (req.pathname.startsWith("/twirp/livekit.RoomService/")) {
        if (requireAuth && !bearerToken(req.headers)) {
          sendJson(res, 401, { code: "unauthenticated", msg: "Bearer token required" });
          return;
        }
        const body = asRecord(req.body);
        if (req.method === "POST" && req.pathname === "/twirp/livekit.RoomService/CreateRoom") {
          const name = asString(body?.name) ?? `grace-room-${String(state.seq + 1)}`;
          const existing = state.rooms[name];
          if (existing) {
            sendJson(res, 200, existing);
            return;
          }
          state.seq += 1;
          const room: LiveKitRoom = {
            sid: `RM_emu_${String(state.seq)}`,
            name,
            participants: [],
            mutedTracks: {},
            createdAt: 1764000000 + state.seq,
          };
          state.rooms[name] = room;
          sendJson(res, 200, room);
          return;
        }
        if (req.method === "POST" && req.pathname === "/twirp/livekit.RoomService/ListRooms") {
          sendJson(res, 200, { rooms: Object.values(state.rooms) });
          return;
        }
        if (req.method === "POST" && req.pathname === "/twirp/livekit.RoomService/ListParticipants") {
          const name = asString(body?.room) ?? "";
          const room = state.rooms[name];
          sendJson(res, 200, {
            participants: (room?.participants ?? []).map((identity, idx) => ({
              sid: `PA_emu_${String(idx + 1)}`,
              identity,
              state: "ACTIVE",
            })),
          });
          return;
        }
        if (req.method === "POST" && req.pathname === "/twirp/livekit.RoomService/RemoveParticipant") {
          const name = asString(body?.room) ?? "";
          const identity = asString(body?.identity) ?? "";
          const room = state.rooms[name];
          if (!room) {
            sendJson(res, 404, { code: "not_found", msg: "Room not found" });
            return;
          }
          const idx = room.participants.indexOf(identity);
          if (idx >= 0) room.participants.splice(idx, 1);
          sendJson(res, 200, {});
          return;
        }
        if (req.method === "POST" && req.pathname === "/twirp/livekit.RoomService/MutePublishedTrack") {
          const name = asString(body?.room) ?? "";
          const trackSid = asString(body?.track_sid) ?? asString(body?.trackSid) ?? "";
          const muted = asBoolean(body?.muted) ?? true;
          const room = state.rooms[name];
          if (!room) {
            sendJson(res, 404, { code: "not_found", msg: "Room not found" });
            return;
          }
          room.mutedTracks[trackSid] = muted;
          sendJson(res, 200, { track: { sid: trackSid, muted } });
          return;
        }
        if (req.method === "POST" && req.pathname === "/twirp/livekit.RoomService/DeleteRoom") {
          const name = asString(body?.room) ?? "";
          delete state.rooms[name];
          sendJson(res, 200, {});
          return;
        }
      }

      if (req.method === "POST" && req.pathname === "/v1/tokens") {
        const body = asRecord(req.body);
        const roomName = asString(body?.room) ?? SEED_PHASE2.voice.livekitRoomName;
        const identity = asString(body?.identity) ?? "participant";
        state.tokensIssued += 1;
        if (!state.rooms[roomName]) {
          state.seq += 1;
          state.rooms[roomName] = {
            sid: `RM_emu_${String(state.seq)}`,
            name: roomName,
            participants: [],
            mutedTracks: {},
            createdAt: 1764000000 + state.seq,
          };
        }
        const iat = Math.floor(Date.now() / 1000);
        const token = encodeJwt(
          {
            iss: "grace-livekit-baa-emu",
            sub: identity,
            identity,
            room: roomName,
            video: { room: roomName, roomJoin: true },
            seq: state.tokensIssued,
            baa: true,
            iat,
            exp: iat + 3600,
          },
          jwtSecret,
        );
        sendJson(res, 200, { token, room: roomName, identity });
        return;
      }

      sendJson(res, 404, { error: `Unhandled LiveKit route: ${req.method} ${req.pathname}` });
    },
    onUpgrade: (req, socket, head, ctx) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      if (url.pathname !== "/rtc" && url.pathname !== "/ws") {
        socket.destroy();
        return;
      }
      const state = ctx.getState();
      state.wsSessions += 1;
      const accessToken = url.searchParams.get("access_token") ?? undefined;
      const tokenClaims = accessToken ? decodeJwtPayload(accessToken) : undefined;
      const videoClaims = asRecord(tokenClaims?.video);
      const roomName =
        asString(videoClaims?.room) ??
        asString(tokenClaims?.room) ??
        url.searchParams.get("room") ??
        SEED_PHASE2.voice.livekitRoomName;
      const identity =
        asString(tokenClaims?.sub) ??
        asString(tokenClaims?.identity) ??
        url.searchParams.get("identity") ??
        `peer-${String(state.wsSessions)}`;
      let room = state.rooms[roomName];
      if (!room) {
        state.seq += 1;
        room = {
          sid: `RM_emu_${String(state.seq)}`,
          name: roomName,
          participants: [],
          mutedTracks: {},
          createdAt: 1764000000 + state.seq,
        };
        state.rooms[roomName] = room;
      }
      if (!room.participants.includes(identity)) room.participants.push(identity);

      const peerRef: { current?: ActiveLiveKitPeer } = {};
      const roomKey = `${ctx.namespace}:${room.name}`;
      let peers = roomPeers.get(roomKey);
      if (!peers) {
        peers = new Set();
        roomPeers.set(roomKey, peers);
      }

      const ws = acceptWebSocket(req, socket, {
        head,
        onText: (data, sock) => {
          state.signalingEvents.push(data);
          let kind: string;
          let parsedPayload: unknown = data;
          try {
            const parsed = asRecord(JSON.parse(data) as unknown);
            kind = asString(parsed?.type) ?? "signal";
            parsedPayload = parsed ?? data;
          } catch {
            kind = "raw";
          }
          if (kind === "offer") {
            sock.sendText(
              JSON.stringify({
                type: "answer",
                sdp: "v=0\r\no=- 0 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n",
                room: room.name,
                identity,
              }),
            );
            sock.sendText(
              JSON.stringify({
                type: "trickle",
                candidate: {
                  candidate: "candidate:1 1 udp 2122260223 127.0.0.1 50000 typ host",
                  sdpMid: "0",
                  sdpMLineIndex: 0,
                },
                target: 0,
              }),
            );
            return;
          }
          sock.sendText(JSON.stringify({ type: "ack", receivedType: kind, room: room.name, identity }));
          const currentPeers = roomPeers.get(roomKey);
          if (currentPeers) {
            const relay = JSON.stringify({
              type: "signal",
              from: identity,
              room: room.name,
              receivedType: kind,
              payload: parsedPayload,
            });
            for (const other of currentPeers) {
              if (other !== peerRef.current) other.sendText(relay);
            }
          }
        },
        onClose: () => {
          if (peerRef.current) peers.delete(peerRef.current);
          if (peers.size === 0) roomPeers.delete(roomKey);
        },
      });
      peerRef.current = { identity, sendText: (payload) => ws.sendText(payload) };
      peers.add(peerRef.current);

      ws.sendText(
        JSON.stringify({
          type: "join",
          room: { sid: room.sid, name: room.name },
          participant: { identity },
          iceServers: [{ urls: "stun:127.0.0.1:3478" }],
        }),
      );
    },
  });
}
