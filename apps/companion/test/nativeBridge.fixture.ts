import { initial as circleInitial, noPerson, parseEvent, step, type CareCircle } from "../gen/shared__careCircle.ts";
import type { CaregiverRole, HouseholdSession } from "../src/companionTypes.ts";
import { ALL_HOUSEHOLD_AREAS } from "../src/companionTypes.ts";
import { createCompanionNativeBridge, type CompanionNativeBridge } from "../src/nativePlugins.ts";

/** @throws {never} */
export function connectedAs(role: CaregiverRole): HouseholdSession {
  return {
    kind: "Connected",
    role,
    areas: ALL_HOUSEHOLD_AREAS,
    accountId: "acc_test_caregiver",
    householdId: "household-1",
    sessionToken: "eliza_session_test_token_12345",
  };
}

export const rosesCircle: CareCircle = {
  ...circleInitial,
  carePlan: "Collaborative",
  knownIds: ["senior", "dana", "david"],
  roles: { senior: "SeniorOwner", dana: "PrimaryCaregiver", david: "CaregiverEditor" },
  statuses: { senior: "ActiveMember", dana: "ActiveMember", david: "InvitedMember" },
  people: {
    senior: { ...noPerson, name: "Rose" },
    dana: { ...noPerson, name: "Dana" },
    david: { ...noPerson, name: "David" },
  },
  openProblems: ["GasSmell"],
  alerts: { HomeProblem: { tag: "AlertSent", delivery: "AlertSending", number: 1 }, HelpAsked: { tag: "NoAlert" } },
  alertsSent: 1,
};

const CIRCLE_EVENTS: Readonly<Record<string, string>> = {
  invite: "inviteMember",
  revoke: "revokeMember",
  changeCarePlan: "changeCarePlanMode",
};

/** @throws {never} */
export function savedCircle(circle: CareCircle, body: unknown): CareCircle {
  if (typeof body !== "object" || body === null || !("action" in body) || typeof body.action !== "string") return circle;
  const { action, ...fields } = body;
  const event = parseEvent({ type: CIRCLE_EVENTS[action] ?? action, ...fields });
  return event === undefined ? circle : step(circle, event, "PrimaryCaregiver");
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
      requestPermission: () =>
        Promise.resolve({ granted: true, pushToken: "apns-token-test-1", platform: "ios" as const }),
    },
    camera: {
      getPhoto: () => {
        photoCounter += 1;
        return Promise.resolve({ photoRef: `photo-picked-${photoCounter}` });
      },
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
