import { Effect } from "effect";
import { effectDriver } from "vibestack/testing";
import type { Filed } from "../../gen/_conformance.ts";
import type { Driver, Options } from "../../gen/cloud.conformance.ts";
import type { CloudActor } from "../../gen/cloud.ts";
import {
  gatewayMachineLayer,
  gatewayRoutes,
  handleGatewayRequest,
  readGateway,
  receiveGateway,
  routeTargetForEvent,
  type GraceCloud,
} from "../../src/worker.vibe";

const cloudActors = new Set<string>(["SignedInBrowser", "StripeWebhookSender", "PublicCaller"]);
const isCloudActor = (value: unknown): value is CloudActor => typeof value === "string" && cloudActors.has(value);
const gatewayReceipts = new Map<string, readonly Filed[]>();

const driverEnv: GraceCloud = {
  PUBLIC_API_ORIGIN: "https://api.example.test",
  WEB_ORIGIN: "https://app.example.test",
  CLOUD_ENVIRONMENT: "staging",
  CLOUD_IDENTITY_DIGEST: "0".repeat(64),
  CLOUD_PROFILE: "",
};

const sessionCookieHeader = "__Host-eliza-session=eliza_session_" + "s".repeat(43);
const sessionBearerHeader = "Bearer eliza_session_" + "s".repeat(43);
const nativeAuthPaths = new Set<string>([
  "/api/v1/auth/email/code/send",
  "/api/v1/auth/email/code/verify",
  "/api/v1/app-auth/connect",
  "/api/v1/app-auth/mobile/token",
  "/api/v1/app-auth/mobile/renew",
  "/api/v1/auth/logout",
  "/api/v1/api-keys/current",
]);

function servesPublicCaller(target: { readonly method: string; readonly path: string }): boolean {
  return gatewayRoutes.some(({ endpoint }) =>
    endpoint.as === "PublicCaller" && endpoint.method.toUpperCase() === target.method && endpoint.path === target.path);
}

function headersForActor(actor: CloudActor, path: string): Record<string, string> {
  if (actor === "SignedInBrowser") {
    if (nativeAuthPaths.has(path)) {
      return { authorization: sessionBearerHeader };
    }
    return { origin: driverEnv.WEB_ORIGIN, cookie: sessionCookieHeader };
  }
  if (actor === "StripeWebhookSender") {
    return { "stripe-signature": "t=1795640000,v1=fixture" };
  }
  return {};
}

const okUpstream = () => Promise.resolve(new Response(JSON.stringify({ ok: true }), {
  status: 200,
  headers: { "content-type": "application/json" },
}));

const stepGateway = (key: string, raw: unknown, by?: unknown) => {
  gatewayReceipts.set(key, []);
  if (!isCloudActor(by)) return Effect.succeed("refused" as const);
  return routeTargetForEvent(raw).pipe(
    Effect.flatMap((target) => {
      if (by !== "PublicCaller" && servesPublicCaller(target)) {
        return Effect.map(receiveGateway(raw, by), ({ receipts }) => ({ response: new Response(null), receipts }));
      }
      const hasBody = target.method !== "GET" && target.method !== "HEAD" && target.method !== "DELETE";
      const request = new Request(driverEnv.PUBLIC_API_ORIGIN + target.path, {
        method: target.method,
        headers: {
          ...headersForActor(by, target.path),
          ...(hasBody ? { "content-type": "application/json" } : {}),
        },
        ...(hasBody ? { body: "{}" } : {}),
      });
      return handleGatewayRequest(request, driverEnv, okUpstream);
    }),
    Effect.map(({ response, receipts }) => {
      if (response.status !== 200) return "refused" as const;
      gatewayReceipts.set(key, receipts);
      return "accepted" as const;
    }),
    Effect.catchTags({
      NoGatewayRoute: () => Effect.succeed("refused" as const),
      NotAnEvent: () => Effect.succeed("refused" as const),
      NotThisSender: () => Effect.succeed("refused" as const),
    }),
  );
};

