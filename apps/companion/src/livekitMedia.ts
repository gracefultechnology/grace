// spec/companion/index.md, "Story: Be in a call with Margaret from my phone"; spec/shared/calling.md, "Story: Answer a call"; spec/shared/calling.md, "Story: Help on the screen during a call"; spec/shared/calling.md, "Story: Stop sharing at once and keep talking"
import {
  connectLiveKitRoom,
  MAX_LIVEKIT_PARTICIPANTS,
  type LiveKitClientOptions,
  type LiveKitConnectionConfig,
  type LiveKitRemoteParticipantTrack,
  type LiveKitRoomSession,
  type LiveKitSessionState,
} from "@repo/shared";
import { Option, Schema } from "effect";
import type { ScreenMsg, ScreenMsgKind } from "../gen/shared__calling.ts";

export type LiveKitConnect = (options: LiveKitClientOptions) => LiveKitRoomSession;

export type RemoteScreenCommandKind = ScreenMsgKind;

export type RemoteKeyName =
  | "Backspace"
  | "Delete"
  | "Enter"
  | "Tab"
  | "Escape"
  | "ArrowUp"
  | "ArrowDown"
  | "ArrowLeft"
  | "ArrowRight";

export type RemoteNavigateAction = "Back" | "Home";

export type ScreenAckStatus =
  | "Applied"
  | "Rejected"
  | "ProtectedPaused"
  | "StaleViewport"
  | "SafeZoneBlocked";

export interface ScreenAckMessage {
  readonly type: "screenAck";
  readonly requestId?: string;
  readonly who: string;
  readonly kind: string;
  readonly status: ScreenAckStatus;
  readonly viewportEpoch: number;
  readonly latencyMs?: number;
  readonly error?: string;
}

export interface ViewportSyncMessage {
  readonly type: "viewportSync";
  readonly viewportEpoch: number;
  readonly width: number;
  readonly height: number;
  readonly scrollX?: number;
  readonly scrollY?: number;
  readonly protectedScreen: boolean;
  readonly focusedInputMode?: string | null;
}

export interface KillSwitchMessage {
  readonly type: "killSwitch";
  readonly who: string;
  readonly reason?: string;
}

export interface CallMediaGrant {
  readonly url: string;
  readonly roomName: string;
  readonly token: string;
  readonly transport?: string;
}

export interface RemoteCallParticipant {
  readonly identity: string;
  readonly video: MediaStream | null;
  readonly audio: MediaStream | null;
}

export interface CallMediaSnapshot {
  readonly state: LiveKitSessionState | "idle";
  readonly localVideo: MediaStream | null;
  readonly participants: readonly RemoteCallParticipant[];
  readonly screenShare: MediaStream | null;
  readonly lastAck: ScreenAckMessage | null;
  readonly viewport: ViewportSyncMessage | null;
  readonly killSwitchReceivedAt: number | null;
}

export type ScreenControlWireMsg = ScreenMsg;

export interface ScreenControlMessage {
  readonly type: "screenMsg";
  readonly requestId?: string;
  readonly who: string;
  readonly msg: ScreenControlWireMsg;
  readonly x: number;
  readonly y: number;
  readonly toX?: number;
  readonly toY?: number;
  readonly dx?: number;
  readonly dy?: number;
  readonly text?: string;
  readonly key?: RemoteKeyName;
  readonly nav?: RemoteNavigateAction;
}

export interface CallMediaController {
  readonly sync: (grant: CallMediaGrant | null, microphone: boolean, camera: boolean) => void;
  readonly publishScreenControl: (message: ScreenControlMessage) => Promise<boolean>;
  readonly publishKillSwitch: (who: string, reason?: string) => Promise<boolean>;
  readonly subscribe: (listener: () => void) => () => void;
  readonly read: () => CallMediaSnapshot;
  readonly close: () => void;
}

