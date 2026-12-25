// spec/shared/calling.md, "Story: See video calling on Home"; spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/calling.md, "Story: Answer a call"; spec/shared/calling.md, "Story: Help on the screen during a call"; spec/shared/calling.md, "Story: Stop sharing at once and keep talking"; spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"
import {
  connectLiveKitRoom,
  type LiveKitPeerConnectionLike,
  type LiveKitWebSocketCtor,
} from "@repo/shared";
import { Input, Textarea } from "@repo/ui";
import { Effect, ManagedRuntime, Queue, Stream } from "effect";
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, inject, it, onTestFinished } from "vitest";
import { page, userEvent } from "vitest/browser";
import { covers, Machine as PageLayers } from "../gen/app__surface.effect.vibe";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import { application } from "../src/app.vibe";
import { createLiveCall, type LiveCallWanted } from "../src/care/liveCall.ts";
import { CarePlatform, type RemoteHelpRequest } from "../src/carePlatform.vibe";
import type { FilePickerEvent, GraceInFrontEvent, NativeRemoteActionInput, PrivateViewPlugin, RemoteSessionStatus, ScreenCapturePlugin } from "../src/surfacePlugin.ts";
import { seededCareBoundary, setTabletOnline } from "./careFixtures.ts";
import { androidPagePluginAtItsBoundary } from "./journey.tsx";
import { liveCallWithAnna } from "./liveCall.ts";
import { actOnScreen, mount } from "./screen.tsx";
import "../src/main.css";

actOnScreen();

class SfuBoundaryPeerConnection implements LiveKitPeerConnectionLike {
  ontrack: ((event: { readonly track: MediaStreamTrack; readonly streams: readonly MediaStream[] }) => void) | null = null;
  onicecandidate: ((event: { readonly candidate: RTCIceCandidate | null }) => void) | null = null;
  onconnectionstatechange: ((event: unknown) => void) | null = null;
  connectionState = "new";
  addTrack(): unknown {
    return {};
  }
  createOffer(): Promise<RTCSessionDescriptionInit> {
    return Promise.resolve({ type: "offer", sdp: "v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\ns=browser-sfu\r\n" });
  }
  createAnswer(): Promise<RTCSessionDescriptionInit> {
    return Promise.resolve({ type: "answer", sdp: "v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=browser-sfu-answer\r\n" });
  }
  setLocalDescription(): Promise<void> {
    return Promise.resolve();
  }
  setRemoteDescription(): Promise<void> {
    this.connectionState = "connected";
    return Promise.resolve();
  }
  addIceCandidate(): Promise<void> {
    return Promise.resolve();
  }
  close(): void {
    this.connectionState = "closed";
  }
}

async function mintSfuToken(sfuOrigin: string, room: string, identity: string, canPublishData: boolean): Promise<string> {
  const res = await fetch(`${sfuOrigin}/v1/tokens`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ room, identity, canPublishData }),
  });
  expect(res.status).toBe(200);
  const data = (await res.json()) as { readonly token: string };
  return data.token;
}

function percentCenter(el: Element): { readonly x: number; readonly y: number } {
  const box = el.getBoundingClientRect();
  return {
    x: Math.min(99.5, Math.max(0.5, ((box.left + box.width / 2) / window.innerWidth) * 100)),
    y: Math.min(99.5, Math.max(0.5, ((box.top + box.height / 2) / window.innerHeight) * 100)),
  };
}

function makeBrowserSfuLiveCall(connection: { readonly url: string; readonly roomName: string; readonly token: string }) {
  const NativeWs = window.WebSocket as unknown as LiveKitWebSocketCtor;
  const inner = createLiveCall((options) =>
    connectLiveKitRoom({
      ...options,
      attachLocalMedia: false,
      WebSocketImpl: NativeWs,
      RTCPeerConnectionImpl: SfuBoundaryPeerConnection,
    }),
  );
  onTestFinished(() => {
    inner.close();
  });
  return {
    ...inner,
    reconcile: (wanted: LiveCallWanted) => {
      inner.reconcile({
        ...wanted,
        connection: wanted.connection ?? connection,
      });
    },
  };
}

interface CompanionControlInbox {
  readonly acks: Array<Record<string, unknown>>;
  readonly viewports: Array<Record<string, unknown>>;
  readonly raw: Array<{ readonly text: string; readonly sender: string | undefined }>;
}

function connectCompanionSfuPeer(sfuOrigin: string, roomName: string, token: string) {
  const inbox: CompanionControlInbox = { acks: [], viewports: [], raw: [] };
  const NativeWs = window.WebSocket as unknown as LiveKitWebSocketCtor;
  const session = connectLiveKitRoom({
    connection: { url: sfuOrigin, roomName, token },
    attachLocalMedia: false,
    onControlData: (bytes, sender) => {
      const text = new TextDecoder().decode(bytes);
      inbox.raw.push({ text, sender });
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (parsed.type === "screenAck") inbox.acks.push(parsed);
      if (parsed.type === "viewportSync") inbox.viewports.push(parsed);
    },
    WebSocketImpl: NativeWs,
    RTCPeerConnectionImpl: SfuBoundaryPeerConnection,
  });
  onTestFinished(() => {
    session.disconnect();
  });
  return { session, inbox };
}

interface MatrixTracker {
  buttonClicks: number;
  linkClicks: number;
  longPressCount: number;
  dragMoves: number;
  dragEnded: boolean;
  inputValue: string;
  textareaValue: string;
  formSubmits: number;
  escapeCount: number;
  contentEditableText: string;
  contentEditableInputs: number;
}

