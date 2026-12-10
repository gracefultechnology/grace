// spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/calling.md, "Story: Answer a call"
import type { Room as SdkRoom } from "livekit-client"

export interface LiveKitConnectionConfig {
  readonly url: string
  readonly roomName: string
  readonly token: string
  readonly transport?: "livekit"
}

export type LiveKitSessionState = "connecting" | "connected" | "disconnected" | "failed"

export interface LiveKitSignalMessage {
  readonly type: string
  readonly sdp?: string
  readonly candidate?: RTCIceCandidateInit
  readonly target?: number
  readonly iceServers?: readonly RTCIceServer[]
}

export interface LiveKitMediaElementLike {
  srcObject: MediaProvider | null
  play?: () => Promise<void> | undefined
}

export interface LiveKitWebSocketLike {
  readonly readyState: number
  onopen: ((event: unknown) => void) | null
  onmessage: ((event: { readonly data: unknown }) => void) | null
  onerror: ((event: unknown) => void) | null
  onclose: ((event: unknown) => void) | null
  send(data: string): void
  close(code?: number, reason?: string): void
}

export type LiveKitWebSocketCtor = new (url: string) => LiveKitWebSocketLike

export interface LiveKitPeerConnectionLike {
  ontrack: ((event: { readonly track: MediaStreamTrack; readonly streams: readonly MediaStream[] }) => void) | null
  onicecandidate: ((event: { readonly candidate: RTCIceCandidate | null }) => void) | null
  onconnectionstatechange?: ((event: unknown) => void) | null
  readonly connectionState?: string
  addTrack(track: MediaStreamTrack, ...streams: MediaStream[]): unknown
  createOffer(): Promise<RTCSessionDescriptionInit>
  createAnswer(): Promise<RTCSessionDescriptionInit>
  setLocalDescription(description: RTCSessionDescriptionInit): Promise<void>
  setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void>
  addIceCandidate(candidate: RTCIceCandidateInit): Promise<void>
  close(): void
}

export type LiveKitPeerConnectionCtor = new (config?: RTCConfiguration) => LiveKitPeerConnectionLike

export interface LiveKitClientOptions {
  readonly connection: LiveKitConnectionConfig
  readonly remoteVideoEl?: LiveKitMediaElementLike | null
  readonly remoteAudioEl?: LiveKitMediaElementLike | null
  readonly localStream?: MediaStream | null
  readonly attachLocalMedia?: boolean
  readonly microphoneEnabled?: boolean
  readonly cameraEnabled?: boolean
  readonly onStateChange?: (state: LiveKitSessionState) => void
  readonly onLocalMediaError?: () => void
  readonly onRemoteTrack?: (track: MediaStreamTrack, stream: MediaStream) => void
  readonly WebSocketImpl?: LiveKitWebSocketCtor
  readonly RTCPeerConnectionImpl?: LiveKitPeerConnectionCtor
}

export interface LiveKitRoomSession {
  readonly url: string
  readonly wsUrl: string
  readonly roomName: string
  readonly state: () => LiveKitSessionState
  readonly attachElements: (
    remoteVideoEl: LiveKitMediaElementLike | null,
    remoteAudioEl: LiveKitMediaElementLike | null,
  ) => void
  readonly setMediaEnabled?: (microphone: boolean, camera: boolean) => void
  readonly disconnect: () => void
}

const WS_OPEN = 1

/** @throws {never} */
export function buildLiveKitSignalUrl(baseUrl: string, token: string): string {
  const trimmed = baseUrl.trim()
  const parsed = URL.parse(trimmed)
  if (parsed === null) {
    return ""
  }
  const protocol =
    parsed.protocol === "https:"
      ? "wss:"
      : parsed.protocol === "http:"
        ? "ws:"
        : parsed.protocol === "wss:" || parsed.protocol === "ws:"
          ? parsed.protocol
          : ""
  if (protocol === "") {
    return ""
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, "").replace(/\/rtc$/, "")
  return `${protocol}//${parsed.host}${cleanPath}/rtc?access_token=${encodeURIComponent(token)}&protocol=12&auto_subscribe=1`
}

