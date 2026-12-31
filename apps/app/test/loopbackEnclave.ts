// spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"
import { createEmulatorServer, sendJson } from "vibestack/emulate";

export interface LoopbackEnclaveRequest {
  readonly method: string;
  readonly url: string;
  readonly auth: string | undefined;
  readonly body: string;
}

export interface LoopbackEnclaveHandle {
  readonly origin: string;
  readonly requests: readonly LoopbackEnclaveRequest[];
  readonly close: () => Promise<void>;
}

/** @throws {never} */
export async function startLoopbackEnclave(
  onRequest?: (req: LoopbackEnclaveRequest) => { readonly status?: number; readonly payload?: unknown; readonly after?: Promise<void> } | void,
): Promise<LoopbackEnclaveHandle> {
  const requests: LoopbackEnclaveRequest[] = [];
  const server = await createEmulatorServer({
    createInitial: () => ({}),
    preflightHeaders: () => "content-type,authorization,accept",
    onRequest: (req, res) => {
      const entry: LoopbackEnclaveRequest = {
        method: req.method,
        url: `${req.url.pathname}${req.url.search}`,
        auth: typeof req.headers.authorization === "string" ? req.headers.authorization : undefined,
        body: req.rawBody,
      };
      requests.push(entry);
      const custom = onRequest?.(entry);
      const status = custom?.status ?? 200;
      const payload =
        custom?.payload ??
        (entry.url === "/api/product/enclave/health"
          ? { status: "ok", zoneMode: "two-zone-hipaa", enclaveHostZone: "zone-1-aws-alb" }
          : { ok: true });
      void (custom?.after ?? Promise.resolve()).then(() => { sendJson(res, status, payload); });
    },
  });
  return {
    origin: server.origin,
    requests,
    close: () => server.stop(),
  };
}
