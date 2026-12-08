// spec/concierge/groceryAndErrands.md, "Story: Set up stores, spending limits, staples, and standing order plans"; spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"
import type { Deliveries, StandingOrderPlan } from "@repo/concierge";
import { Button, EmptyState, PageHeading, PageText, Panel, SignalBadge, Switch } from "@repo/ui";
import { CalendarClock, RotateCcw, ShoppingBasket } from "lucide-react";
import { type GroceryOrderMeta, formatMinutesOfDay, formatMoneyCents } from "../care/groceryTypes.ts";

export type OrderHistoryViewProps = {
  readonly deliveries: Deliveries;
  readonly orderMetaById: Readonly<Record<string, GroceryOrderMeta>>;
  readonly onReorder: (orderId: string) => void;
  readonly onTogglePlan: (plan: StandingOrderPlan, enabled: boolean) => void;
  readonly onTriggerPlanDraft: (planId: string) => void;
};

export function OrderHistoryView({
  deliveries,
  orderMetaById,
  onReorder,
  onTogglePlan,
  onTriggerPlanDraft,
}: OrderHistoryViewProps) {
  const pastOrders = deliveries.orders.filter(
    (o) => o.phase === "Delivered" || o.phase === "Settled" || o.phase === "Cancelled" || o.phase === "Failed",
  );

  return (
    <div className="flex flex-col gap-5">
      <section aria-label="Recurring reminder drafts" className="flex flex-col gap-3">
        <PageHeading level="title">Recurring reminder plans</PageHeading>
        <PageText tone="secondary">
          Reminders prepare a draft cart for you to review and tap — Grace never auto-charges.
        </PageText>
        {deliveries.standingOrders.length === 0 ? (
          <EmptyState title="No recurring grocery reminders yet">
            <PageText tone="secondary">
              Turn on Weekly reminder draft during checkout to build a fresh cart on your schedule.
            </PageText>
          </EmptyState>
        ) : (
          <div className="flex flex-col gap-3">
            {deliveries.standingOrders.map((plan) => (
              <Panel key={plan.planId} variant="white" className="flex flex-wrap items-center justify-between gap-3 p-4 shadow-tile">
                <div className="flex items-center gap-3">
                  <CalendarClock size={22} aria-hidden className="text-primary" />
                  <div>
                    <div className="text-body-lg font-bold text-foreground">
                      {plan.kind} every {plan.cadenceDays} days
                    </div>
                    <div className="text-body text-muted-foreground">
                      Preferred window around {formatMinutesOfDay(plan.preferredWindowStartMin)} · Draft only
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Button
                    variant="tinted"
                    size="compact"
                    disabled={!plan.enabled}
                    onClick={() => onTriggerPlanDraft(plan.planId)}
                  >
                    <ShoppingBasket size={18} aria-hidden />
                    Build draft cart
                  </Button>
                  <Switch
                    aria-label={`Toggle ${plan.planId} reminder`}
                    checked={plan.enabled}
                    onCheckedChange={(checked) => onTogglePlan(plan, checked)}
                  />
                </div>
              </Panel>
            ))}
          </div>
        )}
      </section>

      <section aria-label="Past orders" className="flex flex-col gap-3">
        <PageHeading level="title">Past orders</PageHeading>
        {pastOrders.length === 0 ? (
          <EmptyState title="No past orders yet">
            <PageText tone="secondary">
              Your delivered receipts will appear here so you can reorder with one tap.
            </PageText>
          </EmptyState>
        ) : (
          <div className="flex flex-col gap-3">
            {pastOrders.map((order) => {
              const meta = orderMetaById[order.id];
              const total = order.finalTotalCents > 0 ? order.finalTotalCents : order.totalCents;
              return (
                <Panel key={order.id} variant="white" className="flex flex-wrap items-center justify-between gap-3 p-4 shadow-tile">
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-body-lg font-bold text-foreground">
                        {meta?.storeName || order.storeId || order.kind}
                      </span>
                      <SignalBadge tone={order.phase === "Delivered" || order.phase === "Settled" ? "ok" : "neutral"} size="sm">
                        {order.phase}
                      </SignalBadge>
                    </div>
                    <div className="text-body text-muted-foreground">
                      {order.itemCount} item{order.itemCount === 1 ? "" : "s"} · {formatMoneyCents(total)}
                      {order.receiptRef !== "" ? ` · Ref ${order.receiptRef}` : ""}
                    </div>
                  </div>
                  <Button variant="tinted" size="compact" onClick={() => onReorder(order.id)}>
                    <RotateCcw size={18} aria-hidden />
                    Reorder all
                  </Button>
                </Panel>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
