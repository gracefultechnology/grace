import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/shared__vaultCrypto.conformance.ts";
import { createEffectDriverApp } from "../../src/conformanceStep.ts";
import { vaultCryptoLive } from "../../src/index.vibe";
import { readVaultCryptoService, receiveVaultCryptoService } from "../../src/vaultCrypto.vibe";

export const options: Options = {
  keys: ["household"],
  walks: 20,
  steps: 25,
  receipts: {
    grantMemberKey: ["vault-envelope-commit"],
    storeVaultItem: ["vault-envelope-commit"],
    revokeMemberAndRotateEpoch: ["vault-envelope-commit"],
    completeExecutorRecovery: ["vault-envelope-commit"],
  },
};

export const driver: Driver & AsyncDisposable = effectDriver(
  vaultCryptoLive(),
  createEffectDriverApp({
    actors: [
      "VaultSenior",
      "VaultPrimaryCaregiver",
      "VaultCaregiverEditor",
      "VaultCareHelper",
      "VaultFamilyMember",
      "VaultExecutor",
      "VaultConcierge",
      "VaultEnclave",
    ] as const,
    read: readVaultCryptoService,
    receive: receiveVaultCryptoService,
    withOutput: true,
  }),
);
