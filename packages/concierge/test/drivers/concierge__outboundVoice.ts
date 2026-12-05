import { createEffectDriverApp } from "@repo/shared";
import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/concierge__outboundVoice.conformance.ts";
import { outboundVoiceDriverLayer, readOutboundVoiceDriver, receiveOutboundVoiceDriver } from "../../src/receipts.vibe";

export const options: Options = {
  keys: ["household"],
  walks: 20,
  steps: 25,
  receipts: {
    placeOutboundCall: ["voice-dial"],
    bridgeWarmConference: ["voice-bridge"],
    endCall: ["voice-hangup"],
  },
};

export const driver: Driver & AsyncDisposable = effectDriver(
  outboundVoiceDriverLayer,
  createEffectDriverApp({
    actors: ["SeniorOwner", "PrimaryCaregiver", "ConciergeAi", "ConciergeHuman", "CalleeParty", "CarrierSystem"] as const,
    read: readOutboundVoiceDriver,
    receive: receiveOutboundVoiceDriver,
  }),
);
