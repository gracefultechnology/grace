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

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1"]);

function allowedLoopbackOrigin(raw: string | undefined): string | undefined {
  if (raw === undefined) return undefined;
  const parsed = URL.parse(raw);
  if (parsed === null || (parsed.protocol !== "http:" && parsed.protocol !== "https:")) return undefined;
  if (!LOOPBACK_HOSTS.has(parsed.hostname)) return undefined;
  const proto = parsed.protocol === "https:" ? "https:" : "http:";
  const host = parsed.hostname === "127.0.0.1" ? "127.0.0.1" : "localhost";
  const port = /^\d{1,5}$/.test(parsed.port) ? `:${String(Number(parsed.port))}` : "";
  return `${proto}//${host}${port}`;
}

/** @throws {never} */
export async function startLoopbackEnclave(
  onRequest?: (req: LoopbackEnclaveRequest) => { readonly status?: number; readonly payload?: unknown; readonly after?: Promise<void> } | void,
): Promise<LoopbackEnclaveHandle> {
  const requests: LoopbackEnclaveRequest[] = [];
  const server = createServer((req, res) => {
    const corsOrigin = allowedLoopbackOrigin(typeof req.headers.origin === "string" ? req.headers.origin : undefined);
    const corsHeaders: Record<string, string> = corsOrigin !== undefined
      ? {
          "access-control-allow-origin": corsOrigin,
          "access-control-allow-credentials": "true",
          "access-control-allow-methods": "GET,POST,DELETE,OPTIONS",
          "access-control-allow-headers": "content-type,authorization,accept",
        }
      : {};
    if (req.method === "OPTIONS") {
      res.writeHead(204, corsHeaders);
      res.end();
      return;
    }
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
      void (custom?.after ?? Promise.resolve()).then(() => {
        res.writeHead(status, { "content-type": "application/json", ...corsHeaders });
        res.end(JSON.stringify(payload));
      });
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
