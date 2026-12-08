// spec/cloud/providerAdapters.md, "Story: Admit internal enclave provider requests and translate them to vendor sandboxes"; spec/cloud/providerAdapters.md, "Story: Verify vendor webhooks over the raw body and forward signed normalized events to the enclave"; spec/cloud/providerAdapters.md, "Story: Preview a synthetic NYC grocery basket through MealMe"
import { createHmac } from "node:crypto"
import { Effect } from "effect"
import { effectDriver } from "vibestack/testing"
import type { Filed } from "../../gen/_conformance.ts"
import type { Driver, Options } from "../../gen/cloud__providerAdapters.conformance.ts"
import type { AdapterCaller } from "../../gen/cloud__providerAdapters.ts"
import { adapterCalledBy } from "../../src/adapters/caller.auth.vibe"
import type { ForwardedProviderEvent, ProviderAdapterEnv } from "../../src/adapters/schemas.ts"
import {
  forwardVerifiedProviderEvent,
  handleProviderAdapterRequest,
  providerAdapterMachineLayer,
  readProviderAdapterState,
} from "../../src/providerAdapter.vibe"

const ADAPTER_CALLERS = new Set<string>(["InternalEnclave", "CheckbookWebhook", "UberHealthWebhook"])
const isAdapterCaller = (value: unknown): value is AdapterCaller =>
  typeof value === "string" && ADAPTER_CALLERS.has(value)

const DRIVER_NOW_MS = 1765150000000
const DRIVER_NOW_SEC = Math.floor(DRIVER_NOW_MS / 1000)

const DRIVER_ENV: ProviderAdapterEnv = {
  PLAID_API_KEY: "driver-plaid-internal",
  CHECKBOOK_API_KEY: "driver-checkbook-internal",
  GROCERY_API_KEY: "driver-grocery-internal",
  UBER_HEALTH_API_KEY: "driver-uber-internal",
  ENCLAVE_ORIGIN: "https://enclave.driver.test",
  ENCLAVE_SYSTEM_SECRET: "driver-enclave-system-secret",
  PLAID_CLIENT_ID: "driver-plaid-cid",
  PLAID_SECRET: "driver-plaid-sec",
  PLAID_BASE_URL: "https://plaid.driver.test",
  PLAID_TOKEN_KEY: "driver-plaid-token-key",
  CHECKBOOK_PUBLISHABLE_KEY: "driver-cb-pub",
  CHECKBOOK_SECRET_KEY: "driver-cb-sec",
  CHECKBOOK_BASE_URL: "https://checkbook.driver.test",
  CHECKBOOK_WEBHOOK_SECRET: "driver-cb-wh-secret",
  INSTACART_API_KEY: "driver-instacart-key",
  INSTACART_BASE_URL: "https://instacart.driver.test",
  ENCLAVE_ZONE_MODE: "synthetic-pilot",
  MEALME_API_KEY: "driver-mealme-key",
  UBER_HEALTH_CLIENT_ID: "driver-uber-cid",
  UBER_HEALTH_CLIENT_SECRET: "driver-uber-csec",
  UBER_HEALTH_BASE_URL: "https://uber.driver.test",
  UBER_AUTH_URL: "https://auth.uber.driver.test",
  FORWARD_MAX_ATTEMPTS: "1",
}

const adapterReceipts = new Map<string, readonly Filed[]>()

