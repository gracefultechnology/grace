// spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"; spec/cloud/index.md, "Story: Route hosted browser sessions and Stripe webhooks through Grace Cloud"
import { stripeWebhookRoute } from "../gen/cloud.ts";

export function forwardedRequest(request: Request, name: string, value: string): Request {
  const headers = new Headers(request.headers);
  headers.set(name, value);
  return new Request(request, { headers });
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
