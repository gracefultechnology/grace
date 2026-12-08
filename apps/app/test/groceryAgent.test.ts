// @vitest-environment happy-dom
// spec/concierge/groceryAndErrands.md, "Story: Set up stores, spending limits, staples, and standing order plans"; spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"; spec/concierge/groceryAndErrands.md, "Story: Track live fulfillment, shopper substitutions, arrival, and post-delivery refunds"; spec/concierge/groceryAndErrands.md, "Story: Over the limit"; spec/concierge/groceryAndErrands.md, "Story: See delivery on Home"
import { groceryInitial, sealClinicalNote, sealDeliveryAccessCode, type Deliveries, type DeliveryOrder } from "@repo/concierge";
import { Schema } from "effect";
import { describe, expect, it } from "vitest";
import { initial as accountsInitial } from "../gen/app__accounts.ts";
import { initial as mailChoicesInitial } from "../gen/app__mailboxes.ts";
import { initial as proposalInitial } from "../gen/app__proposal.ts";
import { initial as workspaceInitial } from "../gen/app__workspace.ts";
import {
  formatDropoffPreference,
  initialGroceryWorkspace,
  normalizeDropoffPreference,
  parseDeliveryPreferences,
  parseLiveQuote,
} from "../src/care/groceryTypes.ts";
import type { CarePlatformSnapshot } from "../src/carePlatform.vibe";
import { render, type Scene } from "../src/context.vibe";
import { buildDeliveryCard } from "../src/homeCards.ts";
import { Reply, tapOnlyCareActions } from "../src/reply.schema.ts";
import { seededCareBoundary } from "./careFixtures.ts";

function makeOrder(overrides: Partial<DeliveryOrder> = {}): DeliveryOrder {
  return {
    id: "order-1",
    kind: "Groceries",
    channel: "MealMeGrocery",
    storeId: "store-safeway-1",
    fulfillmentMode: "Delivery",
    itemCount: 3,
    subtotalCents: 1800,
    deliveryFeeCents: 399,
    serviceFeeCents: 150,
    smallOrderFeeCents: 0,
    taxCents: 117,
    tipCents: 180,
    promoDiscountCents: 0,
    estWeightBufferCents: 200,
    totalCents: 2646,
    preAuthHoldCents: 2846,
    minimumMet: true,
    totalKnown: true,
    finalTotalCents: 0,
    refundedCents: 0,
    quoteHash: "qh-order-1-2646",
    quoteExpiresAt: 600,
    approvedQuoteHash: "",
    restricted: false,
    revision: 1,
    phase: "Quoted",
    coSignNeeded: false,
    coSignedBy: "NoTap",
    coSignedRevision: 0,
    caregiverDeclined: false,
    tappedBy: "NoTap",
    uncertainLocked: false,
    attemptCount: 0,
    idempotencyKey: "",
    mealmeOrderId: "mm-ord-1",
    trackingUrl: "",
    courierEtaMin: 0,
    scheduledSlotId: "",
    windowStartMin: 0,
    windowEndMin: 0,
    windowEnd: 180,
    dropoffPreference: "LeaveAtDoor",
    deliveryNote: "Leave by the front door",
    clinicalNote: sealClinicalNote(""),
    accessCode: sealDeliveryAccessCode(""),
    substitutionOverride: "PickSimilar",
    receiptRef: "",
    evidence: "NoEvidence",
    problem: "NoProblem",
    missingItems: 0,
    endedAt: 0,
    ...overrides,
  };
}

