// spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/calling.md, "Story: Answer a call"
import { describe, expect, it, vi } from "vitest"
import {
  buildLiveKitSignalUrl,
  connectLiveKitRoom,
  type LiveKitMediaElementLike,
  type LiveKitPeerConnectionLike,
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
})