const ScreenAckSchema = Schema.fromJsonString(
  Schema.Struct({
    type: Schema.Literal("screenAck"),
    requestId: Schema.optionalKey(Schema.String),
    who: Schema.String,
    kind: Schema.String,
    status: Schema.Literals(["Applied", "Rejected", "ProtectedPaused", "StaleViewport", "SafeZoneBlocked"]),
    viewportEpoch: Schema.Int,
    latencyMs: Schema.optionalKey(Schema.Number),
    error: Schema.optionalKey(Schema.String),
  }),
);

const ViewportSyncSchema = Schema.fromJsonString(
  Schema.Struct({
    type: Schema.Literal("viewportSync"),
    viewportEpoch: Schema.Int,
    width: Schema.Number,
    height: Schema.Number,
    scrollX: Schema.optionalKey(Schema.Number),
    scrollY: Schema.optionalKey(Schema.Number),
    protectedScreen: Schema.Boolean,
    focusedInputMode: Schema.optionalKey(Schema.Union([Schema.String, Schema.Null])),
  }),
);

const KillSwitchSchema = Schema.fromJsonString(
  Schema.Struct({
    type: Schema.Literal("killSwitch"),
    who: Schema.String,
    reason: Schema.optionalKey(Schema.String),
  }),
);

const decodeScreenAck = Schema.decodeUnknownOption(ScreenAckSchema);
const decodeViewportSync = Schema.decodeUnknownOption(ViewportSyncSchema);
const decodeKillSwitch = Schema.decodeUnknownOption(KillSwitchSchema);

interface ActiveRoom {
  readonly key: string;
  readonly token: string;
  session: LiveKitRoomSession | null;
  microphone: boolean;
  camera: boolean;
  localStream: MediaStream | null;
  readonly tracks: Map<string, LiveKitRemoteParticipantTrack>;
}

const IDLE: CallMediaSnapshot = {
  state: "idle",
  localVideo: null,
  participants: [],
  screenShare: null,
  lastAck: null,
  viewport: null,
  killSwitchReceivedAt: null,
};
const MAX_REMOTE_TILES = MAX_LIVEKIT_PARTICIPANTS;
const streamRefs = new WeakMap<MediaStream, (el: HTMLMediaElement | null) => (() => void) | undefined>();

function configOf(grant: CallMediaGrant): LiveKitConnectionConfig {
  const base = { url: grant.url, roomName: grant.roomName, token: grant.token };
  return grant.transport === "livekit" ? { ...base, transport: "livekit" } : base;
}

function participantsOf(tracks: ReadonlyMap<string, LiveKitRemoteParticipantTrack>): readonly RemoteCallParticipant[] {
  const byIdentity = new Map<string, RemoteCallParticipant>();
  for (const entry of tracks.values()) {
    if (entry.source === "screen_share" || entry.source === "screen_share_audio") continue;
    const known = byIdentity.get(entry.participantIdentity);
    if (known === undefined && byIdentity.size >= MAX_REMOTE_TILES) continue;
    const base = known ?? { identity: entry.participantIdentity, video: null, audio: null };
    byIdentity.set(
      entry.participantIdentity,
      entry.kind === "video" ? { ...base, video: entry.stream } : { ...base, audio: entry.stream },
    );
  }
  return Array.from(byIdentity.values());
}

function applyLocalTrackState(room: ActiveRoom): void {
  if (room.localStream === null) return;
  for (const track of room.localStream.getAudioTracks()) track.enabled = room.microphone;
  for (const track of room.localStream.getVideoTracks()) track.enabled = room.camera;
}