function RemoteMatrixSurface({ tracker }: { readonly tracker: MatrixTracker }) {
  const [inputVal, setInputVal] = useState("");
  const [areaVal, setAreaVal] = useState("");
  const [clicks, setClicks] = useState(0);
  const [submitted, setSubmitted] = useState(0);

  return (
    <div
      data-testid="remote-matrix-surface"
      style={{
        position: "fixed",
        left: 220,
        top: 120,
        width: 720,
        height: 520,
        zIndex: 40,
        background: "var(--surface)",
        padding: 16,
        border: "2px solid var(--border)",
        display: "grid",
        gap: 10,
      }}
    >
      <div style={{ display: "flex", gap: 12 }}>
        <button
          type="button"
          data-testid="sfu-btn"
          style={{ width: 140, height: 48 }}
          onClick={() => {
            tracker.buttonClicks += 1;
            setClicks((n) => n + 1);
          }}
          onContextMenu={(event) => {
            event.preventDefault();
            tracker.longPressCount += 1;
          }}
        >
          Tap target {clicks}
        </button>
        <a
          href="#sfu-link-target"
          data-testid="sfu-link"
          style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 140, height: 48 }}
          onClick={(event) => {
            event.preventDefault();
            tracker.linkClicks += 1;
          }}
        >
          Nav link
        </a>
        <div
          data-testid="sfu-drag-pad"
          style={{ width: 220, height: 48, background: "var(--surface-muted)" }}
          onPointerMove={() => {
            tracker.dragMoves += 1;
          }}
          onPointerUp={() => {
            tracker.dragEnded = true;
          }}
        >
          Drag surface
        </div>
      </div>

      <form
        data-testid="sfu-form"
        onSubmit={(event) => {
          event.preventDefault();
          tracker.formSubmits += 1;
          setSubmitted((n) => n + 1);
        }}
        style={{ display: "flex", gap: 10 }}
      >
        <Input
          data-testid="sfu-input"
          aria-label="Controlled input"
          value={inputVal}
          onChange={(event) => {
            tracker.inputValue = event.target.value;
            setInputVal(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") tracker.escapeCount += 1;
          }}
          style={{ width: 220, height: 44 }}
        />
        <Textarea
          data-testid="sfu-textarea"
          aria-label="Controlled textarea"
          value={areaVal}
          onChange={(event) => {
            tracker.textareaValue = event.target.value;
            setAreaVal(event.target.value);
          }}
          style={{ width: 220, height: 44 }}
        />
        <Input
          type="password"
          data-testid="sfu-password"
          aria-label="Secret password"
          style={{ width: 160, height: 44 }}
        />
        <span data-testid="sfu-submitted">{submitted}</span>
      </form>

      <form
        data-testid="sfu-connect-form"
        onSubmit={(event) => {
          event.preventDefault();
          tracker.formSubmits += 1;
        }}
        style={{ display: "flex", gap: 10 }}
      >
        <Input data-testid="sfu-connect" aria-label="Address to connect" style={{ width: 220, height: 44 }} />
        <button type="submit" data-tablet-only="true">Connect</button>
      </form>

      <div
        contentEditable
        suppressContentEditableWarning
        data-testid="sfu-editable"
        style={{ width: 400, height: 44, border: "1px solid var(--border)" }}
        onInput={(event) => {
          tracker.contentEditableInputs += 1;
          tracker.contentEditableText = event.currentTarget.textContent ?? "";
        }}
      />

      <div
        data-testid="sfu-scroller"
        style={{ width: 640, height: 140, overflowY: "auto", border: "1px solid var(--border)" }}
      >
        <div style={{ height: 900 }}>Scrollable remote-control content</div>
      </div>
    </div>
  );
}

async function startBrowserSfuPair(roomName: string) {
  const sfuOrigin = inject("livekit");
  const seniorToken = await mintSfuToken(sfuOrigin, roomName, "senior", true);
  const annaToken = await mintSfuToken(sfuOrigin, roomName, "anna", true);
  const liveCall = makeBrowserSfuLiveCall({ url: sfuOrigin, roomName, token: seniorToken });
  return { sfuOrigin, roomName, seniorToken, annaToken, liveCall };
}

async function connectBothBrowserSfuPeers(
  pair: {
    readonly sfuOrigin: string;
    readonly roomName: string;
    readonly seniorToken: string;
    readonly annaToken: string;
    readonly liveCall: ReturnType<typeof makeBrowserSfuLiveCall>;
  },
  screen: boolean,
) {
  pair.liveCall.reconcile({
    connection: { url: pair.sfuOrigin, roomName: pair.roomName, token: pair.seniorToken },
    microphone: true,
    camera: true,
    screen,
  });
  const companion = connectCompanionSfuPeer(pair.sfuOrigin, pair.roomName, pair.annaToken);
  await expect.poll(() => pair.liveCall.view().state).toBe("connected");
  await expect.poll(() => companion.session.state()).toBe("connected");
  return companion;
}

function nativeInjection() {
  const session: { active: boolean; asked: () => void; busy: boolean } = { active: false, asked: () => undefined, busy: false };
  const actions: NativeRemoteActionInput[] = [];
  const pauses: boolean[] = [];
  const status = (): Promise<RemoteSessionStatus> => {
    session.asked();
    return Promise.resolve({
      active: session.active, paused: false, pauseReason: "", videoCallingEnabled: true, remoteControlEnabled: true,
      remoteAgentInstalled: true, lastTeardownMs: 0, lastKillTrigger: "",
    });
  };
  const screenCapture: ScreenCapturePlugin = {
    startRemoteSession: status,
    stopRemoteSession: (input) => Promise.resolve({ stopped: true, trigger: input?.trigger ?? "", teardownMs: 1, slaMet: true }),
    injectRemoteAction: (input) => {
      if (session.busy) return Promise.resolve({ accepted: false, actionId: input.actionId ?? "", kind: input.kind, reason: "busy" });
      actions.push(input);
      return Promise.resolve({ accepted: true, actionId: input.actionId ?? "", kind: input.kind, reason: "ok" });
    },
    getRemoteSessionStatus: status,
    pauseForProtectedScreen: ({ paused }) => {
      pauses.push(paused);
      return status();
    },
  };
  const picker: { changed?: (event: FilePickerEvent) => void } = {};
  const front: { changed?: (event: GraceInFrontEvent) => void } = {};
  const privateView: PrivateViewPlugin = {
    protect: () => Promise.resolve(),
    addListener: (event, listener) => {
      if (event === "filePickerChanged") picker.changed = listener as (event: FilePickerEvent) => void;
      if (event === "graceInFrontChanged") front.changed = listener as (event: GraceInFrontEvent) => void;
      return Promise.resolve({ remove: () => Promise.resolve() });
    },
  };
  return { session, actions, pauses, screenCapture, privateView, filePicker: (open: boolean) => picker.changed?.({ open }), graceInFront: (inFront: boolean) => front.changed?.({ inFront }) };
}

