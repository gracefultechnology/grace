// spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"
import { createServer } from "node:http";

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
  onRequest?: (req: LoopbackEnclaveRequest) => { readonly status?: number; readonly payload?: unknown } | void,
): Promise<LoopbackEnclaveHandle> {
  const requests: LoopbackEnclaveRequest[] = [];
  const server = createServer((req, res) => {
    const chunks: Uint8Array[] = [];
    req.on("data", (chunk: Uint8Array) => {
      chunks.push(chunk);
    });
    req.on("end", () => {
      const total = chunks.reduce((sum, part) => sum + part.byteLength, 0);
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const part of chunks) {
        merged.set(part, offset);
        offset += part.byteLength;
      }
      const entry: LoopbackEnclaveRequest = {
        method: req.method ?? "GET",
        url: req.url ?? "",
        auth: typeof req.headers.authorization === "string" ? req.headers.authorization : undefined,
        body: new TextDecoder().decode(merged),
      };
      requests.push(entry);
      const custom = onRequest?.(entry);
      const status = custom?.status ?? 200;
      const payload =
        custom?.payload ??
        (entry.url === "/api/product/enclave/health"
          ? { status: "ok", zoneMode: "two-zone-hipaa", enclaveHostZone: "zone-1-aws-alb" }
          : { ok: true });
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(payload));
    });
  });

  const port = await new Promise<number>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (addr && typeof addr !== "string") resolve(addr.port);
      else reject(new Error("Missing loopback address"));
    });
  });

  return {
    origin: `http://127.0.0.1:${port}`,
    requests,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
