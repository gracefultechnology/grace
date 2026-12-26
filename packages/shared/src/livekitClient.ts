// spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/calling.md, "Story: Answer a call"; spec/shared/calling.md, "Story: Help on the screen during a call"
import type { Participant, Room as SdkRoom, Track as SdkTrack, TrackPublication } from "livekit-client"

export const LIVEKIT_SCREEN_CONTROL_TOPIC = "grace.screen.control"
export const MAX_LIVEKIT_PARTICIPANTS = 4

export interface LiveKitConnectionConfig {
  readonly url: string
  readonly roomName: string
  readonly token: string
  readonly transport?: "livekit"
}

export type LiveKitSessionState = "connecting" | "connected" | "disconnected" | "failed"

export type LiveKitTrackSource = "camera" | "microphone" | "screen_share" | "screen_share_audio" | "unknown"

export interface LiveKitRemoteParticipantTrack {
  readonly participantIdentity: string
  readonly trackSid: string
  readonly kind: "video" | "audio"
  readonly source: LiveKitTrackSource
  readonly track: MediaStreamTrack
  readonly stream: MediaStream
}

export interface LiveKitSignalMessage {
  readonly type: string
  readonly sdp?: string
  readonly candidate?: RTCIceCandidateInit
  readonly target?: number
  readonly iceServers?: readonly RTCIceServer[]
  readonly topic?: string
  readonly payload?: string
  readonly participantIdentity?: string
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
  readonly screenShareEnabled?: boolean
  readonly onStateChange?: (state: LiveKitSessionState) => void
  readonly onLocalMediaError?: () => void
  readonly onLocalVideoTrack?: (track: MediaStreamTrack | null, stream: MediaStream | null) => void
  readonly onRemoteTrack?: (track: MediaStreamTrack, stream: MediaStream) => void
  readonly onRemoteParticipantTrack?: (entry: LiveKitRemoteParticipantTrack) => void
  readonly onRemoteParticipantTrackRemoved?: (
    participantIdentity: string,
    trackSid: string,
    source: LiveKitTrackSource,
  ) => void
  readonly onRemoteScreenShareTrack?: (
    track: MediaStreamTrack | null,
    stream: MediaStream | null,
    participantIdentity?: string,
  ) => void
  readonly onControlData?: (payload: Uint8Array, participantIdentity?: string) => void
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
  readonly setScreenShareEnabled: (enabled: boolean) => Promise<void>
  readonly publishControlData: (payload: Uint8Array | string) => Promise<boolean>
  readonly getRemoteTracks: () => readonly LiveKitRemoteParticipantTrack[]
  readonly disconnect: () => void
}

const WS_OPEN = 1
const MAX_REMOTE_PARTICIPANTS = MAX_LIVEKIT_PARTICIPANTS - 1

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
      ...(typeof rec.topic === "string" ? { topic: rec.topic } : {}),
      ...(typeof rec.payload === "string" ? { payload: rec.payload } : {}),
      ...(typeof rec.participantIdentity === "string" ? { participantIdentity: rec.participantIdentity } : {}),
    }
  } catch {
    return null
  }
}

