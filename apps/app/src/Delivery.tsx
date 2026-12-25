// spec/concierge/groceryAndErrands.md, "Story: Set up stores and the spending limit"; spec/concierge/groceryAndErrands.md, "Story: Restock the usual"; spec/concierge/groceryAndErrands.md, "Story: Over the limit"; spec/concierge/medicationsAndRefills.md, "Story: Keep the list of medicines and look up labels without identity"; spec/concierge/medicationsAndRefills.md, "The household takes a medicine off the list"; spec/concierge/medicationsAndRefills.md, "Every scheduled day that passes lowers the supply, the household can correct it, and the refill offer shows at 7 days or less"; spec/concierge/medicationsAndRefills.md, "Story: Refill a medicine with my own tap"
import { type Deliveries, type DeliveryOrder, type Fulfilment, type GroceryChannel, type OrderPhase, type SubstitutionPolicy, fulfilmentFits } from "@repo/concierge";
import { Alert, AppWindow, Button, Dialog, DialogActions, DialogContent, DialogTitle, EmptyState, Input, Label, ListRow, PageHeading, PageText, Panel, SegmentedControl, SettingsSwitchRow, SignalBadge } from "@repo/ui";
import { Car, Check, Minus, Pencil, Pill, Plus, ShoppingBag, ShoppingBasket, Trash2 } from "lucide-react";
import { useState } from "react";
import { callPharmacyLine, refillOfferFor, usualFulfilment } from "./care/medicines.ts";
import { AddMedicineView, MedicineDetailView } from "./Medicines.tsx";
import { OfflineSurfaceBanner } from "./NoInternet.tsx";
import { type Covered, useCareSurface } from "./useApp.ts";

const storeNames: Readonly<Record<GroceryChannel, string>> = {
  InstacartList: "Instacart",
  KrogerCart: "Kroger",
  MealSite: "the restaurant",
};

const howOften = [
  { value: "7", label: "Every week" },
  { value: "14", label: "Every 2 weeks" },
  { value: "30", label: "Every month" },
];

type OneOffItem = { readonly id: string; readonly name: string };

