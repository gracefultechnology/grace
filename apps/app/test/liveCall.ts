// spec/shared/calling.md, "Story: Help on the screen during a call"
import { initialCall, type Call } from "@repo/shared";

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
