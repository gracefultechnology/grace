import { platformLive } from "@repo/platform";
import { auditLogLive, createEffectDriverApp } from "@repo/shared";
import { Layer } from "effect";
import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/concierge__homeServices.conformance.ts";
import { homeServicesLive, readHomeServicesService, receiveHomeServicesService } from "../../src/homeServices.vibe";
import { outboundVoicePoolLive } from "../../src/outboundVoice.vibe";
import { makeConciergeProvidersHttpLayer } from "../../src/providers.vibe";

export const options: Options = {
  keys: ["household"],
  walks: 20,
  steps: 25,
  receipts: {
    releaseAddressAndDispatch: ["home-service-dispatch"],
    cancelService: ["home-service-cancel"],
  },
};

export const driver: Driver & AsyncDisposable = effectDriver(
  Layer.provide(
    homeServicesLive(),
    Layer.provideMerge(
      outboundVoicePoolLive(),
      Layer.mergeAll(makeConciergeProvidersHttpLayer(), platformLive(), auditLogLive()),
    ),
  ),
  createEffectDriverApp({
    actors: ["SeniorOwner", "PrimaryCaregiver", "CaregiverEditor", "ConciergeAgent", "ConciergeHuman", "CareCircleRelay"] as const,
    read: readHomeServicesService,
    receive: receiveHomeServicesService,
  }),
);