function helperSends(companion: ReturnType<typeof connectCompanionSfuPeer>, currentEpoch: () => Promise<number>) {
  return async (requestId: string, body: Record<string, unknown>) => {
    const epoch = await currentEpoch();
    const packet = {
      type: "screenMsg",
      requestId,
      who: "anna",
      ...body,
      msg: { targetViewportEpoch: epoch, target: "PlainTarget", ...(body.msg as Record<string, unknown>) },
    };
    expect(await companion.session.publishControlData(JSON.stringify(packet))).toBe(true);
    await expect.poll(() => companion.inbox.acks.find((a) => a.requestId === requestId)).toBeDefined();
    return companion.inbox.acks.find((a) => a.requestId === requestId)!;
  };
}

const shopControls = {
  order: { id: "order", tag: "button", type: "submit", label: "Place order", submits: true, form: { index: 0 }, bounds: { x: 80, y: 80, width: 200, height: 48 } },
  card: { id: "card", tag: "input", type: "text", fieldName: "cardnumber", label: "Card number", form: { index: 0 }, bounds: { x: 80, y: 180, width: 200, height: 48 } },
  search: { id: "search", tag: "input", type: "search", fieldName: "q", label: "Search the shop", form: { index: 1 }, bounds: { x: 80, y: 280, width: 200, height: 48 } },
  about: { id: "about", tag: "a", label: "About us", bounds: { x: 340, y: 280, width: 120, height: 48 } },
  note: { id: "note", tag: "textarea", label: "Gift note", form: { index: 0 }, bounds: { x: 600, y: 80, width: 200, height: 48 } },
  chat: { id: "chat", tag: "div", role: "textbox", label: "Message the shop", bounds: { x: 600, y: 180, width: 200, height: 48 } },
  send: { id: "send", tag: "button", type: "button", label: "Send", bounds: { x: 600, y: 280, width: 200, height: 48 } },
  buyAgain: { id: "buyAgain", tag: "button", type: "button", label: "Buy now", inViewport: false, bounds: { x: 80, y: 3000, width: 200, height: 48 } },
};
const shopPayFrame = { x: 340, y: 80, width: 160, height: 120 };

