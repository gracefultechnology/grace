import * as bills from "../gen/concierge__billPayGuardrails.ts";
import * as groceries from "../gen/concierge__groceryAndErrands.ts";
import * as ridePlans from "../gen/concierge__ridePlanning.ts";
import { initial as circleInitial, noPerson, parseEvent, step, type CareCircle } from "../gen/shared__careCircle.ts";
import type { CaregiverRole, HouseholdSession } from "../src/companionTypes.ts";
import { ALL_HOUSEHOLD_AREAS } from "../src/companionTypes.ts";
import { createCompanionNativeBridge, type CompanionNativeBridge } from "../src/nativePlugins.ts";

/** @throws {never} */
export function connectedAs(role: CaregiverRole, memberId?: string): HouseholdSession {
  return {
    kind: "Connected",
    role,
    areas: ALL_HOUSEHOLD_AREAS,
    accountId: "acc_test_caregiver",
    ...(memberId !== undefined ? { memberId } : {}),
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

function played<S, E, A>(
  start: S,
  parse: (input: unknown) => E | undefined,
  next: (state: S, event: E, by: A) => S,
  sent: readonly (readonly [unknown, A])[],
): S {
  return sent.reduce((state, [input, by]) => {
    const event = parse(input);
    return event === undefined ? state : next(state, event, by);
  }, start);
}

export const rideWaiting: ridePlans.Rides = played(ridePlans.initial, ridePlans.parseEvent, ridePlans.step, [
  [{ type: "setUpRideVendor", provider: "UberHealth" }, "PrimaryCaregiver"],
  [{ type: "configureRides", fareCapCents: 3000, askEveryTime: false, mobility: "Standard", riderPhone: "MobilePhone" }, "PrimaryCaregiver"],
  [{
    type: "prepareRide", id: "ride-1", purpose: "MedicalAppointment", destination: "Main St Clinic", calendarRef: "Dr. Patel",
    whenMode: "ArriveBy", whenMin: 600, travelMin: 20, returnMode: "ReturnAt", returnAtMin: 720, driverNote: "Front door", medicalNote: "",
  }, "SeniorOwner"],
  [{
    type: "quoteRide", id: "ride-1", provider: "UberHealth", fareCents: 3500, fareMaxCents: 3800, returnFareCents: 2000,
    pickupEtaMin: 5, quoteRef: "q-1", expiresAt: 500,
  }, "RideOrchestrator"],
  [{ type: "askCaregiverToBook", id: "ride-1" }, "SeniorOwner"],
]);

export const orderWaiting: groceries.Deliveries = played(groceries.initial, groceries.parseEvent, groceries.step, [
  [{ type: "setUpStore", kind: "Groceries", channel: "KrogerCart" }, "PrimaryCaregiver"],
  [{
    type: "buildReviewableCart", id: "order-1", kind: "Groceries", channel: "KrogerCart", itemCount: 6, totalCents: 14500,
    totalKnown: true, restricted: false, deliveryNote: "Porch", clinicalNote: "low-sodium",
  }, "GroceryAgent"],
  [{ type: "requestCoSign", id: "order-1" }, "SeniorOwner"],
]);

export const billWaiting: bills.BillPayPolicy = played(bills.initial, bills.parseEvent, (state, event, by: bills.BillGuardActor) => bills.step(state, event, by).state, [
  [{
    type: "evaluateBill", payeeRef: "city-water", amountCents: 9500, rollingAvgCents: 5000, payeeVerified: false,
    portalSupported: true, preferDigitalCheck: false, fundingTokenRef: "tok-1",
  }, "BillSystem"],
]);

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
