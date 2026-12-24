// spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"; spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"; spec/shared/calling.md, "Story: Call someone from the tablet"
import type { Medicines, Services } from "@repo/concierge";
import { onTestFinished } from "vitest";
import { createEnclaveClient } from "../src/enclaveClient.vibe";
import { testServicesFixture } from "./careFixtures.ts";

export type FakeEnclaveRequest = {
  readonly path: string;
  readonly method: string;
  readonly body: string;
  readonly authorization: string | null;
};

type HouseholdServices = Omit<Services, "homeAddress"> & { readonly homeAddress: unknown };

type FetchHandler = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

const nativeFetch: typeof globalThis.fetch = globalThis.fetch;
let activeEnclaveHandler: FetchHandler | undefined;
const enclaveFetchDelegate: typeof globalThis.fetch = (input, init) => (
  activeEnclaveHandler !== undefined ? activeEnclaveHandler(input, init) : nativeFetch(input, init)
);
globalThis.fetch = enclaveFetchDelegate;

export function fakeEnclave(
  answer: (request: FakeEnclaveRequest, count: number) => number | Promise<number> = () => 200,
  options: {
    readonly sessionToken?: string;
    readonly rideBooking?: Readonly<Record<string, unknown>>;
    readonly rideStatus?: () => Readonly<Record<string, unknown>>;
    readonly ridePrice?: (data: Readonly<Record<string, unknown>>) => unknown;
    readonly websiteBill?: (request: FakeEnclaveRequest) => unknown;
    readonly refillChannel?: boolean;
    readonly medicines?: Medicines;
    readonly stations?: readonly Record<string, unknown>[];
    readonly shows?: readonly Record<string, unknown>[];
    readonly grocery?: unknown;
    readonly calling?: () => Readonly<Record<string, unknown>>;
    readonly homeServices?: HouseholdServices;
  } = {},
) {
  const str = (value: unknown, fallback: string) => (typeof value === "string" && value !== "" ? value : fallback);
  const requests: FakeEnclaveRequest[] = [];
  let auditSeq = 0;
  let homeServices: HouseholdServices = options.homeServices ?? testServicesFixture();
  const savedStations: { revision: number; data: Record<string, unknown> } = options.stations === undefined
    ? { revision: 0, data: {} }
    : { revision: 1, data: { stations: options.stations, onTablet: [] } };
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
          ...(options.calling === undefined ? {} : { state: options.calling() }),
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
      return Response.json(
        { ok: true, householdId: 1, auditSeq, ...(method === "GET" && options.grocery !== undefined ? { state: options.grocery } : {}) },
        { status },
      );
    }
    if (path === "/api/product/enclave/concierge/medications") {
      auditSeq += 1;
      const parsedBody = body !== "" ? JSON.parse(body) as Record<string, unknown> : {};
      if (method === "GET") {
        return Response.json({
          ok: true,
          householdId: 1,
          vertical: "medications",
          ...(options.medicines ? { state: options.medicines } : {}),
          ...(options.refillChannel ? { refillChannel: true } : {}),
        }, { status });
      }
      if (parsedBody.action === "searchDrugs") {
        const first = str(parsedBody.term, "").toLowerCase().split(/\s+/)[0] ?? "";
        const catalog = [
          { rxcui: "860975", name: "metformin hydrochloride 500 MG Oral Tablet" },
          { rxcui: "861007", name: "metformin hydrochloride 1000 MG Oral Tablet" },
          { rxcui: "617310", name: "atorvastatin 20 MG Oral Tablet" },
        ];
        return Response.json(
          { ok: true, householdId: 1, auditSeq, matches: first === "" ? [] : catalog.filter((drug) => drug.name.startsWith(first)) },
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
      if (parsedBody.action === "setUpServices") homeServices = { ...homeServices, setUp: true };
      if (parsedBody.action === "setServiceCap") homeServices = { ...homeServices, serviceCapCents: Number(parsedBody.serviceCapCents) };
      if (parsedBody.action === "addTrustedPro") {
        const proId = str(parsedBody.proId, "pro");
        homeServices = {
          ...homeServices,
          trustedPros: [...homeServices.trustedPros, proId],
          proPhones: [...homeServices.proPhones, { proId, phone: str(parsedBody.phone, "") }],
        };
      }
      if (parsedBody.action === "requestQuotes") {
        const jobId = str(parsedBody.jobId, "job");
        const plumber = parsedBody.category === "Plumber" && homeServices.trustedPros.includes("Mike's Plumbing");
        homeServices = {
          ...homeServices,
          jobs: [...homeServices.jobs, {
            id: jobId, category: parsedBody.category === "Plumber" ? "Plumber" : "Electrician", summary: str(parsedBody.summary, "Help"), phase: "Asking", legwork: "GraceCalls", urgent: false,
            trustedChecked: true, searchedPlaces: false, pickedPro: "", pickedSlot: 0, pickedRevision: 0, pickedPriceCents: 0, coSignNeeded: false,
            coSignedBy: "NoTap", coSignedPro: "", coSignedRevision: 0, caregiverDeclined: false, tappedBy: "NoTap", hireTaps: 0, addressReleased: false,
            bookedEvidence: "", completedBy: "NoTap", invoiceRef: "", cancelling: false,
          }],
          asks: plumber && homeServices.trustedPros.includes("Mike's Plumbing") ? [...homeServices.asks, {
            jobId, proId: "Mike's Plumbing", businessName: "Mike's Plumbing", source: "TrustedPro", status: "Calling",
            priceKind: "FixedPrice", priceCents: 0, priceHiCents: 0, slot: 0, revision: 0, evidenceRef: "",
          }] : homeServices.asks,
        };
        return Response.json({ ok: true, householdId: 1, auditSeq, candidates: [], searchedPlaces: false, state: homeServices }, { status });
      }
      return Response.json(
        { ok: true, householdId: 1, auditSeq, candidates: [], ...(method === "GET" && options.homeServices !== undefined ? { state: homeServices } : {}) },
        { status },
      );
    }
    if (path === "/api/product/enclave/concierge/voice") {
      auditSeq += 1;
      return Response.json(
        { ok: true, householdId: 1, auditSeq, callRef: `voice-${auditSeq}`, poolDid: "+18005550100" },
        { status },
      );
    }
    if (path === "/api/product/enclave/companion/stations") {
      if (method === "POST") {
        const parsedBody = JSON.parse(body) as { expectedRevision?: number; data?: Record<string, unknown> };
        if (parsedBody.expectedRevision !== undefined && parsedBody.expectedRevision !== savedStations.revision) {
          return Response.json({ error: "companion_sync_conflict" }, { status: 409 });
        }
        savedStations.revision += 1;
        savedStations.data = parsedBody.data ?? {};
      }
      return Response.json({ householdId: "household-1", area: "stations", revision: savedStations.revision, data: savedStations.data }, { status });
    }
    if (path === "/api/product/enclave/companion/media" && method === "GET" && options.shows !== undefined) {
      return Response.json({ householdId: "household-1", area: "media", revision: 1, data: { clips: [], shows: options.shows, onTablet: [] } }, { status });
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
    if (path === "/api/product/enclave/circle" && body.includes('"inviteMember"')) {
      auditSeq += 1;
      const { memberId } = JSON.parse(body) as { memberId: string };
      return Response.json({ householdId: "household-1", action: "inviteMember", memberId, inviteToken: `code-for-${memberId}`, auditSeq }, { status: 201 });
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
  return { requests, savedStations, client: createEnclaveClient(enclaveOrigin, token) };
}