function makeDriverFetch(enclaveStatus: number): typeof fetch {
  return (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url
    if (url.includes("enclave.driver.test")) {
      return Promise.resolve(
        new Response(JSON.stringify({ ok: enclaveStatus >= 200 && enclaveStatus < 300 }), {
          status: enclaveStatus,
          headers: { "content-type": "application/json" },
        }),
      )
    }
    if (url.includes("checkbook.driver.test")) {
      return Promise.resolve(
        new Response(JSON.stringify({ id: "cb-drv-1", status: "IN_PROCESS", amount: 12.5 }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
    }
    if (url.includes("plaid.driver.test")) {
      return Promise.resolve(
        new Response(JSON.stringify({ link_token: "link-drv-1", expiration: "2027-01-01T00:00:00Z" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
    }
    if (url.includes("instacart.driver.test")) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            id: "ic-drv-1",
            products_link_url: "https://www.instacart.com/store/lists/ic-drv-1",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
    }
    if (URL.parse(url)?.origin === "https://api.mealme.ai") {
      return Promise.resolve(Response.json({ data: { restaurants: [] } }))
    }
    if (url.includes("auth.uber.driver.test")) {
      return Promise.resolve(
        new Response(JSON.stringify({ access_token: "uber-drv-tok", token_type: "Bearer", expires_in: 3600 }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
    }
    return Promise.resolve(
      new Response(
        JSON.stringify({
          trip_estimates: [
            {
              product_id: "uberx",
              fare_id: "fare-drv-1",
              fare_value: 20,
              fare_high: 25,
              pickup_estimate: 5,
              expires_at: "2027-01-01T00:00:00Z",
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    )
  }
}

function buildCheckbookWebhookRequest(valid: boolean): Request {
  const rawBody = JSON.stringify({
    event: "check.update",
    timestamp: new Date(DRIVER_NOW_MS).toISOString(),
    data: { id: "cb-drv-1", status: "PAID", amount: 12.5, currency: "USD" },
  })
  const nonce = String(DRIVER_NOW_SEC)
  const sig = valid
    ? createHmac("sha256", DRIVER_ENV.CHECKBOOK_WEBHOOK_SECRET ?? "").update(`${rawBody}${nonce}`, "utf8").digest("hex")
    : "0".repeat(64)
  return new Request("https://adapter.driver.test/webhooks/checkbook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      signature: `nonce=${nonce},signature=${sig}`,
    },
    body: rawBody,
  })
}

function buildUberWebhookRequest(valid: boolean): Request {
  const rawBody = JSON.stringify({
    event_id: "uber-evt-drv-1",
    event_time: DRIVER_NOW_SEC,
    event_type: "guests.trips.status_changed",
    resource_href: "https://uber.driver.test/v1/health/trips/uber-req-1",
    meta: { resource_id: "uber-req-1", status: "accepted" },
  })
  const sig = valid
    ? createHmac("sha256", DRIVER_ENV.UBER_HEALTH_CLIENT_SECRET ?? "").update(rawBody, "utf8").digest("hex")
    : "0".repeat(64)
  return new Request("https://adapter.driver.test/webhooks/uber-health", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-uber-signature": sig,
    },
    body: rawBody,
  })
}

const SAMPLE_EVENT: ForwardedProviderEvent = {
  provider: "Checkbook",
  eventId: "cb_driver_event_1",
  providerRef: "cb-drv-1",
  eventType: "check.update",
  status: "paid",
  occurredAt: new Date(DRIVER_NOW_MS).toISOString(),
  evidence: { currency: "USD", amountCents: 1250 },
}

const stepAdapter = (key: string, raw: unknown, by?: unknown) => {
  adapterReceipts.set(key, [])
  if (!isAdapterCaller(by)) return Effect.succeed("refused" as const)
  const eventType =
    typeof raw === "object" && raw !== null && "type" in raw && typeof (raw as { type?: unknown }).type === "string"
      ? (raw as { type: string }).type
      : ""

  if (eventType === "forwardProviderEvent") {
    if (by !== "CheckbookWebhook" && by !== "UberHealthWebhook") {
      return Effect.succeed("refused" as const)
    }
    return forwardVerifiedProviderEvent({
      env: DRIVER_ENV,
      event: SAMPLE_EVENT,
      by: adapterCalledBy(by),
      correlationId: "drv-corr-fwd",
      deps: { fetchImpl: makeDriverFetch(200), nowMs: () => DRIVER_NOW_MS },
    }).pipe(
      Effect.map((res) => {
        if (!res.ok) return "refused" as const
        adapterReceipts.set(key, [res.receipt])
        return "accepted" as const
      }),
      Effect.catch(() => Effect.succeed("refused" as const)),
    )
  }

  let request: Request
  let enclaveStatus = 200
  if (eventType === "admitCheckbook") {
    request = new Request("https://adapter.driver.test/v3/check/digital", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(by === "InternalEnclave" ? { authorization: `Bearer ${DRIVER_ENV.CHECKBOOK_API_KEY ?? ""}` } : {}),
      },
      body: JSON.stringify({ recipient: "Oak Electric", amountCents: 1250, deliveryMode: "DigitalCheck" }),
    })
  } else if (eventType === "admitPlaid") {
    request = new Request("https://adapter.driver.test/v1/link/token", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(by === "InternalEnclave" ? { authorization: `Bearer ${DRIVER_ENV.PLAID_API_KEY ?? ""}` } : {}),
      },
      body: JSON.stringify({ householdRef: "hh-drv-1" }),
    })
  } else if (eventType === "admitInstacart") {
    request = new Request("https://adapter.driver.test/v1/shopping-list-links", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(by === "InternalEnclave" ? { authorization: `Bearer ${DRIVER_ENV.GROCERY_API_KEY ?? ""}` } : {}),
      },
      body: JSON.stringify({ title: "Groceries", items: [{ name: "Milk", quantity: 1 }] }),
    })
  } else if (eventType === "admitMealMePilot") {
    request = new Request("https://adapter.driver.test/v1/grocery/pilot", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(by === "InternalEnclave" ? { authorization: `Bearer ${DRIVER_ENV.GROCERY_API_KEY ?? ""}` } : {}),
      },
      body: JSON.stringify({ action: "search" }),
    })
  } else if (eventType === "admitUberHealth") {
    request = new Request("https://adapter.driver.test/v1/quotes", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(by === "InternalEnclave" ? { authorization: `Bearer ${DRIVER_ENV.UBER_HEALTH_API_KEY ?? ""}` } : {}),
      },
      body: JSON.stringify({
        pickup: { latitude: 40.01, longitude: -83.02, address: "10 Driver Way" },
        dropoff: { latitude: 40.05, longitude: -83.06, address: "20 Clinic Blvd" },
        mobility: "Wheelchair",
      }),
    })
  } else if (eventType === "acceptCheckbookWebhook") {
    request = buildCheckbookWebhookRequest(by === "CheckbookWebhook")
    enclaveStatus = 503
  } else if (eventType === "acceptUberHealthWebhook") {
    request = buildUberWebhookRequest(by === "UberHealthWebhook")
    enclaveStatus = 503
  } else {
    return Effect.succeed("refused" as const)
  }

  return handleProviderAdapterRequest(request, DRIVER_ENV, {
    fetchImpl: makeDriverFetch(enclaveStatus),
    nowMs: () => DRIVER_NOW_MS,
  }).pipe(
    Effect.map(({ response, receipts }) => {
      if (eventType === "acceptCheckbookWebhook" || eventType === "acceptUberHealthWebhook") {
        if (receipts.length === 0) return "refused" as const
        adapterReceipts.set(key, receipts)
        return "accepted" as const
      }
      if (response.status !== 200) return "refused" as const
      adapterReceipts.set(key, receipts)
      return "accepted" as const
    }),
    Effect.catch(() => Effect.succeed("refused" as const)),
  )
}

export const options: Options = {
  keys: ["providerAdapters"],
  walks: 20,
  steps: 35,
  receipts: {
    admitCheckbook: ["checkbook-call"],
    admitPlaid: ["plaid-call"],
    admitInstacart: ["instacart-call"],
    admitMealMePilot: ["mealme-pilot-call"],
    admitUberHealth: ["uber-health-call"],
    acceptCheckbookWebhook: ["checkbook-webhook-verified"],
    acceptUberHealthWebhook: ["uber-health-webhook-verified"],
    forwardProviderEvent: ["provider-event-forwarded"],
  },
}

export const driver: Driver & AsyncDisposable = effectDriver(providerAdapterMachineLayer, {
  dispatch: (key, event, by) => stepAdapter(key, event, by),
  receive: (key, raw, by) => stepAdapter(key, raw, by),
  observe: () => readProviderAdapterState(),
  observeReceipts: (key) => Effect.sync(() => adapterReceipts.get(key) ?? []),
})
