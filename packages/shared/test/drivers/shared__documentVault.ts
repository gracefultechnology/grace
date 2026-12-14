import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/shared__documentVault.conformance.ts";
import { createEffectDriverApp } from "../../src/conformanceStep.ts";
import { documentVaultLive, readDocumentVaultService, receiveDocumentVaultService } from "../../src/documentVault.vibe";

export const options: Options = {
  keys: ["household"],
  walks: 20,
  steps: 25,
  receipts: {
    ingestDocument: ["doc-visibility-change"],
    verifyExtraction: ["doc-visibility-change"],
    updateScopes: ["doc-visibility-change"],
    grantStepUpLease: ["doc-visibility-change"],
  },
};

export const driver: Driver & AsyncDisposable = effectDriver(
  documentVaultLive(),
  createEffectDriverApp({
    actors: ["DocSenior", "DocPrimaryCaregiver", "DocCaregiverEditor", "DocConciergeAgent", "DocEnclavePipeline"] as const,
    read: readDocumentVaultService,
    receive: receiveDocumentVaultService,
  }),
);
