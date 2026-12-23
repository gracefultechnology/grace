// spec/app/execution.md, "Story: Open a well-known website by its name"
import { knownSiteAnswer, type KnownSite, type KnownSiteAnswer } from "../gen/app__execution.ts";
import { reviewedSites } from "./knownSites/addresses.ts";
import { hostBaseDomain } from "./origin.ts";

const spokenName = (name: string) => name.toLowerCase()
  .replace(/['‘’]/gu, "").replace(/&/gu, " and ").replace(/\+/gu, " plus ").replace(/\bdot\b/gu, ".").replace(/[^a-z0-9]+/gu, " ").trim()
  .replace(/^(?:the )?(?:https? )?(?:www )?/u, "").replace(/ web ?site$/u, "");

const knownSites: KnownSite[] = reviewedSites.map(({ title, also, address }) => {
  const { hostname } = new URL(address);
  return { title, address, names: [title, ...also, hostname, hostBaseDomain(hostname)].map(spokenName) };
});

export function siteByName(name: string): KnownSiteAnswer {
  return knownSiteAnswer(knownSites, spokenName(name));
}
