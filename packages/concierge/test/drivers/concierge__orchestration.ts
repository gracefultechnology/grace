import { auditLogLive, createEffectDriverApp } from "@repo/shared";
import { Layer } from "effect";
import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/concierge__orchestration.conformance.ts";
import { conciergeOrchestratorLive, readOrchestrationService, receiveOrchestrationService } from "../../src/orchestration.vibe";

export const options: Options = {
  keys: ["household"],
  walks: 20,
  steps: 25,
  receipts: {
    submitApprovedTask: ["concierge-task-submit"],
    escalateToHuman: ["concierge-human-escalate"],
  },
};

export const driver: Driver & AsyncDisposable = effectDriver(
  Layer.provide(conciergeOrchestratorLive(), auditLogLive()),
  createEffectDriverApp({
    actors: ["SeniorOwner", "PrimaryCaregiver", "CaregiverEditor", "ConciergeAi", "ConciergeHuman", "ProviderObserver"] as const,
    read: readOrchestrationService,
    receive: receiveOrchestrationService,
    withOutput: true,
  }),
);
