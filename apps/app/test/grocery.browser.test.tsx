// spec/concierge/groceryAndErrands.md, "Story: Set up stores, spending limits, staples, and standing order plans"; spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"; spec/concierge/groceryAndErrands.md, "Story: Track live fulfillment, shopper substitutions, arrival, and post-delivery refunds"; spec/concierge/groceryAndErrands.md, "Story: Over the limit"; spec/concierge/groceryAndErrands.md, "Story: See delivery on Home"
import { Effect, ManagedRuntime } from "effect";
import { act } from "react";
import { expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import { Agent } from "../src/agent.vibe";
import { application } from "../src/app.vibe";
import { CarePlatform } from "../src/carePlatform.vibe";
import type { CareAction } from "../src/reply.schema.ts";
import { ReplyControls } from "../src/replyControls.vibe";
import { seededCareBoundary, setTabletOnline } from "./careFixtures.ts";
import { fakeEnclave } from "./fakeEnclave.ts";
import { actOnScreen, mount } from "./screen.tsx";
import "../src/main.css";

actOnScreen();

async function mountOnline(options?: Parameters<typeof application>[2]) {
  const runtime = ManagedRuntime.make(application(undefined, undefined, options));
  await mount(runtime);
  await setTabletOnline(runtime, true);
  return runtime;
}

async function openDelivery() {
  await act(() => userEvent.click(page.getByRole("button", { name: "Page 5", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: /^Delivery\b/ })));
  await expect.element(page.getByRole("region", { name: "Delivery", exact: true })).toBeVisible();
}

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
  await act(() => userEvent.click(page.getByRole("button", { name: "Add 2% Reduced Fat Milk" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Add Oven-Roasted Turkey Breast" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Add Artisan Sourdough Bread" })));

  await act(() => userEvent.click(page.getByRole("button", { name: /Review & quote/ })));
  await expect.element(page.getByText("Encrypted access code on file")).toBeVisible();
  await expect.element(page.getByText("Visa ••4242")).toBeVisible();
  await expect.element(page.getByText(/Conflicts with Doctor visit/)).toBeVisible();

  await act(() => userEvent.click(page.getByRole("radio", { name: /2:00 PM – 3:00 PM/ })));
  await act(() => userEvent.type(page.getByLabelText("Promo code"), "SAVE5"));
  await act(() => userEvent.click(page.getByRole("button", { name: /Apply promo/ })));
  await act(() => userEvent.click(page.getByRole("radio", { name: "15%" })));
  await act(() => userEvent.click(page.getByRole("button", { name: /Review itemized total/ })));

  await expect.element(page.getByText(/Promo savings \(SAVE5\)/)).toBeVisible();
  await expect.element(page.getByText(/Temporary pre-auth hold/)).toBeVisible();
  await expect.element(page.getByRole("button", { name: /^Place order · \$/ })).toBeVisible();

  await act(() => userEvent.click(page.getByRole("button", { name: /^Place order · \$/ })));
  await expect.element(page.getByText("Your orders")).toBeVisible();
  expect(enclave.requests.some((r) => r.path === "/api/product/enclave/concierge/grocery" && r.body.includes('"submitMealMeOrder"'))).toBe(true);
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

  await act(() => runtime.runPromise(Effect.gen(function* () {
    const machine = yield* Workspaces;
    yield* machine.send({ type: "openGrace" }, sentBy("Person"));
    yield* machine.send({ type: "interact", input: { tag: "TypeIntoChat" } }, sentBy("Person"));
    yield* machine.send({ type: "interact", input: { tag: "EditDraft", text: "Place my grocery order" } }, sentBy("Person"));
    const drafted = yield* machine.get();
    yield* machine.send({ type: "interact", input: { tag: "SendDraft", revision: drafted.assistant.conversation.draftRevision } }, sentBy("Person"));
    const thinking = yield* machine.get();
    yield* machine.send({
      type: "interact",
      input: { tag: "Respond", token: thinking.assistant.conversation.generation, text: "Tap below to place your order.", isQuestion: false, answers: [], audible: false },
    }, sentBy("Host"));
  })));

  const offer = await act(() =>
    runtime.runPromise(
      Effect.gen(function* () {
        const controls = yield* ReplyControls;
        const machine = yield* Workspaces;
        const scene = yield* controls.capture();
        const response = yield* machine.get();
        const actions: readonly CareAction[] = [
          { kind: "placeGroceryOrder", orderId: quoted!.id, rev: quoted!.revision, expectedQuoteHash: quoted!.quoteHash },
        ];
        yield* controls.offer(scene, response, actions);
        return yield* controls.get();
      }),
    ),
  );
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
  await act(() => userEvent.click(page.getByRole("button", { name: "Add 2% Reduced Fat Milk" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Add Oven-Roasted Turkey Breast" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Add Artisan Sourdough Bread" })));
  await act(() => userEvent.click(page.getByRole("button", { name: /Review & quote/ })));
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
