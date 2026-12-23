// spec/companion/index.md, "Story: Be in a call with Margaret from my phone"; spec/shared/calling.md, "Story: Answer a call"; spec/shared/calling.md, "Story: Help on the screen during a call"
import {
  connectLiveKitRoom,
  MAX_LIVEKIT_PARTICIPANTS,
  type LiveKitClientOptions,
  type LiveKitConnectionConfig,
  type LiveKitRemoteParticipantTrack,
  type LiveKitRoomSession,
  type LiveKitSessionState,
} from "@repo/shared";
import type { ScreenMsg } from "../gen/shared__calling.ts";

export type LiveKitConnect = (options: LiveKitClientOptions) => LiveKitRoomSession;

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
}

export interface ScreenControlMessage {
  readonly type: "screenMsg";
  readonly who: string;
  readonly msg: ScreenMsg;
  readonly x: number;
  readonly y: number;
  readonly dx?: number;
  readonly dy?: number;
  readonly text?: string;
}

interface ActiveRoom {
  readonly key: string;
  readonly token: string;
  session: LiveKitRoomSession | null;
  microphone: boolean;
  camera: boolean;
  localStream: MediaStream | null;
  readonly tracks: Map<string, LiveKitRemoteParticipantTrack>;
}

const IDLE: CallMediaSnapshot = { state: "idle", localVideo: null, participants: [], screenShare: null };
const MAX_REMOTE_TILES = MAX_LIVEKIT_PARTICIPANTS;

let connectRoom: LiveKitConnect = connectLiveKitRoom;
let active: ActiveRoom | null = null;
let snapshot: CallMediaSnapshot = IDLE;
const listeners = new Set<() => void>();
const streamRefs = new WeakMap<MediaStream, (el: HTMLMediaElement | null) => (() => void) | undefined>();

function emit(next: CallMediaSnapshot): void {
  snapshot = next;
  for (const listener of listeners) listener();
}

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

function closeRoom(): void {
  const room = active;
  if (room === null) return;
  active = null;
  room.session?.disconnect();
  emit(IDLE);
}

function openRoom(grant: CallMediaGrant, key: string, microphone: boolean, camera: boolean): void {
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
  });
}

/** @throws {never} */
export function syncCallMedia(grant: CallMediaGrant | null, microphone: boolean, camera: boolean): void {
  const key = grant === null ? "" : `${grant.url}|${grant.roomName}|${grant.transport ?? ""}`;
  const state = active?.session?.state();
  const dropped = (state === "disconnected" || state === "failed") && active?.token !== grant?.token;
  if (active !== null && (dropped || active.key !== key)) closeRoom();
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
}

/** @throws {never} */
export function publishScreenControl(message: ScreenControlMessage): Promise<boolean> {
  const session = active?.session ?? null;
  if (session === null || session.state() !== "connected") return Promise.resolve(false);
  return session.publishControlData(JSON.stringify(message)).catch(() => false);
}

/** @throws {never} */
export function subscribeCallMedia(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** @throws {never} */
export function readCallMedia(): CallMediaSnapshot {
  return snapshot;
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

/** @throws {never} */
export function replaceLiveKitConnector(next: LiveKitConnect): () => void {
  const previous = connectRoom;
  connectRoom = next;
  return () => {
    closeRoom();
    connectRoom = previous;
  };
}
