// spec/app/execution.md, "The website Grace offers to open comes from the bill, else her saved login, else Grace asks her for it"; spec/app/execution.md, "A name that fits two well-known websites makes Grace ask which one"
import { expect, it } from "vitest";
import { answerOffer, herWords, offerOpening } from "../src/openOffer.ts";
import { addressesIn, sourcedAddress, type AddressSources } from "../src/siteAddress.ts";

const nothing: AddressSources = { bills: [], said: [], shortcuts: [] };
const bill = { title: "Power bill", address: "https://pay.utility.example" };
const deltaTile = { title: "Delta", address: "https://www.delta.com/" };

it.each<[string, string, string, Partial<AddressSources>, string]>([
  ["her bill, before her words", "https://utility.example/login", "Power", { bills: [bill], said: ["utility is https://utility.example"] }, "https://pay.utility.example"],
  ["her bill by name, never a look-alike", "https://power-login.com", "Power", { bills: [bill] }, "https://pay.utility.example"],
  ["her bill, when the company's own website is another one", "https://www.duke-energy.com", "Duke Energy", { bills: [{ title: "Duke Energy bill", address: "https://pay.example" }] }, "https://pay.example"],
  ["the named website, when two bills carry the name", "https://www.duke-energy.com", "Duke Energy", { bills: [{ title: "Duke Energy gas", address: "https://gas.example" }, { title: "Duke Energy power", address: "https://power.example" }] }, "https://www.duke-energy.com/"],
  ["her spoken words", "https://www.chase.com/pay", "", { said: ["It’s chase dot com, please"] }, "https://chase.com/"],
  ["her words, before a shortcut", "https://delta.com", "Delta", { said: ["use delta.com"], shortcuts: [deltaTile] }, "https://delta.com/"],
  ["her shortcut, when the name fits two websites", "https://www.deltadental.example", "Delta", { shortcuts: [deltaTile] }, "https://www.delta.com/"],
  ["the list, when the address she typed has a misspelled ending", "https://www.chase.con", "Chase", { said: ["Open www.chase.con"] }, "https://www.chase.com/"],
  ["her shortcut, when the address she typed has a misspelled ending", "https://www.mychart.ogr", "MyChart", { said: ["Open www.mychart.ogr"], shortcuts: [{ title: "MyChart", address: "https://www.mychart.org/" }] }, "https://www.mychart.org/"],
  ["the list, when her next sentence runs into the address", "https://www.chase.com", "Chase", { said: ["I opened www.chase.com.Then I left"] }, "https://www.chase.com/"],
  ["her words, when the name finds no other website", "https://www.portal.example", "Portal", { said: ["Open www.portal.example."] }, "https://www.portal.example/"],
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
  for (const said of ["w w w dot chase dot com", "W.W.W. chase dot com", "www chase dotcom", "www.chase.com"]) expect(addressesIn(said), said).toEqual(["https://www.chase.com/"]);
  expect(addressesIn("it’s chase dotcom")).toEqual(["https://chase.com/"]);
  expect(addressesIn("Open www.portal.example.")).toEqual(["https://www.portal.example/"]);
  expect(addressesIn("Read portal.example, www.portal and notes.txt")).toEqual([]);
  expect(addressesIn("Mail jo.smith@chase.com at 3.30 p.m., or https://chase.com@evil.com")).toEqual([]);
});

it("keeps her shortcut's own address after her yes, tapped or spoken", () => {
  const tile = { title: "MyChart", address: "https://mychart.hospital.org/MyChart/Authentication" };
  const opened = (...replies: readonly string[]) => sourcedAddress({ site: "https://mychart.hospital.org", name: "MyChart", onBill: false }, {
    ...nothing, shortcuts: [tile],
    said: herWords(["Open MyChart", ...replies].flatMap((text) => [{ author: "HumanMessage", text }, { author: "GraceMessage", text: "Shall I open mychart.hospital.org?" }])),
  });
  for (const yes of ["Yes, open mychart.hospital.org", "Yes, open mychart dot hospital dot org"]) expect(opened(yes), yes).toEqual({ kind: "found", address: tile.address });
  const inTwoPieces = [
    { author: "HumanMessage", text: "Open MyChart" }, { author: "GraceMessage", text: "Shall I open mychart.hospital.org?" },
    { author: "HumanMessage", text: "Yes, open" }, { author: "HumanMessage", text: "mychart dot hospital dot org" },
  ];
  expect(herWords(inTwoPieces)).toEqual(["Open MyChart", "Yes, open"]);
  expect(opened("No, use pay.hospital.org")).toEqual({ kind: "found", address: "https://pay.hospital.org/" });
});

it("names the address in its question and opens it only on her yes", () => {
  const screen = { expanded: true, skipWatch: false };
  const action = { kind: "navigate", url: "https://www.chase.com/" } as const;
  const step = offerOpening(action, screen);
  if (step.kind !== "ask") throw new Error("expected a question");
  expect([step.text, step.answers]).toEqual(["Shall I open chase.com?", ["Yes, open chase.com", "Not now"]]);
  expect(offerOpening(action, { ...screen, agreed: "https://www.chase.com" })).toMatchObject({ kind: "open", action });
  expect(offerOpening(action, { ...screen, agreed: "https://medicare.gov" })).toEqual(step);
  expect(answerOffer(step.held, "Not now", screen)).toBeUndefined();
  expect(answerOffer(step.held, "Yes, open chase.com", screen)).toMatchObject({ kind: "open", action: { kind: "navigate", url: "https://www.chase.com/" } });
});