describe("Real-SFU Calling & Remote Control", () => {
  // spec/shared/calling.md, "Story: See video calling on Home"; spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"
  it("Suite A: Default-OFF hides calling and remote control", async () => {
    const runtime = ManagedRuntime.make(application(undefined));
    await mount(runtime);

    const snap = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
    expect(snap.remote.videoCallingEnabled).toBe(false);
    expect(snap.remoteControlEnabled).toBe(false);

    expect(page.getByRole("button", { name: /^Video calling\b/ }).query()).toBeNull();
    await act(() => userEvent.click(page.getByRole("button", { name: "More apps", exact: true })));
    expect(page.getByRole("button", { name: /^Video calling\b/ }).query()).toBeNull();

    const rail = page.getByRole("navigation", { name: "Rail" });
    await act(() => userEvent.click(rail.getByRole("button", { name: "Settings", exact: true })));
    const peopleBtn = page.getByRole("button", { name: /People who help/i });
    if (peopleBtn.query() !== null) {
      await act(() => userEvent.click(peopleBtn));
    }
    expect(page.getByRole("switch", { name: /Can see my screen/i }).query()).toBeNull();
    expect(page.getByRole("switch", { name: /Can control my screen/i }).query()).toBeNull();
    expect(page.getByRole("button", { name: /Video call/i }).query()).toBeNull();
  });

  // spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/calling.md, "Story: Answer a call"
  it("Suite B: Video Calling ON / Remote Control OFF blocks remote control", async () => {
    const pair = await startBrowserSfuPair("grace-browser-suite-b");
    const { liveCall } = pair;
    const requests = Effect.runSync(Queue.unbounded<RemoteHelpRequest>());
    const runtime = ManagedRuntime.make(
      application(undefined, undefined, {
        native: false,
        care: {
          videoCallingEnabled: true,
          remoteControlEnabled: false,
          liveCall,
          call: { ...liveCallWithAnna, remoteControlEnabled: false },
          remoteRequests: Stream.fromQueue(requests),
        },
      }),
    );
    await mount(runtime);

    const snap = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
    expect(snap.remote.videoCallingEnabled).toBe(true);
    expect(snap.remoteControlEnabled).toBe(false);

    const companion = await connectBothBrowserSfuPeers(pair, false);

    await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.setCallMic(false))));
    await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.setCallCamera(false))));
    const mutedSnap = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
    expect(mutedSnap.remote.micOff).toContain("senior");
    expect(mutedSnap.remote.camOff).toContain("senior");

    await act(() => runtime.runPromise(Queue.offer(requests, { who: "anna" })));
    const afterAsked = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
    expect(afterAsked.remote.sharePhase).toBe("NotSharing");
    expect(page.getByRole("button", { name: /Stop Sharing/i }).query()).toBeNull();

    const blockedCmd = JSON.stringify({
      type: "screenMsg",
      requestId: "suite-b-blocked",
      who: "anna",
      msg: { kind: "Tap", targetViewportEpoch: afterAsked.remote.viewportEpoch, target: "PlainTarget" },
      x: 50,
      y: 50,
    });
    expect(await companion.session.publishControlData(blockedCmd)).toBe(true);
    await expect.poll(() => companion.inbox.acks.length).toBeGreaterThanOrEqual(1);
    expect(companion.inbox.acks[0]).toMatchObject({
      requestId: "suite-b-blocked",
      status: "Rejected",
      error: "remote_control_disabled",
    });

    await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.hangUp())));
    const afterHangup = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
    expect(afterHangup.remote.phase).toBe("Ended");
  });

  // spec/shared/calling.md, "Story: Help on the screen during a call"; spec/shared/calling.md, "Story: Stop sharing at once and keep talking"
  it("Suite C: Both flags ON full-tablet SFU remote-control matrix", async () => {
    const pair = await startBrowserSfuPair("grace-browser-suite-c");
    const { liveCall } = pair;
    const controlledCall = {
      ...liveCallWithAnna,
      sharePhase: "Sharing" as const,
      viewers: ["anna"],
      controller: "anna",
      steppedUp: ["anna"],
    };
    const native = nativeInjection();
    const { actions: nativeActions, screenCapture } = native;
    const runtime = ManagedRuntime.make(
      application(undefined, undefined, {
        native: false,
        care: {
          videoCallingEnabled: true,
          remoteControlEnabled: true,
          liveCall,
          call: controlledCall,
          screenCapture,
        },
      }),
    );
    await mount(runtime);

    const tracker: MatrixTracker = {
      buttonClicks: 0,
      linkClicks: 0,
      longPressCount: 0,
      dragMoves: 0,
      dragEnded: false,
      inputValue: "",
      textareaValue: "",
      formSubmits: 0,
      escapeCount: 0,
      contentEditableText: "",
      contentEditableInputs: 0,
    };
    const surfaceHost = document.body.appendChild(document.createElement("div"));
    const surfaceRoot = createRoot(surfaceHost);
    onTestFinished(async () => {
      await act(() => Promise.resolve(surfaceRoot.unmount()));
      surfaceHost.remove();
    });
    await act(() => Promise.resolve(surfaceRoot.render(<RemoteMatrixSurface tracker={tracker} />)));
    await expect.element(page.getByRole("button", { name: "Stop Sharing" })).toBeVisible();

    const companion = await connectBothBrowserSfuPeers(pair, true);

    const sendAndWaitAck = helperSends(companion, async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (c) => c.snapshot()))).remote.viewportEpoch);

    const btn = document.querySelector<HTMLElement>('[data-testid="sfu-btn"]')!;
    const link = document.querySelector<HTMLElement>('[data-testid="sfu-link"]')!;
    const dragPad = document.querySelector<HTMLElement>('[data-testid="sfu-drag-pad"]')!;
    const inputEl = document.querySelector<HTMLInputElement>('[data-testid="sfu-input"]')!;
    const areaEl = document.querySelector<HTMLTextAreaElement>('[data-testid="sfu-textarea"]')!;
    const passEl = document.querySelector<HTMLInputElement>('[data-testid="sfu-password"]')!;
    const editableEl = document.querySelector<HTMLElement>('[data-testid="sfu-editable"]')!;
    const scrollerEl = document.querySelector<HTMLElement>('[data-testid="sfu-scroller"]')!;
    const stopPillEl = document.querySelector<HTMLElement>('[data-safe-zone]')!;

    const btnPt = percentCenter(btn);
    const pointAck = await sendAndWaitAck("m-point", { msg: { kind: "Point" }, x: btnPt.x, y: btnPt.y });
    expect(pointAck.status).toBe("Applied");
    const afterPoint = await runtime.runPromise(Effect.flatMap(CarePlatform, (c) => c.snapshot()));
    expect(afterPoint.remotePointer).toMatchObject({ who: "anna" });

    const tapAck = await sendAndWaitAck("m-tap-btn", { msg: { kind: "Tap" }, x: btnPt.x, y: btnPt.y });
    expect(tapAck.status).toBe("Applied");
    expect(tracker.buttonClicks).toBe(1);
    await expect.element(page.getByText("Tap target 1")).toBeVisible();
    expect(nativeActions).toEqual([]);

    native.session.active = true;
    const nativeTapAck = await sendAndWaitAck("m-native-tap", { msg: { kind: "Tap" }, x: btnPt.x, y: btnPt.y });
    expect(nativeTapAck.status).toBe("Applied");
    expect(nativeActions.map((action) => action.kind)).toEqual(["tap"]);
    expect(nativeActions[0]).toMatchObject({ normalized: true, x: btnPt.x, y: btnPt.y });
    expect(tracker.buttonClicks).toBe(1);
    const fieldPt = percentCenter(inputEl);
    const nativeTypeAck = await sendAndWaitAck("m-native-type", { msg: { kind: "TypeText" }, x: fieldPt.x, y: fieldPt.y, text: "Hi" });
    expect(nativeTypeAck.status).toBe("Applied");
    expect(document.activeElement).toBe(inputEl);
    expect(inputEl.value).toBe("");
    await act(() => Promise.resolve(passEl.focus()));
    const nativeSecretAck = await sendAndWaitAck("m-native-secret", { msg: { kind: "TypeText" }, x: btnPt.x, y: btnPt.y, text: "top-secret" });
    expect(nativeSecretAck.status).toBe("Rejected");
    expect(nativeActions.map((action) => action.kind)).toEqual(["tap", "typeText"]);
    await act(() => Promise.resolve(passEl.blur()));
    const connectPt = percentCenter(document.querySelector('[data-testid="sfu-connect"]')!);
    for (const text of ["anna@example.com\n", "\t ", "\t\n", "\n\n"]) {
      expect(await sendAndWaitAck(`m-native-connect-${JSON.stringify(text)}`, { msg: { kind: "TypeText" }, ...connectPt, text })).toMatchObject({ status: "Rejected", error: "target_not_actionable" });
    }
    expect(nativeActions.map((action) => action.kind)).toEqual(["tap", "typeText"]);
    expect(await sendAndWaitAck("m-native-connect", { msg: { kind: "TypeText" }, ...connectPt, text: "anna@example.com" })).toMatchObject({ status: "Applied" });
    expect(nativeActions.map((action) => action.kind)).toEqual(["tap", "typeText", "typeText"]);
    native.session.busy = true;
    expect(await sendAndWaitAck("m-native-busy", { msg: { kind: "Tap" }, x: btnPt.x, y: btnPt.y })).toMatchObject({ status: "Rejected", error: "busy" });
    native.session.busy = false;
    native.session.active = false;

    const linkPt = percentCenter(link);
    const linkAck = await sendAndWaitAck("m-tap-link", { msg: { kind: "Tap" }, x: linkPt.x, y: linkPt.y });
    expect(linkAck.status).toBe("Applied");
    expect(tracker.linkClicks).toBe(1);

    const longPressAck = await sendAndWaitAck("m-longpress", { msg: { kind: "LongPress" }, x: btnPt.x, y: btnPt.y });
    expect(longPressAck.status).toBe("Applied");
    expect(tracker.longPressCount).toBe(1);

    const dragBox = dragPad.getBoundingClientRect();
    const dragFromX = ((dragBox.left + 16) / window.innerWidth) * 100;
    const dragToX = ((dragBox.right - 16) / window.innerWidth) * 100;
    const dragY = ((dragBox.top + dragBox.height / 2) / window.innerHeight) * 100;
    const dragAck = await sendAndWaitAck("m-drag", { msg: { kind: "Drag" }, x: dragFromX, y: dragY, toX: dragToX, toY: dragY });
    expect(dragAck.status).toBe("Applied");
    expect(tracker.dragMoves).toBeGreaterThanOrEqual(2);
    expect(tracker.dragEnded).toBe(true);

    const scrollPt = percentCenter(scrollerEl);
    const scrollAck = await sendAndWaitAck("m-scroll", { msg: { kind: "Scroll" }, x: scrollPt.x, y: scrollPt.y, dy: 220 });
    expect(scrollAck.status).toBe("Applied");
    expect(scrollerEl.scrollTop).toBeGreaterThanOrEqual(180);

    const inputPt = percentCenter(inputEl);
    const typeInputAck = await sendAndWaitAck("m-type-input", { msg: { kind: "TypeText" }, x: inputPt.x, y: inputPt.y, text: "Hello!" });
    expect(typeInputAck.status).toBe("Applied");
    expect(inputEl.value).toBe("Hello!");
    expect(tracker.inputValue).toBe("Hello!");

    const bsAck = await sendAndWaitAck("m-key-backspace", { msg: { kind: "PressKey" }, x: inputPt.x, y: inputPt.y, key: "Backspace" });
    expect(bsAck.status).toBe("Applied");
    expect(inputEl.value).toBe("Hello");
    expect(tracker.inputValue).toBe("Hello");

    const enterAck = await sendAndWaitAck("m-key-enter", { msg: { kind: "PressKey" }, x: inputPt.x, y: inputPt.y, key: "Enter" });
    expect(enterAck.status).toBe("Applied");
    expect(tracker.formSubmits).toBe(1);

    const escAck = await sendAndWaitAck("m-key-escape", { msg: { kind: "PressKey" }, x: inputPt.x, y: inputPt.y, key: "Escape" });
    expect(escAck.status).toBe("Applied");
    expect(tracker.escapeCount).toBe(1);

    const tabAck = await sendAndWaitAck("m-key-tab", { msg: { kind: "PressKey" }, x: inputPt.x, y: inputPt.y, key: "Tab" });
    expect(tabAck.status).toBe("Applied");
    expect(document.activeElement).toBe(areaEl);

    const areaPt = percentCenter(areaEl);
    const typeAreaAck = await sendAndWaitAck("m-type-area", { msg: { kind: "TypeText" }, x: areaPt.x, y: areaPt.y, text: "Notes line" });
    expect(typeAreaAck.status).toBe("Applied");
    expect(areaEl.value).toBe("Notes line");
    expect(tracker.textareaValue).toBe("Notes line");

    const editablePt = percentCenter(editableEl);
    const typeEditableAck = await sendAndWaitAck("m-type-ce", { msg: { kind: "TypeText" }, x: editablePt.x, y: editablePt.y, text: "Editable note" });
    expect(typeEditableAck.status).toBe("Applied");
    expect(editableEl.textContent).toContain("Editable note");
    expect(tracker.contentEditableInputs).toBeGreaterThanOrEqual(1);

    const passPt = percentCenter(passEl);
    const secretAck = await sendAndWaitAck("m-secret-blocked", { msg: { kind: "TypeText" }, x: passPt.x, y: passPt.y, text: "top-secret" });
    expect(secretAck.status).toBe("Rejected");
    expect(passEl.value).toBe("");

    await expect.poll(() => companion.inbox.viewports.length).toBeGreaterThanOrEqual(1);
    const latestViewport = companion.inbox.viewports.at(-1)!;
    expect(latestViewport).toMatchObject({ type: "viewportSync", protectedScreen: false });

    await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (ws) =>
      ws.send({ type: "visit", destination: "Calendar" }, sentBy("Person")),
    )));
    expect((await runtime.runPromise(Effect.flatMap(Workspaces, (ws) => ws.get()))).device.surface).toBe("Calendar");

    let backEvents = 0;
    const onBack = () => {
      backEvents += 1;
    };
    window.addEventListener("hardware-back", onBack);
    onTestFinished(() => window.removeEventListener("hardware-back", onBack));

    const navBackAck = await sendAndWaitAck("m-nav-back", { msg: { kind: "Navigate" }, x: 0, y: 0, nav: "Back" });
    expect(navBackAck.status).toBe("Applied");
    expect(backEvents).toBeGreaterThanOrEqual(1);

    const navHomeAck = await sendAndWaitAck("m-nav-home", { msg: { kind: "Navigate" }, x: 0, y: 0, nav: "Home" });
    expect(navHomeAck.status).toBe("Applied");
    await expect.poll(async () => (await runtime.runPromise(Effect.flatMap(Workspaces, (ws) => ws.get()))).device.surface).toBe("Home");

    const stopPt = percentCenter(stopPillEl);
    const safeZoneAck = await sendAndWaitAck("m-safe-zone", { msg: { kind: "Tap" }, x: stopPt.x, y: stopPt.y });
    expect(safeZoneAck.status).toBe("SafeZoneBlocked");

    await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (ws) =>
      ws.send({ type: "visit", destination: "Passwords" }, sentBy("Person")),
    )));
    await expect.poll(async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (c) => c.snapshot()))).remote.videoRedacted).toBe(true);
    await expect.poll(() => companion.inbox.viewports.some((vp) => vp.protectedScreen === true)).toBe(true);

    const clicksBeforeProtected = tracker.buttonClicks;
    const protectedAck = await sendAndWaitAck("m-protected", { msg: { kind: "Tap" }, x: btnPt.x, y: btnPt.y });
    expect(protectedAck.status).toBe("ProtectedPaused");
    expect(tracker.buttonClicks).toBe(clicksBeforeProtected);

    await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (ws) =>
      ws.send({ type: "visit", destination: "Home" }, sentBy("Person")),
    )));
    await expect.poll(async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (c) => c.snapshot()))).remote.videoRedacted).toBe(false);

    expect(
      await companion.session.publishControlData(JSON.stringify({ type: "killSwitch", who: "anna", reason: "helper_stop" })),
    ).toBe(true);
    await expect.poll(async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (c) => c.snapshot()))).remote.sharePhase).toBe("NotSharing");
    const afterKill = await runtime.runPromise(Effect.flatMap(CarePlatform, (c) => c.snapshot()));
    expect(afterKill.remote.phase).toBe("Live");
    expect(afterKill.remote.lastKillTeardownMs).toBeLessThan(150);
  });

  // spec/shared/calling.md, "Story: Help on the screen during a call"; spec/shared/calling.md, "A helper's tap on a button only Margaret may press shows as a point and is never dispatched"; spec/shared/calling.md, "Remote input into a password, card-number or security-code field on a website is always dropped"; spec/app/handoffs.md, "Story: Keep my private screens to myself while I share my screen"
  it("Suite D: a helper in control points at Book ride and Place order and never presses them, and neither sees nor taps the file picker", async () => {
    const pair = await startBrowserSfuPair("grace-browser-suite-d");
    const native = nativeInjection();
    const shop = "https://shop.example/checkout";
    const site: { focused: keyof typeof shopControls | undefined; readable: boolean; readyState: string; orderLifted: number; farLifted: number; answered: () => void; routed: Promise<void> } =
      { focused: undefined, readable: true, readyState: "complete", orderLifted: 0, farLifted: 0, answered: () => undefined, routed: Promise.resolve() };
    const layer = () => runtime.runSync(Effect.flatMap(Effect.service(PageLayers), (m) => m.get()));
    const pageRect = () => layer().page;
    const website = androidPagePluginAtItsBoundary({
      answerFileChooser: ({ open }) => {
        if (open) native.filePicker(true);
        return Promise.resolve();
      },
      setOcclusionRects: () => site.routed,
      controlPage: () => {
        if (!site.readable) return Promise.reject(new Error("The page did not answer"));
        const { width, height } = pageRect();
        const answer = Promise.resolve({
          documentId: "checkout",
          frameScope: "main" as const,
          result: {
            snapshotId: "checkout-1", url: shop, complete: true, readyState: site.readyState, title: "Checkout", text: "Your basket",
            viewport: { width, height, scale: 1, offsetLeft: 0, offsetTop: 0 },
            childFrames: [{ index: 1, read: false, reason: "other-origin", origin: "https://pay.example", bounds: shopPayFrame }],
            blockers: [],
            elements: Object.values(shopControls).map((control) => ({ href: null, inViewport: true, ...control, bounds: { ...control.bounds, y: control.bounds.y - (control.id === "order" ? site.orderLifted : control.id === "buyAgain" ? site.farLifted : 0) }, focused: control.id === site.focused })),
          },
        });
        site.answered();
        return answer;
      },
    });
    const runtime = ManagedRuntime.make(application(website.plugin, undefined, {
      native: false,
      privateView: native.privateView,
      care: seededCareBoundary(undefined, {
        videoCallingEnabled: true,
        remoteControlEnabled: true,
        liveCall: pair.liveCall,
        call: { ...liveCallWithAnna, sharePhase: "Sharing", viewers: ["anna"], controller: "anna", steppedUp: ["anna"] },
        screenCapture: native.screenCapture,
      }),
    }));
    await mount(runtime);
    await setTabletOnline(runtime, true);
    const companion = await connectBothBrowserSfuPeers(pair, true);
    const send = helperSends(companion, async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (c) => c.snapshot()))).remote.viewportEpoch);
    const visit = (destination: "Rides" | "Browser") => act(() => runtime.runPromise(Effect.flatMap(Workspaces, (ws) =>
      ws.send({ type: "visit", destination }, sentBy("Person")))));
    const press = (locator: ReturnType<typeof page.getByRole>) => act(() => Promise.resolve((locator.element() as HTMLElement).click()));
    const ridePhases = async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (c) => c.snapshot()))).rides.rides.map((ride) => ride.phase);

    await visit("Rides");
    await expect.element(page.getByRole("button", { name: "Check price" }).first()).toBeVisible();
    await press(page.getByRole("button", { name: "Check price" }).first());
    const book = page.getByRole("button", { name: "Book ride", exact: true });
    await expect.element(book).toBeEnabled();
    const bookPt = percentCenter(book.element());
    expect(await send("d-book-ride", { msg: { kind: "Tap" }, ...bookPt })).toMatchObject({ status: "Rejected", error: "target_not_actionable" });
    native.session.active = true;
    expect(await send("d-book-ride-native", { msg: { kind: "Tap" }, ...bookPt })).toMatchObject({ status: "Rejected", error: "target_not_actionable" });
    expect((await runtime.runPromise(Effect.flatMap(CarePlatform, (c) => c.snapshot()))).remotePointer).toMatchObject({ who: "anna" });
    expect(native.actions).toEqual([]);
    expect(await ridePhases()).toEqual(["Quoted"]);
    await expect.element(book).toBeVisible();

    await visit("Browser");
    await act(() => userEvent.fill(page.getByRole("textbox", { name: "Address" }), shop));
    await press(page.getByRole("button", { name: "Go", exact: true }));
    website.started(shop);
    website.finished(shop);
    await expect.poll(() => runtime.runSync(Effect.flatMap(Effect.service(PageLayers), (m) => m.get())).shown).toBe(true);
    await act(() => Promise.resolve((document.activeElement as HTMLElement | null)?.blur()));
    const onSite = (bounds: { readonly x: number; readonly y: number; readonly width: number; readonly height: number }) => {
      const placed = pageRect();
      return {
        x: ((placed.x + bounds.x + bounds.width / 2) / window.innerWidth) * 100,
        y: ((placed.y + bounds.y + bounds.height / 2) / window.innerHeight) * 100,
      };
    };

    const load = () => runtime.runSync(Effect.flatMap(Workspaces, (ws) => ws.get())).browser.tabs[0]?.load;
    const orderCentre = () => {
      const { x, y } = onSite(shopControls.order.bounds);
      return { x: (x / 100) * window.innerWidth, y: (y / 100) * window.innerHeight };
    };
    const graceDrawsOverOrder = () => Array.from(document.querySelectorAll("[data-settled]"), (drawn) => drawn.getBoundingClientRect()).some((rect) => covers(rect, orderCentre()));
    await expect.poll(() => load() === "Loaded" && !graceDrawsOverOrder()).toBe(true);

    for (const kind of ["Tap", "LongPress"]) {
      expect(await send(`d-order-${kind}`, { msg: { kind }, ...onSite(shopControls.order.bounds) })).toMatchObject({ status: "Rejected", error: "target_not_actionable" });
    }
    expect(await send("d-pay-frame", { msg: { kind: "Tap" }, ...onSite(shopPayFrame) })).toMatchObject({ status: "Rejected", error: "target_not_actionable" });
    expect(await send("d-card-tap", { msg: { kind: "TypeText" }, ...onSite(shopControls.card.bounds), text: "4242" })).toMatchObject({ status: "Rejected", error: "RejectedSecretField" });
    site.focused = "card";
    expect(await send("d-card-key", { msg: { kind: "PressKey" }, x: 0, y: 0, key: "Backspace" })).toMatchObject({ status: "Rejected", error: "RejectedSecretField" });
    site.focused = "search";
    expect(await send("d-search-card", { msg: { kind: "TypeText" }, ...onSite(shopControls.card.bounds), text: "4242" })).toMatchObject({ status: "Rejected", error: "RejectedSecretField" });
    expect(native.actions).toEqual([]);

    const orderIsWithGrace = () => layer().routed.some((rect) => covers(rect, orderCentre()));
    const settled = () => expect.poll(() => layer().routingReady && !layer().pending && !orderIsWithGrace()).toBe(true);
    const refused = { status: "Rejected", error: "target_not_actionable" };
    await settled();

    await press(page.getByRole("button", { name: "Add to Home", exact: true }));
    await expect.poll(orderIsWithGrace).toBe(true);
    const routing = Promise.withResolvers<void>();
    site.routed = routing.promise;
    await press(page.getByRole("button", { name: "Cancel", exact: true }));
    await expect.poll(() => layer().pending).toBe(true);
    expect(orderIsWithGrace()).toBe(true);
    for (const kind of ["Tap", "LongPress"]) {
      expect(await send(`d-order-uncovered-${kind}`, { msg: { kind }, ...onSite(shopControls.order.bounds) })).toMatchObject(refused);
    }
    routing.resolve();
    await settled();

    const opensPage = (url: string) => () => {
      if (!site.readable) return;
      site.readable = false;
      website.started(url);
    };
    const showsPage = async (url: string) => {
      website.finished(url);
      site.readable = true;
      await expect.poll(load).toBe("Loaded");
    };
    site.answered = opensPage(`${shop}/2`);
    expect(await send("d-replaced-while-read", { msg: { kind: "Tap" }, ...onSite(shopControls.about.bounds) })).toMatchObject(refused);
    site.answered = () => undefined;
    await expect.poll(load).toBe("Loading");
    site.readable = true;
    expect(await send("d-still-loading", { msg: { kind: "Tap" }, ...onSite(shopControls.about.bounds) })).toMatchObject(refused);
    await showsPage(`${shop}/2`);

    native.session.asked = opensPage(`${shop}/3`);
    expect(await send("d-replaced-before-press", { msg: { kind: "Tap" }, ...onSite(shopControls.about.bounds) })).toMatchObject(refused);
    native.session.asked = () => undefined;
    await showsPage(`${shop}/3`);

    native.session.asked = () => { site.orderLifted = 60; };
    expect(await send("d-order-moving-before-press", { msg: { kind: "Tap" }, ...onSite(shopControls.about.bounds) })).toMatchObject(refused);
    native.session.asked = () => undefined;
    site.orderLifted = 0;

    site.readyState = "interactive";
    expect(await send("d-half-read", { msg: { kind: "Tap" }, ...onSite(shopControls.about.bounds) })).toMatchObject(refused);
    site.readyState = "complete";

    const area = document.querySelector<HTMLElement>("[data-page-area]")!;
    const before = pageRect();
    site.answered = () => { area.style.top = "60px"; };
    expect(await send("d-moved-while-read", { msg: { kind: "Tap" }, ...onSite(shopControls.about.bounds) })).toMatchObject(refused);
    site.answered = () => undefined;
    area.style.top = "";
    await expect.poll(pageRect).toEqual(before);
    await settled();
    expect(native.actions).toEqual([]);

    const aboutPt = onSite(shopControls.about.bounds);
    expect(await send("d-about", { msg: { kind: "Tap" }, ...aboutPt })).toMatchObject({ status: "Applied" });
    expect(native.actions).toHaveLength(1);
    expect(native.actions[0]).toMatchObject({ kind: "tap", normalized: true, x: aboutPt.x, y: aboutPt.y });
    expect(await send("d-search", { msg: { kind: "TypeText" }, ...onSite(shopControls.search.bounds), text: "lamp" })).toMatchObject({ status: "Applied" });
    expect(native.actions.map((action) => action.kind)).toEqual(["tap", "typeText"]);

    site.focused = "note";
    for (const text of ["\t ", "\t\n", "\n\n", "Thank you\n"]) {
      expect(await send(`d-note-${JSON.stringify(text)}`, { msg: { kind: "TypeText" }, ...onSite(shopControls.note.bounds), text })).toMatchObject(refused);
    }
    expect(await send("d-note-enter", { msg: { kind: "PressKey" }, x: 0, y: 0, key: "Enter" })).toMatchObject(refused);
    site.focused = "chat";
    expect(await send("d-chat-enter", { msg: { kind: "PressKey" }, x: 0, y: 0, key: "Enter" })).toMatchObject(refused);
    expect(await send("d-chat-newline", { msg: { kind: "TypeText" }, ...onSite(shopControls.chat.bounds), text: "hi\n" })).toMatchObject(refused);
    site.focused = undefined;
    expect(await send("d-enter-unseen", { msg: { kind: "PressKey" }, x: 0, y: 0, key: "Enter" })).toMatchObject(refused);
    expect(await send("d-pay-frame-nudge", { msg: { kind: "Scroll" }, ...onSite(shopPayFrame), dy: 2 })).toMatchObject(refused);
    expect(native.actions).toHaveLength(2);

    site.focused = "chat";
    expect(await send("d-chat", { msg: { kind: "TypeText" }, ...onSite(shopControls.chat.bounds), text: "hi" })).toMatchObject({ status: "Applied" });
    for (const focused of ["search", "about"] as const) {
      site.focused = focused;
      expect(await send(`d-${focused}-enter`, { msg: { kind: "PressKey" }, x: 0, y: 0, key: "Enter" })).toMatchObject({ status: "Applied" });
    }
    native.session.asked = () => { site.orderLifted += 12; };
    for (const turn of ["first", "second"]) {
      expect(await send(`d-scroll-${turn}`, { msg: { kind: "Scroll" }, ...aboutPt, dy: 200 })).toMatchObject({ status: "Applied" });
    }
    site.orderLifted = 0;
    native.session.asked = () => { site.farLifted += 12; };
    expect(await send("d-far-button-moving", { msg: { kind: "Tap" }, ...aboutPt })).toMatchObject({ status: "Applied" });
    native.session.asked = () => undefined;
    expect(native.actions.slice(2).map((action) => action.kind)).toEqual(["typeText", "pressKey", "pressKey", "scroll", "scroll", "tap"]);
    native.actions.length = 2;

    website.ask("keyboardChanged", { visible: true, height: 300 });
    await expect.poll(() => layer().keyboard).toBe(300);
    await expect.poll(() => { const { y, height } = pageRect(); return y + height <= window.innerHeight - 300; }).toBe(true);
    const onKeyboard = { x: 60, y: ((window.innerHeight - 150) / window.innerHeight) * 100 };
    for (const kind of ["Tap", "LongPress", "Scroll"]) {
      expect(await send(`d-keyboard-${kind}`, { msg: { kind }, ...onKeyboard, dy: 200 })).toMatchObject(refused);
    }
    expect(await send("d-keyboard-drag", { msg: { kind: "Drag" }, x: onKeyboard.x, y: 30, toX: onKeyboard.x, toY: onKeyboard.y })).toMatchObject(refused);
    expect(native.actions).toHaveLength(2);
    website.ask("keyboardChanged", { visible: false, height: 0 });
    await expect.poll(pageRect).toEqual(before);
    await settled();

    site.readable = false;
    expect(await send("d-unread", { msg: { kind: "Tap" }, ...aboutPt })).toMatchObject({ status: "Rejected", error: "target_not_actionable" });
    expect(native.actions).toHaveLength(2);

    // spec/shared/calling.md, "A protected screen hides itself from viewers and refuses every remote tap and point"
    site.readable = true;
    const call = async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (c) => c.snapshot()))).remote;
    website.ask("fileChooserRequested", { requestId: "d-file", acceptTypes: ["image/*"], acceptTypesComplete: true, multiple: false, capture: false });
    const choose = page.getByRole("button", { name: "Choose a photo", exact: true });
    await expect.element(choose).toBeVisible();
    expect(await send("d-choose", { msg: { kind: "Tap" }, ...percentCenter(choose.element()) })).toMatchObject({ status: "Rejected", error: "target_not_actionable" });
    expect(website.called("answerFileChooser")).toEqual([]);
    expect(await call()).toMatchObject({ screen: "OrdinaryScreen", videoRedacted: false, controller: "anna" });
    await press(choose);
    await expect.poll(call).toMatchObject({ screen: "FilePickerScreen", videoRedacted: true, controller: "senior" });
    expect(website.called("answerFileChooser")).toMatchObject([{ requestId: "d-file", open: true }]);
    await expect.poll(() => native.pauses.at(-1)).toBe(true);
    await expect.poll(() => companion.inbox.viewports.at(-1)?.protectedScreen).toBe(true);
    for (const kind of ["Point", "Tap", "LongPress"]) {
      expect(await send(`d-picker-${kind}`, { msg: { kind }, ...aboutPt })).toMatchObject({ status: "ProtectedPaused", error: "protected_screen" });
    }
    expect(native.actions).toHaveLength(2);
    native.filePicker(false);
    await expect.poll(call).toMatchObject({ screen: "OrdinaryScreen", videoRedacted: false, controller: "senior" });
    await expect.poll(() => native.pauses.at(-1)).toBe(false);
    expect(await send("d-after-picker", { msg: { kind: "Tap" }, ...aboutPt })).toMatchObject({ status: "Rejected" });
    expect(native.actions).toHaveLength(2);

    native.graceInFront(false);
    await expect.poll(call).toMatchObject({ screen: "OtherAppScreen", videoRedacted: true, controller: "senior" });
    await expect.poll(() => native.pauses.at(-1)).toBe(true);
    for (const kind of ["Point", "Tap"]) {
      expect(await send(`d-other-app-${kind}`, { msg: { kind }, ...aboutPt })).toMatchObject({ status: "ProtectedPaused", error: "protected_screen" });
    }
    native.graceInFront(true);
    await expect.poll(call).toMatchObject({ screen: "OrdinaryScreen", videoRedacted: false });
    expect(native.actions).toHaveLength(2);
  });
});
