// spec/app/execution.md, "Story: Open a well-known website by its name"
import { expect, it } from "vitest";
import { defaultShortcuts } from "../gen/app__shortcuts.ts";
import { reviewedSites, siteByName } from "../src/knownSites.ts";
import { hostBaseDomain, websiteAddress } from "../src/origin.ts";

const domainOf = (address: string) => hostBaseDomain(new URL(address).hostname);
const titlesFor = (name: string) => {
  const answer = siteByName(name);
  return answer.tag === "AskWhichSite" ? answer.sites.map((site) => site.title) : answer.tag;
};

it("lists each official website once, over HTTPS, with the day it was checked and evidence from another site", () => {
  for (const { title, address, checked, evidence } of reviewedSites) {
    expect(websiteAddress(address)?.href, title).toBe(address);
    expect(websiteAddress(evidence)?.href, title).toBe(evidence);
    expect(domainOf(evidence), title).not.toBe(domainOf(address));
    expect(new Date(checked).toISOString().slice(0, 10), title).toBe(checked);
  }
  expect(new Set(reviewedSites.map(({ address }) => domainOf(address))).size).toBe(reviewedSites.length);
});

it.each([
  ["Medicare", "https://www.medicare.gov/"],
  ["the Medicare website", "https://www.medicare.gov/"],
  ["social security", "https://www.ssa.gov/"],
  ["LOWE’S", "https://www.lowes.com/"],
  ["at&t", "https://www.att.com/"],
  ["Disney+", "https://www.disneyplus.com/"],
])("finds the official address for %s", (name, address) => {
  expect(siteByName(name)).toMatchObject({ tag: "OpenKnownSite", site: { address } });
});

it("agrees with the address of every default Home shortcut", () => {
  for (const { title, url } of defaultShortcuts) expect(siteByName(title)).toMatchObject({ tag: "OpenKnownSite", site: { address: url } });
});

// spec/app/execution.md, "A name that fits two well-known websites makes Grace ask which one"
it("asks which website when a name fits more than one, and gives no address for any other name", () => {
  expect(titlesFor("Delta")).toEqual(["Delta Dental", "Delta Air Lines"]);
  expect(titlesFor("United")).toEqual(["UnitedHealthcare", "United Airlines"]);
  expect(titlesFor("Delta Dental")).toBe("OpenKnownSite");
  const names = reviewedSites.flatMap(({ title, also }) => [title, ...also]);
  expect([...new Set(names.filter((name) => siteByName(name).tag !== "OpenKnownSite"))].sort())
    .toEqual(["American", "Blue Cross", "Delta", "PSEG", "United", "Weather"]);
  for (const name of ["", "the", "Medicare Benefits Center", "medicare.com", "Riverside Power"]) expect(siteByName(name)).toEqual({ tag: "NoKnownSite" });
});
