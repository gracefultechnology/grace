// spec/app/billCues.md, "Story: Guide me on any website with the same clear rings"; spec/app/execution.md, "Story: Get help on the website I chose"
import { assert, it } from "vitest";
import { formatRedactedPageLines, summarizeRedactedPage } from "../src/walkthrough.schema.ts";
import { checkoutObservation, checkoutFields, checkoutCommits } from "./checkoutObservation.ts";

it("Private checkout fields stay out of the assisted browser summary", () => {
  const obs = checkoutObservation();
  const summary = summarizeRedactedPage(obs, obs.result.url);
  const serialized = JSON.stringify(summary);
  assert.deepStrictEqual(checkoutFields.filter((_, i) => serialized.includes(`sensitive-field-canary-${i}`)), []);
  assert.notInclude(serialized, "sensitive-field-canary");
  checkoutFields.forEach((label, i) => assert.strictEqual(summary.targets.find((target) => target.id === `secret-${i}`)?.consequence, "PersonOnly", label));
});

it("Checkout, sharing and account controls require the right personal action", () => {
  const obs = checkoutObservation();
  const summary = summarizeRedactedPage(obs, obs.result.url);
  const consequence = (id: string) => summary.targets.find((target) => target.id === id)?.consequence;
  assert.deepStrictEqual(checkoutCommits.filter((_, i) => consequence(`commit-${i}`) !== "Commit"), []);
  assert.strictEqual(consequence("account"), "PersonOnly");
  assert.strictEqual(consequence("consent"), "PersonOnly");
  assert.strictEqual(consequence("save"), "Commit");
  assert.strictEqual(consequence("send"), "Commit");
});

it("The browser context formatter keeps private checkout values out of the visible controls text", () => {
  const obs = checkoutObservation();
  const lines = formatRedactedPageLines(summarizeRedactedPage(obs, obs.result.url)).join("\n");
  assert.include(lines, "Place order");
  assert.deepStrictEqual(checkoutFields.filter((_, i) => lines.includes(`sensitive-field-canary-${i}`)), []);
});

it("Explicitly marked private fields are hidden even when the observation contains a value", () => {
  const obs = checkoutObservation();
  const elements = obs.result.elements.map((entry) =>
    entry.id.startsWith("secret-") ? { ...entry, sensitive: "private" } : entry);
  const summary = summarizeRedactedPage({ ...obs, result: { ...obs.result, elements } }, obs.result.url);
  assert.notInclude(JSON.stringify(summary), "sensitive-field-canary");
  const lines = formatRedactedPageLines(summary).join("\n");
  assert.include(lines, "Place order");
  assert.notInclude(lines, "sensitive-field-canary");
  checkoutFields.forEach((label, i) => assert.strictEqual(summary.targets.find((target) => target.id === `secret-${i}`)?.consequence, "PersonOnly", label));
});

it("The page marks sign-out, consent and declared commitments for the person", () => {
  const obs = checkoutObservation();
  const { targets } = summarizeRedactedPage(obs, obs.result.url);
  const consequence = (id: string) => targets.find((target) => target.id === id)?.consequence;
  assert.deepStrictEqual(["account", "consent", "save", "send"].map(consequence), ["PersonOnly", "PersonOnly", "Commit", "Commit"]);
});
