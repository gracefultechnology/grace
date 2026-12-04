import {
  acceptWebSocket,
  asRecord,
  asString,
  createEmulatorServer,
  sendJson,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";

export interface LiveKitRoom {
  readonly sid: string;
  readonly name: string;
  readonly participants: string[];
  readonly createdAt: number;
}

export interface LiveKitEmulatorState {
  seq: number;
  rooms: Record<string, LiveKitRoom>;
  tokensIssued: number;
  wsSessions: number;
  signalingEvents: string[];
}

export type LiveKitEmulatorOptions = EmulatorOptions;

export async function createLiveKitEmulator(
  options: LiveKitEmulatorOptions = {},
): Promise<RunningEmulator<LiveKitEmulatorState>> {
  return createEmulatorServer<LiveKitEmulatorState>({
    options,
    createInitial: () => ({
      seq: 0,
      rooms: {},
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

      if (req.method === "POST" && req.pathname === "/twirp/livekit.RoomService/CreateRoom") {
        const body = asRecord(req.body);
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
        const body = asRecord(req.body);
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

      if (req.method === "POST" && req.pathname === "/twirp/livekit.RoomService/DeleteRoom") {
        const body = asRecord(req.body);
        const name = asString(body?.room) ?? "";
        delete state.rooms[name];
        sendJson(res, 200, {});
        return;
      }

      if (req.method === "POST" && req.pathname === "/v1/tokens") {
        const body = asRecord(req.body);
        const roomName = asString(body?.room) ?? "grace-room-1";
        const identity = asString(body?.identity) ?? "participant";
        state.tokensIssued += 1;
        if (!state.rooms[roomName]) {
          state.seq += 1;
          state.rooms[roomName] = {
            sid: `RM_emu_${String(state.seq)}`,
            name: roomName,
            participants: [],
            createdAt: 1764000000 + state.seq,
          };
        }
        const token = Buffer.from(
          JSON.stringify({ room: roomName, identity, seq: state.tokensIssued, baa: true }),
          "utf8",
        ).toString("base64url");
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
      const roomName = url.searchParams.get("room") ?? "grace-room-1";
      const identity = url.searchParams.get("identity") ?? `peer-${String(state.wsSessions)}`;
      let room = state.rooms[roomName];
      if (!room) {
        state.seq += 1;
        room = {
          sid: `RM_emu_${String(state.seq)}`,
          name: roomName,
          participants: [],
          createdAt: 1764000000 + state.seq,
        };
        state.rooms[roomName] = room;
      }
      if (!room.participants.includes(identity)) room.participants.push(identity);

      const ws = acceptWebSocket(req, socket, {
        head,
        onText: (data, sock) => {
          state.signalingEvents.push(data);
          let kind = "signal";
          try {
            const parsed = asRecord(JSON.parse(data) as unknown);
            kind = asString(parsed?.type) ?? "signal";
          } catch {
            kind = "raw";
          }
          sock.sendText(JSON.stringify({ type: "ack", receivedType: kind, room: room.name, identity }));
        },
      });
      ws.sendText(
        JSON.stringify({
          type: "join",
          room: { sid: room.sid, name: room.name },
          participant: { identity },
        }),
      );
    },
  });
}
