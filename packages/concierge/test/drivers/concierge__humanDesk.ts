import { auditLogLive, createEffectDriverApp } from "@repo/shared";
import { Layer } from "effect";
import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/concierge__humanDesk.conformance.ts";
import { humanDeskLive, readHumanDeskService, receiveHumanDeskService } from "../../src/humanDesk.vibe";

export const options: Options = {
  keys: ["household"],
  walks: 20,
  steps: 25,
  receipts: {
    grantJitTaskContext: ["human-desk-jit-grant"],
    closeTicket: ["human-desk-ticket-close"],
  },
};

export const driver: Driver & AsyncDisposable = effectDriver(
  Layer.provide(humanDeskLive(), auditLogLive()),
  createEffectDriverApp({
    actors: ["ConciergeAgent", "IdentityProvider", "TicketRouter"] as const,
    read: readHumanDeskService,
    receive: receiveHumanDeskService,
  }),
);
