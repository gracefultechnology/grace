import type { CaregiverRole, HouseholdSession } from "../src/companionTypes.ts";
import type { CompanionNativeBridge } from "../src/nativePlugins.ts";

/** @throws {never} */
export function connectedAs(role: CaregiverRole): HouseholdSession {
  return {
    kind: "Connected",
    role,
    areas: ["today", "circle", "vault", "documents", "remote", "calls", "emergency", "services", "calendar"],
  };
}

/** @throws {never} */
export function permissiveNativeBridge(): CompanionNativeBridge {
  let rttCounter = 0;
  let sealedCounter = 0;
  return {
    voip: {
      startTrustedCall: ({ callId }) => Promise.resolve({ accepted: true, callId, channel: "LiveKitBaaSfu" }),
      sendRttMessage: () => {
        rttCounter += 1;
        return Promise.resolve({ delivered: true, seq: rttCounter });
      },
      endCall: () => Promise.resolve({ ended: true }),
    },
    rtc: {
      getCapabilities: () => Promise.resolve({ viewerOnly: true, dataChannelClient: true }),
      openViewerSession: () => Promise.resolve({ sessionId: "rtc-viewer-1", viewerOnly: true }),
      stopViewerSession: () => Promise.resolve({ stopped: true, teardownMs: 38 }),
    },
    vault: {
      verifyDeviceAttestation: () => Promise.resolve({ status: "AttestationVerified", provider: "AppAttest" }),
      authenticateBiometric: () => Promise.resolve({ verified: true, verifiedAtEpochSec: 1 }),
      sealSecretPayload: ({ itemId, epoch }) => {
        sealedCounter += 1;
        return Promise.resolve({ sealedRef: `sealed-${itemId}-e${epoch}-${sealedCounter}`, epoch });
      },
      deriveArgon2Key: () => Promise.resolve({ keyHex: "00".repeat(32) }),
    },
    scanner: {
      scanDocument: ({ docId }) => Promise.resolve({ docId, ocrResult: "ExtractedUnverified" }),
    },
    alerts: {
      setQuietHours: ({ active }) => Promise.resolve({ active }),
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
