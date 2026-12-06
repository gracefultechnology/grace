import { createEffectDriverApp } from "@repo/shared";
import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/concierge__humanDesk.conformance.ts";
import { humanDeskDriverLayer, readHumanDeskDriver, receiveHumanDeskDriver } from "../../src/receipts.vibe";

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
  humanDeskDriverLayer,
  createEffectDriverApp({
    actors: ["ConciergeAgent", "IdentityProvider", "TicketRouter"] as const,
    read: readHumanDeskDriver,
    receive: receiveHumanDeskDriver,
  }),
);
