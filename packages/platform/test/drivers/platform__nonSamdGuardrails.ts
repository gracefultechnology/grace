import type { Driver, Options } from "../../gen/platform__nonSamdGuardrails.conformance.ts";
import { nonSamdGuardrailLive, readNonSamdService, receiveNonSamdService } from "../../src/nonSamdGuardrail.vibe";
import { platformDriver, platformWalks } from "./shared/harness.ts";

export const options: Options = {
  ...platformWalks,
  receipts: {
    blockForbiddenOutput: ["non-samd-block"],
    exportB2bQuestionnaire: ["non-samd-b2b-export"],
  },
};

export const driver: Driver & AsyncDisposable = platformDriver({
  layer: nonSamdGuardrailLive(),
  actors: ["GraceRuntime", "B2bProgramAdmin"] as const,
  read: readNonSamdService,
  receive: receiveNonSamdService,
  emitOutput: true,
});
