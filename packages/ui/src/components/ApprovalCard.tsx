import { useId, type ComponentProps } from "react";
import { AlertTriangle, CalendarCheck, Car, Check, Pill, Receipt, ShieldCheck, ShoppingBasket, Wrench, X, type LucideIcon } from "lucide-react";
import { cn, withKeys } from "../lib/cn.ts";
import { Button } from "./Button.tsx";
import { Panel } from "./Panel.tsx";
import { SignalBadge, type SignalBadgeTone } from "./SignalBadge.tsx";

export type ApprovalCategory = "bill" | "grocery" | "ride" | "home-service" | "pharmacy" | "appointment";

export type ApprovalLineItem = {
  /** Stable identifier for the line item; defaults to `label` when omitted. */
  readonly id?: string;
  /** Itemized quote line description. */
  readonly label: string;
  /** Formatted currency amount for the line item. */
  readonly amount: string;
};

export type ApprovalCardProps = Omit<ComponentProps<"article">, "title"> & {
  /** Concierge service category requesting caregiver co-sign approval. */
  category: ApprovalCategory;
  /** Plain-language title describing the purchase, bill, ride, or vendor quote. */
  title: string;
  /** Payee, store, transit provider, or vetted home service vendor name. */
  vendor: string;
  /** Formatted total amount awaiting co-sign approval, such as `"$145.00"`. */
  amount: string;
  /** Optional badge text shown only when something needs a closer look, such as `"42% above average"` or `"Over $50 cap"`; leave it out when the amount is within the cap. */
  anomalyLabel?: string;
  /** Optional itemized quote breakdown displayed before approval. */
  items?: readonly ApprovalLineItem[];
  /** One plain sentence on what stays private from the vendor. */
  privacyNote?: string;
  /** When true, Approve stays disabled until the itemized quote has been inspected (`inspected`). */
  requireInspection?: boolean;
  /** True after the caregiver has confirmed inspection of the itemized quote. */
  inspected?: boolean;
  /** Called when the caregiver taps to inspect and acknowledge the itemized quote. */
  onInspect?: () => void;
  /** Called when the caregiver co-signs and approves the request. */
  onApprove?: () => void;
  /** Called when the caregiver declines the request. */
  onDecline?: () => void;
  /** Disables decision controls while a co-sign action is in flight. */
  pending?: boolean;
  /** Label for the Approve button; defaults to `"Approve"`. */
  approveLabel?: string;
  /** Label for the Decline button; defaults to `"Decline"`. */
  declineLabel?: string;
  /** Heading level used for the card's title. */
  headingLevel?: 2 | 3;
};

const categoryMeta: Record<ApprovalCategory, { label: string; tone: SignalBadgeTone; icon: LucideIcon }> = {
  bill: { label: "Bill Pay", tone: "info", icon: Receipt },
  grocery: { label: "Groceries", tone: "ok", icon: ShoppingBasket },
  ride: { label: "Ride", tone: "lavender", icon: Car },
  "home-service": { label: "Home Service", tone: "warn", icon: Wrench },
  pharmacy: { label: "Pharmacy", tone: "info", icon: Pill },
  appointment: { label: "Appointment", tone: "lavender", icon: CalendarCheck },
};

/**
 * Caregiver co-sign approval card for bills, groceries, rides, pharmacy refills, appointments, and vetted home service quotes.
 * Presents the formatted amount, anomaly or spend-cap warning badge, itemized quote lines,
 * privacy note, and `>= 44px` Approve and Decline controls.
 * @model spec/concierge/homeServices.md, spec/concierge/groceryAndErrands.md, spec/concierge/ridePlanning.md, spec/concierge/billPayGuardrails.md
 * @design packages/design-system/design.md#windows
 */
export function ApprovalCard({
  category,
  title,
  vendor,
  amount,
  anomalyLabel,
  items = [],
  privacyNote,
  requireInspection = false,
  inspected = false,
  onInspect,
  onApprove,
  onDecline,
  pending = false,
  approveLabel = "Approve",
  declineLabel = "Decline",
  headingLevel = 3,
  className,
  ...props
}: ApprovalCardProps) {
  const titleId = useId();
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const { label: categoryLabel, tone: categoryTone, icon: CategoryIcon } = categoryMeta[category];
  const needsInspection = requireInspection && !inspected;

  return (
    <article
      aria-labelledby={titleId}
      aria-busy={pending || undefined}
      className={cn("box-border flex flex-col gap-3.5 rounded-card border border-border bg-card p-5 font-sans text-card-foreground shadow-float", className)}
      {...props}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SignalBadge tone={categoryTone} size="sm" icon={<CategoryIcon size={14} strokeWidth={2.2} />}>
          {categoryLabel}
        </SignalBadge>
        {anomalyLabel ? (
          <SignalBadge tone="warn" size="sm" icon={<AlertTriangle size={14} strokeWidth={2.2} />}>
            {anomalyLabel}
          </SignalBadge>
        ) : null}
      </div>

      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <Heading id={titleId} className="m-0 text-body leading-7 font-bold text-foreground">
            {title}
          </Heading>
          <p className="mt-0.5 mb-0 text-detail leading-5 font-medium text-muted-foreground">{vendor}</p>
        </div>
        <span className="shrink-0 text-title-sm leading-8 font-bold text-foreground tabular-nums">{amount}</span>
      </div>

      {items.length > 0 ? (
        <Panel variant="tinted" className="flex flex-col gap-2 rounded-tile px-4 py-3">
          {withKeys(items, (item) => item.id ?? item.label).map(({ item, key }) => (
            <div key={key} className="flex items-center justify-between gap-3 text-detail leading-5">
              <span className="min-w-0 truncate text-foreground">{item.label}</span>
              <span className="shrink-0 font-semibold text-foreground tabular-nums">{item.amount}</span>
            </div>
          ))}
        </Panel>
      ) : null}

      {privacyNote ? (
        <div className="flex items-start gap-2 rounded-tile bg-info-soft px-3.5 py-2.5 text-detail leading-5 font-medium text-info">
          <ShieldCheck aria-hidden size={18} strokeWidth={2.2} className="mt-0.5 shrink-0" />
          <span>{privacyNote}</span>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        {needsInspection && onInspect ? (
          <Button
            variant="outline"
            disabled={pending}
            onClick={onInspect}
            className="min-h-12 rounded-full px-5 text-control font-bold"
          >
            Inspect Quote
          </Button>
        ) : null}
        <Button
          variant="prominent"
          loading={pending}
          disabled={pending || needsInspection}
          onClick={onApprove}
          className="min-h-12 flex-1 rounded-full px-5 text-control font-bold"
        >
          <Check aria-hidden size={18} strokeWidth={2.4} />
          {approveLabel}
        </Button>
        <Button
          variant="outline"
          disabled={pending}
          onClick={onDecline}
          className="min-h-12 rounded-full border-destructive/35 px-5 text-control font-bold text-destructive hover:bg-destructive-soft hover:text-destructive"
        >
          <X aria-hidden size={18} strokeWidth={2.4} />
          {declineLabel}
        </Button>
      </div>
    </article>
  );
}
