import { platformLive } from "@repo/platform";
import { auditLogLive, createEffectDriverApp } from "@repo/shared";
import { Layer } from "effect";
import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/concierge__outboundVoice.conformance.ts";
import { outboundVoicePoolLive, readOutboundVoiceService, receiveOutboundVoiceService } from "../../src/outboundVoice.vibe";
import { makeConciergeProvidersHttpLayer } from "../../src/providers.vibe";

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
  Layer.provide(outboundVoicePoolLive(), Layer.mergeAll(makeConciergeProvidersHttpLayer(), platformLive(), auditLogLive())),
  createEffectDriverApp({
    actors: ["SeniorOwner", "PrimaryCaregiver", "ConciergeAi", "ConciergeHuman", "CalleeParty", "CarrierSystem"] as const,
    read: readOutboundVoiceService,
    receive: receiveOutboundVoiceService,
  }),
);
