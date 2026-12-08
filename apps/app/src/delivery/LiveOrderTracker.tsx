// spec/concierge/groceryAndErrands.md, "Story: Track live fulfillment, shopper substitutions, arrival, and post-delivery refunds"; spec/concierge/groceryAndErrands.md, "Story: Over the limit"
import {
  type Deliveries,
  type DeliveryOrder,
  type OrderPhase,
  type PendingSubstitution,
  mayCancelOrderBeforeCutoff,
} from "@repo/concierge";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Input, PageHeading, PageText, Panel, SignalBadge } from "@repo/ui";
import { AlertTriangle, Check, Clock, Package, RefreshCw, RotateCcw, Truck } from "lucide-react";
import { useState } from "react";
import { type GroceryOrderMeta, formatMoneyCents } from "../care/groceryTypes.ts";

export type LiveOrderTrackerProps = {
  readonly deliveries: Deliveries;
  readonly orderMetaById: Readonly<Record<string, GroceryOrderMeta>>;
  readonly helperName: string;
  readonly online: boolean;
  readonly onCheckStatus: (orderId: string) => void;
  readonly onResolveSubstitution: (orderId: string, subId: string, resolution: "SubApproved" | "SubPickedBackup" | "SubRefunded") => void;
  readonly onAnswerDidItCome: (orderId: string, answer: "AllCame" | "SomeMissing" | "NoneCame") => void;
  readonly onReportIssue: (orderId: string, missingItems: number, note: string) => void;
  readonly onSettleProblem: (orderId: string) => void;
  readonly onCancelOrder: (orderId: string) => void;
  readonly onReorder: (orderId: string) => void;
};

const trackerSteps = ["Placed", "Store accepted", "Shopping", "Out for delivery", "Delivered"] as const;

function stepIndexForPhase(phase: OrderPhase): number {
  switch (phase) {
    case "Placed": return 0;
    case "StoreAccepted": return 1;
    case "Shopping":
    case "SubstitutionPending": return 2;
    case "OnTheWay":
    case "Unobserved": return 3;
    case "Delivered":
    case "Settled": return 4;
    case "Reviewing":
    case "Quoted":
    case "AwaitingCoSign":
    case "AtCheckout":
    case "Submitting":
    case "Uncertain":
    case "Problem":
    case "Cancelled":
    case "Failed": return -1;
  }
}

function phaseBadge(phase: OrderPhase, helperName: string): { readonly label: string; readonly tone: "ok" | "info" | "warn" | "signal" | "neutral" } {
  switch (phase) {
    case "AwaitingCoSign": return { label: `Waiting for ${helperName}`, tone: "warn" };
    case "Submitting":
    case "Uncertain": return { label: "Checking status…", tone: "warn" };
    case "Placed": return { label: "Placed", tone: "ok" };
    case "StoreAccepted": return { label: "Store accepted", tone: "ok" };
    case "Shopping": return { label: "Shopping", tone: "ok" };
    case "SubstitutionPending": return { label: "Swap needs your OK", tone: "signal" };
    case "OnTheWay": return { label: "Out for delivery", tone: "ok" };
    case "Unobserved": return { label: "Did it come?", tone: "warn" };
    case "Delivered":
    case "Settled": return { label: "Delivered", tone: "ok" };
    case "Problem": return { label: "Problem noted", tone: "warn" };
    case "Failed": return { label: "Didn’t go through", tone: "warn" };
    case "Cancelled": return { label: "Cancelled", tone: "neutral" };
    case "Quoted": return { label: "Quoted", tone: "info" };
    case "Reviewing":
    case "AtCheckout": return { label: "In progress", tone: "info" };
  }
}

