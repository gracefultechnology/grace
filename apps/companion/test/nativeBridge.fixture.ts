import type { CaregiverRole, HouseholdSession } from "../src/companionTypes.ts";
import { FULL_HOUSEHOLD_AREAS } from "../src/companionTypes.ts";
import { createCompanionNativeBridge, type CompanionNativeBridge } from "../src/nativePlugins.ts";

/** @throws {never} */
export function connectedAs(role: CaregiverRole): HouseholdSession {
  return {
    kind: "Connected",
    role,
    areas: FULL_HOUSEHOLD_AREAS,
  };
}

/** @throws {never} */
export function permissiveNativeBridge(): CompanionNativeBridge {
  let photoCounter = 0;
  const fallback = createCompanionNativeBridge(false);
  return {
    call: fallback.call,
    vault: {
      verifyDeviceAttestation: () => Promise.resolve({ status: "AttestationVerified", provider: "AppAttest" }),
      authenticateBiometric: () => Promise.resolve({ verified: true, verifiedAtEpochSec: 1 }),
      deriveArgon2Key: () => Promise.resolve({ keyHex: "00".repeat(32) }),
    },
    alerts: {
      setQuietHours: ({ active }) => Promise.resolve({ active }),
      requestPermission: () => Promise.resolve({ granted: true }),
    },
    camera: {
      getPhoto: () => {
        photoCounter += 1;
        return Promise.resolve({ photoRef: `photo-picked-${photoCounter}` });
      },
    },
  };
}

/** @throws {never} */
export function secretOperations(bridge: CompanionNativeBridge): readonly (() => Promise<unknown>)[] {
  return [
    () => bridge.vault.verifyDeviceAttestation(),
    () => bridge.vault.authenticateBiometric({ reason: "test" }),
    () =>
      bridge.vault.deriveArgon2Key({
        passphraseHex: "736563726574",
        nonceHex: "00112233445566778899aabbccddeeff",
        memory: 65536,
        passes: 3,
        parallelism: 4,
      }),
  ];
}
