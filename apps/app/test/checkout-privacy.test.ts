// spec/app/billCues.md, "Story: Guide me on any website with the same clear rings"; spec/app/execution.md, "Story: Get help on the website I chose"
import { assert, it } from "vitest";
import { formatRedactedPageLines, observedCheckout, summarizeRedactedPage, withoutPrivateInputs } from "../src/walkthrough.schema.ts";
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

it("A private value echoed into a heading, form, location or alert cannot enter the next turn", () => {
  const obs = checkoutObservation();
  const echo = "sensitive-field-canary-1";
  const page = {
    ...obs,
    result: {
      ...obs.result,
      title: echo,
      text: "Error entering " + echo,
      url: obs.result.url + "?code=" + echo + "&lang=en#access_token=" + echo,
      blockers: [{ kind: "modal", covers: "partial", text: "Invalid " + echo }],
      structuredRegions: {
        complete: true,
        pageHeading: "Review " + echo,
        cards: [{ heading: "Payment", textLines: [echo] }],
        tables: [{ rows: [{ cells: [echo] }] }],
        forms: [{ name: echo, hasPassword: true }],
      },
      statementRegions: { complete: true, regions: [{ key: "statement", fragments: [echo] }] },
      elements: obs.result.elements.map((item) => item.id === "shipping" ? { ...item, title: echo, value: echo, nearbyText: echo } : item),
    },
  };
  const summary = summarizeRedactedPage(page, page.result.url);
  assert.notInclude(JSON.stringify(summary), echo);
  assert.strictEqual(summary.url, obs.result.url + "?lang=en");
  const cached = withoutPrivateInputs(page);
  assert.isTrue(cached.result.elements.filter((item) => item.id.startsWith("secret-")).every((item) => !item.value && item.hasInput));
  assert.notInclude(cached.result.text ?? "", echo);
  assert.notInclude(JSON.stringify(cached), "sensitive-field-canary");
  assert.strictEqual(cached.result.structuredRegions?.forms?.[0]?.hasPassword, true);
  assert.strictEqual(cached.result.snapshotId, obs.result.snapshotId);
  assert.strictEqual(cached.result.url, summary.url);
});

it("A chosen month or a three-digit code never hides the total, and the code stays hidden beside its box", () => {
  const obs = checkoutObservation();
  const values = ["4242424242424242", "1", "115", "b10!", "482913"];
  const elements = obs.result.elements.map((item) => {
    const at = checkoutFields.findIndex((_, i) => item.id === `secret-${i}`);
    return at < 0 ? item : { ...item, value: values[at], nearbyText: at === 2 ? "115 is not right" : at === 1 ? "Month 1" : null };
  });
  const result = { ...obs.result, elements,
    text: "Step 1 of 3\nTotal due $115.10\nSecurity code 115 is not valid\nWe tried 4242424242424242\nPassword b10! is wrong\nOrder 115 ships in 10 days" };
  const page = { ...obs, result };
  const summary = summarizeRedactedPage(page, result.url);
  assert.strictEqual(observedCheckout(summary, "commit-0")?.amount, 11510);
  const cached = withoutPrivateInputs(page);
  assert.strictEqual(cached.result.text, "Step 1 of 3\nTotal due $115.10\nSecurity code **** is not valid\nWe tried ****\nPassword **** is wrong\nOrder 115 ships in 10 days");
  const boxes = cached.result.elements.filter((item) => item.id.startsWith("secret-"));
  assert.isTrue(boxes.every((item) => !item.value && item.hasInput));
  assert.deepStrictEqual([boxes[1].nearbyText, boxes[2].nearbyText], ["Month ****", "**** is not right"]);
  assert.strictEqual(observedCheckout(summarizeRedactedPage(cached, result.url), "commit-0")?.amount, 11510);
});

it("A duplicated control identity cannot turn a protected button into a routine target", () => {
  const obs = checkoutObservation();
  const elements = [{ ...obs.result.elements[0], id: "commit-0", tag: "button", role: "button", label: "View" }, ...obs.result.elements];
  const summary = summarizeRedactedPage({ ...obs, result: { ...obs.result, elements } }, obs.result.url);
  assert.isFalse(summary.targets.some((item) => item.id === "commit-0"));
  assert.isFalse(summary.controls.some((item) => item.id === "commit-0"));
});

it("The action price must agree with the total on the checkout page", () => {
  const obs = checkoutObservation();
  const elements = obs.result.elements.map((item) => item.label === "Pay" ? { ...item, label: "Pay $19.99" } : item);
  const result = { ...obs.result, elements, text: "Subtotal $17.99. Total $20.00" };
  const summary = summarizeRedactedPage({ ...obs, result }, result.url);
  assert.isTrue(observedCheckout(summary, "commit-0")?.conflicting);
});

it("reviews the current card and full service rate without using other offered choices", () => {
  const obs = checkoutObservation();
  const result = {
    ...obs.result,
    text: ["Payment method", "Visa •••• 4242", "Use Visa ending in 0002", "Hourly Rate", "$60.00/hr",
      "Service Fee", "$12.00/hr", "Total Rate", "$72.00/hr"].join("\n"),
  };
  const summary = summarizeRedactedPage({ ...obs, result }, result.url);
  const details = observedCheckout(summary, "commit-0");
  assert.strictEqual(details?.suffix, "$72.00/hr · Visa •••• 4242");
  assert.isUndefined(details?.amount);
  assert.notInclude(details?.suffix ?? "", "0002");
});

it("binds the fare to the selected multi-line option instead of a similarly named upgrade", () => {
  const obs = checkoutObservation();
  const option = { ...obs.result.elements[0], tag: "li", role: "option", type: null, value: null };
  const result = {
    ...obs.result,
    elements: [...obs.result.elements,
      { ...option, id: "choice", label: "Comfort\n4 passengers\n$22.35", selected: true },
      { ...option, id: "upgrade", label: "Comfort Plus\n4 passengers\n$32.90", selected: false }],
  };
  const summary = summarizeRedactedPage({ ...obs, result }, result.url);
  const target = summary.controls.find((item) => item.label === "Request Comfort");
  assert.strictEqual(observedCheckout(summary, target?.id ?? "")?.amount, 2235);
});