function parseSignalPayload(raw: unknown): LiveKitSignalMessage | null {
  if (typeof raw !== "string") return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null
    const rec = parsed as Record<string, unknown>
    if (typeof rec.type !== "string") return null
    const candidate =
      typeof rec.candidate === "object" && rec.candidate !== null && !Array.isArray(rec.candidate)
        ? (rec.candidate as RTCIceCandidateInit)
        : undefined
    const iceServers = Array.isArray(rec.iceServers) ? (rec.iceServers as readonly RTCIceServer[]) : undefined
    return {
      type: rec.type,
      ...(typeof rec.sdp === "string" ? { sdp: rec.sdp } : {}),
      ...(candidate !== undefined ? { candidate } : {}),
      ...(typeof rec.target === "number" ? { target: rec.target } : {}),
      ...(iceServers !== undefined ? { iceServers } : {}),
    }
  } catch {
    return null
  }
}

function bindStreamToElement(el: LiveKitMediaElementLike | null, stream: MediaStream | null): void {
  if (el === null) return
  el.srcObject = stream
  if (stream !== null && typeof el.play === "function") {
    const result = el.play()
    if (result !== undefined && typeof result.catch === "function") {
      void result.catch(() => undefined)
    }
  }
}

function serializeCandidate(candidate: RTCIceCandidate): RTCIceCandidateInit {
  if (typeof candidate.toJSON === "function") {
    return candidate.toJSON()
  }
  return {
    candidate: candidate.candidate,
    sdpMid: candidate.sdpMid,
    sdpMLineIndex: candidate.sdpMLineIndex,
  }
}

function attachLocalTracks(peer: LiveKitPeerConnectionLike, stream: MediaStream): void {
  for (const track of stream.getTracks()) {
    try {
      peer.addTrack(track, stream)
    } catch {
      continue
    }
  }
}

function stopStreamTracks(stream: MediaStream): void {
  for (const track of stream.getTracks()) track.stop()
}

function createNoopSession(connection: LiveKitConnectionConfig, wsUrl: string, initialState: LiveKitSessionState): LiveKitRoomSession {
  let currentState: LiveKitSessionState = initialState
  return {
    url: connection.url,
    wsUrl,
    roomName: connection.roomName,
    state: () => currentState,
    attachElements: () => undefined,
    disconnect: () => {
      currentState = "disconnected"
    },
  }
}

function validSdkOrigin(url: URL): boolean {
  if (url.protocol === "https:" || url.protocol === "wss:") return true
  const loopback = url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]"
  return loopback && (url.protocol === "http:" || url.protocol === "ws:")
}

