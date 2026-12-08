// spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"; spec/concierge/groceryAndErrands.md, "Story: Over the limit"
import {
  type Deliveries,
  type DeliveryOrder,
  type FulfillmentMode,
  type SubstitutionPolicy,
  needsCoSign,
  quoteStillValid,
} from "@repo/concierge";
import { Alert, Button, Input, PageHeading, PageText, Panel, SegmentedControl, SignalBadge, Switch } from "@repo/ui";
import { Calendar, Check, CreditCard, Lock, MapPin, RefreshCw, ShieldCheck, Tag } from "lucide-react";
import { useState } from "react";
import {
  type DropoffPreference,
  type GroceryLiveQuote,
  type GroceryWorkspace,
  type TipPreset,
  cartItemCount,
  cartSubtotalCents,
  formatDropoffPreference,
  formatMoneyCents,
  slotOverlapsBusyWindow,
} from "../care/groceryTypes.ts";

export type CartCheckoutReviewProps = {
  readonly deliveries: Deliveries;
  readonly groceryUi: GroceryWorkspace;
  readonly online: boolean;
  readonly helperName: string;
  readonly onSetFulfillment: (mode: FulfillmentMode) => void;
  readonly onSetDropoff: (opts: { readonly dropoffPreference?: DropoffPreference; readonly deliveryNote?: string }) => void;
  readonly onSetWindow: (scheduledSlotId: string) => void;
  readonly onSetTipAndPromo: (opts: { readonly tipPreset?: TipPreset; readonly tipCents?: number; readonly promoCode?: string }) => void;
  readonly onSetPaymentMethod: (paymentMethodId: string) => void;
  readonly onSetSubstitutionPolicy: (policy: SubstitutionPolicy) => void;
  readonly onToggleStandingOrder: (enabled: boolean) => void;
  readonly onFetchQuote: () => void;
  readonly onPlaceOrder: (orderId: string) => void;
  readonly onRequestCoSign: (orderId: string) => void;
};

const dropoffOptions: readonly DropoffPreference[] = ["LeaveAtDoor", "HandToMe", "RingBell", "CallOnArrival"];
const tipPresets: readonly { readonly id: TipPreset; readonly label: string }[] = [
  { id: "0", label: "0%" },
  { id: "10", label: "10%" },
  { id: "15", label: "15%" },
  { id: "20", label: "20%" },
  { id: "custom", label: "Custom" },
];
const subPolicyOptions: readonly { readonly value: SubstitutionPolicy; readonly label: string }[] = [
  { value: "PickSimilar", label: "Pick similar" },
  { value: "AskMeFirst", label: "Ask me first" },
  { value: "AskCaregiver", label: "Ask caregiver" },
  { value: "SkipAndRefund", label: "Skip & refund" },
];

