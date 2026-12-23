// spec/shared/calling.md, "Story: Help on the screen during a call"
import { initialCall, type Call } from "@repo/shared";
import { createLiveCall } from "../src/care/liveCall.ts";
import type { CareBoundary } from "../src/carePlatform.vibe";

export const liveCallWithAnna: Call = {
  callId: 1, videoCallingEnabled: true, remoteControlEnabled: true, configured: true, supportStaffed: false, callable: ["anna", "tom", "ben"], seeScreen: ["anna", "tom"], helpOnScreen: ["anna"], managedPrimary: "", primaryCaregiver: "",
  quietHours: false, ringSilent: false,
  phase: "Live", endReason: "NotEnded", caller: "senior", withWhom: "anna", wantsScreen: false, ringSec: 0, ringDelivered: true,
  people: ["senior", "anna"], joined: ["senior", "anna"], seniorAnswered: true, micOff: [], camOff: [], reconnecting: [], joinAsked: [], lastAddedBy: "", lastAdded: "",
  sharePhase: "NotSharing", shareAskedBy: "", shareWaitSec: 0, countdownLeft: 0, viewers: [], controller: "senior", graceHelpMayTap: false, graceSteps: "NoSteps",
  viewportEpoch: 1, screen: "OrdinaryScreen", videoRedacted: false, steppedUp: [], injectedCount: 0,
  lastCommandStatus: "AcceptedCommand", lastKillTeardownMs: 0, killCount: 0, missedNotified: false, missedFrom: "",
  dedicatedAgentPhoneNumberAssigned: false, sealedCallNote: initialCall.sealedCallNote,
};

export function helperInControl() {
  const acks: Record<string, unknown>[] = [];
  let hear: ((payload: Uint8Array, from?: string) => void) | undefined;
  const connection = { url: "wss://calls.grace.test", roomName: "grace-helper", token: "helper-token" };
  const inner = createLiveCall((options) => {
    hear = options.onControlData;
    options.onStateChange?.("connected");
    return {
      url: connection.url, wsUrl: connection.url, roomName: connection.roomName,
      state: () => "connected",
      attachElements: () => undefined,
      setScreenShareEnabled: () => Promise.resolve(),
      publishControlData: (payload) => {
        const sent = JSON.parse(typeof payload === "string" ? payload : new TextDecoder().decode(payload)) as Record<string, unknown>;
        if (sent.type === "screenAck") acks.push(sent);
        return Promise.resolve(true);
      },
      getRemoteTracks: () => [],
      disconnect: () => undefined,
    };
  });
  const care: CareBoundary = {
    videoCallingEnabled: true, remoteControlEnabled: true, pollIntervalMs: 0,
    liveCall: { ...inner, reconcile: (wanted) => inner.reconcile({ ...wanted, connection }) },
    call: { ...liveCallWithAnna, sharePhase: "Sharing", viewers: ["anna"], controller: "anna", steppedUp: ["anna"] },
  };
  return {
    care, acks,
    taps: (requestId: string, element: Element, targetViewportEpoch: number) => {
      const box = element.getBoundingClientRect();
      hear?.(new TextEncoder().encode(JSON.stringify({
        type: "screenMsg", requestId, who: "anna", msg: { kind: "Tap", targetViewportEpoch, target: "PlainTarget" },
        x: ((box.left + box.width / 2) / window.innerWidth) * 100, y: ((box.top + box.height / 2) / window.innerHeight) * 100,
      })), "anna");
    },
  };
}