/** @throws {never} */
export function createCallMediaController(
  connectRoom: LiveKitConnect = connectLiveKitRoom,
): CallMediaController {
  let active: ActiveRoom | null = null;
  let snapshot: CallMediaSnapshot = IDLE;
  const listeners = new Set<() => void>();

  const emit = (next: CallMediaSnapshot): void => {
    snapshot = next;
    for (const listener of listeners) listener();
  };

  const close = (): void => {
    const room = active;
    if (room === null) return;
    active = null;
    room.session?.disconnect();
    emit(IDLE);
  };

  const handleControlData = (payload: Uint8Array): void => {
    const text = new TextDecoder().decode(payload);
    const ack = decodeScreenAck(text);
    if (Option.isSome(ack)) {
      emit({ ...snapshot, lastAck: ack.value });
      return;
    }
    const vp = decodeViewportSync(text);
    if (Option.isSome(vp)) {
      emit({ ...snapshot, viewport: vp.value });
      return;
    }
    const ks = decodeKillSwitch(text);
    if (Option.isSome(ks)) {
      emit({ ...snapshot, screenShare: null, killSwitchReceivedAt: Date.now() });
    }
  };

  const openRoom = (grant: CallMediaGrant, key: string, microphone: boolean, camera: boolean): void => {
    const room: ActiveRoom = { key, token: grant.token, session: null, microphone, camera, localStream: null, tracks: new Map() };
    active = room;
    emit({ ...IDLE, state: "connecting" });
    const live = () => active === room;
    room.session = connectRoom({
      connection: configOf(grant),
      remoteVideoEl: null,
      remoteAudioEl: null,
      microphoneEnabled: microphone,
      cameraEnabled: camera,
      onStateChange: (state) => {
        if (live()) emit({ ...snapshot, state });
      },
      onLocalVideoTrack: (_track, stream) => {
        if (!live()) return;
        room.localStream = stream;
        applyLocalTrackState(room);
        emit({ ...snapshot, localVideo: stream });
      },
      onRemoteParticipantTrack: (entry) => {
        if (!live()) return;
        room.tracks.set(`${entry.participantIdentity}:${entry.trackSid}`, entry);
        emit({ ...snapshot, participants: participantsOf(room.tracks) });
      },
      onRemoteParticipantTrackRemoved: (participantIdentity, trackSid) => {
        if (!live()) return;
        room.tracks.delete(`${participantIdentity}:${trackSid}`);
        emit({ ...snapshot, participants: participantsOf(room.tracks) });
      },
      onRemoteScreenShareTrack: (_track, stream) => {
        if (live()) emit({ ...snapshot, screenShare: stream });
      },
      onControlData: (payload) => {
        if (live()) handleControlData(payload);
      },
    });
  };

  return {
    sync: (grant, microphone, camera) => {
      const key = grant === null ? "" : `${grant.url}|${grant.roomName}|${grant.transport ?? ""}`;
      const state = active?.session?.state();
      const dropped = (state === "disconnected" || state === "failed") && active?.token !== grant?.token;
      if (active !== null && (dropped || active.key !== key)) close();
      if (grant === null) return;
      if (active === null) {
        openRoom(grant, key, microphone, camera);
        return;
      }
      if (active.microphone === microphone && active.camera === camera) return;
      active.microphone = microphone;
      active.camera = camera;
      if (active.session?.setMediaEnabled !== undefined) active.session.setMediaEnabled(microphone, camera);
      else applyLocalTrackState(active);
    },
    publishScreenControl: (message) => {
      const session = active?.session ?? null;
      if (session === null || session.state() !== "connected") return Promise.resolve(false);
      return session.publishControlData(JSON.stringify(message)).catch(() => false);
    },
    publishKillSwitch: (who, reason = "helper_stop") => {
      const session = active?.session ?? null;
      const packet: KillSwitchMessage = { type: "killSwitch", who, reason };
      if (session === null || session.state() !== "connected") return Promise.resolve(false);
      return session.publishControlData(JSON.stringify(packet)).catch(() => false);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    read: () => snapshot,
    close,
  };
}

/** @throws {never} */
export function mediaStreamRef(stream: MediaStream): (el: HTMLMediaElement | null) => (() => void) | undefined {
  const known = streamRefs.get(stream);
  if (known !== undefined) return known;
  const bind = (el: HTMLMediaElement | null) => {
    if (el === null) return undefined;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
      void el.play().catch(() => undefined);
    }
    return () => {
      if (el.srcObject === stream) el.srcObject = null;
    };
  };
  streamRefs.set(stream, bind);
  return bind;
}
