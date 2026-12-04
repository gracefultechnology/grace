// spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"; spec/shared/careCircle.md, "Story: Tell Susan about a problem at home"; spec/shared/calling.md, "Story: Call my family by tapping a face"; spec/shared/benefits.md, "Story: Answer questions and see what may help me"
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
    const body = typeof init?.body === "string" ? init.body : "";
    const entry: FakeEnclaveRequest = { path, method, body };
    const count = requests.push(entry);
    const status = await answer(entry, count);
    if (path === "/api/product/enclave/health") {
      return Response.json({ status: "ok", zoneMode: "Zone1Baa", enclaveHostZone: "Zone1" }, { status });
    }
    if (path === "/api/product/enclave/audit") {
      auditSeq += 1;
      return Response.json({ ok: true, auditSeq }, { status });
    }
    if (path.startsWith("/api/product/enclave/")) {
      auditSeq += 1;
      return Response.json({ ok: true, householdId: 1, auditSeq }, { status });
    }
    return Response.json({ ok: true }, { status });
  };
  return { requests, client: createEnclaveClient("https://enclave.grace.test", fetcher) };
}