function connectLiveKitSdkRoom(options: LiveKitClientOptions): LiveKitRoomSession {
  const { connection } = options
  let video = options.remoteVideoEl ?? null
  let audio = options.remoteAudioEl ?? null
  let videoStream: MediaStream | null = null
  let audioStream: MediaStream | null = null
  let state: LiveKitSessionState = "connecting"
  let disposed = false
  let room: SdkRoom | undefined
  let mediaEnabled = false
  let microphone = options.microphoneEnabled ?? false
  let camera = options.cameraEnabled ?? false
  let mediaWork = Promise.resolve()

  const setState = (next: LiveKitSessionState) => {
    if (state !== next) {
      state = next
      options.onStateChange?.(next)
    }
  }

  const applyMedia = () => {
    mediaWork = mediaWork.then(async () => {
      if (!mediaEnabled || disposed || room === undefined) return
      const participant = room.localParticipant
      const outcomes = await Promise.allSettled([
        participant.setMicrophoneEnabled(microphone),
        participant.setCameraEnabled(camera),
      ])
      if (!disposed && outcomes.some(({ status }) => status === "rejected")) options.onLocalMediaError?.()
    }).catch(() => undefined)
  }

  const clearTracks = () => {
    videoStream = null
    audioStream = null
    bindStreamToElement(video, null)
    bindStreamToElement(audio, null)
  }

  options.onStateChange?.(state)
  const url = URL.parse(connection.url.trim())
  if (url === null || !validSdkOrigin(url) || url.username !== "" || url.password !== "" ||
      url.pathname !== "/" || url.search !== "" || url.hash !== "" ||
      connection.token.trim() === "" || typeof globalThis.RTCPeerConnection !== "function") {
    setState("failed")
    return createNoopSession(connection, "", "failed")
  }
  if (url.protocol === "https:") url.protocol = "wss:"
  if (url.protocol === "http:") url.protocol = "ws:"

  void import("livekit-client").then(async ({ Room, RoomEvent, Track }) => {
    if (disposed) return
    const joined = new Room()
    room = joined
    joined.on(RoomEvent.TrackSubscribed, (track, publication) => {
      if (disposed || joined.name !== connection.roomName ||
          publication.source === Track.Source.ScreenShare || publication.source === Track.Source.ScreenShareAudio) return
      const stream = new MediaStream([track.mediaStreamTrack])
      if (track.kind === Track.Kind.Video) {
        videoStream = stream
        bindStreamToElement(video, stream)
      } else if (track.kind === Track.Kind.Audio) {
        audioStream = stream
        bindStreamToElement(audio, stream)
      }
      options.onRemoteTrack?.(track.mediaStreamTrack, stream)
    })
    joined.on(RoomEvent.TrackUnsubscribed, (track) => {
      if (videoStream?.getTracks().includes(track.mediaStreamTrack)) {
        videoStream = null
        bindStreamToElement(video, null)
      }
      if (audioStream?.getTracks().includes(track.mediaStreamTrack)) {
        audioStream = null
        bindStreamToElement(audio, null)
      }
    })
    joined.on(RoomEvent.Reconnecting, () => { if (!disposed) setState("connecting") })
    joined.on(RoomEvent.Reconnected, () => { if (!disposed) setState("connected") })
    joined.on(RoomEvent.Disconnected, () => {
      const wasConnected = mediaEnabled
      mediaEnabled = false
      clearTracks()
      if (!disposed && wasConnected) setState("disconnected")
    })
    await joined.connect(url.toString(), connection.token)
    if (disposed) return
    if (joined.name !== connection.roomName) {
      await joined.disconnect()
      setState("failed")
      return
    }
    mediaEnabled = true
    applyMedia()
    setState("connected")
  }).catch(() => {
    if (disposed) return
    mediaEnabled = false
    clearTracks()
    void room?.disconnect().catch(() => undefined)
    setState("failed")
  })

  return {
    url: connection.url,
    wsUrl: url.toString(),
    roomName: connection.roomName,
    state: () => state,
    attachElements: (nextVideo, nextAudio) => {
      if (disposed) return
      if (video !== nextVideo) bindStreamToElement(video, null)
      if (audio !== nextAudio) bindStreamToElement(audio, null)
      video = nextVideo
      audio = nextAudio
      bindStreamToElement(video, videoStream)
      bindStreamToElement(audio, audioStream)
    },
    setMediaEnabled: (nextMicrophone, nextCamera) => {
      microphone = nextMicrophone
      camera = nextCamera
      applyMedia()
    },
    disconnect: () => {
      if (disposed) return
      disposed = true
      mediaEnabled = false
      clearTracks()
      void room?.disconnect().catch(() => undefined)
      setState("disconnected")
    },
  }
}

/** @throws {never} */
export function connectLiveKitRoom(options: LiveKitClientOptions): LiveKitRoomSession {
  return options.connection.transport === "livekit"
    ? connectLiveKitSdkRoom(options)
    : connectLiveKitFixture(options)
}

