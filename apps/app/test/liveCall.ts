// spec/shared/calling.md, "Story: Help on the screen during a call"
import type { Call } from "@repo/shared";

export const liveCallWithAnna: Call = {
  callId: 1, callable: ["anna", "tom", "ben"], seeScreen: ["anna", "tom"], helpOnScreen: ["anna"], managedPrimary: "",
  phase: "Live", endReason: "NotEnded", caller: "senior", wantsScreen: false, ringSec: 0,
  people: ["senior", "anna"], joined: ["senior", "anna"], seniorAnswered: true, micOff: [], camOff: [], reconnecting: [],
  sharePhase: "NotSharing", shareAskedBy: "", shareWaitSec: 0, countdownLeft: 0, viewers: [], controller: "senior",
  viewportEpoch: 1, screen: "OrdinaryScreen", videoRedacted: false, steppedUp: [], injectedCount: 0,
  lastCommandStatus: "AcceptedCommand", lastKillTeardownMs: 0, killCount: 0, missedNotified: false,
  dedicatedAgentPhoneNumberAssigned: false, sealedCallNote: "",
};
