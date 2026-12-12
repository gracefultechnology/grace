import { createEffectDriverApp } from "@repo/shared";
import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/concierge__orchestration.conformance.ts";
import { orchestrationDriverLayer, readOrchestrationDriver, receiveOrchestrationDriver } from "../../src/receipts.vibe";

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
  orchestrationDriverLayer,
  createEffectDriverApp({
    actors: ["SeniorOwner", "PrimaryCaregiver", "CaregiverEditor", "ConciergeAi", "ConciergeHuman", "ProviderObserver"] as const,
    read: readOrchestrationDriver,
    receive: receiveOrchestrationDriver,
    withOutput: true,
  }),
);