function OrderTrackerCard({
  order,
  meta,
  pendingSubs,
  clock,
  helperName,
  online,
  onCheckStatus,
  onResolveSubstitution,
  onAnswerDidItCome,
  onRequestIssueDialog,
  onSettleProblem,
  onRequestCancelDialog,
  onReorder,
}: {
  readonly order: DeliveryOrder;
  readonly meta: GroceryOrderMeta | undefined;
  readonly pendingSubs: readonly PendingSubstitution[];
  readonly clock: number;
  readonly helperName: string;
  readonly online: boolean;
  readonly onCheckStatus: (orderId: string) => void;
  readonly onResolveSubstitution: (orderId: string, subId: string, resolution: "SubApproved" | "SubPickedBackup" | "SubRefunded") => void;
  readonly onAnswerDidItCome: (orderId: string, answer: "AllCame" | "SomeMissing" | "NoneCame") => void;
  readonly onRequestIssueDialog: (orderId: string) => void;
  readonly onSettleProblem: (orderId: string) => void;
  readonly onRequestCancelDialog: (orderId: string) => void;
  readonly onReorder: (orderId: string) => void;
}) {
  const badge = phaseBadge(order.phase, helperName);
  const stepIndex = stepIndexForPhase(order.phase);
  const canCancel = mayCancelOrderBeforeCutoff(order);

  return (
    <Panel variant="white" className="flex flex-col gap-4 p-5 shadow-tile">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <div className="text-body-lg font-bold text-foreground">
            {meta?.storeName || order.storeId || order.kind} · {order.itemCount} item{order.itemCount === 1 ? "" : "s"} · {formatMoneyCents(order.totalCents)}
          </div>
          <div className="text-body text-muted-foreground">
            {order.fulfillmentMode}
            {meta?.scheduledLabel ? ` · ${meta.scheduledLabel}` : ""}
            {meta?.paymentBrand && meta.paymentLast4 ? ` · ${meta.paymentBrand} ••${meta.paymentLast4}` : ""}
          </div>
        </div>
        <SignalBadge tone={badge.tone} size="sm">{badge.label}</SignalBadge>
      </div>

      {stepIndex >= 0 ? (
        <div className="grid grid-cols-5 gap-2" aria-label="Order progress">
          {trackerSteps.map((stepLabel, idx) => (
            <div
              key={stepLabel}
              className={`rounded-tile px-3 py-2 text-center text-detail font-semibold ${
                idx <= stepIndex ? "bg-ok-soft text-ok" : "bg-surface-subtle text-muted-foreground"
              }`}
            >
              {stepLabel}
            </div>
          ))}
        </div>
      ) : null}

      {order.uncertainLocked || order.phase === "Submitting" || order.phase === "Uncertain" ? (
        <Alert variant="caution">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>Checking order status with the store — sending again is locked so you are never charged twice.</span>
            <Button variant="tinted" size="compact" disabled={!online} onClick={() => onCheckStatus(order.id)}>
              <RefreshCw size={18} aria-hidden />
              Check status
            </Button>
          </div>
        </Alert>
      ) : null}

      {order.phase === "OnTheWay" ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-row bg-info-soft p-4">
          <div className="flex items-center gap-3">
            <Truck size={24} aria-hidden className="text-info" />
            <div>
              <div className="text-body font-bold text-foreground">
                {meta?.courierName ? `${meta.courierName} is on the way` : "Your order is out for delivery"}
              </div>
              <div className="text-body text-muted-foreground">
                {order.courierEtaMin > 0 ? `Arriving in about ${String(order.courierEtaMin)} min` : "Arriving soon"}
                {meta?.courierVehicle ? ` · ${meta.courierVehicle}` : ""}
              </div>
            </div>
          </div>
          {order.trackingUrl !== "" ? <SignalBadge tone="info" size="sm">Live tracking active</SignalBadge> : null}
        </div>
      ) : null}

      {pendingSubs.map((sub) => {
        const deltaSign = sub.priceDeltaCents >= 0 ? "+" : "-";
        const deltaText = `${deltaSign}${formatMoneyCents(Math.abs(sub.priceDeltaCents))}`;
        const minsLeft = Math.max(0, sub.expiresAt - clock);
        return (
          <Panel key={sub.subId} variant="white" className="flex flex-col gap-3 border border-border bg-warn-soft p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-body-lg font-bold text-foreground">
                <AlertTriangle size={22} aria-hidden className="text-warn" />
                Shopper substitution request
              </div>
              <SignalBadge tone="warn" size="sm" icon={<Clock size={14} aria-hidden />}>
                {minsLeft > 0 ? `${String(minsLeft)} min to decide` : "Respond soon"}
              </SignalBadge>
            </div>
            <PageText tone="body">
              Out of stock: <strong>{sub.originalItem}</strong> → Proposed swap: <strong>{sub.replacementItem}</strong> ({deltaText})
            </PageText>
            <div className="flex flex-wrap gap-2.5">
              <Button variant="prominent" size="compact" disabled={!online} onClick={() => onResolveSubstitution(order.id, sub.subId, "SubApproved")}>
                <Check size={18} aria-hidden />
                Approve swap
              </Button>
              <Button variant="tinted" size="compact" disabled={!online} onClick={() => onResolveSubstitution(order.id, sub.subId, "SubPickedBackup")}>
                Pick backup
              </Button>
              <Button variant="tinted-warn" size="compact" disabled={!online} onClick={() => onResolveSubstitution(order.id, sub.subId, "SubRefunded")}>
                Skip &amp; refund
              </Button>
            </div>
          </Panel>
        );
      })}

      {order.phase === "Unobserved" ? (
        <div className="flex flex-col gap-2.5 rounded-row bg-panel p-4">
          <div className="text-body font-bold text-foreground">Did your groceries come?</div>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="tinted" size="compact" onClick={() => onAnswerDidItCome(order.id, "AllCame")}>Yes, it came</Button>
            <Button variant="tinted" size="compact" onClick={() => onAnswerDidItCome(order.id, "SomeMissing")}>Something missing</Button>
            <Button variant="tinted-warn" size="compact" onClick={() => onAnswerDidItCome(order.id, "NoneCame")}>Didn’t come</Button>
          </div>
        </div>
      ) : null}

      {order.phase === "Delivered" || order.phase === "Settled" ? (
        <div className="flex flex-col gap-3 rounded-row bg-panel p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-body font-bold text-foreground">
              <Package size={20} aria-hidden className="text-ok" />
              Final receipt summary
            </div>
            {order.receiptRef !== "" ? <SignalBadge tone="neutral" size="sm">Ref {order.receiptRef}</SignalBadge> : null}
          </div>
          <div className="flex flex-wrap gap-4 text-body text-muted-foreground">
            <span>Quoted: {formatMoneyCents(order.totalCents)}</span>
            <span>Final total: {formatMoneyCents(order.finalTotalCents > 0 ? order.finalTotalCents : order.totalCents)}</span>
            {order.refundedCents > 0 ? (
              <span className="font-semibold text-ok">Refunded: {formatMoneyCents(order.refundedCents)}</span>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="tinted" size="compact" onClick={() => onReorder(order.id)}>
              <RotateCcw size={18} aria-hidden />
              Reorder all
            </Button>
            {order.phase === "Delivered" ? (
              <Button variant="tinted-warn" size="compact" disabled={!online} onClick={() => onRequestIssueDialog(order.id)}>
                Report missing or damaged item
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {order.phase === "Problem" ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-row bg-warn-soft p-4">
          <PageText tone="body">
            Issue reported ({order.missingItems > 0 ? `${String(order.missingItems)} item(s)` : order.problem}).
            {meta?.issueNote ? ` Note: ${meta.issueNote}` : ""}
          </PageText>
          <Button variant="tinted" size="compact" onClick={() => onSettleProblem(order.id)}>
            Mark settled
          </Button>
        </div>
      ) : null}

      {canCancel && !order.uncertainLocked ? (
        <div>
          <Button variant="tinted-warn" size="compact" onClick={() => onRequestCancelDialog(order.id)}>
            Cancel order
          </Button>
        </div>
      ) : null}
    </Panel>
  );
}

export function LiveOrderTracker({
  deliveries,
  orderMetaById,
  helperName,
  online,
  onCheckStatus,
  onResolveSubstitution,
  onAnswerDidItCome,
  onReportIssue,
  onSettleProblem,
  onCancelOrder,
  onReorder,
}: LiveOrderTrackerProps) {
  const [cancelOrderId, setCancelOrderId] = useState<string | null>(null);
  const [issueOrderId, setIssueOrderId] = useState<string | null>(null);
  const [missingCount, setMissingCount] = useState("1");
  const [issueNote, setIssueNote] = useState("");

  const visibleOrders = deliveries.orders.filter(
    (o) => o.phase !== "Reviewing" && o.phase !== "Quoted" && o.phase !== "Cancelled",
  );

  if (visibleOrders.length === 0) return null;

  return (
    <section aria-label="Your orders" className="flex flex-col gap-3">
      <PageHeading level="title">Your orders</PageHeading>
      <div className="flex flex-col gap-4">
        {visibleOrders.map((order) => (
          <OrderTrackerCard
            key={order.id}
            order={order}
            meta={orderMetaById[order.id]}
            pendingSubs={deliveries.substitutions.filter((sub) => sub.orderId === order.id && sub.status === "SubPending")}
            clock={deliveries.clock}
            helperName={helperName}
            online={online}
            onCheckStatus={onCheckStatus}
            onResolveSubstitution={onResolveSubstitution}
            onAnswerDidItCome={onAnswerDidItCome}
            onRequestIssueDialog={(id) => {
              setMissingCount("1");
              setIssueNote("");
              setIssueOrderId(id);
            }}
            onSettleProblem={onSettleProblem}
            onRequestCancelDialog={setCancelOrderId}
            onReorder={onReorder}
          />
        ))}
      </div>

      <Dialog open={cancelOrderId !== null} onOpenChange={(open) => { if (!open) setCancelOrderId(null); }}>
        <DialogContent className="gap-4">
          <DialogTitle>Cancel this order?</DialogTitle>
          <PageText tone="secondary">
            We’ll cancel this delivery order if the store hasn’t finished packing it yet.
          </PageText>
          <DialogActions>
            <Button
              variant="tinted-warn"
              size="pill"
              onClick={() => {
                if (cancelOrderId !== null) onCancelOrder(cancelOrderId);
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

      <Dialog open={issueOrderId !== null} onOpenChange={(open) => { if (!open) setIssueOrderId(null); }}>
        <DialogContent className="gap-4">
          <DialogTitle>Report missing or damaged item</DialogTitle>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="issue-missing-count" className="text-body font-bold text-foreground">
                How many items had a problem?
              </label>
              <Input
                id="issue-missing-count"
                value={missingCount}
                onChange={(event) => setMissingCount(event.currentTarget.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="issue-note" className="text-body font-bold text-foreground">
                What happened?
              </label>
              <Input
                id="issue-note"
                placeholder="For example: eggs were cracked or bread was missing"
                value={issueNote}
                onChange={(event) => setIssueNote(event.currentTarget.value)}
              />
            </div>
          </div>
          <DialogActions>
            <Button
              variant="prominent"
              size="pill"
              onClick={() => {
                if (issueOrderId !== null) {
                  const parsed = Math.max(1, Number.parseInt(missingCount, 10) || 1);
                  onReportIssue(issueOrderId, parsed, issueNote.trim());
                }
                setIssueOrderId(null);
              }}
            >
              Send report
            </Button>
            <Button variant="tinted" size="pill" onClick={() => setIssueOrderId(null)}>
              Cancel
            </Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </section>
  );
}
