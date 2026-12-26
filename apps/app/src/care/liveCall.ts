// spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/calling.md, "Story: Answer a call"; spec/shared/calling.md, "Story: Help on the screen during a call"; spec/shared/calling.md, "Story: Keep the call while using the tablet"
import {
  connectLiveKitRoom,
  type LiveKitClientOptions,
  type LiveKitRemoteParticipantTrack,
  type LiveKitRoomSession,
  type LiveKitSessionState,
  type LiveKitTrackSource,
  MAX_LIVEKIT_PARTICIPANTS,
} from "@repo/shared";
import type { LiveKitConnection } from "./model.vibe";

export type LiveCallTile = {
  readonly identity: string;
  readonly video: MediaStream | null;
  readonly audio: MediaStream | null;
};

export type LiveCallView = {
  readonly roomName: string | null;
  readonly state: LiveKitSessionState | null;
  readonly local: MediaStream | null;
  readonly tiles: readonly LiveCallTile[];
  readonly mediaFailed: boolean;
};

export type LiveCallWanted = {
  readonly connection: LiveKitConnection | null;
  readonly microphone: boolean;
  readonly camera: boolean;
  readonly screen: boolean;
};

export type LiveCallControl = { readonly payload: Uint8Array; readonly from: string | undefined };

export type LiveCall = {
  readonly view: () => LiveCallView;
  readonly reconcile: (wanted: LiveCallWanted) => void;
  readonly subscribe: (listener: () => void) => () => void;
  readonly onControl: (listener: (control: LiveCallControl) => void) => () => void;
  readonly publishControl?: (payload: Uint8Array | string) => Promise<boolean>;
  readonly close: () => void;
};

export type ConnectLiveKit = (options: LiveKitClientOptions) => LiveKitRoomSession;

export const noLiveCall: LiveCallView = { roomName: null, state: null, local: null, tiles: [], mediaFailed: false };

const maxRemoteTiles = MAX_LIVEKIT_PARTICIPANTS - 1;

type Applied = { readonly key: string; readonly token: string; readonly microphone: boolean; readonly camera: boolean; readonly screen: boolean };
type TrackSlot = { readonly sid: string; readonly stream: MediaStream };
type Participant = { video: TrackSlot | null; audio: TrackSlot | null };

function keyOf(connection: LiveKitConnection): string {
  return `${connection.url}\n${connection.roomName}`;
}

function slotOf(source: LiveKitTrackSource): "video" | "audio" | undefined {
  if (source === "camera") return "video";
  if (source === "microphone") return "audio";
  return undefined;
}

/** @throws {never} */
export function createLiveCall(connect: ConnectLiveKit = connectLiveKitRoom): LiveCall {
  const listeners = new Set<() => void>();
  const controlListeners = new Set<(control: LiveCallControl) => void>();
  const participants = new Map<string, Participant>();
  let session: LiveKitRoomSession | null = null;
  let generation = 0;
  let applied: Applied | null = null;
  let current: LiveCallView = noLiveCall;
  let lastLocal: MediaStream | null = null;

  const publish = (next: Partial<LiveCallView>) => {
    current = { ...current, ...next };
    for (const notify of listeners) notify();
  };

  const publishTiles = () => {
    const tiles: LiveCallTile[] = [];
    for (const [identity, entry] of participants) {
      if (tiles.length >= maxRemoteTiles) break;
      tiles.push({ identity, video: entry.video?.stream ?? null, audio: entry.audio?.stream ?? null });
    }
    publish({ tiles });
  };

  const addTrack = (entry: LiveKitRemoteParticipantTrack) => {
    const slot = slotOf(entry.source);
    if (slot === undefined) return;
    const known = participants.get(entry.participantIdentity);
    if (known === undefined && participants.size >= maxRemoteTiles) return;
    const participant = known ?? { video: null, audio: null };
    participant[slot] = { sid: entry.trackSid, stream: entry.stream };
    participants.set(entry.participantIdentity, participant);
    publishTiles();
  };

  const removeTrack = (identity: string, trackSid: string, source: LiveKitTrackSource) => {
    const slot = slotOf(source);
    const participant = participants.get(identity);
    if (slot === undefined || participant === undefined || participant[slot]?.sid !== trackSid) return;
    participant[slot] = null;
    if (participant.video === null && participant.audio === null) participants.delete(identity);
    publishTiles();
  };

  const disconnect = () => {
    const ending = session;
    generation += 1;
    session = null;
    applied = null;
    lastLocal = null;
    participants.clear();
    if (ending !== null) ending.disconnect();
    if (current !== noLiveCall) publish(noLiveCall);
  };

  const open = (connection: LiveKitConnection, wanted: LiveCallWanted) => {
    const key = keyOf(connection);
    const token = ++generation;
    applied = { key, token: connection.token, microphone: wanted.microphone, camera: wanted.camera, screen: wanted.screen };
    publish({ ...noLiveCall, roomName: connection.roomName, state: "connecting" });
    const opened = connect({
      connection,
      microphoneEnabled: wanted.microphone,
      cameraEnabled: wanted.camera,
      screenShareEnabled: wanted.screen,
      onStateChange: (state) => {
        if (generation === token) publish({ state });
      },
      onLocalMediaError: () => {
        if (generation === token) publish({ mediaFailed: true });
      },
      onLocalVideoTrack: (_track, stream) => {
        if (generation !== token) return;
        if (stream !== null) lastLocal = stream;
        publish({ local: stream });
      },
      onRemoteParticipantTrack: (entry) => {
        if (generation === token) addTrack(entry);
      },
      onRemoteParticipantTrackRemoved: (identity, trackSid, source) => {
        if (generation === token) removeTrack(identity, trackSid, source);
      },
      onControlData: (payload, from) => {
        if (generation !== token) return;
        for (const listener of controlListeners) listener({ payload, from });
      },
    });
    session = opened;
  };

  return {
    view: () => current,
    reconcile: (wanted) => {
      if (wanted.connection === null) {
        if (session !== null) disconnect();
        return;
      }
      const state = session?.state();
      const dropped = (state === "disconnected" || state === "failed") && applied?.token !== wanted.connection.token;
      if (session === null || dropped || applied?.key !== keyOf(wanted.connection)) {
        if (session !== null) disconnect();
        open(wanted.connection, wanted);
        return;
      }
      if (applied.microphone !== wanted.microphone || applied.camera !== wanted.camera) {
        session.setMediaEnabled?.(wanted.microphone, wanted.camera);
        const live = lastLocal?.getVideoTracks().some((track) => track.readyState === "live") === true;
        if (!wanted.camera && current.local !== null) publish({ local: null });
        else if (wanted.camera && current.local === null && live) publish({ local: lastLocal });
      }
      if (applied.screen !== wanted.screen) {
        void session.setScreenShareEnabled(wanted.screen).catch(() => {
          publish({ mediaFailed: true });
        });
      }
      applied = { ...applied, microphone: wanted.microphone, camera: wanted.camera, screen: wanted.screen };
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    onControl: (listener) => {
      controlListeners.add(listener);
      return () => {
        controlListeners.delete(listener);
      };
    },
    publishControl: (payload) => session ? session.publishControlData(payload) : Promise.resolve(false),
    close: disconnect,
  };
}
