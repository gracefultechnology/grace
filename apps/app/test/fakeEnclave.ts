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
    const reply = (payload: unknown, code = status) => Response.json(payload, { status: code });
    const ack = (extra: Record<string, unknown> = {}, householdId: number | string = 1) => {
      auditSeq += 1;
      return reply({ ok: true, householdId, auditSeq, ...extra });
    };
    const jsonBody = () => (body !== "" ? JSON.parse(body) as Record<string, unknown> : {});
    if (path === "/api/product/enclave/health") {
      return reply({ status: "ok", zoneMode: "two-zone-hipaa", enclaveHostZone: "zone-1-aws-alb" });
    }
    if (path === "/api/product/enclave/calling") {
      return ack({
        ...(options.calling === undefined ? {} : { state: options.calling() }),
        livekit: {
          url: "wss://livekit.grace.test",
          roomName: "grace-household-1",
          token: "lk_test_token_1",
        },
      });
    }
    if (path === "/api/product/enclave/concierge/bill-pay" && options.websiteBill) {
      return reply(options.websiteBill(entry));
    }
    if (path === "/api/product/enclave/concierge/rides") {
      const parsedBody = jsonBody();
      if (method === "GET" && options.rideStatus) {
        auditSeq += 1;
        return reply(options.rideStatus());
      }
      if (options.ridePrice && (parsedBody.action === "triggerReadyToGoHome" || parsedBody.action === "quoteRide")) {
        auditSeq += 1;
        const result = parsedBody.action === "quoteRide" ? { quote: options.ridePrice(parsedBody) } : undefined;
        return reply({ householdId: "household-1", vertical: "rides", action: parsedBody.action, auditSeq, result });
      }
      if (parsedBody.action === "bookRide" && options.rideBooking) {
        auditSeq += 1;
        return reply(options.rideBooking);
      }
      if (parsedBody.action === "bookRide" || method === "GET") {
        return ack({
          tripRef: `trip-${str(parsedBody.id, "1")}`,
          driver: { firstName: "Elena", carModel: "Blue Honda CR-V", plate: "8AB-209", etaMin: 5 },
        });
      }
      return ack();
    }
    if (path === "/api/product/enclave/concierge/grocery" && method === "GET" && options.grocery !== undefined) {
      return ack({ state: options.grocery });
    }
    if (path === "/api/product/enclave/concierge/medications") {
      const parsedBody = jsonBody();
      if (method === "GET") {
        auditSeq += 1;
        return reply({
          ok: true,
          householdId: 1,
          vertical: "medications",
          ...(options.medicines ? { state: options.medicines } : {}),
          ...(options.refillChannel ? { refillChannel: true } : {}),
        });
      }
      if (parsedBody.action === "searchDrugs") {
        const first = str(parsedBody.term, "").toLowerCase().split(/\s+/)[0] ?? "";
        const catalog = [
          { rxcui: "860975", name: "metformin hydrochloride 500 MG Oral Tablet" },
          { rxcui: "861007", name: "metformin hydrochloride 1000 MG Oral Tablet" },
          { rxcui: "617310", name: "atorvastatin 20 MG Oral Tablet" },
        ];
        return ack({ matches: first === "" ? [] : catalog.filter((drug) => drug.name.startsWith(first)) });
      }
      return ack({
        label: {
          genericName: "Lisinopril",
          labelSummary: "Take once daily as directed on your pharmacy label.",
          storageGuidance: "Store at room temperature away from moisture.",
        },
      });
    }
    if (path === "/api/product/enclave/concierge/home-services") {
      const parsedBody = jsonBody();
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
        return ack({ candidates: [], searchedPlaces: false, state: homeServices });
      }
      return ack({ candidates: [], ...(method === "GET" && options.homeServices !== undefined ? { state: homeServices } : {}) });
    }
    if (path === "/api/product/enclave/concierge/voice") {
      return ack({ callRef: `voice-${auditSeq + 1}`, poolDid: "+18005550100" });
    }
    if (path === "/api/product/enclave/companion/stations") {
      if (method === "POST") {
        const parsedBody = JSON.parse(body) as { expectedRevision?: number; data?: Record<string, unknown> };
        if (parsedBody.expectedRevision !== undefined && parsedBody.expectedRevision !== savedStations.revision) {
          return reply({ error: "companion_sync_conflict" }, 409);
        }
        savedStations.revision += 1;
        savedStations.data = parsedBody.data ?? {};
      }
      return reply({ householdId: "household-1", area: "stations", revision: savedStations.revision, data: savedStations.data });
    }
    if (path === "/api/product/enclave/companion/media" && method === "GET" && options.shows !== undefined) {
      return Response.json({ householdId: "household-1", area: "media", revision: 1, data: { clips: [], shows: options.shows, onTablet: [] } }, { status });
    }
    if (path === "/api/product/enclave/reminders") {
      return ack({ revision: auditSeq + 1, reminders: [] });
    }
    if (path === "/api/product/enclave/wellness") {
      return ack({ revision: auditSeq + 1, state: {} });
    }
    if (path === "/api/product/enclave/device/hardening") {
      return ack({ deviceId: "primary-tablet", revision: auditSeq + 1, state: { enrolled: false } });
    }
    if (path === "/api/product/enclave/circle" && body.includes('"inviteMember"')) {
      auditSeq += 1;
      const { memberId } = JSON.parse(body) as { memberId: string };
      return Response.json({ householdId: "household-1", action: "inviteMember", memberId, inviteToken: `code-for-${memberId}`, auditSeq }, { status: 201 });
    }
    if (path.startsWith("/api/product/enclave/")) {
      return ack({}, "household-1");
    }
    return reply({ ok: true });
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
