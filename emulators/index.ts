import type { RunningEmulator } from "vibestack/emulate";
import { createCartesiaEmulator, type CartesiaEmulatorState } from "./cartesia.ts";
import { createCerebrasEmulator, type CerebrasEmulatorState } from "./cerebras.ts";
import { createCloudflareAiEmulator, type CloudflareAiEmulatorState } from "./cloudflare-ai.ts";
import { createConnectivityEmulator, type ConnectivityEmulatorState } from "./connectivity.ts";
import { createDnsAutoconfigEmulator, type DnsAutoconfigEmulatorState } from "./dns-autoconfig.ts";
import { createGoogleEmulator, type GoogleEmulatorState } from "./google.ts";
import {
  createGraceCloudEmulator,
  DEFAULT_ACCOUNT_ID,
  DEFAULT_GOOGLE_GRANT_ID,
  makeSessionToken,
  type GraceCloudEmulatorState,
  type GraceCloudLlmAuditEvent,
  type GraceCloudLlmUpstream,
} from "./grace-cloud.ts";
import { createMailProvidersEmulator, type MailProvidersEmulatorState } from "./mail-providers.ts";
import { createOpenAiEmulator, type OpenAiEmulatorState } from "./openai.ts";
import { createRedisRestEmulator, type RedisRestEmulatorState } from "./redis-rest.ts";
import { buildSeedGuide, type EmulatorSeedGuide } from "./seed-data.ts";
import { createStripeEmulator, type StripeEmulatorState } from "./stripe.ts";

export { createCartesiaEmulator, type CartesiaEmulatorOptions, type CartesiaEmulatorState } from "./cartesia.ts";
export {
  createCerebrasEmulator,
  type CerebrasCompletionRequest,
  type CerebrasEmulatorOptions,
  type CerebrasEmulatorState,
  type CerebrasMessage,
} from "./cerebras.ts";
export { createCloudflareAiEmulator, type CloudflareAiEmulatorOptions, type CloudflareAiEmulatorState } from "./cloudflare-ai.ts";
export { createConnectivityEmulator, type ConnectivityEmulatorState, type ConnectivityMode } from "./connectivity.ts";
export { createDnsAutoconfigEmulator, type DnsAutoconfigEmulatorState, type DomainMailConfig } from "./dns-autoconfig.ts";
export {
  createGoogleEmulator,
  type GoogleAuthCodeRecord,
  type GoogleCalendarAttendee,
  type GoogleCalendarEvent,
  type GoogleCalendarReminders,
  type GoogleCalendarTime,
  type GoogleDraftRecord,
  type GoogleEmailMessage,
  type GoogleEmulatorOptions,
  type GoogleEmulatorState,
  type GoogleHistoryMessageRef,
  type GoogleHistoryRecord,
  type GoogleInjectAttachmentInput,
  type GoogleInjectEmailInput,
  type GoogleInjectEmailResult,
  type GoogleMessageAttachment,
  type GoogleMessageSuspicion,
  type GoogleTokenRecord,
} from "./google.ts";
export * from "./grace-cloud.ts";
export {
  createMailProvidersEmulator,
  type MailProviderSlug,
  type MailProvidersEmulatorState,
  type ProviderAccount,
  type ProviderDraft,
  type ProviderEvent,
  type ProviderMessage,
} from "./mail-providers.ts";
export { createOpenAiEmulator, type OpenAiEmulatorOptions, type OpenAiEmulatorState } from "./openai.ts";
export {
  armRedisCommandFault,
  createRedisRestEmulator,
  type RedisCommandFault,
  type RedisEntry,
  type RedisRestEmulatorOptions,
  type RedisRestEmulatorState,
} from "./redis-rest.ts";
export * from "./seed-data.ts";
export {
  computeStripeSignatureHeader,
  createStripeEmulator,
  type StripeCheckoutSession,
  type StripeCustomer,
  type StripeEmulatorOptions,
  type StripeEmulatorState,
  type StripeSubscription,
} from "./stripe.ts";

export interface StartDevelopEmulatorsOptions {
  readonly llmUpstream?: GraceCloudLlmUpstream;
  readonly onLlmAudit?: (event: GraceCloudLlmAuditEvent) => void;
  readonly googleEmail?: string;
  readonly accountEmail?: string;
  readonly accountName?: string;
  readonly webOrigin?: string;
  readonly externalRedirectOrigins?: boolean;
  readonly seedGoogleMessages?: boolean;
  readonly defaultSessionToken?: string;
  readonly fetchImpl?: typeof fetch;
}

export interface DevelopEmulators {
  readonly graceCloud: RunningEmulator<GraceCloudEmulatorState>;
  readonly cerebras: RunningEmulator<CerebrasEmulatorState>;
  readonly cartesia: RunningEmulator<CartesiaEmulatorState>;
  readonly google: RunningEmulator<GoogleEmulatorState>;
  readonly mailProviders: RunningEmulator<MailProvidersEmulatorState>;
  readonly stripe: RunningEmulator<StripeEmulatorState>;
  readonly dnsAutoconfig: RunningEmulator<DnsAutoconfigEmulatorState>;
  readonly connectivity: RunningEmulator<ConnectivityEmulatorState>;
  readonly redisRest: RunningEmulator<RedisRestEmulatorState>;
  readonly cloudflareAi: RunningEmulator<CloudflareAiEmulatorState>;
  readonly openai: RunningEmulator<OpenAiEmulatorState>;
  readonly defaultSessionToken: string;
  readonly defaultAccountId: string;
  readonly defaultGoogleGrantId: string;
  readonly seedInfo: EmulatorSeedGuide;
  readonly env: Readonly<Record<string, string>>;
  readonly origins: readonly string[];
  resetAll(namespace?: string): void;
  stopAll(): Promise<void>;
}

