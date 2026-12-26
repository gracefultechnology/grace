import type { DeploymentReceipt } from "vibestack/alchemy";
import { defineCommand } from "../runner.ts";
import { parseEnclaveTargetUrl } from "./parse.ts";

interface ZoneOneProbeSummary {
  readonly ok: boolean;
  readonly origin: string;
  readonly status: number;
  readonly zoneOk: boolean;
  readonly cfProxyDetected: boolean;
  readonly detail: string;
}

interface VerifyLiveSummary {
  readonly stage: "staging" | "production";
  readonly apiOrigin: string;
  readonly webOrigin: string;
  readonly companionOrigin?: string;
  readonly conciergeOrigin?: string;
  readonly enclaveOrigin?: string;
  readonly api: DeploymentReceipt;
  readonly web: DeploymentReceipt;
  readonly companion?: DeploymentReceipt;
  readonly concierge?: DeploymentReceipt;
  readonly enclave?: ZoneOneProbeSummary;
}

interface StageOrigins {
  readonly apiOrigin: string;
  readonly webOrigin: string;
  readonly companionOrigin?: string;
  readonly conciergeOrigin?: string;
  readonly enclaveOrigin?: string;
}

const stageOrigins: Readonly<Record<"staging" | "production", StageOrigins>> = {
  staging: {
    apiOrigin: "https://api-staging.graceforseniors.com",
    webOrigin: "https://app-staging.graceforseniors.com",
  },
  production: {
    apiOrigin: "https://api.graceforseniors.com",
    webOrigin: "https://app.graceforseniors.com",
    companionOrigin: "https://companion.graceforseniors.com",
    conciergeOrigin: "https://companion.graceforseniors.com",
    enclaveOrigin: "https://enclave.graceforseniors.com",
  },
};

export function parseVerifyLiveStage(raw: string | undefined): "staging" | "production" | undefined {
  if (raw === undefined) return "staging";
  const normalized = raw.trim().toLowerCase();
  if (normalized === "staging") return "staging";
  if (normalized === "production" || normalized === "prod") return "production";
  return undefined;
}

function hasOkStatus(payload: unknown): boolean {
  return Boolean(payload && typeof payload === "object" && (payload as Record<string, unknown>).status === "ok");
}

function hasAuthProviderBooleans(payload: unknown): boolean {
  if (!payload || typeof payload !== "object") return false;
  const rec = payload as Record<string, unknown>;
  return typeof rec.google === "boolean" && typeof rec.email === "boolean" && typeof rec.sms === "boolean";
}

function listsAndroidPackage(payload: unknown, packageName: string): boolean {
  if (!Array.isArray(payload)) return false;
  return payload.some((item: unknown) => {
    const target = item && typeof item === "object" ? (item as Record<string, unknown>).target : undefined;
    return Boolean(target && typeof target === "object" && (target as Record<string, unknown>).package_name === packageName);
  });
}

function listsGraceAndroidApp(payload: unknown): boolean {
  return listsAndroidPackage(payload, "technology.graceful.grace");
}

function listsCompanionAndroidApp(payload: unknown): boolean {
  return listsAndroidPackage(payload, "technology.graceful.companion");
}

