import { Effect } from "effect";
import { effectDriver } from "vibestack/testing";
import type { Filed } from "../../gen/_conformance.ts";
import type { Driver, Options } from "../../gen/cloud.conformance.ts";
import type { CloudActor } from "../../gen/cloud.ts";
import { gatewayMachineLayer, readGateway, receiveGateway } from "../../src/worker.vibe";

const cloudActors = new Set<string>(["SignedInBrowser", "StripeWebhookSender"]);
const isCloudActor = (value: unknown): value is CloudActor => typeof value === "string" && cloudActors.has(value);
const gatewayReceipts = new Map<string, readonly Filed[]>();

const stepGateway = (key: string, raw: unknown, by?: unknown) => {
  gatewayReceipts.set(key, []);
  if (!isCloudActor(by)) return Effect.succeed("refused" as const);
  return receiveGateway(raw, by).pipe(
    Effect.map(({ receipts }) => {
      gatewayReceipts.set(key, receipts);
      return "accepted" as const;
    }),
    Effect.catchTags({
      NoGatewayRoute: () => Effect.succeed("refused" as const),
      NotAnEvent: () => Effect.succeed("refused" as const),
      NotThisSender: () => Effect.succeed("refused" as const),
      Rejected: () => Effect.succeed("refused" as const),
    }),
  );
};

export const options: Options = {
  keys: ["gateway"],
  walks: 20,
  steps: 25,
  receipts: {
    forwardChat: ["/api/v1/chat/completions"],
    redeemSubscription: ["/api/v1/subscription/redeem"],
    startCheckout: ["/api/v1/subscriptions/checkout"],
    openPortal: ["/api/v1/subscriptions/portal"],
    recordSpeechConsent: ["/api/v1/voice/speech/consent"],
    openSpeechSession: ["/api/v1/voice/speech/session"],
    revokeSpeechSession: ["/api/v1/voice/speech/session/:id/revoke"],
    deliverStripeWebhook: ["/api/v1/billing/webhook"],
  },
};

export const driver: Driver & AsyncDisposable = effectDriver(gatewayMachineLayer, {
  dispatch: (key, event, by) => stepGateway(key, event, by),
  receive: (key, raw, by) => stepGateway(key, raw, by),
  observe: () => readGateway(),
  observeReceipts: (key) => Effect.sync(() => gatewayReceipts.get(key) ?? []),
});
