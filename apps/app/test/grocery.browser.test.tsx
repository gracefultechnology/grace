// spec/concierge/groceryAndErrands.md, "Story: Set up stores, spending limits, staples, and standing order plans"; spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"; spec/concierge/groceryAndErrands.md, "Story: Track live fulfillment, shopper substitutions, arrival, and post-delivery refunds"; spec/concierge/groceryAndErrands.md, "Story: Over the limit"; spec/concierge/groceryAndErrands.md, "Story: See delivery on Home"
import { Effect } from "effect";
import { act } from "react";
import { expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { Agent } from "../src/agent.vibe";
import { CarePlatform } from "../src/carePlatform.vibe";
import { ReplyControls } from "../src/replyControls.vibe";
import {
  addSampleGroceryCartAndReview,
  mountOnline,
  offerCareReplyControls,
  openHomeApp,
  placeQuotedGroceryOrder,
  sendGraceDraftAndRespond,
} from "./careBrowserHelpers.ts";
import { seededCareBoundary } from "./careFixtures.ts";
import { fakeEnclave } from "./fakeEnclave.ts";
import { actOnScreen } from "./screen.tsx";
import "../src/main.css";

actOnScreen();

const openDelivery = () => openHomeApp(5, /^Delivery\b/, "Delivery");

// spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"
it("Compares deliverable stores, customizes items, marks calendar conflicts, applies promo & tip, and places quote-bound MealMe order", async () => {
  const enclave = fakeEnclave();
  const runtime = await mountOnline({ native: false, care: seededCareBoundary(enclave.client) });

  await act(() =>
    runtime.runPromise(
      Effect.flatMap(CarePlatform, (care) =>
        care.setGroceryBusyWindows([{ startMin: 600, endMin: 660, label: "Doctor visit" }]),
      ),
    ),
  );

  await openDelivery();
  await expect.element(page.getByText("Safeway")).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: /Compare stores/ })));
  await expect.element(page.getByRole("dialog", { name: "Choose a store" })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: /Compare my list/ })));
  await expect.element(page.getByText(/Why Safeway\?/)).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: /Shop Hillside Neighborhood Market/ })));
  await expect.element(page.getByText("Hillside Neighborhood Market")).toBeVisible();

  await act(() => userEvent.type(page.getByLabelText("Search store items"), "Bananas"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Search", exact: true })));
  await expect.element(page.getByText("Fresh Yellow Bananas")).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: "Customize Fresh Yellow Bananas" })));
  await expect.element(page.getByText("Ripeness Preference")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: /Slightly Green/ })));
  await act(() => userEvent.type(page.getByLabelText("Note for your shopper"), "Firm bunch please"));
  await act(() => userEvent.click(page.getByRole("radio", { name: "Ask me first" })));
  await act(() => userEvent.click(page.getByRole("button", { name: /Save item options/ })));

  await act(() => userEvent.click(page.getByRole("button", { name: "Clear", exact: true })));
  await addSampleGroceryCartAndReview();
  await expect.element(page.getByText("Encrypted access code on file")).toBeVisible();
  await expect.element(page.getByText("Visa ••4242")).toBeVisible();
  await expect.element(page.getByText(/Conflicts with Doctor visit/)).toBeVisible();

  await act(() => userEvent.click(page.getByRole("radio", { name: "Meet outside" })));
  await act(() => userEvent.click(page.getByRole("radio", { name: /2:00 PM – 3:00 PM/ })));
  await act(() => userEvent.type(page.getByLabelText("Promo code"), "SAVE5"));
  await act(() => userEvent.click(page.getByRole("button", { name: /Apply promo/ })));
  await act(() => userEvent.click(page.getByRole("radio", { name: "15%" })));
  await act(() => userEvent.click(page.getByRole("button", { name: /Review itemized total/ })));

  await expect.element(page.getByText(/Promo savings \(SAVE5\)/)).toBeVisible();
  await expect.element(page.getByText(/Temporary pre-auth hold/)).toBeVisible();
  await placeQuotedGroceryOrder(enclave);
  const lastQuoteReq = enclave.requests.filter((r) => r.path === "/api/product/enclave/concierge/grocery/quote").at(-1);
  expect(JSON.parse(lastQuoteReq?.body ?? "{}")).toMatchObject({ dropoffPreference: "MeetOutside" });
  const lastSubmitReq = enclave.requests.filter((r) => r.path === "/api/product/enclave/concierge/grocery" && r.body.includes('"submitMealMeOrder"')).at(-1);
  const lastSubmitBody = JSON.parse(lastSubmitReq?.body ?? "{}") as { readonly rev?: number };
  expect(lastSubmitBody.rev).toBeGreaterThanOrEqual(3);
});

