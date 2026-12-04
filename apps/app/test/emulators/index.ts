export { startMailDiscoveryEmulator } from "./autoconfig.ts";
export { createCloudControlPlane } from "./cloud.ts";
export { signStripeWebhook, startStripeEmulator } from "./stripe.ts";

declare module "vitest" {
  interface ProvidedContext {
    mailDiscovery: string;
    stripe: string;
  }
}
