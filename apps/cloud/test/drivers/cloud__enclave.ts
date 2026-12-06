import { Effect } from "effect";
import { effectDriver } from "vibestack/testing";
import type { Filed } from "../../gen/_conformance.ts";
import type { Driver, Options } from "../../gen/cloud__enclave.conformance.ts";
import type { EnclaveHttpActor } from "../../gen/cloud__enclave.ts";
import { enclaveMachineLayer, readEnclaveGateway, receiveEnclaveGateway } from "../../src/enclaveRoutes.vibe";

const recordedReceipts = new Map<string, readonly Filed[]>();

function asEnclaveHttpActor(value: unknown): EnclaveHttpActor | undefined {
  return value === "SignedInSession" || value === "CarrierWebhook" ? value : undefined;
}

const refusalTags = new Set(["NoEnclaveRoute", "NotAnEvent", "NotThisSender", "Rejected"]);

function executeEnclaveStep(instanceKey: string, payload: unknown, sender?: unknown) {
  recordedReceipts.set(instanceKey, []);
  const actor = asEnclaveHttpActor(sender);
  if (actor === undefined) return Effect.succeed("refused" as const);
  return receiveEnclaveGateway(payload, actor).pipe(
    Effect.map(({ receipts }) => {
      recordedReceipts.set(instanceKey, receipts);
      return "accepted" as const;
    }),
    Effect.catchIf(
      (error) => refusalTags.has(error._tag),
      () => Effect.succeed("refused" as const),
    ),
  );
}

export const options: Options = {
  keys: ["enclave"],
  walks: 20,
  steps: 35,
  receipts: {
    appendAudit: ["/api/product/enclave/audit", "worm-audit-append"],
    admitPhiRoute: ["/api/product/enclave/phi/route", "phi-access"],
    dispatchZoneTwo: ["/api/product/enclave/zone2/dispatch", "zone2-dispatch"],
    shredHousehold: ["/api/product/enclave/privacy/shred", "crypto-shred-kms", "crypto-shred-s3"],
    mutateCircle: ["/api/product/enclave/circle"],
    mutateCalling: ["/api/product/enclave/calling"],
    mutateBenefits: ["/api/product/enclave/benefits"],
    uploadDocument: ["/api/product/enclave/documents"],
    deleteDocument: ["/api/product/enclave/documents"],
    mutateVaultEnvelopes: ["/api/product/enclave/vault/envelopes"],
    mutateVaultRecovery: ["/api/product/enclave/vault/recovery"],
    mutateConciergeTasks: ["/api/product/enclave/concierge/tasks"],
    mutateConciergeVoice: ["/api/product/enclave/concierge/voice"],
    deliverCarrierVoiceWebhook: ["/api/product/enclave/concierge/voice/carrier"],
    mutateConciergeRides: ["/api/product/enclave/concierge/rides"],
    mutateConciergeGrocery: ["/api/product/enclave/concierge/grocery"],
    mutateConciergeMedications: ["/api/product/enclave/concierge/medications"],
    mutateConciergeBillPay: ["/api/product/enclave/concierge/bill-pay"],
    mutateConciergeHomeServices: ["/api/product/enclave/concierge/home-services"],
    mutateConciergeHumanDesk: ["/api/product/enclave/concierge/human-desk"],
    syncCompanionDigest: ["/api/product/enclave/companion/digest"],
    syncCompanionCalendar: ["/api/product/enclave/companion/calendar"],
    syncCompanionServices: ["/api/product/enclave/companion/services"],
    syncCompanionNotifications: ["/api/product/enclave/companion/notifications"],
    syncCompanionPairing: ["/api/product/enclave/companion/pairing"],
    syncCompanionMedia: ["/api/product/enclave/companion/media"],
    syncCompanionPushToken: ["/api/product/enclave/companion/push-token"],
    mutateReminders: ["/api/product/enclave/reminders"],
    mutateWellness: ["/api/product/enclave/wellness"],
    mutateDeviceHardening: ["/api/product/enclave/device/hardening"],
    mutateComplianceB2b: ["/api/product/enclave/compliance/b2b-questionnaire"],
  },
};

export const driver: Driver & AsyncDisposable = effectDriver(enclaveMachineLayer, {
  dispatch: (key, event, by) => executeEnclaveStep(key, event, by),
  receive: (key, raw, by) => executeEnclaveStep(key, raw, by),
  observe: () => readEnclaveGateway(),
  observeReceipts: (key) => Effect.sync(() => recordedReceipts.get(key) ?? []),
});
