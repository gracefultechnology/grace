// spec/companion/index.md, "Story: Be in a call with Margaret from my phone"; spec/shared/calling.md, "Story: Answer a call"
import { connectLiveKitRoom, type LiveKitRoomSession } from "@repo/shared";
import type { LiveKitConnection } from "./companionTypes.ts";

export interface CallMediaSession {
  readonly detach: () => void;
  readonly applyTrackState: (micMuted: boolean, camOff: boolean) => void;
}

interface SharedRemoteSession {
  readonly session: LiveKitRoomSession;
  refCount: number;
  videoEl: HTMLVideoElement | null;
  audioEl: HTMLAudioElement | null;
}

const activeRemoteSessions = new Map<string, SharedRemoteSession>();

/** @throws {never} */
export function attachLocalPreview(
  videoEl: HTMLVideoElement,
  micMuted: boolean,
  camOff: boolean,
): CallMediaSession {
  let stream: MediaStream | null = null;
  let disposed = false;

  const applyTrackState = (muted: boolean, cameraOff: boolean) => {
    if (stream === null) return;
    for (const track of stream.getAudioTracks()) {
      track.enabled = !muted;
    }
    for (const track of stream.getVideoTracks()) {
      track.enabled = !cameraOff;
    }
  };

  if (
    typeof navigator !== "undefined" &&
    navigator.mediaDevices !== undefined &&
    typeof navigator.mediaDevices.getUserMedia === "function"
  ) {
    void navigator.mediaDevices
      .getUserMedia({ audio: !micMuted, video: !camOff })
      .then((mediaStream) => {
        if (disposed) {
          for (const track of mediaStream.getTracks()) track.stop();
          return;
        }
        stream = mediaStream;
        applyTrackState(micMuted, camOff);
        videoEl.srcObject = mediaStream;
        void videoEl.play().catch(() => undefined);
      })
      .catch(() => undefined);
  }

  return {
    applyTrackState,
    detach: () => {
      disposed = true;
      if (stream !== null) {
        for (const track of stream.getTracks()) track.stop();
        stream = null;
      }
      videoEl.srcObject = null;
    },
  };
}

/** @throws {never} */
export function attachRemoteLiveKitSession(
  connection: LiveKitConnection | null,
  remoteVideoEl: HTMLVideoElement | null,
  remoteAudioEl: HTMLAudioElement | null,
): () => void {
  if (connection === null) {
    return () => undefined;
  }
  const key = `${connection.url}|${connection.roomName}|${connection.token}`;
  let entry = activeRemoteSessions.get(key);
  if (entry === undefined) {
    const session = connectLiveKitRoom({
      connection,
      remoteVideoEl,
      remoteAudioEl,
    });
    entry = {
      session,
      refCount: 0,
      videoEl: remoteVideoEl,
      audioEl: remoteAudioEl,
    };
    activeRemoteSessions.set(key, entry);
  } else {
    if (remoteVideoEl !== null) entry.videoEl = remoteVideoEl;
    if (remoteAudioEl !== null) entry.audioEl = remoteAudioEl;
    entry.session.attachElements(entry.videoEl, entry.audioEl);
  }
  entry.refCount += 1;
  let released = false;

  return () => {
    if (released) return;
    released = true;
    const current = activeRemoteSessions.get(key);
    if (current === undefined) return;
    if (remoteVideoEl !== null && current.videoEl === remoteVideoEl) {
      current.videoEl = null;
    }
    if (remoteAudioEl !== null && current.audioEl === remoteAudioEl) {
      current.audioEl = null;
    }
    current.refCount -= 1;
    if (current.refCount <= 0) {
      activeRemoteSessions.delete(key);
      current.session.disconnect();
    } else {
      current.session.attachElements(current.videoEl, current.audioEl);
    }
  };
}