// spec/concierge/groceryAndErrands.md, "Story: Over the limit"; spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"
it("Enforces caregiver co-sign for restricted/over-cap carts and blocks Grace from auto-executing tap-only grocery actions", async () => {
  const enclave = fakeEnclave();
  const runtime = await mountOnline({ native: false, care: seededCareBoundary(enclave.client) });

  await openDelivery();
  await act(() => userEvent.click(page.getByRole("button", { name: "Add Valley Reserve Chardonnay Wine" })));
  await act(() => userEvent.click(page.getByRole("button", { name: /Review & quote/ })));
  await expect.element(page.getByRole("button", { name: /Ask Susan to OK it/ })).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: /Ask Susan to OK it/ })));
  await expect.element(page.getByText("Waiting for Susan")).toBeVisible();
  expect(enclave.requests.some((r) => r.path === "/api/product/enclave/concierge/grocery" && r.body.includes('"requestCoSign"'))).toBe(true);

  const coSignSnap = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  const coSignId = coSignSnap.deliveries.orders[0].id;
  await act(() => runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.cancelGroceryOrder(coSignId))));

  const ws = await runtime.runPromise(Effect.flatMap(Workspaces, (m) => m.get()));
  const request = { generation: ws.assistant.conversation.generation, workVersion: ws.assistant.workVersion, origin: "Typed" as const };

  const safeOutcomes = await runtime.runPromise(
    Effect.flatMap(Agent, (agent) =>
      agent.apply(
        [
          { kind: "recommendGroceryStores", items: ["2% Reduced Fat Milk", "Bananas"], requestedStoreName: "Trader Joe's" },
          { kind: "updateGroceryCart", op: "add", item: "Oven-Roasted Turkey Breast", quantity: 2 },
          { kind: "fetchGroceryQuote" },
          { kind: "configureGroceryStandingOrder", planId: "plan-weekly", cadenceDays: 7, enabled: true },
        ],
        request,
      ),
    ),
  );
  expect(safeOutcomes.every((o) => o.outcome === "Applied")).toBe(true);

  const snapAfterQuote = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  const quoted = snapAfterQuote.deliveries.orders.find((o) => o.phase === "Quoted");
  expect(quoted).toBeDefined();
  expect(snapAfterQuote.groceryUi.recommendation?.unavailableStore?.storeName).toBe("Trader Joe's");

  const refusedOutcomes = await runtime.runPromise(
    Effect.flatMap(Agent, (agent) =>
      agent.apply(
        [
          { kind: "placeGroceryOrder", orderId: quoted!.id, rev: quoted!.revision, expectedQuoteHash: quoted!.quoteHash },
          { kind: "cancelGroceryOrder", orderId: quoted!.id },
        ],
        request,
      ),
    ),
  );
  expect(refusedOutcomes.map((o) => o.outcome)).toEqual(["OwnerRefused", "OwnerRefused"]);

  await sendGraceDraftAndRespond(runtime, "Place my grocery order", "Tap below to place your order.");

  const offer = await offerCareReplyControls(runtime, [
    { kind: "placeGroceryOrder", orderId: quoted!.id, rev: quoted!.revision, expectedQuoteHash: quoted!.quoteHash },
  ]);
  expect(offer?.labels[0]).toMatch(/^Place order · \$/);

  const tapped = await act(() => runtime.runPromise(Effect.flatMap(ReplyControls, (c) => c.choose(offer!.id, 0))));
  expect(tapped).toBe(true);
  const afterTap = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(afterTap.deliveries.orders.find((o) => o.id === quoted!.id)?.phase).toBe("Placed");
});