export const options: Options = {
  keys: ["gateway"],
  walks: 20,
  steps: 45,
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
    approvePasswordBackup: ["/api/v1/app-auth/mobile/password-backup"],
    initiateGoogleConnect: ["/api/v1/eliza/google/connect/initiate"],
    connectGoogleNative: ["/api/v1/eliza/google/connect/native"],
    disconnectGoogle: ["/api/v1/eliza/google/disconnect"],
    trashGoogleMail: ["/api/v1/eliza/google/gmail/trash"],
    sendGoogleMail: ["/api/v1/eliza/google/gmail/send"],
    createGoogleGmailOperation: ["/api/v1/eliza/google/gmail/inbox-v1/operations"],
    dispatchGoogleGmailOperation: ["/api/v1/eliza/google/gmail/inbox-v1/operations/:id/dispatch"],
    saveGoogleGmailDraft: ["/api/v1/eliza/google/gmail/drafts"],
    deleteGoogleGmailDraft: ["/api/v1/eliza/google/gmail/drafts/:id"],
    changeGoogleCalendar: ["/api/v1/eliza/google/calendar/change"],
    changeGoogleReminder: ["/api/v1/eliza/google/calendar/reminder"],
    updateDeviceReminder: ["/api/v1/calendar-reminders/device"],
    createGoogleCalendarEvent: ["/api/v1/eliza/google/calendar/events"],
    updateGoogleCalendarEvent: ["/api/v1/eliza/google/calendar/events/:id"],
    deleteGoogleCalendarEvent: ["/api/v1/eliza/google/calendar/events/:id"],
    startProviderSession: ["/api/v1/eliza/connections/:provider/sessions"],
    cancelProviderSession: ["/api/v1/eliza/connections/sessions/:id"],
    connectOtherProvider: ["/api/v1/eliza/connections/other"],
    createProviderMailOperation: ["/api/v1/eliza/mail/:slug/inbox-v1/operations"],
    dispatchProviderMailOperation: ["/api/v1/eliza/mail/:slug/inbox-v1/operations/:id/dispatch"],
    saveProviderMailDraft: ["/api/v1/eliza/mail/:slug/drafts"],
    deleteProviderMailDraft: ["/api/v1/eliza/mail/:slug/drafts/:id"],
    createProviderCalendarEvent: ["/api/v1/eliza/calendar/:slug/events"],
    updateProviderCalendarEvent: ["/api/v1/eliza/calendar/:slug/events/:id"],
    deleteProviderCalendarEvent: ["/api/v1/eliza/calendar/:slug/events/:id"],
    requestDecision: ["/api/v1/decisions"],
    sendEmailCode: ["/api/auth/email/send"],
    verifyEmailCode: ["/api/auth/email/verify"],
    sendSmsCode: ["/api/auth/sms/send"],
    verifySmsCode: ["/api/auth/sms/verify"],
    exchangeMobileGoogle: ["/api/v1/app-auth/mobile/google"],
    acknowledgeMobileAuth: ["/api/v1/app-auth/mobile/ack"],
    sendMobileEmailCode: ["/api/v1/auth/email/code/send"],
    verifyMobileEmailCode: ["/api/v1/auth/email/code/verify"],
    connectMobileDevice: ["/api/v1/app-auth/connect"],
    exchangeMobileDeviceGrant: ["/api/v1/app-auth/mobile/token"],
    renewMobileDeviceGrant: ["/api/v1/app-auth/mobile/renew"],
    closeMobileSignInSession: ["/api/v1/auth/logout"],
    revokeMobileDeviceKey: ["/api/v1/api-keys/current"],
    refreshMobileMailLease: ["/api/v1/app-auth/mobile/lease"],
    endMobileMailLease: ["/api/v1/app-auth/mobile/lease"],
    startMobileGoogleSignIn: ["/api/v1/auth/google/native/challenge"],
    exchangeDeviceApproval: ["/api/auth/device/exchange"],
    acknowledgeDeviceApproval: ["/api/auth/device/ack"],
    refreshDeviceMailLease: ["/api/auth/device/lease"],
    renewDeviceApproval: ["/api/auth/device/renew"],
    revokeDeviceApproval: ["/api/auth/device/revoke"],
    exchangePasswordBackupApproval: ["/api/v1/app-auth/mobile/password-backup/exchange"],
    savePasswordBackup: ["/api/v1/app-auth/mobile/password-backup"],
    deletePasswordBackup: ["/api/v1/app-auth/mobile/password-backup"],
    deliverStripeWebhook: ["/api/v1/billing/webhook"],
  },
};

export const driver: Driver & AsyncDisposable = effectDriver(gatewayMachineLayer, {
  dispatch: (key, event, by) => stepGateway(key, event, by),
  receive: (key, raw, by) => stepGateway(key, raw, by),
  observe: () => readGateway(),
  observeReceipts: (key) => Effect.sync(() => gatewayReceipts.get(key) ?? []),
});
