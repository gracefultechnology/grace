import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/shared__calling.conformance.ts";
import { createEffectDriverApp } from "../../src/conformanceStep.ts";
import { callingDriverLayer, readCallingDriver, receiveCallingDriver } from "../../src/receipts.vibe";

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
  callingDriverLayer,
  createEffectDriverApp({
    actors: ["Tablet", "Phone", "SupportDesk", "CallServer", "GraceAgent"] as const,
    read: readCallingDriver,
    receive: receiveCallingDriver,
    withOutput: true,
  }),
);
