import type { RunningEmulator } from "vibestack/emulate";
import { createAwsKmsS3Emulator, type AwsKmsS3EmulatorState } from "./aws-kms-s3.ts";
import { createCartesiaEmulator, type CartesiaEmulatorState } from "./cartesia.ts";
import { createCerebrasEmulator, type CerebrasEmulatorState } from "./cerebras.ts";
import { createCheckbookPlaidEmulator, type CheckbookPlaidEmulatorState } from "./checkbook-plaid.ts";
import { createCloudflareAiEmulator, type CloudflareAiEmulatorState } from "./cloudflare-ai.ts";
import { createConnectivityEmulator, type ConnectivityEmulatorState } from "./connectivity.ts";
import { createDnsAutoconfigEmulator, type DnsAutoconfigEmulatorState } from "./dns-autoconfig.ts";
import { createGoogleEmulator, type GoogleEmulatorState } from "./google.ts";
import { createGooglePlacesEmulator, type GooglePlacesEmulatorState } from "./google-places.ts";
import {
  createGraceCloudEmulator,
  DEFAULT_ACCOUNT_ID,
  DEFAULT_GOOGLE_GRANT_ID,
  makeSessionToken,
  type GraceCloudEmulatorState,
  type GraceCloudLlmAuditEvent,
  type GraceCloudLlmUpstream,
} from "./grace-cloud.ts";
import { createGraceEnclaveEmulator, type GraceEnclaveEmulatorState } from "./grace-enclave.ts";
import { createGroceryEmulator, type GroceryEmulatorState } from "./grocery.ts";
import { createLiveKitEmulator, type LiveKitEmulatorState } from "./livekit.ts";
import { createLyftHealthcareEmulator, type LyftHealthcareEmulatorState } from "./lyft-healthcare.ts";
import { createMailProvidersEmulator, type MailProvidersEmulatorState } from "./mail-providers.ts";
import { createMealMeEmulator, type MealMeEmulatorState } from "./mealme.ts";
import { MEALME_DEFAULT_API_KEY, MEALME_DEFAULT_WEBHOOK_SECRET } from "./mealme-seed.ts";
import { createOpenAiEmulator, type OpenAiEmulatorState } from "./openai.ts";
import { createPushEmulator, type PushEmulatorState } from "./push.ts";
import { createRedisRestEmulator, type RedisRestEmulatorState } from "./redis-rest.ts";
import { createRxNormOpenFdaEmulator, type RxNormOpenFdaEmulatorState } from "./rxnorm-openfda.ts";
import { buildSeedGuide, type EmulatorSeedGuide } from "./seed-data.ts";
import { createStripeEmulator, type StripeEmulatorState } from "./stripe.ts";
import { createTelnyxEmulator, type TelnyxEmulatorState } from "./telnyx.ts";
import { createUberHealthEmulator, type UberHealthEmulatorState } from "./uber-health.ts";