function makeSnapshot(deliveries: Deliveries): CarePlatformSnapshot {
  const boundary = seededCareBoundary();
  return {
    remote: boundary.call as never,
    livekit: null,
    circle: boundary.circle!,
    benefits: boundary.benefits as never,
    music: boundary.music!,
    stationUrls: {},
    videos: boundary.videos!,
    clipsMeta: boundary.clipsMeta ?? {},
    savedDetails: boundary.savedDetails as never,
    rides: boundary.rides!,
    rideDraft: null,
    deliveries,
    groceryUi: {
      ...initialGroceryWorkspace,
      selectedStoreId: "store-safeway-1",
      selectedStoreName: "Safeway",
      deliveryPreferences: {
        deliveryAddress: "412 Oakridge Ln, Apt 2B, Oakridge, CA 94110",
        dropoffPreference: "LeaveAtDoor",
        deliveryNote: "Leave by the front door",
        preferredGroceryStoreId: "store-safeway-1",
        preferredMealStoreId: "store-homestead-1",
        hasAccessCode: true,
      },
      paymentMethods: [{ id: "pm_visa_4242", brand: "Visa", last4: "4242", isDefault: true }],
      selectedPaymentMethodId: "pm_visa_4242",
      orderMetaById: {
        "order-1": { storeId: "store-safeway-1", storeName: "Safeway", items: [], courierName: "Marco" },
      },
    },
    medicines: { ...boundary.medicines!, meds: [] },
    services: boundary.services!,
    reminders: boundary.reminders ?? [],
    dueReminderId: null,
    nonSamd: {} as never,
    wellness: {} as never,
    deviceHardening: {} as never,
    morningMood: null,
    lastNotice: null,
    syncDegraded: false,
    syncError: null,
  };
}

const openCard = { disabled: false, onClick: () => undefined };

describe("buildDeliveryCard covers every DeliveryGlanceKind", () => {
  // spec/concierge/groceryAndErrands.md, "Story: See delivery on Home"
  it("maps all 14 deliveryGlance states cleanly", () => {
    const base: Deliveries = { ...groceryInitial, storesSetUp: ["Groceries"], clock: 100 };

    expect(buildDeliveryCard(makeSnapshot({ ...groceryInitial, storesSetUp: [] }), true, openCard).status).toBe("Not set up");
    expect(buildDeliveryCard(makeSnapshot(base), true, openCard).status).toBe("Groceries & refills");
    expect(
      buildDeliveryCard(
        makeSnapshot({ ...base, staples: [{ name: "Milk", everyDays: 5, lastDelivered: 0 }], clock: 8000 }),
        true,
        openCard,
      ).status,
    ).toContain("due to restock");
    expect(buildDeliveryCard(makeSnapshot({ ...base, orders: [makeOrder({ phase: "Quoted" })] }), true, openCard).status).toBe("Cart ready to review");
    expect(buildDeliveryCard(makeSnapshot({ ...base, orders: [makeOrder({ phase: "Delivered", endedAt: 100 })] }), true, openCard).status).toBe("Delivered today");
    expect(buildDeliveryCard(makeSnapshot({ ...base, orders: [makeOrder({ phase: "Shopping" })] }), true, openCard).status).toBe("Shopper is picking items");
    expect(buildDeliveryCard(makeSnapshot({ ...base, orders: [makeOrder({ phase: "OnTheWay", courierEtaMin: 12 })] }), true, openCard).status).toBe("Arriving in 12 min");
    expect(buildDeliveryCard(makeSnapshot({ ...base, orders: [makeOrder({ phase: "Quoted", caregiverDeclined: true })] }), true, openCard).status).toBe("Susan said not now");
    expect(buildDeliveryCard(makeSnapshot({ ...base, orders: [makeOrder({ phase: "AwaitingCoSign" })] }), true, openCard).status).toBe("Waiting for Susan");
    expect(buildDeliveryCard(makeSnapshot({ ...base, orders: [makeOrder({ phase: "Unobserved" })] }), true, openCard).status).toBe("Did your order come?");
    expect(buildDeliveryCard(makeSnapshot({ ...base, orders: [makeOrder({ phase: "Problem" })] }), true, openCard).status).toBe("Problem with your order");
    expect(buildDeliveryCard(makeSnapshot({ ...base, orders: [makeOrder({ phase: "AtCheckout" })] }), true, openCard).status).toBe("Finish your order");
    expect(
      buildDeliveryCard(
        makeSnapshot({
          ...base,
          orders: [makeOrder({ phase: "SubstitutionPending" })],
          substitutions: [{ subId: "sub-1", orderId: "order-1", originalItem: "2% Milk", replacementItem: "Oat Milk", priceDeltaCents: 70, expiresAt: 200, status: "SubPending" }],
        }),
        true,
        openCard,
      ).status,
    ).toContain("Swap: 2% Milk");
    expect(buildDeliveryCard(makeSnapshot({ ...base, orders: [makeOrder({ phase: "Uncertain", uncertainLocked: true })] }), true, openCard).status).toBe("Checking order status…");
  });
});

