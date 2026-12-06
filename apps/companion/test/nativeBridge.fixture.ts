import type { CaregiverRole, HouseholdSession } from "../src/companionTypes.ts";
import type { CompanionNativeBridge } from "../src/nativePlugins.ts";

/** @throws {never} */
export function connectedAs(role: CaregiverRole): HouseholdSession {
  return {
    kind: "Connected",
    role,
    areas: [
      "today",
      "circle",
      "vault",
      "documents",
      "calendar",
      "services",
      "calling",
      "media",
      "notifications",
    ],
    sessionToken: "eliza_session_test_token_12345",
  };
}

/** @throws {never} */
export function permissiveNativeBridge(): CompanionNativeBridge {
  let rttCounter = 0;
  let sealedCounter = 0;
  return {
    voip: {
      startTrustedCall: ({ callId }) => Promise.resolve({ accepted: true, callId, channel: "LiveKitBaaSfu" }),
      answerCall: ({ callId }) => Promise.resolve({ accepted: true, callId }),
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
    alerts: {
      setQuietHours: ({ active }) => Promise.resolve({ active }),
      requestPermission: () =>
        Promise.resolve({ granted: true, pushToken: "apns-token-test-1", platform: "ios" as const }),
    },
    scanner: {
      capturePhoto: () =>
        Promise.resolve({ photoHash: "sha256:captured-test-photo", mimeType: "image/jpeg", label: "Test photo" }),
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