function money(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function groceryChannelOf(deliveries: Deliveries): GroceryChannel | undefined {
  return deliveries.storeChannels.find((channel) => channel === "InstacartList" || channel === "KrogerCart");
}

function mayCancel(phase: OrderPhase): boolean {
  return phase === "Reviewing" || phase === "AwaitingCoSign" || phase === "AtCheckout";
}

function isOpen(phase: OrderPhase): boolean {
  return phase !== "Delivered" && phase !== "Problem" && phase !== "Settled" && phase !== "Cancelled";
}

function orderBadge(order: DeliveryOrder, helperName: string): { readonly label: string; readonly tone: "ok" | "info" | "warn" | "neutral" } {
  switch (order.phase) {
    case "Reviewing":
      return order.caregiverDeclined ? { label: `${helperName} said not now`, tone: "warn" } : { label: "Ready to check out", tone: "info" };
    case "AwaitingCoSign":
      return { label: `Waiting for ${helperName}`, tone: "warn" };
    case "AtCheckout":
      return { label: "Finish your order", tone: "warn" };
    case "Placed":
    case "OnTheWay":
      return { label: "Arriving", tone: "ok" };
    case "Delivered":
    case "Settled":
      return { label: "Delivered", tone: "ok" };
    case "Unobserved":
      return { label: "Did it come?", tone: "warn" };
    case "Problem":
      return { label: "Problem noted", tone: "warn" };
    case "Cancelled":
      return { label: "Cancelled", tone: "neutral" };
  }
}

function GrocerySetup({ deliveries, onDone }: { deliveries: Deliveries; onDone?: () => void }) {
  const { run, online, helperName } = useCareSurface();
  const chosen = groceryChannelOf(deliveries);
  const [channel, setChannel] = useState<GroceryChannel>(chosen ?? "InstacartList");
  const [policy, setPolicy] = useState<SubstitutionPolicy>(deliveries.substitution);
  const [limitDollars, setLimitDollars] = useState(String(Math.round(deliveries.spendCapCents / 100)));
  const [askEveryTime, setAskEveryTime] = useState(deliveries.askEveryTime);
  const limitCents = Math.round(Number(limitDollars.trim()) * 100);
  const validLimit = limitDollars.trim() !== "" && Number.isFinite(limitCents) && limitCents > 0;

  return (
    <section aria-label="Set up groceries" className="flex flex-col gap-4">
      <PageHeading level="title">{chosen ? "Grocery settings" : "Set up groceries"}</PageHeading>
      {chosen ? (
        <PageText tone="secondary">Your store: {storeNames[chosen]}</PageText>
      ) : (
        <div className="flex flex-col gap-2">
          <span className="text-body font-bold text-foreground">Which store should Grace use?</span>
          <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Grocery store">
            {(["InstacartList", "KrogerCart"] as const).map((option) => (
              <Button
                key={option}
                role="radio"
                aria-checked={channel === option}
                variant="tinted"
                size="pill"
                className={channel === option ? "ring-2 ring-primary" : undefined}
                onClick={() => setChannel(option)}
              >
                {storeNames[option]}
              </Button>
            ))}
          </div>
        </div>
      )}
      <div className="flex flex-col gap-2">
        <span className="text-body font-bold text-foreground">If an item is out</span>
        <SegmentedControl
          aria-label="If an item is out"
          className="w-full max-w-[560px]"
          options={[
            { value: "PickSimilar", label: "Pick something similar" },
            { value: "AskCaregiver", label: `Ask ${helperName}` },
            { value: "SkipAndRefund", label: "Skip it and refund" },
          ]}
          value={policy}
          onValueChange={(next) => {
            if (next === "PickSimilar" || next === "AskCaregiver" || next === "SkipAndRefund") setPolicy(next);
          }}
        />
      </div>
      <div className="flex max-w-[320px] flex-col gap-1.5">
        <Label htmlFor="grocery-limit">Ask {helperName} before an order over ($)</Label>
        <Input id="grocery-limit" inputMode="numeric" value={limitDollars} onChange={(event) => setLimitDollars(event.currentTarget.value)} />
      </div>
      <SettingsSwitchRow
        title={`Ask ${helperName} every time`}
        subtitle={`${helperName} OKs each cart before you check out.`}
        checked={askEveryTime}
        onCheckedChange={setAskEveryTime}
      />
      <div className="flex flex-wrap gap-3">
        <Button
          variant="prominent"
          size="pill"
          disabled={!online || !validLimit}
          data-story='spec/concierge/groceryAndErrands.md, "Story: Set up stores and the spending limit"'
          data-quint="configureGroceryPolicy"
          onClick={() =>
            void run((care) =>
              care.saveGrocerySetup({ ...(chosen ? {} : { channel }), spendCapCents: limitCents, askEveryTime, policy }),
            ).then(() => onDone?.())
          }
        >
          <Check size={22} aria-hidden />
          {chosen ? "Save" : "Set up groceries"}
        </Button>
        {onDone ? (
          <Button variant="tinted" size="pill" onClick={onDone}>
            Not now
          </Button>
        ) : null}
      </div>
    </section>
  );
}

function OrderPanel({ order, onCancel }: { order: DeliveryOrder; onCancel: (id: string) => void }) {
  const { run, helperName } = useCareSurface();
  const badge = orderBadge(order, helperName);
  const readyToCheckOut = order.phase === "Reviewing" && !order.caregiverDeclined &&
    (!order.coSignNeeded || (order.coSignedBy === "CaregiverInCompanion" && order.coSignedRevision === order.revision));
  return (
    <Panel variant="white" className="flex flex-col gap-3 p-5 shadow-tile">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-body-lg font-bold text-foreground">
          {order.kind} · {order.itemCount} item{order.itemCount === 1 ? "" : "s"}
          {order.totalKnown ? ` · ${money(order.totalCents)}` : ""}
        </div>
        <SignalBadge tone={badge.tone} size="sm">{badge.label}</SignalBadge>
      </div>
      {readyToCheckOut ? (
        <Alert variant="caution" role="status">
          Ordering isn’t connected yet. Grace can’t send this cart to {storeNames[order.channel]} yet, so nothing has been ordered.
        </Alert>
      ) : null}
      {order.phase === "Unobserved" ? (
        <div className="flex flex-wrap gap-2.5">
          <Button
            variant="tinted"
            size="pill"
            data-story='spec/concierge/groceryAndErrands.md, "Story: Restock the usual"'
            data-quint="answerDidItCome"
            onClick={() => void run((care) => care.answerGroceryDidItCome(order.id, "AllCame"))}
          >
            Yes, it came
          </Button>
          <Button
            variant="tinted"
            size="pill"
            data-story='spec/concierge/groceryAndErrands.md, "Story: Restock the usual"'
            data-quint="answerDidItCome"
            onClick={() => void run((care) => care.answerGroceryDidItCome(order.id, "SomeMissing"))}
          >
            Something missing
          </Button>
          <Button
            variant="tinted-warn"
            size="pill"
            data-story='spec/concierge/groceryAndErrands.md, "Story: Restock the usual"'
            data-quint="answerDidItCome"
            onClick={() => void run((care) => care.answerGroceryDidItCome(order.id, "NoneCame"))}
          >
            Didn’t come
          </Button>
        </div>
      ) : mayCancel(order.phase) ? (
        <div>
          <Button variant="tinted-warn" size="pill" onClick={() => onCancel(order.id)}>
            Cancel order
          </Button>
        </div>
      ) : null}
    </Panel>
  );
}

function GroceriesSection({ onCancel }: { onCancel: (id: string) => void }) {
  const { snapshot, run, online, helperName } = useCareSurface();
  const deliveries = snapshot.deliveries;
  const channel = groceryChannelOf(deliveries);
  const [changingSettings, setChangingSettings] = useState(false);
  const [quantities, setQuantities] = useState<Readonly<Record<string, number>>>({});
  const [oneOffs, setOneOffs] = useState<readonly OneOffItem[]>([]);
  const [oneOffName, setOneOffName] = useState("");
  const [stapleName, setStapleName] = useState("");
  const [stapleDays, setStapleDays] = useState("7");
  const [deliveryNote, setDeliveryNote] = useState(
    () => deliveries.orders.findLast((o) => o.kind === "Groceries")?.deliveryNote ?? "",
  );

  if (channel === undefined || changingSettings) {
    return <GrocerySetup deliveries={deliveries} onDone={channel === undefined ? undefined : () => setChangingSettings(false)} />;
  }

  const lines = [
    ...deliveries.staples.map((s) => ({ key: `staple:${s.name}`, name: s.name, staple: true, detail: howOften.find((h) => Number(h.value) === s.everyDays)?.label ?? `Every ${s.everyDays} days` })),
    ...oneOffs.map((item) => ({ key: item.id, name: item.name, staple: false, detail: "Just this once" })),
  ].map((line) => ({ ...line, qty: quantities[line.key] ?? 1 }));
  const itemCount = lines.reduce((sum, line) => sum + line.qty, 0);
  const openOrder = deliveries.orders.find((o) => o.kind === "Groceries" && isOpen(o.phase));
  const askFirst = deliveries.askEveryTime;
  const note = deliveryNote.trim();
  const adjust = (key: string, current: number, delta: number) => {
    setQuantities((prev) => ({ ...prev, [key]: Math.max(0, current + delta) }));
  };
  const addOneOff = () => {
    const clean = oneOffName.trim();
    if (clean === "") return;
    const id = `once:${clean.toLowerCase()}`;
    if (oneOffs.some((item) => item.id === id)) {
      setQuantities((prev) => ({ ...prev, [id]: (prev[id] ?? 1) + 1 }));
    } else {
      setOneOffs((prev) => [...prev, { id, name: clean }]);
    }
    setOneOffName("");
  };

  return (
    <>
      <section aria-label="Your usual list" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <PageHeading level="title">Your usual list</PageHeading>
          <Button variant="tinted" size="pill" onClick={() => setChangingSettings(true)}>
            Grocery settings
          </Button>
        </div>
        <PageText tone="secondary">From {storeNames[channel]}. The store shows the prices when you check out.</PageText>
        {lines.length === 0 ? <EmptyState title="Nothing on your list yet" /> : null}
        <div className="flex flex-col gap-2.5">
          {lines.map((line) => (
            <ListRow
              key={line.key}
              leading={<ShoppingBag size={22} strokeWidth={2} className="text-primary" aria-hidden />}
              title={line.name}
              subtitle={line.detail}
              trailing={
                <div className="flex items-center gap-2">
                  <Button variant="tinted" size="compact-icon" aria-label={`One less ${line.name}`} disabled={line.qty === 0} onClick={() => adjust(line.key, line.qty, -1)}>
                    <Minus size={18} aria-hidden />
                  </Button>
                  <span className="min-w-7 text-center text-body-lg font-bold tabular-nums">{line.qty}</span>
                  <Button variant="tinted" size="compact-icon" aria-label={`One more ${line.name}`} onClick={() => adjust(line.key, line.qty, 1)}>
                    <Plus size={18} aria-hidden />
                  </Button>
                  {line.staple ? (
                    <Button
                      variant="tinted-warn"
                      size="compact-icon"
                      aria-label={`Take ${line.name} off your usual list`}
                      disabled={!online}
                      data-story='spec/concierge/groceryAndErrands.md, "Story: Set up stores and the spending limit"'
                      data-quint="removeStaple"
                      onClick={() => void run((care) => care.removeGroceryStaple(line.name))}
                    >
                      <Trash2 size={18} aria-hidden />
                    </Button>
                  ) : null}
                </div>
              }
            />
          ))}
        </div>
        <Panel className="flex flex-wrap items-end gap-3">
          <div className="flex min-w-[220px] flex-1 flex-col gap-1.5">
            <Label htmlFor="delivery-add-staple">Add to your usual list</Label>
            <Input id="delivery-add-staple" placeholder="For example: milk" value={stapleName} onChange={(event) => setStapleName(event.currentTarget.value)} />
          </div>
          <SegmentedControl aria-label="How often" size="sm" className="w-auto" options={howOften} value={stapleDays} onValueChange={setStapleDays} />
          <Button
            variant="tinted"
            size="pill"
            disabled={!online || stapleName.trim() === "" || deliveries.staples.some((s) => s.name === stapleName.trim())}
            data-story='spec/concierge/groceryAndErrands.md, "Story: Set up stores and the spending limit"'
            data-quint="setStaple"
            onClick={() => {
              const name = stapleName.trim();
              void run((care) => care.addGroceryStaple(name, Number(stapleDays))).then(() => setStapleName(""));
            }}
          >
            <Plus size={22} aria-hidden />
            Add to list
          </Button>
        </Panel>
        <Panel className="flex flex-wrap items-end gap-3">
          <div className="flex min-w-[240px] flex-1 flex-col gap-1.5">
            <Label htmlFor="delivery-add-item">Add something just this once</Label>
            <Input
              id="delivery-add-item"
              placeholder="For example: apples or herbal tea"
              value={oneOffName}
              onChange={(event) => setOneOffName(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") addOneOff();
              }}
            />
          </div>
          <Button variant="tinted" size="pill" disabled={oneOffName.trim() === ""} onClick={addOneOff}>
            <Plus size={22} aria-hidden />
            Add item
          </Button>
        </Panel>
        <Panel className="flex flex-col gap-4">
          <div className="flex max-w-[560px] flex-col gap-1.5">
            <Label htmlFor="delivery-note">Note for the driver</Label>
            <Input id="delivery-note" placeholder="For example: leave it by the side door" value={deliveryNote} onChange={(event) => setDeliveryNote(event.currentTarget.value)} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-body-lg font-bold text-foreground">
                {itemCount} item{itemCount === 1 ? "" : "s"}
              </div>
              <PageText tone="secondary">
                {openOrder
                  ? "You already have a grocery order going. It’s below."
                  : note === ""
                    ? "Add a note for the driver to check out."
                    : askFirst
                      ? `${helperName} OKs each cart first.`
                      : "The store shows the total when you check out."}
              </PageText>
            </div>
            <Button
              variant="prominent"
              size="pill"
              disabled={!online || itemCount === 0 || note === "" || openOrder !== undefined}
              data-story='spec/concierge/groceryAndErrands.md, "Story: Restock the usual"'
              data-quint="buildReviewableCart"
              data-tablet-only="true"
              onClick={() =>
                void run((care) =>
                  care.buildGroceryCart({ id: `order-${deliveries.orders.length + 1}`, channel, itemCount, deliveryNote: note }),
                )
              }
            >
              <Check size={22} aria-hidden />
              {askFirst ? `Ask ${helperName} to OK it` : "Check out"}
            </Button>
          </div>
        </Panel>
      </section>

      {deliveries.orders.length > 0 ? (
        <section aria-label="Orders" className="flex flex-col gap-3">
          <PageHeading level="title">Your orders</PageHeading>
          <div className="flex flex-col gap-3">
            {deliveries.orders.map((order) => (
              <OrderPanel key={order.id} order={order} onCancel={onCancel} />
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}

function MedicineRefillsSection({
  online,
  onAdd,
  onOpen,
}: {
  online: boolean;
  onAdd: () => void;
  onOpen: (medId: string) => void;
}) {
  const { snapshot, run, send } = useCareSurface();
  const [fulfilmentByMed, setFulfilmentByMed] = useState<Readonly<Record<string, Fulfilment>>>({});

  const medicines = snapshot.medicines;
  const meds = medicines.meds;
  const primaryMedId = meds.find((m) => m.refillStatus === "RefillReady" || (online && m.refillStatus !== "RefillRequested"))?.medId;

  return (
    <section aria-label="Medicine refills" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <PageHeading level="title">Medicine refills</PageHeading>
        <Button variant="tinted" size="pill" onClick={onAdd}>
          <Plus size={22} aria-hidden />
          Add a medicine
        </Button>
      </div>
      {meds.length === 0 ? (
        <EmptyState title="No medicines listed yet" />
      ) : (
        <div className="flex flex-col gap-3">
          {meds.map((med) => {
            const mode = fulfilmentByMed[med.medId] ?? usualFulfilment(medicines, med);
            const canDeliver = fulfilmentFits(medicines, med, "Delivery");
            const offer = refillOfferFor(medicines, med, snapshot.refillChannel, mode);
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
                  <div className="flex items-center gap-2">
                    {med.daysSupplyRemaining <= 7 ? <SignalBadge tone="warn" size="sm">Low supply</SignalBadge> : null}
                    <Button variant="tinted" size="pill" aria-label={`Change ${med.name}`} onClick={() => onOpen(med.medId)}>
                      <Pencil size={20} aria-hidden />
                      Change
                    </Button>
                  </div>
                </div>

                {canDeliver && offer.kind === "Refill" ? (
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
                ) : null}

                <div className="flex flex-wrap items-center gap-3">
                  {offer.kind === "ItCame" ? (
                    <Button
                      variant={isPrimary ? "prominent" : "tinted"}
                      size="pill"
                      data-story='spec/concierge/medicationsAndRefills.md, "Story: Refill a medicine with my own tap"'
                      data-quint="completeRefill"
                      data-tablet-only="true"
                      onClick={() => void run((care) => care.completeMedicationRefill(med.medId))}
                    >
                      <Check size={22} aria-hidden />
                      {offer.label}
                    </Button>
                  ) : offer.kind === "Refill" ? (
                    <Button
                      variant={isPrimary ? "prominent" : "tinted"}
                      size="pill"
                      disabled={!online}
                      data-story='spec/concierge/medicationsAndRefills.md, "Story: Refill a medicine with my own tap"'
                      data-quint="requestPharmacyRefill"
                      data-tablet-only="true"
                      onClick={() => void run((care) => care.requestMedicationRefill(med.medId, offer.fulfilment))}
                    >
                      Refill
                    </Button>
                  ) : offer.kind === "Asked" ? (
                    <SignalBadge tone="info" size="sm">{offer.label}</SignalBadge>
                  ) : offer.kind === "CallPharmacy" ? (
                    <PageText tone="secondary">{callPharmacyLine(snapshot.savedDetails)}</PageText>
                  ) : null}
                  {offer.kind !== "None" && (offer.kind === "ItCame" ? med.fulfilment : mode) === "Pickup" ? (
                    <Button variant="tinted" size="pill" onClick={() => void send({ type: "visit", destination: "Rides" })}>
                      <Car size={22} aria-hidden />
                      Get a ride there
                    </Button>
                  ) : null}
                </div>
              </Panel>
            );
          })}
          <SettingsSwitchRow
            title="My pharmacy delivers"
            subtitle="Grace offers “Bring it to me” for refills that don’t need your ID."
            checked={medicines.pharmacyDelivers}
            onCheckedChange={(delivers) => void run((care) => care.setPharmacyDelivers(delivers))}
          />
        </div>
      )}
    </section>
  );
}

export function Delivery({ onClose, ...cover }: Covered & { onClose: () => void }) {
  const { snapshot, run, online } = useCareSurface();
  const [tab, setTab] = useState<"groceries" | "refills">("groceries");
  const [addingMedicine, setAddingMedicine] = useState(false);
  const [selectedMedId, setSelectedMedId] = useState<string | null>(null);
  const [cancelOrderId, setCancelOrderId] = useState<string | null>(null);
  const cancelling = snapshot.deliveries.orders.find((o) => o.id === cancelOrderId);

  if (addingMedicine) {
    return <AddMedicineView cover={cover} onBack={() => setAddingMedicine(false)} onClose={onClose} />;
  }

  const selectedMed = selectedMedId === null ? undefined : snapshot.medicines.meds.find((m) => m.medId === selectedMedId);
  if (selectedMed !== undefined) {
    return <MedicineDetailView cover={cover} med={selectedMed} onBack={() => setSelectedMedId(null)} onClose={onClose} />;
  }

  return (
    <AppWindow
      {...cover}
      title="Delivery"
      icon={<ShoppingBasket size={26} strokeWidth={2} aria-hidden />}
      closeLabel="Close Delivery"
      onClose={onClose}
    >
      <div className="flex flex-col gap-5 pb-6">
        <OfflineSurfaceBanner line="Making a cart or requesting a refill needs the internet." />

        {snapshot.lastNotice ? <Alert variant="caution">{snapshot.lastNotice}</Alert> : null}

        <SegmentedControl
          aria-label="Delivery sections"
          className="w-full max-w-[480px]"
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
          <GroceriesSection onCancel={setCancelOrderId} />
        ) : (
          <MedicineRefillsSection online={online} onAdd={() => setAddingMedicine(true)} onOpen={setSelectedMedId} />
        )}

        <Dialog open={cancelOrderId !== null} onOpenChange={(open) => { if (!open) setCancelOrderId(null); }}>
          <DialogContent className="gap-4">
            <DialogTitle>Cancel this order?</DialogTitle>
            <PageText tone="secondary">
              {cancelling?.phase === "AtCheckout"
                ? "Grace stops this order here. If you already tapped Place order on the store’s page, cancel it there too."
                : "Nothing has been sent to the store, so this only clears the cart."}
            </PageText>
            <DialogActions>
              <Button
                variant="tinted-warn"
                size="pill"
                data-story='spec/concierge/groceryAndErrands.md, "Story: Restock the usual"'
                data-quint="observeOrderCancelled"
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