describe("Grace grocery prompt context and reply schema guardrails", () => {
  // spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"
  it("injects sanitized grocery context with hasAccessCode boolean and brand+last4 only, never secrets or clinical PHI", () => {
    const deliveries: Deliveries = {
      ...groceryInitial,
      storesSetUp: ["Groceries"],
      clock: 500,
      orders: [
        makeOrder({
          phase: "SubstitutionPending",
          clinicalNote: sealClinicalNote("Type 2 diabetes low-glycemic diet"),
          accessCode: sealDeliveryAccessCode("gate-4421"),
        }),
      ],
      substitutions: [
        { subId: "sub-1", orderId: "order-1", originalItem: "Whole Milk", replacementItem: "Oat Milk", priceDeltaCents: 70, expiresAt: 560, status: "SubPending" },
      ],
      standingOrders: [
        { planId: "plan-weekly", kind: "Groceries", storeId: "store-safeway-1", cadenceDays: 7, preferredWindowStartMin: 600, nextPromptAt: 10000, enabled: true },
      ],
    };
    const snap = makeSnapshot(deliveries);
    const snapWithCart: CarePlatformSnapshot = {
      ...snap,
      groceryUi: {
        ...snap.groceryUi,
        busyWindows: [{ startMin: 600, endMin: 660, label: "Doctor visit" }],
        cartItems: [
          {
            productId: "safeway-milk-2pct",
            name: "2% Reduced Fat Milk",
            quantity: 1,
            unitPriceCents: 379,
            originalPriceCents: null,
            unitLabel: "64 oz",
            category: "Dairy & Eggs",
            attributes: [],
            isAlcoholic: false,
            isWeighted: false,
            selectedOptions: [],
            notes: "",
            substitutionRule: "AskMeFirst",
            backupItemName: "",
            customizations: [],
          },
        ],
        activeQuote: {
          orderId: "order-1",
          mealmeOrderId: "mm-ord-1",
          storeId: "store-safeway-1",
          storeName: "Safeway",
          quoteHash: "qh-order-1-2646",
          quoteExpiresAt: 600,
          subtotalCents: 1800,
          deliveryFeeCents: 399,
          serviceFeeCents: 150,
          smallOrderFeeCents: 0,
          taxCents: 117,
          tipCents: 180,
          promoDiscountCents: 0,
          estWeightBufferCents: 200,
          totalCents: 2646,
          preAuthHoldCents: 2846,
          minimumOrderCents: 1500,
          minimumMet: true,
          deliveryTimeMin: 35,
          deliveryTimeMax: 50,
          scheduledSlots: [],
        },
      },
    };
    const scene: Scene = {
      workspace: workspaceInitial,
      registry: accountsInitial,
      mail: [],
      choices: mailChoicesInitial,
      calendars: [],
      pending: proposalInitial,
      content: () => undefined,
      care: snapWithCart,
    };
    const rendered = render(scene, Date.UTC(2026, 10, 13, 15, 0), { notDone: [], unread: [] }, [], { kind: "legacy" });
    expect(rendered.text).toContain("Safeway");
    expect(rendered.text).toContain("encrypted access code on file");
    expect(rendered.text).toContain("Visa ending in 4242");
    expect(rendered.text).toContain("qh-order-1-2646");
    expect(rendered.text).toContain("Pending shopper substitution");
    expect(rendered.text).toContain("Doctor visit");
    expect(rendered.text).not.toContain("gate-4421");
    expect(rendered.text).not.toContain("diabetes");
  });

  // spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"
  it("parses structured grocery actions and keeps consequential actions in tapOnlyCareActions", () => {
    expect(tapOnlyCareActions).toContain("placeGroceryOrder");
    expect(tapOnlyCareActions).toContain("requestGroceryCoSign");
    expect(tapOnlyCareActions).toContain("resolveGrocerySubstitution");
    expect(tapOnlyCareActions).toContain("cancelGroceryOrder");
    expect(tapOnlyCareActions).not.toContain("recommendGroceryStores");
    expect(tapOnlyCareActions).not.toContain("updateGroceryCart");
    expect(tapOnlyCareActions).not.toContain("fetchGroceryQuote");

    const parsed = Schema.decodeUnknownSync(Reply)(
      JSON.stringify({
        text: "I compared stores and updated your cart.",
        isQuestion: false,
        answers: [],
        actions: [
          { kind: "recommendGroceryStores", items: ["2x 2% Milk", "Bananas"], requestedStoreName: "Trader Joe's", priority: "LowestCost" },
          { kind: "updateGroceryCart", op: "swap", item: "Whole Milk", replacement: "Oat Milk", quantity: "1" },
          { kind: "fetchGroceryQuote" },
          { kind: "placeGroceryOrder", orderId: "order-1", rev: "1", expectedQuoteHash: "qh-order-1-2646" },
        ],
      }),
    );
    expect(parsed.actions).toHaveLength(4);
    expect(parsed.actions[0]?.kind).toBe("recommendGroceryStores");
    expect(parsed.actions[1]?.kind).toBe("updateGroceryCart");
    expect(parsed.actions[2]?.kind).toBe("fetchGroceryQuote");
    expect(parsed.actions[3]?.kind).toBe("placeGroceryOrder");
  });

  // spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"
  it("preserves MeetOutside drop-off preference and parses both Cloud quote envelopes and snake_case refreshed quotes", () => {
    expect(normalizeDropoffPreference("MeetOutside")).toBe("MeetOutside");
    expect(formatDropoffPreference("MeetOutside")).toBe("Meet outside");
    const prefs = parseDeliveryPreferences({
      deliveryAddress: "412 Oakridge Ln",
      dropoffPreference: "MeetOutside",
      deliveryNote: "Wait by bench",
      preferredGroceryStoreId: "store-safeway-1",
      preferredMealStoreId: "store-homestead-1",
      hasAccessCode: true,
    });
    expect(prefs?.dropoffPreference).toBe("MeetOutside");

    const fromCloud = parseLiveQuote(
      {
        orderId: "order-7",
        mealmeOrderId: "mm-ord-7",
        quoteHash: "qh-7",
        quoteExpiresAt: 615,
        state: { orders: [{ id: "order-7", revision: 4 }] },
        quote: {
          subtotalCents: 2000,
          deliveryFeeCents: 399,
          serviceFeeCents: 150,
          smallOrderFeeCents: 0,
          taxCents: 130,
          tipCents: 200,
          promoDiscountCents: 0,
          estWeightBufferCents: 100,
          totalCents: 2879,
          preAuthHoldCents: 2979,
          minimumOrderCents: 1500,
          minimumMet: true,
          deliveryTimeMin: 30,
          deliveryTimeMax: 45,
          scheduledSlots: [],
        },
      },
      "store-safeway-1",
      "Safeway",
    );
    expect(fromCloud?.rev).toBe(4);
    expect(fromCloud?.totalCents).toBe(2879);

    const fromSnakeCaseDrift = parseLiveQuote(
      {
        store: "Safeway",
        store_id: "store-safeway-1",
        quote_id: "qh-drifted-7",
        tip: 210,
        total_with_tip: 2996,
        est_weight_buffer_cents: 250,
        quote_expires_at: 625,
        misc_fees: [{ name: "Promo", amount_cents: -100 }],
        quote: {
          subtotal: 2200,
          delivery_fee_cents: 399,
          service_fee_cents: 150,
          small_order_fee_cents: 0,
          sales_tax_cents: 137,
          delivery_time_min: 35,
          delivery_time_max: 50,
          total_without_tips: 2786,
        },
      },
      "store-safeway-1",
      "Safeway",
      { orderId: "order-7", rev: 5 },
    );
    expect(fromSnakeCaseDrift?.orderId).toBe("order-7");
    expect(fromSnakeCaseDrift?.quoteHash).toBe("qh-drifted-7");
    expect(fromSnakeCaseDrift?.totalCents).toBe(2996);
    expect(fromSnakeCaseDrift?.promoDiscountCents).toBe(100);
    expect(fromSnakeCaseDrift?.rev).toBe(5);
  });
});
