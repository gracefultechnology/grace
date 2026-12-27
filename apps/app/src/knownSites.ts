// spec/app/execution.md, "Story: Open a well-known website by its name"
import { knownSiteAnswer, type KnownSite, type KnownSiteAnswer } from "../gen/app__execution.ts";
import { reviewedSites } from "./knownSites/addresses.ts";
import { hostBaseDomain } from "./origin.ts";

// spec/app/execution.md, "On a website whose terms bar automation, Grace only speaks and points"
const pointOnlyDomains: ReadonlySet<string> = new Set(reviewedSites.flatMap(({ address, barsAutomation }) => barsAutomation === undefined ? [] : [hostBaseDomain(new URL(address).hostname)]));

/** @throws {never} */
export const termsBarAutomation = (address: string): boolean => pointOnlyDomains.has(hostBaseDomain(URL.parse(address)?.hostname ?? ""));

export const spokenName = (name: string) => name.toLowerCase()
  .replace(/['‘’]/gu, "").replace(/&/gu, " and ").replace(/\+/gu, " plus ").replace(/\bdot\b/gu, ".").replace(/[^a-z0-9]+/gu, " ").trim()
  .replace(/^(?:the )?(?:https? )?(?:www )?/u, "").replace(/ web ?site$/u, "");

const knownSites: KnownSite[] = reviewedSites.map(({ title, also, address }) => {
  const { hostname } = new URL(address);
  return { title, address, names: [title, ...also, hostname, hostBaseDomain(hostname)].map(spokenName) };
});

export function siteByName(name: string): KnownSiteAnswer {
  return knownSiteAnswer(knownSites, spokenName(name));
}
