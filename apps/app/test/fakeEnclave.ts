// spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"; spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"; spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/benefits.md, "Story: Find help I may qualify for"
import { createEnclaveClient, type EnclaveFetcher } from "../src/enclaveClient.vibe";

export type FakeEnclaveRequest = {
  readonly path: string;
  readonly method: string;
  readonly body: string;
};

export function fakeEnclave(
  answer: (request: FakeEnclaveRequest, count: number) => number | Promise<number> = () => 200,
) {
  const requests: FakeEnclaveRequest[] = [];
  let auditSeq = 0;
  const fetcher: EnclaveFetcher = async (input, init) => {
    const rawUrl = String(input instanceof Request ? input.url : input);
    const parsed = URL.parse(rawUrl);
    const path = parsed?.pathname ?? rawUrl;
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string"
      ? init.body
      : init?.body instanceof Uint8Array
        ? new TextDecoder().decode(init.body)
        : "";
    const entry: FakeEnclaveRequest = { path, method, body };
    const count = requests.push(entry);
    const status = await answer(entry, count);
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
    if (path === "/api/product/enclave/concierge/rides" && method === "POST") {
      auditSeq += 1;
      return Response.json(
        {
          ok: true,
          householdId: "household-1",
          auditSeq,
          provider: "UberHealth",
          driverName: "Elena",
          vehiclePlate: "4GR-908",
          etaMinutes: 6,
          rideId: `ride-${auditSeq}`,
        },
        { status },
      );
    }
    if (path === "/api/product/enclave/concierge/grocery" && method === "POST") {
      auditSeq += 1;
      return Response.json(
        { ok: true, householdId: "household-1", auditSeq, orderId: `gro-${auditSeq}`, deliveryWindow: "Today 3:00 PM – 5:00 PM" },
        { status },
      );
    }
    if (path === "/api/product/enclave/concierge/medications" && method === "POST") {
      auditSeq += 1;
      return Response.json(
        { ok: true, householdId: "household-1", auditSeq, copayCents: 1200, refillId: `rx-${auditSeq}` },
        { status },
      );
    }
    if (path === "/api/product/enclave/concierge/home-services" && method === "POST") {
      auditSeq += 1;
      return Response.json(
        {
          ok: true,
          householdId: "household-1",
          auditSeq,
          bookingId: `svc-${auditSeq}`,
          vendorName: "Oakridge Plumbing",
          quoteCents: 4500,
          slotLabel: "Tomorrow 10:00 AM",
        },
        { status },
      );
    }
    if (path === "/api/product/enclave/concierge/bills" && method === "POST") {
      auditSeq += 1;
      return Response.json(
        { ok: true, householdId: "household-1", auditSeq, receiptId: `bill-${auditSeq}` },
        { status },
      );
    }
    if (path === "/api/product/enclave/concierge/voice" && method === "POST") {
      auditSeq += 1;
      return Response.json(
        { ok: true, householdId: "household-1", auditSeq, callSid: `call-${auditSeq}` },
        { status },
      );
    }
    if (path.startsWith("/api/product/enclave/")) {
      auditSeq += 1;
      return Response.json({ ok: true, householdId: "household-1", auditSeq }, { status });
    }
    return Response.json({ ok: true }, { status });
  };
  return { requests, client: createEnclaveClient("https://enclave.grace.test", fetcher) };
}
