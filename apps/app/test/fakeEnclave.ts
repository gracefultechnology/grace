// spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"; spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"; spec/shared/calling.md, "Story: Call someone from the tablet"
import { onTestFinished } from "vitest";
import { createEnclaveClient } from "../src/enclaveClient.vibe";

export type FakeEnclaveRequest = {
  readonly path: string;
  readonly method: string;
  readonly body: string;
  readonly authorization: string | null;
};

type FetchHandler = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

const nativeFetch: typeof globalThis.fetch = globalThis.fetch;
let activeEnclaveHandler: FetchHandler | undefined;
const enclaveFetchDelegate: typeof globalThis.fetch = (input, init) => (
  activeEnclaveHandler !== undefined ? activeEnclaveHandler(input, init) : nativeFetch(input, init)
);
globalThis.fetch = enclaveFetchDelegate;

export function fakeEnclave(
  answer: (request: FakeEnclaveRequest, count: number) => number | Promise<number> = () => 200,
  options: { readonly sessionToken?: string; readonly rideBooking?: Readonly<Record<string, unknown>>; readonly rideStatus?: () => Readonly<Record<string, unknown>>; readonly ridePrice?: (data: Readonly<Record<string, unknown>>) => unknown; readonly websiteBill?: (request: FakeEnclaveRequest) => unknown } = {},
) {
  const str = (value: unknown, fallback: string) => (typeof value === "string" && value !== "" ? value : fallback);
  const requests: FakeEnclaveRequest[] = [];
  let auditSeq = 0;
  const enclaveOrigin = "https://enclave.grace.test";
  const previousHandler = activeEnclaveHandler;
  const handler: FetchHandler = async (input, init) => {
    const rawUrl = String(input instanceof Request ? input.url : input);
    if (!rawUrl.startsWith(enclaveOrigin + "/")) {
      return previousHandler !== undefined ? previousHandler(input, init) : nativeFetch(input, init);
    }
    const parsed = URL.parse(rawUrl);
    const path = parsed?.pathname ?? rawUrl;
    const method = init?.method ?? (input instanceof Request ? input.method : "GET");
    const rawBody = init?.body ?? (input instanceof Request ? input.clone().body : null);
    const body = typeof rawBody === "string"
      ? rawBody
      : rawBody instanceof Uint8Array
        ? new TextDecoder().decode(rawBody)
        : rawBody !== null && rawBody !== undefined
          ? await new Response(rawBody).text()
          : "";
    const headers = new Headers(input instanceof Request ? input.headers : undefined);
    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    }
    const authorization = headers.get("Authorization");
    const entry: FakeEnclaveRequest = { path, method, body, authorization };
    const count = requests.push(entry);
    const status = await answer(entry, count);
    if (status < 200 || status >= 300) {
      return Response.json({ error: "enclave_refused" }, { status });
    }
    if (path === "/api/product/enclave/health") {
      return Response.json(
        { status: "ok", zoneMode: "two-zone-hipaa", enclaveHostZone: "zone-1-aws-alb" },
        { status },
      );
    }
    if (path === "/api/product/enclave/audit") {
      auditSeq += 1;
      return Response.json({ ok: true, householdId: "household-1", auditSeq }, { status });
    }
    if (path === "/api/product/enclave/calling") {
      auditSeq += 1;
      return Response.json(
        {
          ok: true,
          householdId: 1,
          auditSeq,
          livekit: {
            url: "wss://livekit.grace.test",
            roomName: "grace-household-1",
            token: "lk_test_token_1",
          },
        },
        { status },
      );
    }
    if (path === "/api/product/enclave/concierge/bill-pay" && options.websiteBill) {
      return Response.json(options.websiteBill(entry), { status });
    }
    if (path === "/api/product/enclave/concierge/rides") {
      auditSeq += 1;
      const parsedBody = body !== "" ? JSON.parse(body) as Record<string, unknown> : {};
      if (method === "GET" && options.rideStatus) return Response.json(options.rideStatus(), { status });
      if (options.ridePrice && (parsedBody.action === "triggerReadyToGoHome" || parsedBody.action === "quoteRide")) {
        const result = parsedBody.action === "quoteRide" ? { quote: options.ridePrice(parsedBody) } : undefined;
        return Response.json({ householdId: "household-1", vertical: "rides", action: parsedBody.action, auditSeq, result }, { status });
      }
      if (parsedBody.action === "bookRide" && options.rideBooking) return Response.json(options.rideBooking, { status });
      if (parsedBody.action === "bookRide" || method === "GET") {
        return Response.json(
          {
            ok: true,
            householdId: 1,
            auditSeq,
            tripRef: `trip-${str(parsedBody.id, "1")}`,
            driver: { firstName: "Elena", carModel: "Blue Honda CR-V", plate: "8AB-209", etaMin: 5 },
          },
          { status },
        );
      }
      return Response.json({ ok: true, householdId: 1, auditSeq }, { status });
    }
    if (path === "/api/product/enclave/concierge/grocery") {
      auditSeq += 1;
      const parsedBody = body !== "" ? JSON.parse(body) as Record<string, unknown> : {};
      return Response.json(
        {
          ok: true,
          householdId: 1,
          auditSeq,
          orderRef: `rcpt-${str(parsedBody.id, "1")}`,
          receiptRef: `rcpt-${str(parsedBody.id, "1")}`,
          windowEnd: 180,
        },
        { status },
      );
    }
    if (path === "/api/product/enclave/concierge/medications") {
      auditSeq += 1;
      const parsedBody = body !== "" ? JSON.parse(body) as Record<string, unknown> : {};
      if (parsedBody.action === "requestPharmacyRefill") {
        return Response.json(
          {
            ok: true,
            householdId: 1,
            auditSeq,
            observedCopay: 1000,
            confirmationRef: `rx-${str(parsedBody.medId, "med")}`,
          },
          { status },
        );
      }
      return Response.json(
        {
          ok: true,
          householdId: 1,
          auditSeq,
          label: {
            genericName: "Lisinopril",
            labelSummary: "Take once daily as directed on your pharmacy label.",
            storageGuidance: "Store at room temperature away from moisture.",
          },
        },
        { status },
      );
    }
    if (path === "/api/product/enclave/concierge/home-services") {
      auditSeq += 1;
      const parsedBody = body !== "" ? JSON.parse(body) as Record<string, unknown> : {};
      if (parsedBody.action === "releaseAddressAndDispatch") {
        return Response.json(
          {
            ok: true,
            householdId: 1,
            auditSeq,
            agreed: true,
            evidenceRef: `book-${str(parsedBody.jobId, "job")}`,
          },
          { status },
        );
      }
      if (parsedBody.action === "requestQuotes") {
        const jobId = str(parsedBody.jobId, "job");
        const proId = str(parsedBody.proId, "pro-1");
        const category = str(parsedBody.category, "Plumber");
        const priceCents = typeof parsedBody.priceCents === "number" ? parsedBody.priceCents : 12000;
        const priceKind = str(parsedBody.priceKind, "PriceRange");
        const priceHiCents = priceKind === "PriceRange" ? priceCents + 2500 : priceCents;
        const slot = typeof parsedBody.slot === "number" ? parsedBody.slot : 1;
        return Response.json(
          {
            ok: true,
            householdId: 1,
            auditSeq,
            candidates: [{ vendorId: proId, displayName: proId, category, ratingTenths: 48 }],
            call: { receipt: { callRef: `voice-${jobId}`, poolDid: "+18005550100" } },
            quote: { proId, priceKind, priceCents, priceHiCents, slot },
          },
          { status },
        );
      }
      if (parsedBody.action === "cancelService") {
        return Response.json({ ok: true, householdId: 1, auditSeq, confirmed: true }, { status });
      }
      return Response.json({ ok: true, householdId: 1, auditSeq, candidates: [] }, { status });
    }
    if (path === "/api/product/enclave/concierge/voice") {
      auditSeq += 1;
      return Response.json(
        { ok: true, householdId: 1, auditSeq, callRef: `voice-${auditSeq}`, poolDid: "+18005550100" },
        { status },
      );
    }
    if (path === "/api/product/enclave/reminders") {
      auditSeq += 1;
      return Response.json({ ok: true, householdId: 1, revision: auditSeq, reminders: [], auditSeq }, { status });
    }
    if (path === "/api/product/enclave/wellness") {
      auditSeq += 1;
      return Response.json({ ok: true, householdId: 1, revision: auditSeq, state: {}, auditSeq }, { status });
    }
    if (path === "/api/product/enclave/device/hardening") {
      auditSeq += 1;
      return Response.json(
        { ok: true, householdId: 1, deviceId: "primary-tablet", revision: auditSeq, state: { enrolled: false }, auditSeq },
        { status },
      );
    }
    if (path.startsWith("/api/product/enclave/")) {
      auditSeq += 1;
      return Response.json({ ok: true, householdId: "household-1", auditSeq }, { status });
    }
    return Response.json({ ok: true }, { status });
  };
  activeEnclaveHandler = handler;
  onTestFinished(() => {
    if (activeEnclaveHandler === handler) {
      activeEnclaveHandler = previousHandler;
    }
  });
  const token = options.sessionToken ?? "test-enclave-session-token";
  return { requests, client: createEnclaveClient(enclaveOrigin, token) };
}
