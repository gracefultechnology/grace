// spec/app/execution.md, "The website Grace offers to open comes from the bill, else her saved login, else Grace asks her for it"
import { getDomain, parse } from "tldts";
import { addressFor, type AddressCandidate, type AddressSource } from "../gen/app__execution.ts";
import { siteByName, spokenName } from "./knownSites.ts";
import { reviewedSites } from "./knownSites/addresses.ts";
import { hostBaseDomain, websiteAddress } from "./origin.ts";

type Titled = { readonly title: string; readonly address: string };
export type AddressSources = { readonly bills: readonly Titled[]; readonly said: readonly string[]; readonly shortcuts: readonly Titled[] };
export type WantedSite = { readonly site: string; readonly name?: string; readonly onBill: boolean };
export type SourcedAddress =
  | { readonly kind: "found"; readonly address: string }
  | { readonly kind: "ask"; readonly text: string; readonly answers: readonly string[] };

const writtenAddress = /(?<![\w@./-])(https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(?![\w@-])(:\d+)?(\/[^\s"'<>“”‘’]*)?/giu;

const namesAWebsite = /^www\.[^.]+\./iu;

const hasListedEnding = (host: string) => {
  const { isIcann, isPrivate } = parse(host, { allowPrivateDomains: true });
  return isIcann === true || isPrivate === true;
};

const written = (words: string) => words
  .replace(/\bw[\s.]*w[\s.]*w(?:\s+dot\s+|\s*\.\s*|\s+(?=[a-z0-9-]+(?:\.|\s+dot)))/giu, "www.")
  .replace(/\s+dot\s+/giu, ".").replace(/\s+dot\s?com\b/giu, ".com");

/** @throws {never} */
export function addressesIn(text: string): readonly string[] {
  return [...written(text).matchAll(writtenAddress)].flatMap(([, scheme, host, port = "", path = ""]) => {
    const address = getDomain(host, { allowPrivateDomains: true }) !== null && (scheme !== undefined || hasListedEnding(host) || namesAWebsite.test(host))
      ? websiteAddress(`https://${host}${port}${path.replace(/[.,;:!?)\]]+$/u, "")}`) : undefined;
    return address === undefined ? [] : [address.href];
  });
}

const domainOf = (address: string) => hostBaseDomain(websiteAddress(address)?.hostname ?? "");

const candidatesFrom = (source: AddressSource, addresses: readonly string[]): AddressCandidate[] =>
  addresses.flatMap((address) => websiteAddress(address) === undefined ? [] : [{ address, domain: domainOf(address), source }]);

/** @throws {never} */
export function sourcedAddress({ site, name = "", onBill }: WantedSite, { bills, said, shortcuts }: AddressSources): SourcedAddress {
  const company = addressesIn(name).length === 0 ? name.trim() : "";
  const known = siteByName(company);
  const called = spokenName(company);
  const titled = (sites: readonly Titled[]) =>
    [...new Set(sites.filter(({ title }) => called !== "" && ` ${spokenName(title)} `.includes(` ${called} `)).map(({ address }) => domainOf(address)))];
  const billed = titled(bills);
  const named = [titled(shortcuts), known.tag === "OpenKnownSite" ? [domainOf(known.site.address)] : []].find((domains) => domains.length > 0) ?? [];
  const misspelled = (address: string) => named.length === 1 && domainOf(address) !== named[0] && !hasListedEnding(domainOf(address));
  const candidates = [
    ...candidatesFrom("FromBill", bills.map(({ address }) => address)),
    ...candidatesFrom("FromHerWords", said.flatMap(addressesIn).filter((address) => !misspelled(address)).reverse()),
    ...candidatesFrom("FromHerShortcut", shortcuts.map(({ address }) => address)),
    ...candidatesFrom("FromKnownSite", known.tag === "AskWhichSite" ? [] : reviewedSites.map(({ address }) => address)),
  ];
  for (const domain of [...billed.length === 1 ? billed : [], domainOf(site), ...named.length === 1 ? named : []]) {
    const chosen = domain === "" ? undefined : addressFor(candidates, domain);
    if (chosen?.tag === "OpenAddress") return { kind: "found", address: chosen.origin };
  }
  if (known.tag === "AskWhichSite") return { kind: "ask", text: "Which website do you mean?", answers: known.sites.map(({ title }) => title) };
  return { kind: "ask", text: company === "" ? "What’s the address of the website you want to open?" : `What’s the website for ${company}?${onBill ? " It’s on your bill." : ""}`, answers: [] };
}