function connectLiveKitFixture(options: LiveKitClientOptions): LiveKitRoomSession {
  const { connection } = options
  const wsUrl = buildLiveKitSignalUrl(connection.url, connection.token)
  const WSCtor =
    options.WebSocketImpl ??
    (typeof globalThis.WebSocket === "function" ? (globalThis.WebSocket as unknown as LiveKitWebSocketCtor) : undefined)
  const PCCtor =
    options.RTCPeerConnectionImpl ??
    (typeof globalThis.RTCPeerConnection === "function"
      ? (globalThis.RTCPeerConnection as unknown as LiveKitPeerConnectionCtor)
      : undefined)

  if (wsUrl === "" || connection.token.trim() === "" || WSCtor === undefined || PCCtor === undefined) {
    options.onStateChange?.("failed")
    return createNoopSession(connection, wsUrl, "failed")
  }

  let currentState: LiveKitSessionState = "connecting"
  let disposed = false
  let remoteDescSet = false
  let offerSent = false
  let ws: LiveKitWebSocketLike | null = null
  let pc: LiveKitPeerConnectionLike | null = null
  let ownedLocalStream: MediaStream | null = null
  let remoteVideoEl: LiveKitMediaElementLike | null = options.remoteVideoEl ?? null
  let remoteAudioEl: LiveKitMediaElementLike | null = options.remoteAudioEl ?? null
  let remoteVideoStream: MediaStream | null = null
  let remoteAudioStream: MediaStream | null = null
  const pendingIceCandidates: RTCIceCandidateInit[] = []

  const setState = (next: LiveKitSessionState) => {
    if (currentState === next) return
    currentState = next
    options.onStateChange?.(next)
  }

  const sendSignal = (payload: Record<string, unknown>) => {
    if (disposed || ws === null || ws.readyState !== WS_OPEN) return
    try {
      ws.send(JSON.stringify(payload))
    } catch {
      setState("failed")
    }
  }

  const flushPendingIce = async (peer: LiveKitPeerConnectionLike) => {
    while (pendingIceCandidates.length > 0 && !disposed) {
      const next = pendingIceCandidates.shift()
      if (next === undefined) break
      try {
        await peer.addIceCandidate(next)
      } catch {
        continue
      }
    }
  }

  const sendOffer = async (peer: LiveKitPeerConnectionLike) => {
    if (disposed || offerSent) return
    offerSent = true
    try {
      const offer = await peer.createOffer()
      if (disposed) return
      await peer.setLocalDescription(offer)
      if (disposed) return
      sendSignal({ type: "offer", sdp: offer.sdp ?? "" })
    } catch {
      if (!disposed) setState("failed")
    }
  }

  const ensurePeer = (iceServers?: readonly RTCIceServer[]): LiveKitPeerConnectionLike | null => {
    if (pc !== null) return pc
    try {
      const peer = iceServers !== undefined && iceServers.length > 0
        ? new PCCtor({ iceServers: [...iceServers] })
        : new PCCtor()
      peer.onicecandidate = (event) => {
        if (event.candidate === null || disposed) return
        sendSignal({
          type: "trickle",
          candidate: serializeCandidate(event.candidate),
          target: 0,
        })
      }
      peer.ontrack = (event) => {
        if (disposed) return
        const stream =
          event.streams[0] ??
          (typeof globalThis.MediaStream === "function" ? new globalThis.MediaStream([event.track]) : null)
        if (stream === null) return
        if (event.track.kind === "video") {
          remoteVideoStream = stream
          bindStreamToElement(remoteVideoEl, stream)
        } else if (event.track.kind === "audio") {
          remoteAudioStream = stream
          bindStreamToElement(remoteAudioEl, stream)
        }
        options.onRemoteTrack?.(event.track, stream)
      }
      peer.onconnectionstatechange = () => {
        if (disposed) return
        if (peer.connectionState === "connected") setState("connected")
        if (peer.connectionState === "failed") setState("failed")
      }
      if (options.localStream !== undefined && options.localStream !== null) {
        attachLocalTracks(peer, options.localStream)
      } else if (
        options.attachLocalMedia !== false &&
        typeof navigator !== "undefined" &&
        navigator.mediaDevices !== undefined &&
        typeof navigator.mediaDevices.getUserMedia === "function"
      ) {
        void navigator.mediaDevices
          .getUserMedia({ audio: true, video: true })
          .then((stream) => {
            if (disposed) {
              stopStreamTracks(stream)
              return
            }
            ownedLocalStream = stream
            attachLocalTracks(peer, stream)
          })
          .catch(() => undefined)
      }
      pc = peer
      return peer
    } catch {
      setState("failed")
      return null
    }
  }

  const handleSignal = async (msg: LiveKitSignalMessage) => {
    if (disposed) return
    if (msg.type === "join") {
      const peer = ensurePeer(msg.iceServers)
      if (peer !== null) {
        await sendOffer(peer)
      }
      return
    }
    if (msg.type === "offer" && msg.sdp !== undefined) {
      const peer = ensurePeer(msg.iceServers)
      if (peer === null) return
      try {
        await peer.setRemoteDescription({ type: "offer", sdp: msg.sdp })
        remoteDescSet = true
        await flushPendingIce(peer)
        const answer = await peer.createAnswer()
        if (disposed) return
        await peer.setLocalDescription(answer)
        if (disposed) return
        sendSignal({ type: "answer", sdp: answer.sdp ?? "" })
        setState("connected")
      } catch {
        if (!disposed) setState("failed")
      }
      return
    }
    if (msg.type === "answer" && msg.sdp !== undefined) {
      const peer = ensurePeer()
      if (peer === null) return
      try {
        await peer.setRemoteDescription({ type: "answer", sdp: msg.sdp })
        remoteDescSet = true
        await flushPendingIce(peer)
        setState("connected")
      } catch {
        if (!disposed) setState("failed")
      }
      return
    }
    if ((msg.type === "trickle" || msg.type === "iceCandidate") && msg.candidate !== undefined) {
      const peer = ensurePeer()
      if (peer === null) return
      if (!remoteDescSet) {
        pendingIceCandidates.push(msg.candidate)
        return
      }
      try {
        await peer.addIceCandidate(msg.candidate)
      } catch {
        return
      }
    }
  }

  options.onStateChange?.("connecting")
  try {
    ws = new WSCtor(wsUrl)
    ws.onopen = () => {
      if (disposed) return
      ensurePeer()
    }
    ws.onmessage = (event) => {
      if (disposed) return
      const msg = parseSignalPayload(event.data)
      if (msg !== null) {
        void handleSignal(msg)
      }
    }
    ws.onerror = () => {
      if (!disposed) setState("failed")
    }
    ws.onclose = () => {
      if (!disposed) setState("disconnected")
    }
  } catch {
    setState("failed")
  }

  return {
    url: connection.url,
    wsUrl,
    roomName: connection.roomName,
    state: () => currentState,
    attachElements: (nextVideo, nextAudio) => {
      remoteVideoEl = nextVideo
      remoteAudioEl = nextAudio
      if (remoteVideoStream !== null) bindStreamToElement(remoteVideoEl, remoteVideoStream)
      if (remoteAudioStream !== null) bindStreamToElement(remoteAudioEl, remoteAudioStream)
    },
    disconnect: () => {
      if (disposed) return
      disposed = true
      setState("disconnected")
      if (ws !== null) {
        try {
          ws.close()
        } catch {
          void 0
        }
        ws = null
      }
      if (pc !== null) {
        try {
          pc.close()
        } catch {
          void 0
        }
        pc = null
      }
      if (ownedLocalStream !== null) {
        stopStreamTracks(ownedLocalStream)
        ownedLocalStream = null
      }
      if (remoteVideoEl !== null) remoteVideoEl.srcObject = null
      if (remoteAudioEl !== null) remoteAudioEl.srcObject = null
      remoteVideoStream = null
      remoteAudioStream = null
    },
  }
}