async function probeZoneOneEnclave(enclaveOrigin: string): Promise<ZoneOneProbeSummary> {
  const parsed = parseEnclaveTargetUrl(enclaveOrigin);
  if (!parsed) {
    return {
      ok: false,
      origin: enclaveOrigin,
      status: 0,
      zoneOk: false,
      cfProxyDetected: false,
      detail: `Invalid Zone-1 enclave URL "${enclaveOrigin}"`,
    };
  }
  const endpoint = new URL("/health", parsed);
  try {
    const response = await fetch(endpoint, { method: "GET", signal: AbortSignal.timeout(10_000) });
    const cfProxyDetected = response.headers.has("cf-ray")
      || response.headers.has("cf-connecting-ip")
      || (response.headers.get("server")?.toLowerCase().includes("cloudflare") ?? false);
    let zoneOk = false;
    try {
      const body: unknown = await response.json();
      if (body && typeof body === "object") {
        const rec = body as Record<string, unknown>;
        zoneOk = rec.status === "ok" && rec.zone === "zone-1-hipaa-phi-enclave";
      }
    } catch {
      zoneOk = false;
    }
    const ok = response.status === 200 && zoneOk && !cfProxyDetected;
    return {
      ok,
      origin: enclaveOrigin,
      status: response.status,
      zoneOk,
      cfProxyDetected,
      detail: ok
        ? `Zone-1 ${endpoint.toString()} returned HTTP 200 zone-1-hipaa-phi-enclave without Cloudflare proxy headers`
        : `status=${String(response.status)} zoneOk=${String(zoneOk)} cfProxyDetected=${String(cfProxyDetected)}`,
    };
  } catch (error: unknown) {
    return {
      ok: false,
      origin: enclaveOrigin,
      status: 0,
      zoneOk: false,
      cfProxyDetected: false,
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}

const VERIFY_LIVE_USAGE = "pnpm cli verify-live [--stage staging|production] [--api-url <url>] [--web-url <url>] [--companion-url <url>] [--concierge-url <url>] [--enclave-url <url>] [--json]";

export const verifyLiveCommand = defineCommand({
  name: "verify-live",
  summary: "Verify live Grace Cloud API, Web, Companion, Concierge, and Zone-1 enclave health and isolation",
  usage: VERIFY_LIVE_USAGE,
  flags: {
    stage: {
      kind: "string",
      short: "s",
      description: "Target hosted stage (staging or production; defaults to staging)",
    },
    "api-url": {
      kind: "string",
      description: "Override API origin URL to probe",
    },
    "web-url": {
      kind: "string",
      description: "Override Web origin URL to probe",
    },
    "companion-url": {
      kind: "string",
      description: "Override Companion origin URL to probe",
    },
    "concierge-url": {
      kind: "string",
      description: "Override Concierge console origin URL to probe",
    },
    "enclave-url": {
      kind: "string",
      description: "Override Zone-1 HIPAA enclave origin URL to probe",
    },
  },
  run: async ({ flags, positionals }) => {
    if (positionals.length > 0) return { ok: false, message: `Usage: ${VERIFY_LIVE_USAGE}`, exitCode: 2 };
    const stageKey = parseVerifyLiveStage(flags.stage);
    if (stageKey === undefined) {
      return { ok: false, message: `Invalid --stage "${String(flags.stage)}": expected staging or production.`, exitCode: 2 };
    }
    const { verifyDeploymentEndpoints } = await import("vibestack/alchemy");
    const defaults = stageOrigins[stageKey];
    const hasCustomOrigins =
      flags["api-url"] !== undefined
      || flags["web-url"] !== undefined
      || flags["companion-url"] !== undefined
      || flags["concierge-url"] !== undefined
      || flags["enclave-url"] !== undefined;

    const apiOrigin = flags["api-url"] ?? defaults.apiOrigin;
    const webOrigin = flags["web-url"] ?? defaults.webOrigin;
    const companionOrigin = flags["companion-url"] ?? (hasCustomOrigins ? undefined : defaults.companionOrigin);
    const conciergeOrigin = flags["concierge-url"] ?? flags["companion-url"] ?? (hasCustomOrigins ? undefined : defaults.conciergeOrigin);
    const enclaveOrigin = flags["enclave-url"] ?? (hasCustomOrigins ? undefined : defaults.enclaveOrigin);

    const api = await verifyDeploymentEndpoints(
      apiOrigin,
      [
        { path: "/api/health", expectedStatus: 200, expectJson: hasOkStatus },
        { path: "/api/auth/providers", expectedStatus: 200, expectJson: hasAuthProviderBooleans },
        { path: "/checkout-outcome.paid.html", expectedStatus: 404 },
      ],
      { throwOnFailure: false },
    );

    const web = await verifyDeploymentEndpoints(
      webOrigin,
      [
        { path: "/.well-known/assetlinks.json", expectedStatus: 200, expectJson: listsGraceAndroidApp },
        {
          path: "/android/passwords/approve",
          expectedStatus: 200,
          expectedHeaders: {
            "content-security-policy": /frame-ancestors\s+'none'/i,
            "referrer-policy": /no-referrer/i,
            "cache-control": /no-store/i,
          },
        },
        { path: "/return-to-app.html", expectedStatus: 404 },
        { path: "/%72eturn-to-app.html", expectedStatus: 404 },
      ],
      { throwOnFailure: false },
    );

    const companion = companionOrigin
      ? await verifyDeploymentEndpoints(
          companionOrigin,
          [
            { path: "/", expectedStatus: 200 },
            { path: "/.well-known/assetlinks.json", expectedStatus: 200, expectJson: listsCompanionAndroidApp },
          ],
          { throwOnFailure: false },
        )
      : undefined;

    const concierge = conciergeOrigin
      ? await verifyDeploymentEndpoints(
          conciergeOrigin,
          [{ path: "/concierge", expectedStatus: 200 }],
          { throwOnFailure: false },
        )
      : undefined;

    const enclave = enclaveOrigin ? await probeZoneOneEnclave(enclaveOrigin) : undefined;

    const data: VerifyLiveSummary = {
      stage: stageKey,
      apiOrigin,
      webOrigin,
      ...(companionOrigin ? { companionOrigin } : {}),
      ...(conciergeOrigin ? { conciergeOrigin } : {}),
      ...(enclaveOrigin ? { enclaveOrigin } : {}),
      api,
      web,
      ...(companion ? { companion } : {}),
      ...(concierge ? { concierge } : {}),
      ...(enclave ? { enclave } : {}),
    };

    const allOk =
      api.ok
      && web.ok
      && (companion === undefined || companion.ok)
      && (concierge === undefined || concierge.ok)
      && (enclave === undefined || enclave.ok);

    if (!allOk) {
      const checked = [apiOrigin, webOrigin, companionOrigin, conciergeOrigin, enclaveOrigin].filter(Boolean).join(", ");
      return {
        ok: false,
        message: `Live verification failed for ${stageKey} (${checked}).`,
        exitCode: 1,
        data,
      };
    }

    const totalProbes =
      api.probes.length
      + web.probes.length
      + (companion?.probes.length ?? 0)
      + (concierge?.probes.length ?? 0)
      + (enclave ? 1 : 0);
    return {
      ok: true,
      data,
      lines: [`verified ${stageKey}: ${apiOrigin} and ${webOrigin} (${String(totalProbes)} probes ok)`],
    };
  },
});
