import type { Driver, Options } from "../../gen/platform__wellnessAndEnrichment.conformance.ts";
import { readWellnessDriver, receiveWellnessDriver, wellnessDriverLayer } from "../../src/receipts.vibe";
import { platformDriver, platformWalks } from "./shared/harness.ts";

export const options: Options = {
  ...platformWalks,
  receipts: {
    offerProactiveCheckIn: ["wellness-checkin"],
    blockUnapprovedInjection: ["layout-lock-block"],
  },
};

export const driver: Driver & AsyncDisposable = platformDriver({
  layer: wellnessDriverLayer,
  actors: ["SeniorParticipant", "PrimaryAdmin", "ProactiveScheduler", "ReleaseUpdater"] as const,
  read: readWellnessDriver,
  receive: receiveWellnessDriver,
  emitOutput: true,
});
