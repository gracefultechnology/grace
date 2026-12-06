import type { Driver, Options } from "../../gen/platform__wellnessAndEnrichment.conformance.ts";
import { readWellnessService, receiveWellnessService, wellnessRhythmLive } from "../../src/wellnessRhythm.vibe";
import { platformDriver, platformWalks } from "./shared/harness.ts";

export const options: Options = {
  ...platformWalks,
  receipts: {
    offerProactiveCheckIn: ["wellness-checkin-offer"],
    openModule: ["wellness-module-open"],
    blockUnapprovedInjection: ["wellness-layout-block"],
  },
};

export const driver: Driver & AsyncDisposable = platformDriver({
  layer: wellnessRhythmLive(),
  actors: ["SeniorParticipant", "PrimaryAdmin", "ProactiveScheduler", "ReleaseUpdater"] as const,
  read: readWellnessService,
  receive: receiveWellnessService,
  emitOutput: true,
});
