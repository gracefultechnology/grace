// spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/calling.md, "Story: Answer a call"; spec/shared/calling.md, "Story: Help on the screen during a call"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it, vi } from "vitest"
import {
  DEFAULT_REMOTE_CONTROL_ENABLED,
  DEFAULT_VIDEO_CALLING_ENABLED,
  isRemoteControlEnabled,
  isVideoCallingEnabled,
} from "../src/featureFlags.ts"
import {
  LIVEKIT_SCREEN_CONTROL_TOPIC,
  MAX_LIVEKIT_PARTICIPANTS,
  buildLiveKitSignalUrl,
  connectLiveKitRoom,
  type LiveKitMediaElementLike,
  type LiveKitPeerConnectionLike,
  type LiveKitRemoteParticipantTrack,
  type LiveKitSessionState,
  type LiveKitWebSocketLike,
} from "../src/livekitClient.ts"

class FakeWebSocket implements LiveKitWebSocketLike {
  static instances: FakeWebSocket[] = []
  readyState = 0
  onopen: ((event: unknown) => void) | null = null
  onmessage: ((event: { readonly data: unknown }) => void) | null = null
  onerror: ((event: unknown) => void) | null = null
  onclose: ((event: unknown) => void) | null = null
  readonly sent: string[] = []
  closed = false

  constructor(readonly url: string) {
    FakeWebSocket.instances.push(this)
  }

  send(data: string): void {
    this.sent.push(data)
  }

  close(): void {
    this.closed = true
    this.readyState = 3
    this.onclose?.({})
  }

  open(): void {
    this.readyState = 1
    this.onopen?.({})
  }

  receive(payload: unknown): void {
    this.onmessage?.({ data: JSON.stringify(payload) })
  }
}

class FakePeerConnection implements LiveKitPeerConnectionLike {
  static instances: FakePeerConnection[] = []
  ontrack: ((event: { readonly track: MediaStreamTrack; readonly streams: readonly MediaStream[] }) => void) | null = null
  onicecandidate: ((event: { readonly candidate: RTCIceCandidate | null }) => void) | null = null
  onconnectionstatechange: ((event: unknown) => void) | null = null
  connectionState = "new"
  localDesc: RTCSessionDescriptionInit | null = null
  remoteDesc: RTCSessionDescriptionInit | null = null
  readonly addedIce: RTCIceCandidateInit[] = []
  readonly addedTracks: MediaStreamTrack[] = []
  closed = false

  constructor(readonly config?: RTCConfiguration) {
    FakePeerConnection.instances.push(this)
  }

  addTrack(track: MediaStreamTrack): unknown {
    this.addedTracks.push(track)
    return {}
  }

  createOffer(): Promise<RTCSessionDescriptionInit> {
    return Promise.resolve({ type: "offer", sdp: "v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\ns=client-offer\r\n" })
  }

  createAnswer(): Promise<RTCSessionDescriptionInit> {
    return Promise.resolve({ type: "answer", sdp: "v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=client-answer\r\n" })
  }

  setLocalDescription(description: RTCSessionDescriptionInit): Promise<void> {
    this.localDesc = description
    return Promise.resolve()
  }

  setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void> {
    this.remoteDesc = description
    return Promise.resolve()
  }

  addIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    this.addedIce.push(candidate)
    return Promise.resolve()
  }

  close(): void {
    this.closed = true
    this.connectionState = "closed"
  }
}

