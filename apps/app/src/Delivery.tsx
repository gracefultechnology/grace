// spec/app/setup.md, "Story: Reach my household through my own account"; spec/concierge/groceryAndErrands.md, "Story: Restock the usual"; spec/concierge/groceryAndErrands.md, "Story: Over the limit"; spec/concierge/medicationsAndRefills.md, "Story: Refill a medicine with my own tap"
import type { Fulfilment, OrderPhase } from "@repo/concierge";
import { Alert, AppWindow, Button, Dialog, DialogActions, DialogContent, DialogTitle, EmptyState, Input, ListRow, PageHeading, PageText, Panel, SegmentedControl, SignalBadge } from "@repo/ui";
import { Car, Check, Minus, Pill, Plus, ShoppingBag, ShoppingBasket } from "lucide-react";
import { useState } from "react";
import { householdGroceryPilotOffered } from "../gen/app__setup.ts";
import { isHouseholdFeatureAvailable } from "./carePlatform.vibe";
import { GroceryPilot } from "./GroceryPilot.tsx";
import { HouseholdUnavailableWindow, OfflineSurfaceBanner } from "./NoInternet.tsx";
import { type Covered, useCareSurface } from "./useApp.ts";

type GroceryItem = {
  readonly id: string;
  readonly name: string;
  readonly priceCents: number;
};

const usualItems: readonly GroceryItem[] = [
  { id: "milk", name: "2% Milk (half gallon)", priceCents: 350 },
  { id: "bread", name: "Whole wheat bread", priceCents: 420 },
  { id: "bananas", name: "Bananas (bunch)", priceCents: 210 },
  { id: "oatmeal", name: "Rolled oats", priceCents: 480 },
  { id: "eggs", name: "Large eggs (dozen)", priceCents: 450 },
  { id: "soup", name: "Chicken noodle soup (2 cans)", priceCents: 520 },
];