export {
  createAwsKmsS3Emulator,
  type AwsKmsS3EmulatorOptions,
  type AwsKmsS3EmulatorState,
  type KmsKeyState,
} from "./aws-kms-s3.ts";
export { createCartesiaEmulator, type CartesiaEmulatorOptions, type CartesiaEmulatorState } from "./cartesia.ts";
export {
  createCerebrasEmulator,
  type CerebrasCompletionRequest,
  type CerebrasEmulatorOptions,
  type CerebrasEmulatorState,
  type CerebrasMessage,
} from "./cerebras.ts";
export {
  createCheckbookPlaidEmulator,
  type BillPayRail,
  type CheckbookPaymentRecord,
  type CheckbookPlaidEmulatorOptions,
  type CheckbookPlaidEmulatorState,
} from "./checkbook-plaid.ts";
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
export {
  createGooglePlacesEmulator,
  type EmulatedPlace,
  type GooglePlacesEmulatorOptions,
  type GooglePlacesEmulatorState,
} from "./google-places.ts";
export * from "./grace-cloud.ts";
export {
  createGraceEnclaveEmulator,
  type EnclaveAuditEntry,
  type EnclaveCompanionAreaRecord,
  type EnclaveDocumentRecord,
  type EnclaveHouseholdState,
  type GraceEnclaveEmulatorOptions,
  type GraceEnclaveEmulatorState,
} from "./grace-enclave.ts";
export {
  createGroceryEmulator,
  type GroceryEmulatorOptions,
  type GroceryEmulatorState,
  type GroceryOrderRecord,
} from "./grocery.ts";
export {
  createLiveKitEmulator,
  type LiveKitEmulatorOptions,
  type LiveKitEmulatorState,
  type LiveKitRoom,
} from "./livekit.ts";
export {
  createLyftHealthcareEmulator,
  type LyftHealthcareEmulatorOptions,
  type LyftHealthcareEmulatorState,
  type LyftHealthcareTrip,
} from "./lyft-healthcare.ts";
export {
  createMailProvidersEmulator,
  type MailProviderSlug,
  type MailProvidersEmulatorState,
  type ProviderAccount,
  type ProviderDraft,
  type ProviderEvent,
  type ProviderMessage,
} from "./mail-providers.ts";
export {
  computeMealMeSignatureHeader,
  createMealMeEmulator,
  verifyMealMeSignature,
  type MealMeCartRecord,
  type MealMeEmulatorOptions,
  type MealMeEmulatorState,
  type MealMeFinalQuote,
  type MealMeMiscFee,
  type MealMeOrderItemInput,
  type MealMeOrderRecord,
  type MealMeOrderStage,
  type MealMeOrderStatus,
  type MealMePaymentMethodRecord,
  type MealMePendingSubstitution,
  type MealMePromotionSummary,
  type MealMeQuotedItem,
  type MealMeQuotedOption,
  type MealMeScenarioConfig,
  type MealMeScenarioName,
  type MealMeSelectedOptionInput,
  type MealMeSupportChat,
  type MealMeSupportMessage,
  type MealMeTrackingInfo,
  type MealMeWebhookDelivery,
  type MealMeWebhookEventName,
} from "./mealme.ts";
export {
  buildScheduledSlots,
  buildStoreQuote,
  createSeedMealMeStores,
  formatCentsUsd,
  haversineMiles,
  MEALME_DEFAULT_API_KEY,
  MEALME_DEFAULT_CLOCK_MS,
  MEALME_DEFAULT_WEBHOOK_SECRET,
  MEALME_GEOCODE_FIXTURES,
  MEALME_PROMO_RULES,
  type MealMeAddress,
  type MealMeCategorySeed,
  type MealMeCustomization,
  type MealMeCustomizationOption,
  type MealMeGeocodeFixture,
  type MealMeHoursMap,
  type MealMeInventoryProduct,
  type MealMeLocalHours,
  type MealMePromoRule,
  type MealMeQuote,
  type MealMeScheduledTime,
  type MealMeStoreSeed,
  type MealMeStoreType,
  type MealMeThresholdFee,
} from "./mealme-seed.ts";
export { createOpenAiEmulator, type OpenAiEmulatorOptions, type OpenAiEmulatorState } from "./openai.ts";
export {
  createPushEmulator,
  type ApnsDeliveryRecord,
  type FcmDeliveryRecord,
  type PushEmulatorOptions,
  type PushEmulatorState,
} from "./push.ts";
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
  createRxNormOpenFdaEmulator,
  type DrugCatalogEntry,
  type RxNormOpenFdaEmulatorOptions,
  type RxNormOpenFdaEmulatorState,
} from "./rxnorm-openfda.ts";
export {
  computeStripeSignatureHeader,
  createStripeEmulator,
  type StripeCheckoutSession,
  type StripeCustomer,
  type StripeEmulatorOptions,
  type StripeEmulatorState,
  type StripeSubscription,
} from "./stripe.ts";
export {
  createTelnyxEmulator,
  type TelnyxCallActionLog,
  type TelnyxCallRecord,
  type TelnyxEmulatorOptions,
  type TelnyxEmulatorState,
} from "./telnyx.ts";
export {
  createUberHealthEmulator,
  type UberHealthEmulatorOptions,
  type UberHealthEmulatorState,
  type UberHealthTrip,
} from "./uber-health.ts";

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