// spec/concierge/groceryAndErrands.md, "Story: Track live fulfillment, shopper substitutions, arrival, and post-delivery refunds"; spec/concierge/groceryAndErrands.md, "Story: See delivery on Home"
it("Tracks substitutions, Uncertain lock, receipts, Home glance, and standing-order drafts", async () => {
  const enclave = fakeEnclave(undefined, { grocerySubmitMode: "uncertain" });
  const runtime = await mountOnline({ native: false, care: seededCareBoundary(enclave.client) });

  await openDelivery();
  await addSampleGroceryCartAndReview();
  await act(() => userEvent.click(page.getByRole("button", { name: /^Place order · \$/ })));

  await expect.element(page.getByText(/Checking order status with the store/)).toBeVisible();
  const uncertainSnap = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  const orderId = uncertainSnap.deliveries.orders[0].id;
  expect(uncertainSnap.deliveries.orders[0]?.uncertainLocked).toBe(true);

  await act(() => userEvent.click(page.getByRole("button", { name: /Check status/ })));
  await expect.element(page.getByText("Store accepted").first()).toBeVisible();

  await act(() =>
    runtime.runPromise(
      Effect.flatMap(CarePlatform, (care) =>
        Effect.andThen(
          care.observeGroceryStage({ id: orderId, stage: "Shopping", courierEtaMin: 22 }),
          care.recordGrocerySubstitution({
            orderId,
            subId: "sub-1",
            originalItem: "2% Reduced Fat Milk",
            replacementItem: "Original Oat Milk",
            priceDeltaCents: 70,
            expiresAt: 600,
          }),
        ),
      ),
    ),
  );
  await expect.element(page.getByText("Shopper substitution request")).toBeVisible();
  await expect.element(page.getByRole("region", { name: "Your orders" }).getByText(/Original Oat Milk/)).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: /Approve swap/ })));
  await expect.element(page.getByText("Shopper substitution request")).not.toBeInTheDocument();

  await act(() =>
    runtime.runPromise(
      Effect.flatMap(CarePlatform, (care) =>
        care.observeGroceryStage({
          id: orderId,
          stage: "OnTheWay",
          courierEtaMin: 9,
          courierName: "Marco",
          courierVehicle: "Silver Prius",
          trackingUrl: "https://track.mealme.ai/mm-ord-1",
        }),
      ),
    ),
  );
  await expect.element(page.getByText("Marco is on the way")).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: "Close Delivery" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Page 5", exact: true })));
  await expect.element(page.getByText("Arriving in 9 min")).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: /^Delivery\b/ })));
  await act(() =>
    runtime.runPromise(
      Effect.flatMap(CarePlatform, (care) =>
        care.observeGroceryStage({ id: orderId, stage: "Delivered", missingItems: 0, finalTotalCents: 1210 }),
      ),
    ),
  );
  await expect.element(page.getByText("Final receipt summary")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: /Report missing or damaged item/ })));
  await act(() => userEvent.type(page.getByLabelText("What happened?"), "Milk carton leaked"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Send report" })));
  await expect.element(page.getByText(/Milk carton leaked/)).toBeVisible();

  await act(() =>
    runtime.runPromise(
      Effect.flatMap(CarePlatform, (care) =>
        Effect.andThen(
          Effect.andThen(
            care.settleGroceryProblem(orderId),
            care.configureGroceryStandingOrder({
              planId: "plan-weekly-groceries",
              kind: "Groceries",
              storeId: "store-safeway-1",
              cadenceDays: 7,
              preferredWindowStartMin: 600,
              planEnabled: true,
            }),
          ),
          care.advanceGroceryClock(7 * 1440),
        ),
      ),
    ),
  );
  await act(() => userEvent.click(page.getByRole("radio", { name: "Orders & Plans" })));
  await expect.element(page.getByText(/never auto-charges/i)).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: /Build draft cart/ })));
  await expect.poll(async () => {
    const afterStanding = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
    return afterStanding.deliveries.orders.find((o) => o.phase === "Reviewing");
  }).toBeDefined();
  const afterStanding = await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  const standingDraft = afterStanding.deliveries.orders.find((o) => o.phase === "Reviewing");
  expect(standingDraft).toBeDefined();
  expect(standingDraft?.tappedBy).toBe("NoTap");
  expect(standingDraft?.approvedQuoteHash).toBe("");
  expect(enclave.requests.some((r) => r.path === "/api/product/enclave/concierge/grocery" && r.body.includes('"triggerStandingOrder"'))).toBe(true);
});

// spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"
it("Keeps user on checkout review on HTTP 409 QuoteDrifted and 402 PaymentDeclined without locking Uncertain", async () => {
  const enclave = fakeEnclave(undefined, { grocerySubmitMode: "quoteDrifted" });
  const runtime = await mountOnline({ native: false, care: seededCareBoundary(enclave.client) });

  const tapPlaceExpectReview = async (pattern: RegExp) => {
    await expect.element(page.getByRole("button", { name: /^Place order · \$/ })).toBeVisible();
    await act(() => userEvent.click(page.getByRole("button", { name: /^Place order · \$/ })));
    await expect.element(page.getByRole("heading", { name: "Review & checkout" })).toBeVisible();
    await expect.element(page.getByText(pattern)).toBeVisible();
    return runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  };

  await openDelivery();
  await addSampleGroceryCartAndReview();
  const afterDrift = await tapPlaceExpectReview(/Prices changed since your last quote.*\$29\.96/);
  expect(afterDrift.deliveries.orders[0]?.phase).toBe("Failed");
  expect(afterDrift.deliveries.orders[0]?.uncertainLocked).toBe(false);
  expect(afterDrift.groceryUi.activeQuote?.totalCents).toBe(2996);
  expect(afterDrift.groceryUi.activeQuote?.quoteDrifted).toBe(true);

  enclave.setGrocerySubmitMode("paymentDeclined");
  await act(() => userEvent.click(page.getByRole("button", { name: /Review itemized total/ })));
  const afterDecline = await tapPlaceExpectReview(/payment method was declined/i);
  expect(afterDecline.deliveries.orders[0]?.phase).toBe("Failed");
  expect(afterDecline.deliveries.orders[0]?.problem).toBe("PaymentDeclined");
  expect(afterDecline.deliveries.orders[0]?.uncertainLocked).toBe(false);

  enclave.setGrocerySubmitMode("placed");
  await act(() => userEvent.click(page.getByRole("button", { name: /Review itemized total/ })));
  await placeQuotedGroceryOrder(enclave);
});
