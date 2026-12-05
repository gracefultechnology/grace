import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/shared__auditLog.conformance.ts";
import { createEffectDriverApp } from "../../src/conformanceStep.ts";
import { auditLogDriverLayer, readAuditLogDriver, receiveAuditLogDriver } from "../../src/receipts.vibe";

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
  auditLogDriverLayer,
  createEffectDriverApp({
    actors: ["AuditSenior", "AuditPrimaryCaregiver", "AuditCaregiver", "AuditConcierge", "AuditEnclaveService"] as const,
    read: readAuditLogDriver,
    receive: receiveAuditLogDriver,
    withOutput: true,
  }),
);