export interface AllGraceEmulators extends DevelopEmulators {
  readonly uberHealth: RunningEmulator<UberHealthEmulatorState>;
  readonly lyftHealthcare: RunningEmulator<LyftHealthcareEmulatorState>;
  readonly telnyx: RunningEmulator<TelnyxEmulatorState>;
  readonly livekit: RunningEmulator<LiveKitEmulatorState>;
  readonly rxnormOpenfda: RunningEmulator<RxNormOpenFdaEmulatorState>;
  readonly grocery: RunningEmulator<GroceryEmulatorState>;
  readonly mealme: RunningEmulator<MealMeEmulatorState>;
  readonly checkbookPlaid: RunningEmulator<CheckbookPlaidEmulatorState>;
  readonly googlePlaces: RunningEmulator<GooglePlacesEmulatorState>;
  readonly awsKmsS3: RunningEmulator<AwsKmsS3EmulatorState>;
  readonly push: RunningEmulator<PushEmulatorState>;
  readonly graceEnclave: RunningEmulator<GraceEnclaveEmulatorState>;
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

export async function startAllGraceEmulators(
  options: StartDevelopEmulatorsOptions = {},
): Promise<AllGraceEmulators> {
  const [
    base,
    uberHealth,
    lyftHealthcare,
    telnyx,
    livekit,
    rxnormOpenfda,
    grocery,
    mealme,
    checkbookPlaid,
    googlePlaces,
    awsKmsS3,
    push,
  ] = await Promise.all([
    startDevelopEmulators(options),
    createUberHealthEmulator(),
    createLyftHealthcareEmulator(),
    createTelnyxEmulator(),
    createLiveKitEmulator(),
    createRxNormOpenFdaEmulator(),
    createGroceryEmulator(),
    createMealMeEmulator(),
    createCheckbookPlaidEmulator(),
    createGooglePlacesEmulator(),
    createAwsKmsS3Emulator(),
    createPushEmulator(),
  ]);

  const graceEnclave = await createGraceEnclaveEmulator({
    graceCloudOrigin: base.graceCloud.origin,
    kmsEndpointUrl: awsKmsS3.origin,
    s3EndpointUrl: awsKmsS3.origin,
    s3PhiBucket: "grace-phi-enclave",
    kmsApiKey: "emu-kms-key",
    s3ApiKey: "emu-s3-key",
    uberHealthOrigin: uberHealth.origin,
    lyftHealthcareOrigin: lyftHealthcare.origin,
    groceryOrigin: grocery.origin,
    checkbookPlaidOrigin: checkbookPlaid.origin,
    rxnormOpenfdaOrigin: rxnormOpenfda.origin,
    googlePlacesOrigin: googlePlaces.origin,
    telnyxOrigin: telnyx.origin,
    livekitOrigin: livekit.origin,
    apnsOrigin: push.origin,
    fcmOrigin: push.origin,
  });

  const phase2: readonly RunningEmulator<unknown>[] = [
    uberHealth,
    lyftHealthcare,
    telnyx,
    livekit,
    rxnormOpenfda,
    grocery,
    mealme,
    checkbookPlaid,
    googlePlaces,
    awsKmsS3,
    push,
    graceEnclave,
  ];

  const env: Readonly<Record<string, string>> = {
    ...base.env,
    UBER_HEALTH_API_URL: uberHealth.origin,
    UBER_HEALTH_API_KEY: "emu-uber-health-key",
    LYFT_HEALTHCARE_API_URL: lyftHealthcare.origin,
    LYFT_HEALTHCARE_API_KEY: "emu-lyft-healthcare-key",
    TELNYX_BAA_EXECUTED: "true",
    TELNYX_BAA_API_URL: telnyx.origin,
    TELNYX_BAA_API_KEY: "emu-telnyx-baa-key",
    TELNYX_CONNECTION_ID: "conn-emu-1",
    CARRIER_WEBHOOK_SECRET: "emu-carrier-webhook-secret",
    LIVEKIT_BAA_URL: livekit.origin,
    RXNAV_BASE_URL: rxnormOpenfda.origin,
    OPENFDA_BASE_URL: rxnormOpenfda.origin,
    OPENFDA_API_KEY: "emu-openfda-key",
    GROCERY_API_URL: grocery.origin,
    GROCERY_API_KEY: "emu-grocery-key",
    MEALME_API_URL: mealme.origin,
    MEALME_BASE_URL: mealme.origin,
    MEALME_API_KEY: MEALME_DEFAULT_API_KEY,
    MEALME_WEBHOOK_SECRET: MEALME_DEFAULT_WEBHOOK_SECRET,
    CHECKBOOK_API_URL: checkbookPlaid.origin,
    CHECKBOOK_API_KEY: "emu-checkbook-key",
    PLAID_API_URL: checkbookPlaid.origin,
    PLAID_API_KEY: "emu-plaid-key",
    GOOGLE_PLACES_API_URL: googlePlaces.origin,
    GOOGLE_PLACES_API_KEY: "emu-google-places-key",
    ZONE1_BAA_EXECUTED: "true",
    KMS_ENDPOINT_URL: awsKmsS3.origin,
    KMS_API_KEY: "emu-kms-key",
    S3_ENDPOINT_URL: awsKmsS3.origin,
    S3_API_KEY: "emu-s3-key",
    S3_PHI_BUCKET: "grace-phi-enclave",
    APNS_ORIGIN: push.origin,
    FCM_ORIGIN: push.origin,
    GRACE_ENCLAVE_ORIGIN: graceEnclave.origin,
    GRACE_ENCLAVE_URL: graceEnclave.origin,
    VITE_ENCLAVE_API_ORIGIN: graceEnclave.origin,
  };

  const seedInfo = buildSeedGuide({
    graceCloudOrigin: base.graceCloud.origin,
    googleOrigin: base.google.origin,
    stripeOrigin: base.stripe.origin,
    cartesiaOrigin: base.cartesia.origin,
    connectivityOrigin: base.connectivity.origin,
    dnsAutoconfigOrigin: base.dnsAutoconfig.origin,
    mailProvidersOrigin: base.mailProviders.origin,
    defaultSessionToken: base.defaultSessionToken,
    phase2Origins: {
      graceEnclaveOrigin: graceEnclave.origin,
      uberHealthOrigin: uberHealth.origin,
      lyftHealthcareOrigin: lyftHealthcare.origin,
      groceryOrigin: grocery.origin,
      mealmeOrigin: mealme.origin,
      checkbookPlaidOrigin: checkbookPlaid.origin,
      rxnormOpenfdaOrigin: rxnormOpenfda.origin,
      googlePlacesOrigin: googlePlaces.origin,
      telnyxOrigin: telnyx.origin,
      livekitOrigin: livekit.origin,
      awsKmsS3Origin: awsKmsS3.origin,
    },
  });

  return {
    ...base,
    uberHealth,
    lyftHealthcare,
    telnyx,
    livekit,
    rxnormOpenfda,
    grocery,
    mealme,
    checkbookPlaid,
    googlePlaces,
    awsKmsS3,
    push,
    graceEnclave,
    seedInfo,
    env,
    origins: [...base.origins, ...phase2.map((item) => item.origin)],
    resetAll: (namespace?: string) => {
      base.resetAll(namespace);
      for (const item of phase2) item.reset(namespace);
    },
    stopAll: async () => {
      await Promise.all([base.stopAll(), ...phase2.map((item) => item.stop())]);
    },
  };
}
