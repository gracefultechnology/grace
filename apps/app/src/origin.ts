import { withhold } from "./private.ts";

function hostBaseDomain(hostname: string): string {
  const lower = hostname.toLowerCase();
  if (lower === "localhost" || /^\d{1,3}(?:\.\d{1,3}){3}$/u.test(lower) || lower.startsWith("[")) return lower;
  const parts = lower.split(".").filter(Boolean);
  if (parts.length <= 2) return lower;
  const second = parts[parts.length - 2] ?? "";
  const last = parts[parts.length - 1] ?? "";
  if (last.length === 2 && (second === "co" || second === "org" || second === "gov" || second === "ac" || second === "com" || second === "edu")) {
    return parts.slice(-3).join(".");
  }
  return parts.slice(-2).join(".");
}

/** @throws {never} */
export function isLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === "localhost" || lower === "127.0.0.1" || lower === "::1" || lower === "[::1]";
}

/** @throws {never} */
export function sameSiteOrigin(candidateUrl: string, expectedOrigin: string): boolean {
  const current = URL.parse(candidateUrl);
  const expected = URL.parse(expectedOrigin);
  if (!current || !expected) return false;
  if (current.origin === expected.origin) return true;
  if (current.protocol !== expected.protocol) return false;
  if (current.port !== expected.port) return false;
  return hostBaseDomain(current.hostname) === hostBaseDomain(expected.hostname);
}

/** @throws {never} */
export function sameLoadedSite(shown: URL, candidate: URL): boolean {
  if (sameSiteOrigin(shown.href, candidate.origin)) return true;
  return shown.hostname.toLowerCase() === candidate.hostname.toLowerCase() &&
    (candidate.port === "" || candidate.port === shown.port);
}

/** @throws {never} */
export function isSecureOrLoopbackUrl(target: string): boolean {
  const url = URL.parse(target.trim());
  if (!url || url.username || url.password) return false;
  return url.protocol === "https:" || (url.protocol === "http:" && isLoopbackHost(url.hostname));
}

/** @throws {never} */
export function websiteAddress(target: string): URL | undefined {
  const url = URL.parse(target.trim());
  return url && url.protocol === "https:" && !url.username && !url.password &&
    withhold({ text: url.href, passwords: [] }) === url.href ? url : undefined;
}

export function site(address: string): string {
  try { return new URL(address).hostname; } catch { return address; }
}
