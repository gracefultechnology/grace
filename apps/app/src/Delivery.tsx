// spec/concierge/groceryAndErrands.md, "Story: Restock the usual"; spec/concierge/groceryAndErrands.md, "Story: Over the limit"; spec/concierge/medicationsAndRefills.md, "Story: Refill a medicine with my own tap"
import type { Fulfilment, OrderPhase } from "@repo/concierge";
import { Alert, AppWindow, Button, ListRow, PageHeading, PageText, Panel, SegmentedControl, SignalBadge } from "@repo/ui";
import { Car, Check, Minus, Package, Pill, Plus, ShoppingBag, WifiOff } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { useCarePlatform, useCarePlatformActions, useWorkspaceActions, useWorkspaceSelector } from "./useApp.ts";

type Covered = Pick<ComponentProps<"div">, "inert" | "aria-hidden">;

const selectOnline = (w: { device: { connectivity: string } } | undefined) => w?.device.connectivity === "Online";

const usualItems = [
  { id: "milk", name: "2% Milk (half gallon)", priceCents: 350 },
  { id: "bread", name: "Whole wheat bread", priceCents: 420 },
  { id: "bananas", name: "Bananas (bunch)", priceCents: 210 },
  { id: "oatmeal", name: "Rolled oats", priceCents: 480 },
  { id: "eggs", name: "Large eggs (dozen)", priceCents: 450 },
  { id: "soup", name: "Chicken noodle soup (2 cans)", priceCents: 520 },
] as const;

function money(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function orderBadge(phase: OrderPhase): { readonly label: string; readonly tone: "ok" | "info" | "warn" | "neutral" } {
  switch (phase) {
    case "AwaitingCoSign":
      return { label: "Waiting for Susan", tone: "warn" };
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
  const snapshot = useCarePlatform();
  const { run } = useCarePlatformActions();
  const { send } = useWorkspaceActions();
  const [fulfilmentByMed, setFulfilmentByMed] = useState<Readonly<Record<string, Fulfilment>>>({});

  return (
    <section aria-label="Medicine refills" className="flex flex-col gap-3">
      <PageHeading level="title">Medicine refills</PageHeading>
      <div className="flex flex-col gap-3">
        {snapshot.medicines.meds.map((med) => {
          const mode = fulfilmentByMed[med.medId] ?? "Delivery";
          const ready = med.refillStatus === "RefillReady";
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

              <div className="flex flex-wrap gap-2.5">
                <Button variant={mode === "Delivery" ? "prominent" : "tinted"} size="compact" onClick={() => setFulfilmentByMed((prev) => ({ ...prev, [med.medId]: "Delivery" }))}>
                  Bring it to me
                </Button>
                <Button variant={mode === "Pickup" ? "prominent" : "tinted"} size="compact" onClick={() => setFulfilmentByMed((prev) => ({ ...prev, [med.medId]: "Pickup" }))}>
                  I’ll pick it up
                </Button>
              </div>

              <div className="flex flex-wrap gap-3">
                {ready ? (
                  <Button variant="prominent" size="pill" onClick={() => void run((care) => care.completeMedicationRefill(med.medId))}>
                    <Check size={22} aria-hidden />
                    {mode === "Delivery" ? "It came" : "I picked it up"}
                  </Button>
                ) : (
                  <Button
                    variant="prominent"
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
    </section>
  );
}

export function Delivery({ onClose, ...cover }: Covered & { onClose: () => void }) {
  const snapshot = useCarePlatform();
  const { run } = useCarePlatformActions();
  const online = useWorkspaceSelector(selectOnline) ?? false;
  const [tab, setTab] = useState<"groceries" | "refills">("groceries");
  const [quantities, setQuantities] = useState<Readonly<Record<string, number>>>({ milk: 1, bread: 1, bananas: 1 });

  const selectedItems = usualItems.filter((item) => (quantities[item.id] ?? 0) > 0);
  const itemCount = selectedItems.reduce((sum, item) => sum + (quantities[item.id] ?? 0), 0);
  const totalCents = selectedItems.reduce((sum, item) => sum + item.priceCents * (quantities[item.id] ?? 0), 0);
  const overCap = totalCents > snapshot.deliveries.spendCapCents || snapshot.deliveries.askEveryTime;

  const adjust = (id: string, delta: number) => {
    setQuantities((prev) => ({ ...prev, [id]: Math.max(0, (prev[id] ?? 0) + delta) }));
  };

  return (
    <AppWindow
      {...cover}
      title="Delivery"
      icon={<Package size={26} strokeWidth={2} aria-hidden />}
      closeLabel="Close Delivery"
      onClose={onClose}
    >
      <div className="flex flex-col gap-5 pb-6">
        {!online ? (
          <Alert variant="caution" icon={<WifiOff size={24} aria-hidden />}>
            Last updated a few minutes ago. Placing an order needs the internet.
          </Alert>
        ) : null}

        {snapshot.lastNotice ? <Alert variant="caution">{snapshot.lastNotice}</Alert> : null}

        <SegmentedControl
          aria-label="Delivery sections"
          className="w-[432px] p-1.5 [&>button]:h-13"
          options={[
            { value: "groceries", label: "Groceries" },
            { value: "refills", label: "Medicine refills" },
          ]}
          value={tab}
          onValueChange={(next) => {
            if (next === "groceries" || next === "refills") setTab(next);
          }}
        />

        {tab === "groceries" ? (
          <>
            <section aria-label="On your list" className="flex flex-col gap-3">
              <PageHeading level="title">On your list</PageHeading>
              <div className="flex flex-col gap-2.5">
                {usualItems.map((item) => {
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
                    {overCap ? "Over your automatic limit — Susan will OK it first." : "Delivered to your front door."}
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
                      }),
                    )
                  }
                >
                  <Check size={22} aria-hidden />
                  {overCap ? "Ask Susan to OK it" : "Check out"}
                </Button>
              </Panel>
            </section>

            {snapshot.deliveries.orders.length > 0 ? (
              <section aria-label="Orders" className="flex flex-col gap-3">
                <PageHeading level="title">Your orders</PageHeading>
                <div className="flex flex-col gap-3">
                  {snapshot.deliveries.orders.map((order) => {
                    const badge = orderBadge(order.phase);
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
                            <Button variant="prominent" size="compact" onClick={() => void run((care) => care.answerGroceryDidItCome(order.id, "AllCame"))}>
                              Yes, it came
                            </Button>
                            <Button variant="tinted" size="compact" onClick={() => void run((care) => care.answerGroceryDidItCome(order.id, "SomeMissing"))}>
                              Something missing
                            </Button>
                            <Button variant="tinted-warn" size="compact" onClick={() => void run((care) => care.answerGroceryDidItCome(order.id, "NoneCame"))}>
                              Didn’t come
                            </Button>
                          </div>
                        ) : order.phase !== "Delivered" && order.phase !== "Settled" && order.phase !== "Cancelled" ? (
                          <div>
                            <Button variant="tinted-warn" size="compact" onClick={() => void run((care) => care.cancelGroceryOrder(order.id))}>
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
      </div>
    </AppWindow>
  );
}
