import { Effect } from "effect";
import { effectDriver } from "vibestack/testing";
import type { Filed } from "../../gen/_conformance.ts";
import type { Driver, Options } from "../../gen/cloud.conformance.ts";
import type { CloudActor } from "../../gen/cloud.ts";
import { gatewayMachineLayer, readGateway, receiveGateway } from "../../src/worker.vibe";

const cloudActors = new Set<string>(["SignedInBrowser", "StripeWebhookSender", "PublicCaller"]);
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
  steps: 35,
  receipts: {
    forwardChat: ["/api/v1/chat/completions"],
    redeemSubscription: ["/api/v1/subscription/redeem"],
    startCheckout: ["/api/v1/subscriptions/checkout"],
    openPortal: ["/api/v1/subscriptions/portal"],
    recordSpeechConsent: ["/api/v1/voice/speech/consent"],
    openSpeechSession: ["/api/v1/voice/speech/session"],
    revokeSpeechSession: ["/api/v1/voice/speech/session/:id/revoke"],
    refreshSession: ["/api/auth/refresh"],
    logoutSession: ["/api/auth/logout"],
    authorizeDevice: ["/api/auth/device/authorize"],
    initiateGoogleConnect: ["/api/v1/eliza/google/connect/initiate"],
    disconnectGoogle: ["/api/v1/eliza/google/disconnect"],
    trashGoogleMail: ["/api/v1/eliza/google/gmail/trash"],
    sendGoogleMail: ["/api/v1/eliza/google/gmail/send"],
    changeGoogleCalendar: ["/api/v1/eliza/google/calendar/change"],
    changeGoogleReminder: ["/api/v1/eliza/google/calendar/reminder"],
    requestDecision: ["/api/v1/decisions"],
    sendEmailCode: ["/api/auth/email/send"],
    verifyEmailCode: ["/api/auth/email/verify"],
    sendSmsCode: ["/api/auth/sms/send"],
    verifySmsCode: ["/api/auth/sms/verify"],
    deliverStripeWebhook: ["/api/v1/billing/webhook"],
  },
};

export const driver: Driver & AsyncDisposable = effectDriver(gatewayMachineLayer, {
  dispatch: (key, event, by) => stepGateway(key, event, by),
  receive: (key, raw, by) => stepGateway(key, raw, by),
  observe: () => readGateway(),
  observeReceipts: (key) => Effect.sync(() => gatewayReceipts.get(key) ?? []),
});
