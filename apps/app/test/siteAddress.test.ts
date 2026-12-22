// spec/app/execution.md, "The website Grace offers to open comes from the bill, else her saved login, else Grace asks her for it"; spec/app/execution.md, "A name that fits two well-known websites makes Grace ask which one"
import { expect, it } from "vitest";
import { answerOffer, offerOpening } from "../src/openOffer.ts";
import { addressesIn, sourcedAddress, type AddressSources } from "../src/siteAddress.ts";

const nothing: AddressSources = { bills: [], said: [], shortcuts: [] };
const bill = { title: "Power bill", address: "https://pay.utility.example" };
const deltaTile = { title: "Delta", address: "https://www.delta.com/" };

it.each<[string, string, string, Partial<AddressSources>, string]>([
  ["her bill, before her words", "https://utility.example/login", "Power", { bills: [bill], said: ["utility is https://utility.example"] }, "https://pay.utility.example"],
  ["her bill by name, never a look-alike", "https://power-login.com", "Power", { bills: [bill] }, "https://pay.utility.example"],
  ["her spoken words", "https://www.chase.com/pay", "", { said: ["It’s chase dot com, please"] }, "https://chase.com/"],
  ["her words, before a shortcut", "https://delta.com", "Delta", { said: ["use delta.com"], shortcuts: [deltaTile] }, "https://delta.com/"],
  ["her shortcut, when the name fits two websites", "https://www.deltadental.example", "Delta", { shortcuts: [deltaTile] }, "https://www.delta.com/"],
  ["the list, never a look-alike", "https://chase-login.com", "Chase", {}, "https://www.chase.com/"],
  ["the list, on the same website", "https://medicare.gov/coverage", "", {}, "https://www.medicare.gov/"],
])("opens the address from %s", (_, site, name, sources, address) => {
  expect(sourcedAddress({ site, name, onBill: true }, { ...nothing, ...sources })).toEqual({ kind: "found", address });
});

it("asks when only Grace's own reply names the address, and asks which website when a name fits two", () => {
  const wanted = (site: string, name: string, onBill = false) => sourcedAddress({ site, name, onBill }, nothing);
  expect(wanted("https://portal-pay.example", "Portal", true)).toEqual({ kind: "ask", text: "What’s the website for Portal? It’s on your bill.", answers: [] });
  expect(wanted("https://portal-pay.example", "Portal")).toEqual({ kind: "ask", text: "What’s the website for Portal?", answers: [] });
  expect(wanted("https://club-pages.com", "club-pages.com")).toEqual({ kind: "ask", text: "What’s the address of the website you want to open?", answers: [] });
  expect(wanted("https://medicare.gov.example.com", "")).toMatchObject({ kind: "ask" });
  expect(wanted("https://www.delta.com", "Delta")).toEqual({ kind: "ask", text: "Which website do you mean?", answers: ["Delta Dental", "Delta Air Lines"] });
});

it("reads a web address in words, and never an email address, a time or a hidden host", () => {
  expect(addressesIn("Try chase dot com or https://portal.example/pay).")).toEqual(["https://chase.com/", "https://portal.example/pay"]);
  expect(addressesIn("Mail jo.smith@chase.com at 3.30 p.m., or https://chase.com@evil.com")).toEqual([]);
});

it("names the address in its question and opens it only on her yes", () => {
  const step = offerOpening({ kind: "navigate", url: "https://www.chase.com/" });
  if (step.kind !== "ask") throw new Error("expected a question");
  expect([step.text, step.answers]).toEqual(["Shall I open chase.com?", ["Yes, open chase.com", "Not now"]]);
  const screen = { expanded: true, skipWatch: false };
  expect(answerOffer(step.held, "Not now", screen)).toBeUndefined();
  expect(answerOffer(step.held, "Yes, open chase.com", screen)).toMatchObject({ kind: "open", action: { kind: "navigate", url: "https://www.chase.com/" } });
});
