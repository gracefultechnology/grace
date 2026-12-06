// spec/companion/index.md, "Story: Be in a call with Margaret from my phone"; spec/shared/calling.md, "Story: Answer a call"
import type { LiveKitConnection } from "./companionTypes.ts";

export interface CallMediaSession {
  readonly detach: () => void;
  readonly applyTrackState: (micMuted: boolean, camOff: boolean) => void;
}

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
  if (connection === null || typeof RTCPeerConnection === "undefined") {
    return () => undefined;
  }
  let pc: RTCPeerConnection | null = null;
  try {
    pc = new RTCPeerConnection();
    pc.ontrack = (event) => {
      const [remoteStream] = event.streams;
      if (!remoteStream) return;
      if (event.track.kind === "video" && remoteVideoEl !== null) {
        remoteVideoEl.srcObject = remoteStream;
        void remoteVideoEl.play().catch(() => undefined);
      }
      if (event.track.kind === "audio" && remoteAudioEl !== null) {
        remoteAudioEl.srcObject = remoteStream;
        void remoteAudioEl.play().catch(() => undefined);
      }
    };
  } catch {
    return () => undefined;
  }

  return () => {
    if (pc !== null) {
      pc.close();
      pc = null;
    }
    if (remoteVideoEl !== null) remoteVideoEl.srcObject = null;
    if (remoteAudioEl !== null) remoteAudioEl.srcObject = null;
  };
}