function CheckoutPaymentAndPreferencesPanel({
  deliveries,
  groceryUi,
  helperName,
  standingEnabled,
  onSetTipAndPromo,
  onSetSubstitutionPolicy,
  onSetPaymentMethod,
  onToggleStandingOrder,
}: {
  readonly deliveries: Deliveries;
  readonly groceryUi: GroceryWorkspace;
  readonly helperName: string;
  readonly standingEnabled: boolean;
  readonly onSetTipAndPromo: CartCheckoutReviewProps["onSetTipAndPromo"];
  readonly onSetSubstitutionPolicy: CartCheckoutReviewProps["onSetSubstitutionPolicy"];
  readonly onSetPaymentMethod: CartCheckoutReviewProps["onSetPaymentMethod"];
  readonly onToggleStandingOrder: CartCheckoutReviewProps["onToggleStandingOrder"];
}) {
  const [promoDraft, setPromoDraft] = useState(groceryUi.promoCode);
  const [customTipDollars, setCustomTipDollars] = useState(() => (groceryUi.tipCents / 100).toFixed(2));

  return (
    <Panel variant="white" className="flex flex-col gap-4 p-5 shadow-tile">
      {groceryUi.fulfillmentMode === "Delivery" ? (
        <div className="flex flex-col gap-2">
          <div className="text-body font-bold text-foreground">Driver tip</div>
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Driver tip">
            {tipPresets.map((preset) => {
              const selected = groceryUi.tipPreset === preset.id;
              return (
                <Button
                  key={preset.id}
                  role="radio"
                  aria-checked={selected}
                  variant="tinted"
                  size="compact"
                  className={selected ? "bg-card text-primary shadow-raised ring-2 ring-primary" : undefined}
                  onClick={() => onSetTipAndPromo({ tipPreset: preset.id })}
                >
                  {preset.label}
                </Button>
              );
            })}
            {groceryUi.tipPreset === "custom" ? (
              <div className="flex items-center gap-2">
                <Input
                  aria-label="Custom tip amount in dollars"
                  value={customTipDollars}
                  onChange={(event) => setCustomTipDollars(event.currentTarget.value)}
                  className="w-28"
                />
                <Button
                  variant="tinted"
                  size="compact"
                  onClick={() => {
                    const parsed = Number.parseFloat(customTipDollars);
                    if (Number.isFinite(parsed) && parsed >= 0) {
                      onSetTipAndPromo({ tipPreset: "custom", tipCents: Math.round(parsed * 100) });
                    }
                  }}
                >
                  Set tip
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-end gap-2.5">
        <div className="flex min-w-[200px] flex-1 flex-col gap-1">
          <label htmlFor="grocery-promo-code" className="text-body font-bold text-foreground">
            Promo code
          </label>
          <Input
            id="grocery-promo-code"
            placeholder="e.g. SAVE5, FREEDELIV, SENIOR10"
            value={promoDraft}
            onChange={(event) => setPromoDraft(event.currentTarget.value)}
          />
        </div>
        <Button variant="tinted" size="compact" onClick={() => onSetTipAndPromo({ promoCode: promoDraft })}>
          <Tag size={18} aria-hidden />
          Apply promo
        </Button>
      </div>

      <div className="flex flex-col gap-2">
        <div className="text-body font-bold text-foreground">If an item is out of stock</div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Order substitution preference">
          {subPolicyOptions.map((opt) => (
            <Button
              key={opt.value}
              role="radio"
              aria-checked={deliveries.substitution === opt.value}
              variant="tinted"
              size="compact"
              className={deliveries.substitution === opt.value ? "bg-card text-primary shadow-raised ring-2 ring-primary" : undefined}
              onClick={() => onSetSubstitutionPolicy(opt.value)}
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-row bg-panel p-4">
        <div className="flex items-center gap-2.5">
          <CreditCard size={22} aria-hidden className="text-primary" />
          <div>
            <div className="text-body font-bold text-foreground">Payment method</div>
            {groceryUi.paymentMethods.length === 0 ? (
              <PageText tone="secondary">No saved card yet — ask {helperName} to add one in Companion.</PageText>
            ) : (
              <div className="flex flex-wrap gap-2 pt-1">
                {groceryUi.paymentMethods.map((pm) => {
                  const selected = pm.id === groceryUi.selectedPaymentMethodId;
                  return (
                    <Button
                      key={pm.id}
                      variant="tinted"
                      size="compact"
                      aria-pressed={selected}
                      className={selected ? "bg-card text-primary shadow-raised ring-2 ring-primary" : undefined}
                      onClick={() => onSetPaymentMethod(pm.id)}
                    >
                      {pm.brand} ••{pm.last4}
                    </Button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-row bg-panel p-4">
        <div className="flex flex-col gap-0.5">
          <div className="text-body font-bold text-foreground">Weekly reminder draft</div>
          <PageText tone="secondary">Reminds you to review &amp; tap — never auto-charges.</PageText>
        </div>
        <Switch aria-label="Weekly reminder draft" checked={standingEnabled} onCheckedChange={onToggleStandingOrder} />
      </div>
    </Panel>
  );
}

function QuoteBreakdownPanel({
  deliveries,
  groceryUi,
  quote,
  quotedOrder,
  count,
  subtotalEst,
  isQuoteFresh,
  expiresInMin,
  coSignRequired,
  helperName,
  online,
  onFetchQuote,
  onPlaceOrder,
  onRequestCoSign,
}: {
  readonly deliveries: Deliveries;
  readonly groceryUi: GroceryWorkspace;
  readonly quote: GroceryLiveQuote | null;
  readonly quotedOrder: DeliveryOrder | undefined;
  readonly count: number;
  readonly subtotalEst: number;
  readonly isQuoteFresh: boolean;
  readonly expiresInMin: number;
  readonly coSignRequired: boolean;
  readonly helperName: string;
  readonly online: boolean;
  readonly onFetchQuote: () => void;
  readonly onPlaceOrder: (orderId: string) => void;
  readonly onRequestCoSign: (orderId: string) => void;
}) {
  return (
    <Panel variant="white" className="flex flex-col gap-3 p-5 shadow-tile">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-body-lg font-bold text-foreground">
          {quote ? `Itemized quote · ${quote.storeName}` : `Cart summary · ${String(count)} item${count === 1 ? "" : "s"}`}
        </div>
        {isQuoteFresh ? (
          <SignalBadge tone="ok" size="sm">Quote valid · {String(expiresInMin)} min left</SignalBadge>
        ) : quote !== null && !quote.minimumMet ? (
          <SignalBadge tone="warn" size="sm">Minimum not met</SignalBadge>
        ) : quote !== null ? (
          <SignalBadge tone="warn" size="sm">Re-quote needed</SignalBadge>
        ) : null}
      </div>

      {quote !== null ? (
        <div className="flex flex-col gap-1.5 text-body">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Items subtotal ({count})</span>
            <span className="font-semibold tabular-nums">{formatMoneyCents(quote.subtotalCents)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Delivery fee</span>
            <span className="font-semibold tabular-nums">{formatMoneyCents(quote.deliveryFeeCents)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Service fee</span>
            <span className="font-semibold tabular-nums">{formatMoneyCents(quote.serviceFeeCents)}</span>
          </div>
          {quote.smallOrderFeeCents > 0 ? (
            <div className="flex justify-between">
              <span className="text-warn">Small order fee (min {formatMoneyCents(quote.minimumOrderCents)})</span>
              <span className="font-semibold tabular-nums text-warn">{formatMoneyCents(quote.smallOrderFeeCents)}</span>
            </div>
          ) : null}
          <div className="flex justify-between">
            <span className="text-muted-foreground">Estimated tax</span>
            <span className="font-semibold tabular-nums">{formatMoneyCents(quote.taxCents)}</span>
          </div>
          {quote.tipCents > 0 ? (
            <div className="flex justify-between">
              <span className="text-muted-foreground">Driver tip</span>
              <span className="font-semibold tabular-nums">{formatMoneyCents(quote.tipCents)}</span>
            </div>
          ) : null}
          {quote.promoDiscountCents > 0 ? (
            <div className="flex justify-between text-ok">
              <span>Promo savings ({groceryUi.promoCode})</span>
              <span className="font-semibold tabular-nums">-{formatMoneyCents(quote.promoDiscountCents)}</span>
            </div>
          ) : null}
          <div className="mt-1 flex justify-between border-t border-border pt-2 text-body-lg font-bold text-foreground">
            <span>Order total</span>
            <span className="tabular-nums">{formatMoneyCents(quote.totalCents)}</span>
          </div>
          <div className="flex justify-between text-detail text-muted-foreground">
            <span>
              {quote.estWeightBufferCents > 0
                ? `Temporary pre-auth hold (includes ${formatMoneyCents(quote.estWeightBufferCents)} weighted-item buffer)`
                : "Pre-authorization hold total"}
            </span>
            <span className="font-semibold tabular-nums">{formatMoneyCents(quote.preAuthHoldCents)}</span>
          </div>
        </div>
      ) : (
        <PageText tone="secondary">
          Estimated items subtotal: {formatMoneyCents(subtotalEst)}. Tap below to check exact taxes, delivery fees, and delivery windows before placing.
        </PageText>
      )}

      {quote !== null && !quote.minimumMet ? (
        <Alert variant="caution">
          Add {formatMoneyCents(Math.max(0, quote.minimumOrderCents - quote.subtotalCents))} more to meet this store’s {formatMoneyCents(quote.minimumOrderCents)} delivery minimum, or switch to Store pickup.
        </Alert>
      ) : null}

      {coSignRequired ? (
        <Alert variant="caution">
          {deliveries.askEveryTime
            ? `${helperName} asked to OK orders before they are placed.`
            : groceryUi.cartItems.some((i) => i.isAlcoholic)
              ? `This cart includes a restricted item — ${helperName} needs to OK it first.`
              : `Over your ${formatMoneyCents(deliveries.spendCapCents)} automatic limit — ${helperName} will OK it first.`}
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
        {isQuoteFresh && quotedOrder !== undefined && quote !== null ? (
          <>
            <Button variant="tinted" size="pill" disabled={!online} onClick={onFetchQuote}>
              <RefreshCw size={20} aria-hidden />
              Refresh quote
            </Button>
            {quote !== null && !quote.minimumMet ? (
        <Alert variant="caution">
          Add {formatMoneyCents(Math.max(0, quote.minimumOrderCents - quote.subtotalCents))} more to meet this store’s {formatMoneyCents(quote.minimumOrderCents)} delivery minimum, or switch to Store pickup.
        </Alert>
      ) : null}

      {coSignRequired ? (
              <Button variant="prominent" size="pill" disabled={!online} onClick={() => onRequestCoSign(quotedOrder.id)}>
                <ShieldCheck size={22} aria-hidden />
                Ask {helperName} to OK it
              </Button>
            ) : (
              <Button variant="prominent" size="pill" disabled={!online || quotedOrder.uncertainLocked} onClick={() => onPlaceOrder(quotedOrder.id)}>
                <Check size={22} aria-hidden />
                Place order · {formatMoneyCents(quote.totalCents)}
              </Button>
            )}
          </>
        ) : (
          <Button variant="prominent" size="pill" disabled={!online || count === 0} onClick={onFetchQuote}>
            <Check size={22} aria-hidden />
            Review itemized total
          </Button>
        )}
      </div>
    </Panel>
  );
}

export function CartCheckoutReview({
  deliveries,
  groceryUi,
  online,
  helperName,
  onSetFulfillment,
  onSetDropoff,
  onSetWindow,
  onSetTipAndPromo,
  onSetPaymentMethod,
  onSetSubstitutionPolicy,
  onToggleStandingOrder,
  onFetchQuote,
  onPlaceOrder,
  onRequestCoSign,
}: CartCheckoutReviewProps) {
  const [noteDraft, setNoteDraft] = useState(groceryUi.deliveryPreferences.deliveryNote);

  const count = cartItemCount(groceryUi.cartItems);
  const subtotalEst = cartSubtotalCents(groceryUi.cartItems);
  const quote = groceryUi.activeQuote;
  const quotedOrder: DeliveryOrder | undefined = quote !== null
    ? deliveries.orders.find((o) => o.id === quote.orderId)
    : undefined;
  const isQuoteFresh = quote !== null &&
    quotedOrder !== undefined &&
    quotedOrder.phase === "Quoted" &&
    !quote.quoteDrifted &&
    quoteStillValid(quotedOrder, deliveries.clock);
  const expiresInMin = quotedOrder !== undefined ? Math.max(0, quotedOrder.quoteExpiresAt - deliveries.clock) : 0;
  const coSignRequired = quotedOrder !== undefined
    ? needsCoSign(deliveries, quotedOrder.totalCents, quotedOrder.restricted)
    : (subtotalEst > deliveries.spendCapCents || deliveries.askEveryTime || groceryUi.cartItems.some((i) => i.isAlcoholic));
  const standingEnabled = deliveries.standingOrders.find((p) => p.kind === groceryUi.activeKind)?.enabled === true;

  return (
    <section aria-label="Checkout review" className="flex flex-col gap-4">
      <PageHeading level="title">Review & checkout</PageHeading>

      <Panel variant="white" className="flex flex-col gap-4 p-5 shadow-tile">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-body-lg font-bold text-foreground">How should you get it?</div>
          <SegmentedControl
            aria-label="Fulfillment mode"
            options={[
              { value: "Delivery", label: "Delivery" },
              { value: "Pickup", label: "Store pickup" },
            ]}
            value={groceryUi.fulfillmentMode}
            onValueChange={(next) => {
              if (next === "Delivery" || next === "Pickup") onSetFulfillment(next);
            }}
          />
        </div>

        <div className="flex flex-col gap-2 rounded-row bg-panel p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-body font-bold text-foreground">
              <MapPin size={20} aria-hidden className="text-primary" />
              {groceryUi.deliveryPreferences.deliveryAddress || "Add your delivery address in Settings"}
            </div>
            {groceryUi.deliveryPreferences.hasAccessCode ? (
              <SignalBadge tone="ok" size="sm" icon={<Lock size={14} aria-hidden />}>
                Encrypted access code on file
              </SignalBadge>
            ) : null}
          </div>

          {groceryUi.fulfillmentMode === "Delivery" ? (
            <>
              <div className="flex flex-wrap gap-2 pt-1" role="radiogroup" aria-label="Drop-off preference">
                {dropoffOptions.map((pref) => {
                  const selected = groceryUi.deliveryPreferences.dropoffPreference === pref;
                  return (
                    <Button
                      key={pref}
                      role="radio"
                      aria-checked={selected}
                      variant="tinted"
                      size="compact"
                      className={selected ? "bg-card text-primary shadow-raised ring-2 ring-primary" : undefined}
                      onClick={() => onSetDropoff({ dropoffPreference: pref })}
                    >
                      {formatDropoffPreference(pref)}
                    </Button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Input
                  aria-label="Delivery note"
                  placeholder="Optional drop-off instructions (e.g. side porch)"
                  value={noteDraft}
                  onChange={(event) => setNoteDraft(event.currentTarget.value)}
                  onBlur={() => onSetDropoff({ deliveryNote: noteDraft.trim() })}
                  className="min-w-[240px] flex-1"
                />
              </div>
            </>
          ) : null}
        </div>
      </Panel>

      <Panel variant="white" className="flex flex-col gap-3 p-5 shadow-tile">
        <div className="flex items-center gap-2 text-body-lg font-bold text-foreground">
          <Calendar size={20} aria-hidden className="text-primary" />
          Delivery window
        </div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Delivery window">
          <Button
            role="radio"
            aria-checked={groceryUi.scheduledSlotId === ""}
            variant="tinted"
            size="compact"
            className={groceryUi.scheduledSlotId === "" ? "bg-card text-primary shadow-raised ring-2 ring-primary" : undefined}
            onClick={() => onSetWindow("")}
          >
            ASAP ({quote ? `${String(quote.deliveryTimeMin)}–${String(quote.deliveryTimeMax)} min` : "Fastest"})
          </Button>
          {groceryUi.scheduledSlots.map((slot) => {
            const selected = groceryUi.scheduledSlotId === slot.scheduledId;
            const conflict = slotOverlapsBusyWindow(slot, groceryUi.busyWindows);
            return (
              <Button
                key={slot.scheduledId}
                role="radio"
                aria-checked={selected}
                variant="tinted"
                size="compact"
                className={selected ? "bg-card text-primary shadow-raised ring-2 ring-primary" : undefined}
                onClick={() => onSetWindow(slot.scheduledId)}
              >
                <span>{slot.label}</span>
                {conflict ? <SignalBadge tone="warn" size="sm">Conflicts with {conflict.label}</SignalBadge> : null}
              </Button>
            );
          })}
        </div>
      </Panel>

      <CheckoutPaymentAndPreferencesPanel
        deliveries={deliveries}
        groceryUi={groceryUi}
        helperName={helperName}
        standingEnabled={standingEnabled}
        onSetTipAndPromo={onSetTipAndPromo}
        onSetSubstitutionPolicy={onSetSubstitutionPolicy}
        onSetPaymentMethod={onSetPaymentMethod}
        onToggleStandingOrder={onToggleStandingOrder}
      />

      {quote?.quoteDrifted ? (
        <Alert variant="caution">
          Prices changed since your last quote ({formatMoneyCents(quote.previousTotalCents ?? 0)} → {formatMoneyCents(quote.totalCents)}). Tap below to refresh and confirm the updated total.
        </Alert>
      ) : null}

      <QuoteBreakdownPanel
        deliveries={deliveries}
        groceryUi={groceryUi}
        quote={quote}
        quotedOrder={quotedOrder}
        count={count}
        subtotalEst={subtotalEst}
        isQuoteFresh={isQuoteFresh}
        expiresInMin={expiresInMin}
        coSignRequired={coSignRequired}
        helperName={helperName}
        online={online}
        onFetchQuote={onFetchQuote}
        onPlaceOrder={onPlaceOrder}
        onRequestCoSign={onRequestCoSign}
      />
    </section>
  );
}
