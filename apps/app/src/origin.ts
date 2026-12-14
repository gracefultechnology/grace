import { getDomain } from "tldts";
import { withhold } from "./private.ts";

/** @throws {never} */
export function hostBaseDomain(hostname: string): string {
  const host = hostname.toLowerCase().replace(/\.+$/u, "");
  return getDomain(host, { allowPrivateDomains: true }) ?? host;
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

// spec/app/shortcuts.md, "Eight default shortcuts start ready with preview and favicon metadata, bounded and deduplicated by id and domain"
const privateUrlPart = /(?:^|[/?#&;])(?:access[-_]?token|id[-_]?token|refresh[-_]?token|auth(?:orization)?|token|otp|code|password|passcode|pwd|pin|cv[vdc]|card[-_]?number|session(?:[-_]?id)?|secret|api[-_]?key|(?:x-amz-)?signature)(?:=|:|\/)/iu;

/** @throws {never} */
export function shortcutAddress(target: string): URL | undefined {
  if (!isSecureOrLoopbackUrl(target)) return undefined;
  const url = URL.parse(target.trim());
  if (!url) return undefined;
  let text = url.pathname + url.search + url.hash;
  for (let depth = 0; depth < 3; depth++) {
    if (privateUrlPart.test(text) || withhold({ text, passwords: [] }) !== text) return undefined;
    if (!/%[0-9a-f]{2}/iu.test(text)) return url;
    try { text = decodeURIComponent(text); } catch { return undefined; }
  }
  return undefined;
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