function money(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function orderBadge(phase: OrderPhase, helperName: string): { readonly label: string; readonly tone: "ok" | "info" | "warn" | "neutral" } {
  switch (phase) {
    case "AwaitingCoSign":
      return { label: `Waiting for ${helperName}`, tone: "warn" };
    case "Placed":
    case "OnTheWay":
      return { label: "Placed", tone: "ok" };
    case "Delivered":
    case "Settled":
      return { label: "Delivered", tone: "ok" };
    case "Unobserved":
      return { label: "Did it come?", tone: "warn" };
    case "Problem":
      return { label: "Problem noted", tone: "warn" };
    case "Cancelled":
      return { label: "Cancelled", tone: "neutral" };
    case "Reviewing":
    case "AtCheckout":
      return { label: "In progress", tone: "info" };
  }
}

function MedicineRefillsSection({ online }: { online: boolean }) {
  const { snapshot, run, send } = useCareSurface();
  const [fulfilmentByMed, setFulfilmentByMed] = useState<Readonly<Record<string, Fulfilment>>>({});

  const meds = snapshot.medicines.meds;
  const primaryMedId = meds.find((m) => m.refillStatus === "RefillReady" || (online && m.refillStatus !== "RefillRequested"))?.medId;

  return (
    <section aria-label="Medicine refills" className="flex flex-col gap-3">
      <PageHeading level="title">Medicine refills</PageHeading>
      {meds.length === 0 ? (
        <EmptyState title="No medicines listed yet" />
      ) : (
        <div className="flex flex-col gap-3">
          {meds.map((med) => {
            const mode = fulfilmentByMed[med.medId] ?? "Delivery";
            const ready = med.refillStatus === "RefillReady";
            const isPrimary = med.medId === primaryMedId;
            return (
              <Panel key={med.medId} variant="white" className="flex flex-col gap-3 p-5 shadow-tile">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <Pill size={24} strokeWidth={2} className="text-primary" aria-hidden />
                    <div>
                      <div className="text-body-lg font-bold text-foreground">{med.name}</div>
                      <div className="text-body text-muted-foreground">{med.daysSupplyRemaining} days left · {med.refillsRemaining} refills left</div>
                    </div>
                  </div>
                  {med.daysSupplyRemaining <= 7 ? <SignalBadge tone="warn" size="sm">Low supply</SignalBadge> : null}
                </div>

                <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label={`How to get ${med.name}`}>
                  <Button
                    role="radio"
                    aria-checked={mode === "Delivery"}
                    variant="tinted"
                    size="pill"
                    className={mode === "Delivery" ? "ring-2 ring-primary" : undefined}
                    onClick={() => setFulfilmentByMed((prev) => ({ ...prev, [med.medId]: "Delivery" }))}
                  >
                    Bring it to me
                  </Button>
                  <Button
                    role="radio"
                    aria-checked={mode === "Pickup"}
                    variant="tinted"
                    size="pill"
                    className={mode === "Pickup" ? "ring-2 ring-primary" : undefined}
                    onClick={() => setFulfilmentByMed((prev) => ({ ...prev, [med.medId]: "Pickup" }))}
                  >
                    I’ll pick it up
                  </Button>
                </div>

                <div className="flex flex-wrap gap-3">
                  {ready ? (
                    <Button variant={isPrimary ? "prominent" : "tinted"} size="pill" onClick={() => void run((care) => care.completeMedicationRefill(med.medId))}>
                      <Check size={22} aria-hidden />
                      {mode === "Delivery" ? "It came" : "I picked it up"}
                    </Button>
                  ) : (
                    <Button
                      variant={isPrimary ? "prominent" : "tinted"}
                      size="pill"
                      disabled={!online || med.refillStatus === "RefillRequested"}
                      onClick={() => void run((care) => care.requestMedicationRefill(med.medId, mode))}
                    >
                      Refill
                    </Button>
                  )}
                  {mode === "Pickup" ? (
                    <Button variant="tinted" size="pill" onClick={() => void send({ type: "visit", destination: "Rides" })}>
                      <Car size={22} aria-hidden />
                      Get a ride there
                    </Button>
                  ) : null}
                </div>
              </Panel>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function Delivery({ onClose, ...cover }: Covered & { onClose: () => void }) {
  const { snapshot, run, online, helperName } = useCareSurface();
  const reach = snapshot.householdReach;
  const groceryAvailable = isHouseholdFeatureAvailable(snapshot, "HouseholdGrocery");
  const medsAvailable = isHouseholdFeatureAvailable(snapshot, "HouseholdMedications");
  const [tab, setTab] = useState<"groceries" | "refills">("groceries");
  const [customItems, setCustomItems] = useState<readonly GroceryItem[]>([]);
  const [newItemName, setNewItemName] = useState("");
  const [quantities, setQuantities] = useState<Readonly<Record<string, number>>>({ milk: 1, bread: 1, bananas: 1 });
  const [cancelOrderId, setCancelOrderId] = useState<string | null>(null);

  const allItems = [...usualItems, ...customItems];
  const selectedItems = allItems.filter((item) => (quantities[item.id] ?? 0) > 0);
  const itemCount = selectedItems.reduce((sum, item) => sum + (quantities[item.id] ?? 0), 0);
  const totalCents = selectedItems.reduce((sum, item) => sum + item.priceCents * (quantities[item.id] ?? 0), 0);
  const overCap = totalCents > snapshot.deliveries.spendCapCents || snapshot.deliveries.askEveryTime;

  const adjust = (id: string, delta: number) => {
    setQuantities((prev) => ({ ...prev, [id]: Math.max(0, (prev[id] ?? 0) + delta) }));
  };

  const addCustomItem = () => {
    const clean = newItemName.trim();
    if (clean === "") return;
    const existing = allItems.find((item) => item.name.toLowerCase() === clean.toLowerCase());
    if (existing) {
      adjust(existing.id, 1);
    } else {
      const id = `custom-${customItems.length + 1}`;
      setCustomItems((prev) => [...prev, { id, name: clean, priceCents: 400 }]);
      setQuantities((prev) => ({ ...prev, [id]: 1 }));
    }
    setNewItemName("");
  };

  const pilotOffered = householdGroceryPilotOffered(reach, reach.caller);
  if (pilotOffered || reach.zone === "HouseholdUnchecked") {
    return (
      <AppWindow {...cover} title="Delivery" icon={<ShoppingBasket size={26} strokeWidth={2} aria-hidden />} closeLabel="Close Delivery" onClose={onClose}>
        {pilotOffered ? <GroceryPilot key={reach.caller} online={online} /> : (
          <>
            <OfflineSurfaceBanner line="Checking Delivery access needs the internet." />
            <PageText role="status">{snapshot.syncDegraded ? "Couldn’t check Delivery access." : "Checking Delivery access…"}</PageText>
          </>
        )}
      </AppWindow>
    );
  }

  if (reach.zone === "HouseholdPilot" || (!groceryAvailable && !medsAvailable)) {
    return (
      <HouseholdUnavailableWindow
        {...cover}
        snapshot={snapshot}
        title="Delivery"
        featureLabel="Delivery"
        icon={<ShoppingBasket size={26} strokeWidth={2} aria-hidden />}
        onClose={onClose}
      />
    );
  }

  const activeTab = tab === "refills" && !medsAvailable ? "groceries" : tab;

  return (
    <AppWindow
      {...cover}
      title="Delivery"
      icon={<ShoppingBasket size={26} strokeWidth={2} aria-hidden />}
      closeLabel="Close Delivery"
      onClose={onClose}
    >
      <div className="flex flex-col gap-5 pb-6">
        <OfflineSurfaceBanner line="Placing an order or requesting a refill needs the internet." />

        {snapshot.lastNotice ? <Alert variant="caution">{snapshot.lastNotice}</Alert> : null}

        {medsAvailable ? (
          <SegmentedControl
            aria-label="Delivery sections"
            className="w-full max-w-[480px]"
            options={[
              { value: "groceries", label: "Groceries" },
              { value: "refills", label: "Medicine refills" },
            ]}
            value={activeTab}
            onValueChange={(next) => {
              if (next === "groceries" || next === "refills") setTab(next);
            }}
          />
        ) : null}

        {activeTab === "groceries" ? (
          <>
            <section aria-label="On your list" className="flex flex-col gap-3">
              <PageHeading level="title">On your list</PageHeading>
              <Panel className="flex flex-wrap items-end gap-3">
                <div className="flex min-w-[240px] flex-1 flex-col gap-1.5">
                  <label htmlFor="delivery-add-item" className="text-body font-bold text-foreground">
                    Add something else
                  </label>
                  <Input
                    id="delivery-add-item"
                    placeholder="For example: apples or herbal tea"
                    value={newItemName}
                    onChange={(event) => setNewItemName(event.currentTarget.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") addCustomItem();
                    }}
                  />
                </div>
                <Button variant="tinted" size="pill" disabled={newItemName.trim() === ""} onClick={addCustomItem}>
                  <Plus size={22} aria-hidden />
                  Add item
                </Button>
              </Panel>

              <div className="flex flex-col gap-2.5">
                {allItems.map((item) => {
                  const qty = quantities[item.id] ?? 0;
                  return (
                    <ListRow
                      key={item.id}
                      leading={<ShoppingBag size={22} strokeWidth={2} className="text-primary" aria-hidden />}
                      title={item.name}
                      subtitle={money(item.priceCents)}
                      trailing={
                        <div className="flex items-center gap-2">
                          <Button variant="tinted" size="compact-icon" aria-label={`Remove ${item.name}`} disabled={qty === 0} onClick={() => adjust(item.id, -1)}>
                            <Minus size={18} aria-hidden />
                          </Button>
                          <span className="min-w-7 text-center text-body-lg font-bold tabular-nums">{qty}</span>
                          <Button variant="tinted" size="compact-icon" aria-label={`Add ${item.name}`} onClick={() => adjust(item.id, 1)}>
                            <Plus size={18} aria-hidden />
                          </Button>
                        </div>
                      }
                    />
                  );
                })}
              </div>

              <Panel className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-body-lg font-bold text-foreground">
                    {itemCount} item{itemCount === 1 ? "" : "s"} · {money(totalCents)}
                  </div>
                  <PageText tone="secondary">
                    {overCap ? `Over your automatic limit — ${helperName} will OK it first.` : "Delivered to your front door."}
                  </PageText>
                </div>
                <Button
                  variant="prominent"
                  size="pill"
                  disabled={!online || itemCount === 0}
                  onClick={() =>
                    void run((care) =>
                      care.buildAndSubmitGroceryOrder({
                        id: `order-${snapshot.deliveries.orders.length + 1}`,
                        kind: "Groceries",
                        channel: "KrogerCart",
                        itemCount,
                        totalCents,
                        askCaregiver: overCap,
                        itemSkus: selectedItems.map((item) => item.name),
                      }),
                    )
                  }
                >
                  <Check size={22} aria-hidden />
                  {overCap ? `Ask ${helperName} to OK it` : "Check out"}
                </Button>
              </Panel>
            </section>

            {snapshot.deliveries.orders.length > 0 ? (
              <section aria-label="Orders" className="flex flex-col gap-3">
                <PageHeading level="title">Your orders</PageHeading>
                <div className="flex flex-col gap-3">
                  {snapshot.deliveries.orders.map((order) => {
                    const badge = orderBadge(order.phase, helperName);
                    return (
                      <Panel key={order.id} variant="white" className="flex flex-col gap-3 p-5 shadow-tile">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-body-lg font-bold text-foreground">
                            {order.kind} · {order.itemCount} items · {money(order.totalCents)}
                          </div>
                          <SignalBadge tone={badge.tone} size="sm">{badge.label}</SignalBadge>
                        </div>
                        {order.phase === "Unobserved" ? (
                          <div className="flex flex-wrap gap-2.5">
                            <Button variant="tinted" size="pill" onClick={() => void run((care) => care.answerGroceryDidItCome(order.id, "AllCame"))}>
                              Yes, it came
                            </Button>
                            <Button variant="tinted" size="pill" onClick={() => void run((care) => care.answerGroceryDidItCome(order.id, "SomeMissing"))}>
                              Something missing
                            </Button>
                            <Button variant="tinted-warn" size="pill" onClick={() => void run((care) => care.answerGroceryDidItCome(order.id, "NoneCame"))}>
                              Didn’t come
                            </Button>
                          </div>
                        ) : order.phase !== "Delivered" && order.phase !== "Settled" && order.phase !== "Cancelled" ? (
                          <div>
                            <Button variant="tinted-warn" size="pill" onClick={() => setCancelOrderId(order.id)}>
                              Cancel order
                            </Button>
                          </div>
                        ) : null}
                      </Panel>
                    );
                  })}
                </div>
              </section>
            ) : null}
          </>
        ) : (
          <MedicineRefillsSection online={online} />
        )}

        <Dialog open={cancelOrderId !== null} onOpenChange={(open) => { if (!open) setCancelOrderId(null); }}>
          <DialogContent className="gap-4">
            <DialogTitle>Cancel this order?</DialogTitle>
            <PageText tone="secondary">
              We’ll cancel this delivery order if it hasn’t left the store yet.
            </PageText>
            <DialogActions>
              <Button
                variant="tinted-warn"
                size="pill"
                onClick={() => {
                  if (cancelOrderId) void run((care) => care.cancelGroceryOrder(cancelOrderId));
                  setCancelOrderId(null);
                }}
              >
                Cancel order
              </Button>
              <Button variant="tinted" size="pill" onClick={() => setCancelOrderId(null)}>
                Keep order
              </Button>
            </DialogActions>
          </DialogContent>
        </Dialog>
      </div>
    </AppWindow>
  );
}