function encodeControlBytes(payload: Uint8Array | string): Uint8Array<ArrayBuffer> {
  if (typeof payload === "string") {
    return new TextEncoder().encode(payload)
  }
  const copy = new Uint8Array(new ArrayBuffer(payload.byteLength))
  copy.set(payload)
  return copy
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

function makeMediaStream(track: MediaStreamTrack): MediaStream | null {
  return typeof globalThis.MediaStream === "function" ? new globalThis.MediaStream([track]) : null
}

function createNoopSession(
  connection: LiveKitConnectionConfig,
  wsUrl: string,
  initialState: LiveKitSessionState,
): LiveKitRoomSession {
  let currentState: LiveKitSessionState = initialState
  return {
    url: connection.url,
    wsUrl,
    roomName: connection.roomName,
    state: () => currentState,
    attachElements: () => undefined,
    setScreenShareEnabled: () => Promise.resolve(),
    publishControlData: () => Promise.resolve(false),
    getRemoteTracks: () => [],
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

function countDistinctRemoteParticipants(tracks: ReadonlyMap<string, LiveKitRemoteParticipantTrack>): Set<string> {
  const ids = new Set<string>()
  for (const entry of tracks.values()) ids.add(entry.participantIdentity)
  return ids
}

function resolveSdkUrl(connection: LiveKitConnectionConfig): URL | null {
  const url = URL.parse(connection.url.trim())
  if (
    url === null ||
    !validSdkOrigin(url) ||
    url.username !== "" ||
    url.password !== "" ||
    url.pathname.includes("..") ||
    url.search !== "" ||
    url.hash !== "" ||
    connection.token.trim() === "" ||
    typeof globalThis.RTCPeerConnection !== "function"
  ) {
    return null
  }
  if (url.protocol === "https:") url.protocol = "wss:"
  if (url.protocol === "http:") url.protocol = "ws:"
  return url
}

function mapSdkTrackSource(
  source: unknown,
  sources: { readonly Camera: unknown; readonly Microphone: unknown; readonly ScreenShare: unknown; readonly ScreenShareAudio: unknown },
): LiveKitTrackSource {
  if (source === sources.Camera) return "camera"
  if (source === sources.Microphone) return "microphone"
  if (source === sources.ScreenShare) return "screen_share"
  if (source === sources.ScreenShareAudio) return "screen_share_audio"
  return "unknown"
}

function connectLiveKitSdkRoom(options: LiveKitClientOptions): LiveKitRoomSession {
  const { connection } = options
  let video = options.remoteVideoEl ?? null
  let audio = options.remoteAudioEl ?? null
  let videoStream: MediaStream | null = null
  let audioStream: MediaStream | null = null
  let screenShareTrack: MediaStreamTrack | null = null
  let screenShareOwner: string | undefined
  let localVideoTrack: MediaStreamTrack | null = null
  const remoteTracks = new Map<string, LiveKitRemoteParticipantTrack>()
  let state: LiveKitSessionState = "connecting"
  let disposed = false
  let room: SdkRoom | undefined
  let mediaEnabled = false
  let microphone = options.microphoneEnabled ?? false
  let camera = options.cameraEnabled ?? false
  let screenShare = options.screenShareEnabled ?? false
  let mediaWork = Promise.resolve()

  const setState = (next: LiveKitSessionState) => {
    if (state !== next) {
      state = next
      options.onStateChange?.(next)
    }
  }

  const emitLocalVideo = (track: MediaStreamTrack | null) => {
    if (track === localVideoTrack) return
    localVideoTrack = track
    options.onLocalVideoTrack?.(track, track === null ? null : makeMediaStream(track))
  }

  const rebindPrimaryStreams = () => {
    let nextVideo: MediaStream | null = null
    let nextAudio: MediaStream | null = null
    for (const entry of remoteTracks.values()) {
      if (entry.source === "screen_share") continue
      if (nextVideo === null && entry.kind === "video") nextVideo = entry.stream
      if (nextAudio === null && entry.kind === "audio") nextAudio = entry.stream
    }
    videoStream = nextVideo
    audioStream = nextAudio
    bindStreamToElement(video, videoStream)
    bindStreamToElement(audio, audioStream)
  }

  const clearTracks = () => {
    remoteTracks.clear()
    videoStream = null
    audioStream = null
    bindStreamToElement(video, null)
    bindStreamToElement(audio, null)
    if (screenShareTrack !== null) {
      const owner = screenShareOwner
      screenShareTrack = null
      screenShareOwner = undefined
      options.onRemoteScreenShareTrack?.(null, null, owner)
    }
    emitLocalVideo(null)
  }

  const applyMedia = () => {
    mediaWork = mediaWork
      .then(async () => {
        if (!mediaEnabled || disposed || room === undefined) return
        const cameraWanted = camera
        const [microphoneSet, cameraSet] = await Promise.allSettled([
          room.localParticipant.setMicrophoneEnabled(microphone),
          room.localParticipant.setCameraEnabled(cameraWanted),
        ])
        if (disposed) return
        if (microphoneSet.status === "rejected" || cameraSet.status === "rejected") options.onLocalMediaError?.()
        if (!camera) {
          emitLocalVideo(null)
          return
        }
        const track = cameraWanted && mediaEnabled && cameraSet.status === "fulfilled" ? cameraSet.value?.track?.mediaStreamTrack : undefined
        if (track !== undefined) emitLocalVideo(track)
      })
      .catch(() => undefined)
  }

  const applyScreenShare = (): Promise<void> => {
    const task = mediaWork
      .then(async () => {
        if (!mediaEnabled || disposed || room === undefined) return
        try {
          await room.localParticipant.setScreenShareEnabled(screenShare)
        } catch {
          if (!disposed) options.onLocalMediaError?.()
        }
      })
      .catch(() => undefined)
    mediaWork = task
    return task
  }

  options.onStateChange?.(state)
  const url = resolveSdkUrl(connection)
  if (url === null) {
    setState("failed")
    return createNoopSession(connection, "", "failed")
  }

  void import("livekit-client")
    .then(async ({ Room, RoomEvent, Track }) => {
      if (disposed) return
      const joined = new Room()
      room = joined

      joined.on(RoomEvent.LocalTrackPublished, (publication) => {
        if (!disposed && publication.source === Track.Source.Camera) emitLocalVideo(publication.track?.mediaStreamTrack ?? null)
      })
      joined.on(RoomEvent.LocalTrackUnpublished, (publication) => {
        if (!disposed && publication.source === Track.Source.Camera) emitLocalVideo(null)
      })
      const showRemoteTrack = (track: SdkTrack, publication: TrackPublication, participant: Participant) => {
        if (disposed || joined.name !== connection.roomName) return
        const participantIdentity = participant.identity
        const activeParticipants = countDistinctRemoteParticipants(remoteTracks)
        if (!activeParticipants.has(participantIdentity) && activeParticipants.size >= MAX_REMOTE_PARTICIPANTS) return
        const source = mapSdkTrackSource(publication.source, Track.Source)
        const kind: "video" | "audio" = track.kind === Track.Kind.Video ? "video" : "audio"
        const trackSid = publication.trackSid !== "" ? publication.trackSid : `${participantIdentity}:${source}:${kind}`
        const stream = makeMediaStream(track.mediaStreamTrack)
        if (stream === null) return
        const entry: LiveKitRemoteParticipantTrack = { participantIdentity, trackSid, kind, source, track: track.mediaStreamTrack, stream }
        remoteTracks.set(`${participantIdentity}:${trackSid}`, entry)
        if (source === "screen_share") {
          screenShareTrack = track.mediaStreamTrack
          screenShareOwner = participantIdentity
          options.onRemoteScreenShareTrack?.(track.mediaStreamTrack, stream, participantIdentity)
        } else if (kind === "video") {
          videoStream = stream
          bindStreamToElement(video, stream)
          options.onRemoteTrack?.(track.mediaStreamTrack, stream)
        } else {
          audioStream = stream
          bindStreamToElement(audio, stream)
          options.onRemoteTrack?.(track.mediaStreamTrack, stream)
        }
        options.onRemoteParticipantTrack?.(entry)
      }
      const dropRemoteTrack = (track: SdkTrack, publication: TrackPublication, participant: Participant) => {
        const participantIdentity = participant.identity
        const source = mapSdkTrackSource(publication.source, Track.Source)
        const kind: "video" | "audio" = track.kind === Track.Kind.Video ? "video" : "audio"
        const trackSid = publication.trackSid !== "" ? publication.trackSid : `${participantIdentity}:${source}:${kind}`
        remoteTracks.delete(`${participantIdentity}:${trackSid}`)
        if (source === "screen_share" || screenShareTrack === track.mediaStreamTrack) {
          screenShareTrack = null
          screenShareOwner = undefined
          options.onRemoteScreenShareTrack?.(null, null, participantIdentity)
        }
        if (videoStream?.getTracks().includes(track.mediaStreamTrack) === true || audioStream?.getTracks().includes(track.mediaStreamTrack) === true) {
          rebindPrimaryStreams()
        }
        options.onRemoteParticipantTrackRemoved?.(participantIdentity, trackSid, source)
      }
      joined.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
        if (publication.source !== Track.Source.Camera || !publication.isMuted) showRemoteTrack(track, publication, participant)
      })
      joined.on(RoomEvent.TrackUnsubscribed, dropRemoteTrack)
      joined.on(RoomEvent.TrackMuted, (publication, participant) => {
        if (participant.isLocal || publication.source !== Track.Source.Camera || publication.track === undefined) return
        dropRemoteTrack(publication.track, publication, participant)
      })
      joined.on(RoomEvent.TrackUnmuted, (publication, participant) => {
        if (participant.isLocal || publication.source !== Track.Source.Camera || publication.track === undefined) return
        showRemoteTrack(publication.track, publication, participant)
      })
      joined.on(RoomEvent.DataReceived, (payload, participant, _kind, topic) => {
        if (!disposed && joined.name === connection.roomName && topic === LIVEKIT_SCREEN_CONTROL_TOPIC) {
          options.onControlData?.(payload, participant?.identity)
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
      if (screenShare) void applyScreenShare()
      setState("connected")
    })
    .catch(() => {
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
    setScreenShareEnabled: (enabled) => {
      screenShare = enabled
      return applyScreenShare()
    },
    publishControlData: async (payload) => {
      if (disposed || !mediaEnabled || room === undefined) return false
      try {
        await room.localParticipant.publishData(encodeControlBytes(payload), {
          reliable: true,
          topic: LIVEKIT_SCREEN_CONTROL_TOPIC,
        })
        return true
      } catch {
        return false
      }
    },
    getRemoteTracks: () => Array.from(remoteTracks.values()),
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
  const useTestFixture =
    options.connection.transport !== "livekit" &&
    (options.WebSocketImpl !== undefined || options.RTCPeerConnectionImpl !== undefined)
  return useTestFixture
    ? connectLiveKitFixture(options)
    : connectLiveKitSdkRoom(options)
}

interface FixtureSignalContext {
  readonly isDisposed: () => boolean
  readonly ensurePeer: (iceServers?: readonly RTCIceServer[]) => LiveKitPeerConnectionLike | null
  readonly sendSignal: (payload: Record<string, unknown>) => boolean
  readonly setState: (next: LiveKitSessionState) => void
  readonly onControlData?: (payload: Uint8Array, participantIdentity?: string) => void
}

function createFixtureSignalHandler(ctx: FixtureSignalContext): (msg: LiveKitSignalMessage) => Promise<void> {
  let remoteDescSet = false
  let offerSent = false
  const pendingIceCandidates: RTCIceCandidateInit[] = []

  const flushPendingIce = async (peer: LiveKitPeerConnectionLike) => {
    while (pendingIceCandidates.length > 0 && !ctx.isDisposed()) {
      const next = pendingIceCandidates.shift()
      if (next === undefined) break
      try {
        await peer.addIceCandidate(next)
      } catch {
        continue
      }
    }
  }

  return async (msg: LiveKitSignalMessage) => {
    if (ctx.isDisposed()) return
    if (msg.type === "data" && msg.topic === LIVEKIT_SCREEN_CONTROL_TOPIC && msg.payload !== undefined) {
      ctx.onControlData?.(new TextEncoder().encode(msg.payload), msg.participantIdentity)
      return
    }
    if (msg.type === "join") {
      const peer = ctx.ensurePeer(msg.iceServers)
      if (peer === null || offerSent) return
      offerSent = true
      try {
        const offer = await peer.createOffer()
        if (ctx.isDisposed()) return
        await peer.setLocalDescription(offer)
        if (!ctx.isDisposed()) ctx.sendSignal({ type: "offer", sdp: offer.sdp ?? "" })
      } catch {
        if (!ctx.isDisposed()) ctx.setState("failed")
      }
      return
    }
    if ((msg.type === "offer" || msg.type === "answer") && msg.sdp !== undefined) {
      const peer = ctx.ensurePeer(msg.type === "offer" ? msg.iceServers : undefined)
      if (peer === null) return
      try {
        await peer.setRemoteDescription({ type: msg.type, sdp: msg.sdp })
        remoteDescSet = true
        await flushPendingIce(peer)
        if (msg.type === "offer") {
          const answer = await peer.createAnswer()
          if (ctx.isDisposed()) return
          await peer.setLocalDescription(answer)
          if (ctx.isDisposed()) return
          ctx.sendSignal({ type: "answer", sdp: answer.sdp ?? "" })
        }
        ctx.setState("connected")
      } catch {
        if (!ctx.isDisposed()) ctx.setState("failed")
      }
      return
    }
    if ((msg.type === "trickle" || msg.type === "iceCandidate") && msg.candidate !== undefined) {
      const peer = ctx.ensurePeer()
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
  let ws: LiveKitWebSocketLike | null = null
  let pc: LiveKitPeerConnectionLike | null = null
  let ownedLocalStream: MediaStream | null = null
  let localVideoEmitted = false
  let remoteVideoEl: LiveKitMediaElementLike | null = options.remoteVideoEl ?? null
  let remoteAudioEl: LiveKitMediaElementLike | null = options.remoteAudioEl ?? null
  let remoteVideoStream: MediaStream | null = null
  let remoteAudioStream: MediaStream | null = null
  const remoteTracks = new Map<string, LiveKitRemoteParticipantTrack>()

  const setState = (next: LiveKitSessionState) => {
    if (currentState === next) return
    currentState = next
    options.onStateChange?.(next)
  }

  const sendSignal = (payload: Record<string, unknown>): boolean => {
    if (disposed || ws === null || ws.readyState !== WS_OPEN) return false
    try {
      ws.send(JSON.stringify(payload))
      return true
    } catch {
      setState("failed")
      return false
    }
  }

  const emitLocalStreamVideo = (stream: MediaStream) => {
    const videoTrack = typeof stream.getVideoTracks === "function" ? (stream.getVideoTracks()[0] ?? null) : null
    if (videoTrack !== null) {
      localVideoEmitted = true
      options.onLocalVideoTrack?.(videoTrack, stream)
    }
  }

  const ensurePeer = (iceServers?: readonly RTCIceServer[]): LiveKitPeerConnectionLike | null => {
    if (pc !== null) return pc
    try {
      const peer = iceServers !== undefined && iceServers.length > 0 ? new PCCtor({ iceServers: [...iceServers] }) : new PCCtor()
      peer.onicecandidate = (event) => {
        if (event.candidate !== null && !disposed) sendSignal({ type: "trickle", candidate: serializeCandidate(event.candidate), target: 0 })
      }
      peer.ontrack = (event) => {
        if (disposed) return
        const stream = event.streams[0] ?? makeMediaStream(event.track)
        if (stream === null) return
        const kind: "video" | "audio" = event.track.kind === "video" ? "video" : "audio"
        const source: LiveKitTrackSource = kind === "video" ? "camera" : "microphone"
        const trackSid = event.track.id !== "" ? event.track.id : `remote-${kind}-${remoteTracks.size + 1}`
        const entry: LiveKitRemoteParticipantTrack = { participantIdentity: "remote", trackSid, kind, source, track: event.track, stream }
        remoteTracks.set(`remote:${trackSid}`, entry)
        if (kind === "video") {
          remoteVideoStream = stream
          bindStreamToElement(remoteVideoEl, stream)
        } else {
          remoteAudioStream = stream
          bindStreamToElement(remoteAudioEl, stream)
        }
        options.onRemoteTrack?.(event.track, stream)
        options.onRemoteParticipantTrack?.(entry)
      }
      peer.onconnectionstatechange = () => {
        if (disposed) return
        if (peer.connectionState === "connected") setState("connected")
        if (peer.connectionState === "failed") setState("failed")
      }
      if (options.localStream !== undefined && options.localStream !== null) {
        attachLocalTracks(peer, options.localStream)
        emitLocalStreamVideo(options.localStream)
      } else if (options.attachLocalMedia !== false && typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function") {
        void navigator.mediaDevices.getUserMedia({ audio: true, video: true }).then((stream) => {
          if (disposed) {
            stopStreamTracks(stream)
            return
          }
          ownedLocalStream = stream
          attachLocalTracks(peer, stream)
          emitLocalStreamVideo(stream)
        }).catch(() => undefined)
      }
      pc = peer
      return peer
    } catch {
      setState("failed")
      return null
    }
  }

  const handleSignal = createFixtureSignalHandler({
    isDisposed: () => disposed,
    ensurePeer,
    sendSignal,
    setState,
    onControlData: options.onControlData,
  })

  options.onStateChange?.("connecting")
  try {
    ws = new WSCtor(wsUrl)
    ws.onopen = () => { if (!disposed) ensurePeer() }
    ws.onmessage = (event) => {
      if (disposed) return
      const msg = parseSignalPayload(event.data)
      if (msg !== null) void handleSignal(msg)
    }
    ws.onerror = () => { if (!disposed) setState("failed") }
    ws.onclose = () => { if (!disposed) setState("disconnected") }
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
    setScreenShareEnabled: (enabled) => {
      sendSignal({ type: "screen_share", enabled })
      return Promise.resolve()
    },
    publishControlData: (payload) => {
      const text = typeof payload === "string" ? payload : new TextDecoder().decode(payload)
      return Promise.resolve(sendSignal({ type: "data", topic: LIVEKIT_SCREEN_CONTROL_TOPIC, payload: text }))
    },
    getRemoteTracks: () => Array.from(remoteTracks.values()),
    disconnect: () => {
      if (disposed) return
      disposed = true
      setState("disconnected")
      try { ws?.close() } catch { void 0 }
      ws = null
      try { pc?.close() } catch { void 0 }
      pc = null
      if (ownedLocalStream !== null) {
        stopStreamTracks(ownedLocalStream)
        ownedLocalStream = null
      }
      if (localVideoEmitted) {
        localVideoEmitted = false
        options.onLocalVideoTrack?.(null, null)
      }
      remoteTracks.clear()
      if (remoteVideoEl !== null) remoteVideoEl.srcObject = null
      if (remoteAudioEl !== null) remoteAudioEl.srcObject = null
      remoteVideoStream = null
      remoteAudioStream = null
    },
  }
}