export async function startDevelopEmulators(
  options: StartDevelopEmulatorsOptions = {},
): Promise<DevelopEmulators> {
  const defaultSessionToken = options.defaultSessionToken ?? makeSessionToken(1);
  const [
    cerebras,
    cartesia,
    google,
    mailProviders,
    stripe,
    dnsAutoconfig,
    connectivity,
    redisRest,
    cloudflareAi,
    openai,
  ] = await Promise.all([
    createCerebrasEmulator(),
    createCartesiaEmulator(),
    createGoogleEmulator({
      defaultEmail: options.googleEmail,
      defaultName: options.accountName,
      seedDefaultMessages: options.seedGoogleMessages,
    }),
    createMailProvidersEmulator(),
    createStripeEmulator(),
    createDnsAutoconfigEmulator(),
    createConnectivityEmulator(),
    createRedisRestEmulator(),
    createCloudflareAiEmulator(),
    createOpenAiEmulator(),
  ]);

  const llmUpstream: GraceCloudLlmUpstream = options.llmUpstream ?? {
    mode: "emulator",
    baseUrl: `${cerebras.origin}/v1`,
    model: "qwen-3.8-27b",
  };

  const graceCloud = await createGraceCloudEmulator({
    googleOrigin: google.origin,
    mailProvidersOrigin: mailProviders.origin,
    cartesiaOrigin: cartesia.origin,
    stripeOrigin: stripe.origin,
    llmUpstream,
    onLlmAudit: options.onLlmAudit,
    googleEmail: options.googleEmail,
    accountEmail: options.accountEmail,
    accountName: options.accountName,
    webOrigin: options.webOrigin,
    externalRedirectOrigins: options.externalRedirectOrigins,
    defaultSessionToken,
    fetchImpl: options.fetchImpl,
  });

  const all: readonly RunningEmulator<unknown>[] = [
    graceCloud,
    cerebras,
    cartesia,
    google,
    mailProviders,
    stripe,
    dnsAutoconfig,
    connectivity,
    redisRest,
    cloudflareAi,
    openai,
  ];

  const webOrigin = options.webOrigin ?? graceCloud.origin;
  const env: Readonly<Record<string, string>> = {
    GRACE_CLOUD_API_ORIGIN: graceCloud.origin,
    VITE_GRACE_CLOUD_API_ORIGIN: graceCloud.origin,
    VITE_GRACE_CLOUD_WEB_ORIGIN: webOrigin,
    CEREBRAS_BASE_URL: `${cerebras.origin}/v1`,
    CARTESIA_BASE_URL: cartesia.origin,
    GOOGLE_API_BASE_URL: google.origin,
    VITE_GOOGLE_API_BASE_URL: google.origin,
    MAIL_PROVIDERS_BASE_URL: mailProviders.origin,
    STRIPE_API_BASE_URL: stripe.origin,
    VITE_STRIPE_API_BASE_URL: stripe.origin,
    DNS_BASE_URL: dnsAutoconfig.origin,
    VITE_DNS_BASE_URL: dnsAutoconfig.origin,
    AUTOCONFIG_BASE_URL: dnsAutoconfig.origin,
    VITE_AUTOCONFIG_BASE_URL: dnsAutoconfig.origin,
    CONNECTIVITY_CHECK_BASE_URL: connectivity.origin,
    VITE_CONNECTIVITY_CHECK_BASE_URL: connectivity.origin,
    INFERENCE_CACHE_REST_URL: redisRest.origin,
    CLOUDFLARE_API_BASE_URL: `${cloudflareAi.origin}/client/v4`,
    OPENAI_BASE_URL: `${openai.origin}/v1`,
    OLLAMA_BASE_URL: `${openai.origin}/v1`,
  };

  const seedInfo = buildSeedGuide({
    graceCloudOrigin: graceCloud.origin,
    googleOrigin: google.origin,
    stripeOrigin: stripe.origin,
    cartesiaOrigin: cartesia.origin,
    connectivityOrigin: connectivity.origin,
    dnsAutoconfigOrigin: dnsAutoconfig.origin,
    mailProvidersOrigin: mailProviders.origin,
    defaultSessionToken,
  });

  return {
    graceCloud,
    cerebras,
    cartesia,
    google,
    mailProviders,
    stripe,
    dnsAutoconfig,
    connectivity,
    redisRest,
    cloudflareAi,
    openai,
    defaultSessionToken,
    defaultAccountId: DEFAULT_ACCOUNT_ID,
    defaultGoogleGrantId: DEFAULT_GOOGLE_GRANT_ID,
    seedInfo,
    env,
    origins: all.map((item) => item.origin),
    resetAll: (namespace?: string) => {
      for (const item of all) item.reset(namespace);
    },
    stopAll: async () => {
      await Promise.all(all.map((item) => item.stop()));
    },
  };
}
