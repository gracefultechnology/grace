import { createCartesiaEmulator, type CartesiaEmulatorState } from "./cartesia.ts";
import { createCerebrasEmulator, type CerebrasEmulatorState } from "./cerebras.ts";
import { createCloudflareAiEmulator, type CloudflareAiEmulatorState } from "./cloudflare-ai.ts";
import { createConnectivityEmulator, type ConnectivityEmulatorState } from "./connectivity.ts";
import { createDnsAutoconfigEmulator, type DnsAutoconfigEmulatorState } from "./dns-autoconfig.ts";
import { createGoogleEmulator, type GoogleEmulatorState } from "./google.ts";
import { createGraceCloudEmulator, type GraceCloudEmulatorState } from "./grace-cloud.ts";
import { createMailProvidersEmulator, type MailProvidersEmulatorState } from "./mail-providers.ts";
import { createOpenAiEmulator, type OpenAiEmulatorState } from "./openai.ts";
import { createRedisRestEmulator, type RedisRestEmulatorState } from "./redis-rest.ts";
import { createStripeEmulator, type StripeEmulatorState } from "./stripe.ts";
import type { RunningEmulator } from "vibestack/emulate";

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
  type GoogleCalendarEvent,
  type GoogleEmailMessage,
  type GoogleEmulatorState,
} from "./google.ts";
export {
  createGraceCloudEmulator,
  type GraceCloudCalendarItem,
  type GraceCloudEmulatorState,
  type GraceCloudMailItem,
  type GraceCloudSession,
} from "./grace-cloud.ts";
export {
  createMailProvidersEmulator,
  type MailProviderSlug,
  type MailProvidersEmulatorState,
  type ProviderAccount,
  type ProviderEvent,
  type ProviderMessage,
} from "./mail-providers.ts";
export { createOpenAiEmulator, type OpenAiEmulatorOptions, type OpenAiEmulatorState } from "./openai.ts";
export { createRedisRestEmulator, type RedisEntry, type RedisRestEmulatorOptions, type RedisRestEmulatorState } from "./redis-rest.ts";
export {
  computeStripeSignatureHeader,
  createStripeEmulator,
  type StripeCheckoutSession,
  type StripeCustomer,
  type StripeEmulatorOptions,
  type StripeEmulatorState,
  type StripeSubscription,
} from "./stripe.ts";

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
  readonly env: Readonly<Record<string, string>>;
  readonly origins: readonly string[];
  resetAll(namespace?: string): void;
  stopAll(): Promise<void>;
}

export async function startDevelopEmulators(): Promise<DevelopEmulators> {
  const [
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
  ] = await Promise.all([
    createGraceCloudEmulator(),
    createCerebrasEmulator(),
    createCartesiaEmulator(),
    createGoogleEmulator(),
    createMailProvidersEmulator(),
    createStripeEmulator(),
    createDnsAutoconfigEmulator(),
    createConnectivityEmulator(),
    createRedisRestEmulator(),
    createCloudflareAiEmulator(),
    createOpenAiEmulator(),
  ]);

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

  const env: Readonly<Record<string, string>> = {
    GRACE_CLOUD_API_ORIGIN: graceCloud.origin,
    VITE_GRACE_CLOUD_API_ORIGIN: graceCloud.origin,
    CEREBRAS_BASE_URL: `${cerebras.origin}/v1`,
    CARTESIA_BASE_URL: cartesia.origin,
    GOOGLE_API_BASE_URL: google.origin,
    MAIL_PROVIDERS_BASE_URL: mailProviders.origin,
    STRIPE_API_BASE_URL: stripe.origin,
    DNS_BASE_URL: dnsAutoconfig.origin,
    AUTOCONFIG_BASE_URL: dnsAutoconfig.origin,
    CONNECTIVITY_CHECK_BASE_URL: connectivity.origin,
    INFERENCE_CACHE_REST_URL: redisRest.origin,
    CLOUDFLARE_API_BASE_URL: `${cloudflareAi.origin}/client/v4`,
    OPENAI_BASE_URL: `${openai.origin}/v1`,
    OLLAMA_BASE_URL: `${openai.origin}/v1`,
  };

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
