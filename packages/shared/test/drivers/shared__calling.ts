import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/shared__calling.conformance.ts";
import { callingLive, readCallingService, receiveCallingService } from "../../src/calling.vibe";
import { createEffectDriverApp } from "../../src/conformanceStep.ts";

export const options: Options = {
  keys: ["household"],
  walks: 20,
  steps: 25,
  receipts: {
    placeCall: ["call-ring-connect"],
    answerCall: ["call-ring-connect"],
    startSharing: ["call-ring-connect"],
    stopSharing: ["call-ring-connect"],
  },
};

export const driver: Driver & AsyncDisposable = effectDriver(
  callingLive(),
  createEffectDriverApp({
    actors: ["Tablet", "Phone", "SupportDesk", "CallServer", "GraceAgent"] as const,
    read: readCallingService,
    receive: receiveCallingService,
    withOutput: true,
  }),
);