describe("LiveKit WebRTC signaling client", () => {
  it("converts http/https LiveKit origins to ws/wss /rtc URLs with protocol=12 and auto_subscribe=1", () => {
    expect(buildLiveKitSignalUrl("https://sfu.grace.example/", "tok+1/2=")).toBe(
      "wss://sfu.grace.example/rtc?access_token=tok%2B1%2F2%3D&protocol=12&auto_subscribe=1",
    )
    expect(buildLiveKitSignalUrl("http://127.0.0.1:7880", "abc.def.ghi")).toBe(
      "ws://127.0.0.1:7880/rtc?access_token=abc.def.ghi&protocol=12&auto_subscribe=1",
    )
    expect(buildLiveKitSignalUrl("wss://sfu.grace.example/rtc", "jwt")).toBe(
      "wss://sfu.grace.example/rtc?access_token=jwt&protocol=12&auto_subscribe=1",
    )
  })

  it("refuses insecure remote origins for a provider-backed room without falling back to the fixture", () => {
    FakeWebSocket.instances = []
    const states: LiveKitSessionState[] = []
    vi.stubGlobal("RTCPeerConnection", FakePeerConnection)
    try {
      const session = connectLiveKitRoom({
        connection: {
          url: "http://sfu.grace.example",
          roomName: "grace-call-hh_1",
          token: "fixture-token",
          transport: "livekit",
        },
        WebSocketImpl: FakeWebSocket,
        onStateChange: (state) => states.push(state),
      })
      expect(session.state()).toBe("failed")
      expect(session.wsUrl).toBe("")
      expect(states).toEqual(["connecting", "failed"])
      expect(FakeWebSocket.instances).toHaveLength(0)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("completes SDP offer/answer + ICE trickle handshake, attaches remote video/audio tracks, and cleans up on disconnect", async () => {
    FakeWebSocket.instances = []
    FakePeerConnection.instances = []
    const states: LiveKitSessionState[] = []
    let videoPlayCalls = 0
    let audioPlayCalls = 0
    const remoteVideoEl: LiveKitMediaElementLike = {
      srcObject: null,
      play: () => {
        videoPlayCalls += 1
        return Promise.resolve()
      },
    }
    const remoteAudioEl: LiveKitMediaElementLike = {
      srcObject: null,
      play: () => {
        audioPlayCalls += 1
        return Promise.resolve()
      },
    }

    const session = connectLiveKitRoom({
      connection: {
        url: "https://livekit.grace.example",
        roomName: "grace-call-hh_1",
        token: "jwt-token-123",
      },
      remoteVideoEl,
      remoteAudioEl,
      attachLocalMedia: false,
      onStateChange: (next) => states.push(next),
      WebSocketImpl: FakeWebSocket,
      RTCPeerConnectionImpl: FakePeerConnection,
    })

    expect(FakeWebSocket.instances).toHaveLength(1)
    const ws = FakeWebSocket.instances[0]
    expect(ws.url).toBe("wss://livekit.grace.example/rtc?access_token=jwt-token-123&protocol=12&auto_subscribe=1")

    ws.open()
    ws.receive({
      type: "join",
      room: { sid: "RM_1", name: "grace-call-hh_1" },
      iceServers: [{ urls: "stun:127.0.0.1:3478" }],
    })
    await Promise.resolve()
    await Promise.resolve()

    expect(FakePeerConnection.instances).toHaveLength(1)
    const pc = FakePeerConnection.instances[0]
    expect(pc.localDesc?.type).toBe("offer")
    expect(ws.sent).toHaveLength(1)
    const sentOffer = JSON.parse(ws.sent[0]) as { readonly type?: string; readonly sdp?: string }
    expect(sentOffer.type).toBe("offer")
    expect(sentOffer.sdp).toContain("client-offer")

    ws.receive({
      type: "trickle",
      candidate: { candidate: "candidate:queued 1 udp 1 127.0.0.1 40000 typ host", sdpMid: "0", sdpMLineIndex: 0 },
    })
    expect(pc.addedIce).toHaveLength(0)

    ws.receive({
      type: "answer",
      sdp: "v=0\r\no=- 2 2 IN IP4 127.0.0.1\r\ns=sfu-answer\r\n",
    })
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()

    expect(pc.remoteDesc).toEqual({ type: "answer", sdp: "v=0\r\no=- 2 2 IN IP4 127.0.0.1\r\ns=sfu-answer\r\n" })
    expect(pc.addedIce).toHaveLength(1)
    expect(session.state()).toBe("connected")
    expect(states).toContain("connected")

    pc.onicecandidate?.({
      candidate: {
        candidate: "candidate:local 1 udp 1 127.0.0.1 50001 typ host",
        sdpMid: "0",
        sdpMLineIndex: 0,
        toJSON: () => ({ candidate: "candidate:local 1 udp 1 127.0.0.1 50001 typ host", sdpMid: "0", sdpMLineIndex: 0 }),
      } as unknown as RTCIceCandidate,
    })
    expect(ws.sent).toHaveLength(2)
    expect(JSON.parse(ws.sent[1])).toMatchObject({ type: "trickle", target: 0 })

    const fakeVideoStream = { id: "remote-video-stream" } as unknown as MediaStream
    const fakeAudioStream = { id: "remote-audio-stream" } as unknown as MediaStream
    pc.ontrack?.({ track: { kind: "video" } as MediaStreamTrack, streams: [fakeVideoStream] })
    pc.ontrack?.({ track: { kind: "audio" } as MediaStreamTrack, streams: [fakeAudioStream] })

    expect(remoteVideoEl.srcObject).toBe(fakeVideoStream)
    expect(remoteAudioEl.srcObject).toBe(fakeAudioStream)
    expect(videoPlayCalls).toBe(1)
    expect(audioPlayCalls).toBe(1)

    session.disconnect()
    expect(ws.closed).toBe(true)
    expect(pc.closed).toBe(true)
    expect(remoteVideoEl.srcObject).toBeNull()
    expect(remoteAudioEl.srcObject).toBeNull()
    expect(session.state()).toBe("disconnected")
  })

  it("supports DataChannel publish & receive on grace.screen.control in fixture mode and exports default-OFF videoCalling and remoteControl flag helpers", async () => {
    expect(DEFAULT_VIDEO_CALLING_ENABLED).toBe(false)
    expect(DEFAULT_REMOTE_CONTROL_ENABLED).toBe(false)
    expect(isVideoCallingEnabled(undefined)).toBe(false)
    expect(isVideoCallingEnabled("")).toBe(false)
    expect(isVideoCallingEnabled("false")).toBe(false)
    expect(isVideoCallingEnabled("0")).toBe(false)
    expect(isVideoCallingEnabled("true")).toBe(true)
    expect(isVideoCallingEnabled("1")).toBe(true)
    expect(isVideoCallingEnabled(" TRUE ")).toBe(true)
    expect(isRemoteControlEnabled(undefined, true)).toBe(false)
    expect(isRemoteControlEnabled("", true)).toBe(false)
    expect(isRemoteControlEnabled("false", true)).toBe(false)
    expect(isRemoteControlEnabled("0", true)).toBe(false)
    expect(isRemoteControlEnabled("true", false)).toBe(false)
    expect(isRemoteControlEnabled("1", false)).toBe(false)
    expect(isRemoteControlEnabled("true", true)).toBe(true)
    expect(isRemoteControlEnabled("1", true)).toBe(true)
    expect(isRemoteControlEnabled(" TRUE ", true)).toBe(true)
    expect(LIVEKIT_SCREEN_CONTROL_TOPIC).toBe("grace.screen.control")
    expect(MAX_LIVEKIT_PARTICIPANTS).toBe(4)

    FakeWebSocket.instances = []
    FakePeerConnection.instances = []
    const received: { text: string; sender: string | undefined }[] = []

    const session = connectLiveKitRoom({
      connection: {
        url: "https://livekit.grace.example",
        roomName: "grace-call-hh_2",
        token: "jwt-token-456",
      },
      attachLocalMedia: false,
      onControlData: (bytes, sender) => {
        received.push({ text: new TextDecoder().decode(bytes), sender })
      },
      WebSocketImpl: FakeWebSocket,
      RTCPeerConnectionImpl: FakePeerConnection,
    })

    const ws = FakeWebSocket.instances[0]
    ws.open()

    const sentOk = await session.publishControlData(JSON.stringify({ kind: "Tap", x: 0.5, y: 0.4 }))
    expect(sentOk).toBe(true)
    expect(JSON.parse(ws.sent[0])).toEqual({
      type: "data",
      topic: "grace.screen.control",
      payload: JSON.stringify({ kind: "Tap", x: 0.5, y: 0.4 }),
    })

    ws.receive({
      type: "data",
      topic: "other.topic",
      payload: "ignored",
      participantIdentity: "susan",
    })
    ws.receive({
      type: "data",
      topic: "grace.screen.control",
      payload: "{\"kind\":\"Point\"}",
      participantIdentity: "susan",
    })
    expect(received).toEqual([{ text: "{\"kind\":\"Point\"}", sender: "susan" }])

    await session.setScreenShareEnabled(true)
    expect(JSON.parse(ws.sent[1])).toEqual({ type: "screen_share", enabled: true })
    session.disconnect()
  })

  it("handles multi-participant tracks (up to 4 total), ScreenShare publish/subscribe, DataChannel topic filtering, and local camera track in livekit SDK transport", async () => {
    const handlers = new Map<string, (...args: unknown[]) => void>()
    const publishedData: { bytes: Uint8Array; opts: unknown }[] = []
    const screenShareCalls: boolean[] = []
    const micCalls: boolean[] = []
    const camCalls: boolean[] = []
    let localCamTrack = { id: "local-cam", kind: "video" } as MediaStreamTrack

    class FakeMediaStream {
      readonly tracks: MediaStreamTrack[]
      constructor(tracks: MediaStreamTrack[] = []) {
        this.tracks = [...tracks]
      }
      getTracks(): MediaStreamTrack[] {
        return this.tracks
      }
    }

    class FakeSdkRoom {
      name = ""
      readonly localParticipant = {
        setMicrophoneEnabled: (on: boolean) => {
          micCalls.push(on)
          return Promise.resolve()
        },
        setCameraEnabled: (on: boolean) => {
          camCalls.push(on)
          return Promise.resolve({ source: "camera", track: { mediaStreamTrack: localCamTrack } })
        },
        setScreenShareEnabled: (on: boolean) => {
          screenShareCalls.push(on)
          return Promise.resolve()
        },
        publishData: (bytes: Uint8Array, opts: unknown) => {
          publishedData.push({ bytes, opts })
          return Promise.resolve()
        },
      }
      on(event: string, cb: (...args: unknown[]) => void): void {
        handlers.set(event, cb)
      }
      connect(): Promise<void> {
        this.name = "grace-call-sdk"
        return Promise.resolve()
      }
      disconnect(): Promise<void> {
        return Promise.resolve()
      }
    }

    vi.stubGlobal("RTCPeerConnection", FakePeerConnection)
    vi.stubGlobal("MediaStream", FakeMediaStream)
    vi.doMock("livekit-client", () => ({
      Room: FakeSdkRoom,
      RoomEvent: {
        TrackSubscribed: "trackSubscribed",
        TrackUnsubscribed: "trackUnsubscribed",
        TrackMuted: "trackMuted",
        TrackUnmuted: "trackUnmuted",
        LocalTrackPublished: "localTrackPublished",
        LocalTrackUnpublished: "localTrackUnpublished",
        DataReceived: "dataReceived",
        Reconnecting: "reconnecting",
        Reconnected: "reconnected",
        Disconnected: "disconnected",
      },
      Track: {
        Kind: { Video: "video", Audio: "audio" },
        Source: {
          Camera: "camera",
          Microphone: "microphone",
          ScreenShare: "screen_share",
          ScreenShareAudio: "screen_share_audio",
        },
      },
    }))

    try {
      const states: LiveKitSessionState[] = []
      const remoteEntries: LiveKitRemoteParticipantTrack[] = []
      const removedEntries: { id: string; sid: string; source: string }[] = []
      const screenShareEvents: { hasTrack: boolean; owner: string | undefined }[] = []
      const localVideoEvents: (string | null)[] = []
      const controlEvents: { text: string; owner: string | undefined }[] = []

      const session = connectLiveKitRoom({
        connection: {
          url: "https://sfu.grace.example",
          roomName: "grace-call-sdk",
          token: "sdk-token",
          transport: "livekit",
        },
        microphoneEnabled: true,
        cameraEnabled: true,
        onStateChange: (s) => states.push(s),
        onLocalVideoTrack: (track) => localVideoEvents.push(track?.id ?? null),
        onRemoteParticipantTrack: (entry) => remoteEntries.push(entry),
        onRemoteParticipantTrackRemoved: (id, sid, source) => removedEntries.push({ id, sid, source }),
        onRemoteScreenShareTrack: (track, _stream, owner) =>
          screenShareEvents.push({ hasTrack: track !== null, owner }),
        onControlData: (payload, owner) =>
          controlEvents.push({ text: new TextDecoder().decode(payload), owner }),
      })

      await vi.waitFor(() => {
        expect(session.state()).toBe("connected")
      })
      expect(states).toEqual(["connecting", "connected"])
      expect(micCalls).toContain(true)
      expect(camCalls).toContain(true)

      handlers.get("localTrackPublished")?.({ source: "camera", track: { mediaStreamTrack: localCamTrack } })
      expect(localVideoEvents).toEqual(["local-cam"])

      const susanCam = { id: "susan-cam", kind: "video" } as MediaStreamTrack
      const davidCam = { id: "david-cam", kind: "video" } as MediaStreamTrack
      const lilyCam = { id: "lily-cam", kind: "video" } as MediaStreamTrack
      const extraCam = { id: "extra-cam", kind: "video" } as MediaStreamTrack
      const susanScreen = { id: "susan-screen", kind: "video" } as MediaStreamTrack

      handlers.get("trackSubscribed")?.(
        { kind: "video", mediaStreamTrack: susanCam },
        { source: "camera", trackSid: "TR_1" },
        { identity: "susan" },
      )
      handlers.get("trackSubscribed")?.(
        { kind: "video", mediaStreamTrack: davidCam },
        { source: "camera", trackSid: "TR_2" },
        { identity: "david" },
      )
      handlers.get("trackSubscribed")?.(
        { kind: "video", mediaStreamTrack: lilyCam },
        { source: "camera", trackSid: "TR_3" },
        { identity: "lily" },
      )
      handlers.get("trackSubscribed")?.(
        { kind: "video", mediaStreamTrack: extraCam },
        { source: "camera", trackSid: "TR_4" },
        { identity: "fourth-remote-ignored" },
      )
      handlers.get("trackSubscribed")?.(
        { kind: "video", mediaStreamTrack: susanScreen },
        { source: "screen_share", trackSid: "TR_SCREEN" },
        { identity: "susan" },
      )

      expect(remoteEntries.map((e) => `${e.participantIdentity}:${e.source}`)).toEqual([
        "susan:camera",
        "david:camera",
        "lily:camera",
        "susan:screen_share",
      ])
      expect(session.getRemoteTracks()).toHaveLength(4)
      expect(screenShareEvents).toEqual([{ hasTrack: true, owner: "susan" }])

      await session.setScreenShareEnabled(true)
      expect(screenShareCalls).toEqual([true])

      const ok = await session.publishControlData("{\"kind\":\"Point\"}")
      expect(ok).toBe(true)
      expect(publishedData).toHaveLength(1)
      expect(publishedData[0].opts).toEqual({ reliable: true, topic: "grace.screen.control" })

      handlers.get("dataReceived")?.(
        new TextEncoder().encode("ignored"),
        { identity: "susan" },
        0,
        "other.topic",
      )
      handlers.get("dataReceived")?.(
        new TextEncoder().encode("{\"kind\":\"Tap\"}"),
        { identity: "susan" },
        0,
        "grace.screen.control",
      )
      expect(controlEvents).toEqual([{ text: "{\"kind\":\"Tap\"}", owner: "susan" }])

      handlers.get("trackUnsubscribed")?.(
        { kind: "video", mediaStreamTrack: susanScreen },
        { source: "screen_share", trackSid: "TR_SCREEN" },
        { identity: "susan" },
      )
      expect(screenShareEvents).toEqual([
        { hasTrack: true, owner: "susan" },
        { hasTrack: false, owner: "susan" },
      ])
      expect(removedEntries).toEqual([{ id: "susan", sid: "TR_SCREEN", source: "screen_share" }])

      remoteEntries.length = 0
      removedEntries.length = 0
      const susanCamera = { source: "camera", trackSid: "TR_1", track: { kind: "video", mediaStreamTrack: susanCam } }
      handlers.get("trackMuted")?.({ ...susanCamera, isMuted: true }, { identity: "susan" })
      handlers.get("trackMuted")?.({ source: "microphone", trackSid: "TR_MIC", isMuted: true }, { identity: "susan" })
      expect(removedEntries).toEqual([{ id: "susan", sid: "TR_1", source: "camera" }])
      expect(session.getRemoteTracks().map((e) => e.participantIdentity)).toEqual(["david", "lily"])
      handlers.get("trackUnmuted")?.({ ...susanCamera, isMuted: false }, { identity: "susan" })
      expect(remoteEntries.map((e) => `${e.participantIdentity}:${e.track.id}`)).toEqual(["susan:susan-cam"])

      const davidCamera = { source: "camera", trackSid: "TR_2", track: { kind: "video", mediaStreamTrack: davidCam } }
      handlers.get("trackUnsubscribed")?.(davidCamera.track, davidCamera, { identity: "david" })
      handlers.get("trackSubscribed")?.(davidCamera.track, { ...davidCamera, isMuted: true }, { identity: "david" })
      expect(remoteEntries).toHaveLength(1)
      handlers.get("trackUnmuted")?.({ ...davidCamera, isMuted: false }, { identity: "david" })
      expect(remoteEntries.map((e) => `${e.participantIdentity}:${e.track.id}`)).toEqual(["susan:susan-cam", "david:david-cam"])

      session.setMediaEnabled?.(true, false)
      await vi.waitFor(() => expect(localVideoEvents).toEqual(["local-cam", null]))
      localCamTrack = { id: "local-cam-again", kind: "video" } as MediaStreamTrack
      session.setMediaEnabled?.(true, true)
      await vi.waitFor(() => expect(localVideoEvents).toEqual(["local-cam", null, "local-cam-again"]))
      handlers.get("trackUnmuted")?.(
        { source: "camera", trackSid: "TR_ME", isMuted: false, track: { kind: "video", mediaStreamTrack: localCamTrack } },
        { identity: "margaret", isLocal: true },
      )
      expect(remoteEntries).toHaveLength(2)

      handlers.get("localTrackUnpublished")?.({ source: "camera" })
      expect(localVideoEvents).toEqual(["local-cam", null, "local-cam-again", null])

      session.disconnect()
      expect(session.state()).toBe("disconnected")
      expect(session.getRemoteTracks()).toHaveLength(0)
    } finally {
      vi.doUnmock("livekit-client")
      vi.unstubAllGlobals()
    }
  })

  it("connects two peers through the real LiveKit SFU emulator over WebSocket, relays grace.screen.control DataChannel packets with JWT-stamped identities, and blocks DataChannel when canPublishData is false", async () => {
    const repoRoot = path.resolve(import.meta.dirname, "../../..")
    const livekitMod = (await import(pathToFileURL(path.join(repoRoot, "emulators/livekit.ts")).href)) as {
      readonly createLiveKitEmulator: (opts?: Record<string, unknown>) => Promise<{
        readonly origin: string
        readonly stop: () => Promise<void>
      }>
    }
    const sfu = await livekitMod.createLiveKitEmulator({ requireAuth: false })
    try {
      const roomName = "grace-sfu-shared-test"
      const mintToken = async (identity: string, canPublishData: boolean): Promise<string> => {
        const res = await fetch(`${sfu.origin}/v1/tokens`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ room: roomName, identity, canPublishData }),
        })
        expect(res.status).toBe(200)
        const json = (await res.json()) as { readonly token: string }
        return json.token
      }

      const seniorToken = await mintToken("senior", true)
      const susanToken = await mintToken("susan", true)
      const seniorReceived: { readonly text: string; readonly sender: string | undefined }[] = []
      const susanReceived: { readonly text: string; readonly sender: string | undefined }[] = []

      const NativeWs = globalThis.WebSocket as unknown as new (url: string) => LiveKitWebSocketLike
      const seniorSession = connectLiveKitRoom({
        connection: { url: sfu.origin, roomName, token: seniorToken },
        attachLocalMedia: false,
        onControlData: (bytes, sender) => {
          seniorReceived.push({ text: new TextDecoder().decode(bytes), sender })
        },
        WebSocketImpl: NativeWs,
        RTCPeerConnectionImpl: FakePeerConnection,
      })
      const susanSession = connectLiveKitRoom({
        connection: { url: sfu.origin, roomName, token: susanToken },
        attachLocalMedia: false,
        onControlData: (bytes, sender) => {
          susanReceived.push({ text: new TextDecoder().decode(bytes), sender })
        },
        WebSocketImpl: NativeWs,
        RTCPeerConnectionImpl: FakePeerConnection,
      })

      try {
        await vi.waitFor(() => {
          expect(seniorSession.state()).toBe("connected")
          expect(susanSession.state()).toBe("connected")
        })

        const tapCommand = JSON.stringify({
          type: "screenMsg",
          who: "susan",
          msg: { kind: "Tap", targetViewportEpoch: 1, target: "PlainTarget" },
          x: 50,
          y: 50,
        })
        expect(await susanSession.publishControlData(tapCommand)).toBe(true)
        await vi.waitFor(() => {
          expect(seniorReceived).toEqual([{ text: tapCommand, sender: "susan" }])
        })

        const ackPacket = JSON.stringify({
          type: "screenAck",
          who: "susan",
          kind: "Tap",
          status: "Applied",
          viewportEpoch: 1,
        })
        expect(await seniorSession.publishControlData(ackPacket)).toBe(true)
        await vi.waitFor(() => {
          expect(susanReceived).toEqual([{ text: ackPacket, sender: "senior" }])
        })

        await seniorSession.setScreenShareEnabled(true)
        const restrictedToken = await mintToken("viewer-no-control", false)
        const restrictedSession = connectLiveKitRoom({
          connection: { url: sfu.origin, roomName, token: restrictedToken },
          attachLocalMedia: false,
          WebSocketImpl: NativeWs,
          RTCPeerConnectionImpl: FakePeerConnection,
        })
        try {
          await vi.waitFor(() => {
            expect(restrictedSession.state()).toBe("connected")
          })
          const countBefore = seniorReceived.length
          await restrictedSession.publishControlData(tapCommand)
          const sentinelCommand = JSON.stringify({
            type: "screenMsg",
            who: "susan",
            msg: { kind: "Point", targetViewportEpoch: 1, target: "PlainTarget" },
            x: 20,
            y: 20,
          })
          expect(await susanSession.publishControlData(sentinelCommand)).toBe(true)
          await vi.waitFor(() => {
            expect(seniorReceived.length).toBe(countBefore + 1)
          })
          expect(seniorReceived.at(-1)).toEqual({ text: sentinelCommand, sender: "susan" })
        } finally {
          restrictedSession.disconnect()
        }
      } finally {
        seniorSession.disconnect()
        susanSession.disconnect()
      }
    } finally {
      await sfu.stop()
    }
  })
})
