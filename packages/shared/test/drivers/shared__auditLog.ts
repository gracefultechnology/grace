import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/shared__auditLog.conformance.ts";
import { readAuditLogService, receiveAuditLogService } from "../../src/auditLog.vibe";
import { createEffectDriverApp } from "../../src/conformanceStep.ts";
import { auditLogLive } from "../../src/index.vibe";

export const options: Options = {
  keys: ["household"],
  walks: 20,
  steps: 25,
  receipts: {
    appendAudit: ["audit-worm-append"],
    sealMerkleBatch: ["audit-batch-seal"],
  },
};

export const driver: Driver & AsyncDisposable = effectDriver(
  auditLogLive(),
  createEffectDriverApp({
    actors: ["AuditSenior", "AuditPrimaryCaregiver", "AuditCaregiver", "AuditConcierge", "AuditEnclaveService"] as const,
    read: readAuditLogService,
    receive: receiveAuditLogService,
    withOutput: true,
  }),
);
