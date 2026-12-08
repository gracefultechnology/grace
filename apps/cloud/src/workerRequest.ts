// spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"; spec/cloud/index.md, "Story: Route hosted browser sessions and Stripe webhooks through Grace Cloud"; spec/cloud/index.md, "Story: Reach the synthetic pilot enclave through the cloud gateway"
import { stripeWebhookRoute } from "../gen/cloud.ts";

const loopbackHosts = new Set(["127.0.0.1", "localhost", "[::1]"]);
const forwardedEnclaveHeaders = new Set(["authorization", "accept", "content-type", "idempotency-key", "x-request-id"]);

export function forwardedRequest(request: Request, name: string, value: string): Request {
  const headers = new Headers(request.headers);
  headers.set(name, value);
  return new Request(request, { headers });
}

export function enclaveApiOrigin(raw: string | undefined): string | undefined {
  if (raw === undefined || !URL.canParse(raw)) return undefined;
  const parsed = new URL(raw);
  const secure = parsed.protocol === "https:" || (parsed.protocol === "http:" && loopbackHosts.has(parsed.hostname));
  return secure && parsed.origin === raw.replace(/\/$/, "") ? parsed.origin : undefined;
}

export async function boundedRequestBody(request: Request, fits: (bytes: number) => boolean): Promise<ArrayBuffer | null | undefined> {
  if (request.method === "GET") return null;
  const declared = request.headers.get("content-length");
  if (declared !== null && (!/^\d+$/.test(declared.trim()) || !fits(Number(declared.trim())))) return undefined;
  if (request.body === null) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = request.body.getReader();
  for (;;) {
    const step = await reader.read();
    if (step.done) break;
    size += step.value.byteLength;
    if (!fits(size)) {
      void reader.cancel().catch(() => undefined);
      return undefined;
    }
    parts.push(step.value);
  }
  if (size === 0) return null;
  const out = new Uint8Array(size);
  let pos = 0;
  for (const part of parts) {
    out.set(part, pos);
    pos += part.byteLength;
  }
  return out.buffer;
}

export function enclaveGatewayRequest(request: Request, target: string, body: ArrayBuffer | null): Request {
  const headers = new Headers();
  for (const [name, value] of request.headers) {
    if (forwardedEnclaveHeaders.has(name.toLowerCase())) headers.set(name, value);
  }
  return new Request(target, { method: request.method, headers, body, redirect: "manual" });
}

export async function fetchEnclave(request: Request): Promise<{ readonly status: number; readonly text: string }> {
  const answer = await globalThis.fetch(request);
  return { status: answer.status, text: await answer.text() };
}

export function stripeWebhookRequest(request: Request, url: URL): Request {
  if (request.method !== stripeWebhookRoute.method.toUpperCase() || url.pathname !== stripeWebhookRoute.path) return request;
  const destination = new URL(url);
  destination.pathname = "/api/stripe/webhook";
  return new Request(destination, request);
}

export function isReturnTemplate(pathname: string): boolean {
  try {
    return /^\/(?:return-to-app(?:\.connected)?|checkout-outcome\.(?:paid|canceled))\.html$/.test(decodeURI(pathname));
  } catch {
    return false;
  }
}

export function stripJsoncComments(source: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  let i = 0;
  while (i < source.length) {
    const ch = source[i] ?? "";
    const next = source[i + 1] ?? "";
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === "\"") inString = false;
      i++;
      continue;
    }
    if (ch === "\"") {
      inString = true;
      out += ch;
      i++;
      continue;
    }
    if (ch === "/" && next === "/") {
      i += 2;
      while (i < source.length && source[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) i++;
      i += 2;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}
