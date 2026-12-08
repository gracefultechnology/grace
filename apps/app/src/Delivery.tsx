// spec/concierge/groceryAndErrands.md, "Story: Set up stores, spending limits, staples, and standing order plans"; spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"; spec/concierge/groceryAndErrands.md, "Story: Track live fulfillment, shopper substitutions, arrival, and post-delivery refunds"; spec/concierge/groceryAndErrands.md, "Story: Over the limit"; spec/concierge/medicationsAndRefills.md, "Story: Refill a medicine with my own tap"
import type { DeliveryKind, Fulfilment, StorePriority } from "@repo/concierge";
import { Alert, AppWindow, Button, EmptyState, PageHeading, PageText, Panel, SegmentedControl, SignalBadge } from "@repo/ui";
import { ArrowRight, Car, Check, Pill, ShoppingBasket, Sparkles, Store } from "lucide-react";
import { useState } from "react";
import {
  type GroceryCatalogProduct,
  cartItemCount,
  cartSubtotalCents,
  formatMoneyCents,
} from "./care/groceryTypes.ts";
import { CartCheckoutReview } from "./delivery/CartCheckoutReview.tsx";
import { GroceryCatalogView } from "./delivery/GroceryCatalogView.tsx";
import { ItemCustomizationSheet } from "./delivery/ItemCustomizationSheet.tsx";
import { LiveOrderTracker } from "./delivery/LiveOrderTracker.tsx";
import { OrderHistoryView } from "./delivery/OrderHistoryView.tsx";
import { StorePickerSheet } from "./delivery/StorePickerSheet.tsx";
import { OfflineSurfaceBanner } from "./NoInternet.tsx";
import { type Covered, useCareSurface } from "./useApp.ts";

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

type DeliveryTab = "groceries" | "meals" | "refills";
type ShoppingView = "shop" | "review" | "history";

function GroceryShoppingBody({
  activeKind,
  view,
  onChangeView,
  onOpenStoreSheet,
  onCustomizeProduct,
}: {
  readonly activeKind: DeliveryKind;
  readonly view: ShoppingView;
  readonly onChangeView: (view: ShoppingView) => void;
  readonly onOpenStoreSheet: () => void;
  readonly onCustomizeProduct: (product: GroceryCatalogProduct) => void;
}) {
  const { snapshot, run, online, helperName } = useCareSurface();
  const { deliveries, groceryUi } = snapshot;
  const count = cartItemCount(groceryUi.cartItems);
  const subtotalCents = cartSubtotalCents(groceryUi.cartItems);
  const selectedStore = groceryUi.stores.find((s) => s.storeId === groceryUi.selectedStoreId);

  const trackerElement = (
    <LiveOrderTracker
      deliveries={deliveries}
      orderMetaById={groceryUi.orderMetaById}
      helperName={helperName}
      online={online}
      onCheckStatus={(id) => void run((care) => care.reconcileGroceryOrder(id))}
      onResolveSubstitution={(orderId, subId, resolution) =>
        void run((care) => care.resolveGrocerySubstitution(orderId, subId, resolution))
      }
      onAnswerDidItCome={(id, answer) => void run((care) => care.answerGroceryDidItCome(id, answer))}
      onReportIssue={(id, missing, note) => void run((care) => care.reportGroceryOrderIssue(id, missing, note))}
      onSettleProblem={(id) => void run((care) => care.settleGroceryProblem(id))}
      onCancelOrder={(id) => void run((care) => care.cancelGroceryOrder(id))}
      onReorder={(id) => {
        void run((care) => care.triggerGroceryReorder(id));
        onChangeView("review");
      }}
    />
  );

  return (
    <>
      <Panel variant="white" className="flex flex-wrap items-center justify-between gap-3 p-4 shadow-tile">
        <div className="flex items-center gap-3">
          <Store size={24} aria-hidden className="text-primary" />
          <div>
            <div className="text-body-lg font-bold text-foreground">
              {groceryUi.selectedStoreName || "Choose a store"}
            </div>
            <div className="text-body text-muted-foreground">
              {selectedStore
                ? `${String(selectedStore.etaMin)}–${String(selectedStore.etaMax)} min · ${formatMoneyCents(selectedStore.deliveryFeeCents)} delivery · ${groceryUi.fulfillmentMode}`
                : groceryUi.deliveryPreferences.deliveryAddress || "Browse deliverable stores nearby"}
            </div>
          </div>
        </div>
        <Button variant="tinted" size="compact" disabled={!online} onClick={onOpenStoreSheet}>
          <Sparkles size={18} aria-hidden />
          Compare stores
        </Button>
      </Panel>

      {groceryUi.recommendation?.explanation && view === "shop" ? (
        <Panel variant="white" className="flex flex-wrap items-center justify-between gap-2 bg-lavender-soft p-4">
          <div className="flex items-center gap-2 text-body font-semibold text-primary">
            <Sparkles size={18} aria-hidden />
            <span>{groceryUi.recommendation.explanation}</span>
          </div>
        </Panel>
      ) : null}

      <SegmentedControl
        aria-label="Grocery views"
        className="w-full max-w-[640px]"
        options={[
          { value: "shop", label: "Browse & Search" },
          { value: "review", label: count > 0 ? `Review cart (${String(count)})` : "Review cart" },
          { value: "history", label: "Orders & Plans" },
        ]}
        value={view}
        onValueChange={(next) => {
          if (next === "shop" || next === "review" || next === "history") onChangeView(next);
        }}
      />

      {view === "shop" ? (
        <>
          {trackerElement}
          <GroceryCatalogView
            categories={groceryUi.catalogCategories}
            searchQuery={groceryUi.searchQuery}
            searchResults={groceryUi.searchResults}
            stapleNames={deliveries.staples.map((s) => s.name)}
            cartItems={groceryUi.cartItems}
            online={online}
            onSearch={(q) => void run((care) => care.searchGroceryProducts(q))}
            onAddProduct={(product) =>
              void run((care) =>
                care.updateGroceryCart([
                  { op: "add", productId: product.productId, name: product.name, quantity: 1, unitPriceCents: product.priceCents, isAlcoholic: product.isAlcoholic, isWeighted: product.isWeighted },
                ]),
              )
            }
            onAdjustQty={(productId, nextQty) =>
              void run((care) => care.updateGroceryCart([{ op: "setQty", productId, quantity: nextQty }]))
            }
            onCustomizeProduct={onCustomizeProduct}
            onReloadStores={() =>
              void run((care) => care.loadGroceryStores({ storeType: activeKind === "Meals" ? "restaurant" : "grocery", open: true }))
            }
          />
          {count > 0 ? (
            <Panel className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-body-lg font-bold text-foreground">
                  {count} item{count === 1 ? "" : "s"} · Est. {formatMoneyCents(subtotalCents)}
                </div>
                <PageText tone="secondary">
                  Review exact taxes, fees, delivery window, and payment before placing.
                </PageText>
              </div>
              <Button
                variant="prominent"
                size="pill"
                disabled={!online}
                onClick={() => {
                  onChangeView("review");
                  void run((care) => care.fetchGroceryQuote());
                }}
              >
                Review &amp; quote
                <ArrowRight size={20} aria-hidden />
              </Button>
            </Panel>
          ) : null}
        </>
      ) : view === "review" ? (
        count === 0 ? (
          <EmptyState title="Your cart is empty">
            <PageText tone="secondary">
              Add items from the store catalog or reorder a past delivery to get an itemized quote.
            </PageText>
            <Button variant="prominent" size="pill" onClick={() => onChangeView("shop")}>
              Browse store items
            </Button>
          </EmptyState>
        ) : (
          <CartCheckoutReview
            deliveries={deliveries}
            groceryUi={groceryUi}
            online={online}
            helperName={helperName}
            onSetFulfillment={(mode) => void run((care) => care.setGroceryFulfillment(mode))}
            onSetDropoff={(opts) => void run((care) => care.setGroceryDropoff(opts))}
            onSetWindow={(slotId) => void run((care) => care.setGroceryWindow(slotId))}
            onSetTipAndPromo={(opts) => void run((care) => care.setGroceryTipAndPromo(opts))}
            onSetPaymentMethod={(pmId) => void run((care) => care.setGroceryPaymentMethod(pmId))}
            onSetSubstitutionPolicy={(policy) => void run((care) => care.setGrocerySubstitutionPolicy(policy))}
            onToggleStandingOrder={(enabled) =>
              void run((care) =>
                care.configureGroceryStandingOrder({
                  planId: `plan-${activeKind.toLowerCase()}-weekly`,
                  kind: activeKind,
                  storeId: groceryUi.selectedStoreId || "store-safeway-1",
                  cadenceDays: 7,
                  preferredWindowStartMin: 600,
                  planEnabled: enabled,
                }),
              )
            }
            onFetchQuote={() => void run((care) => care.fetchGroceryQuote())}
            onPlaceOrder={(orderId) => {
              void run((care) => care.submitMealMeOrder(orderId)).then((result) => {
                if (result.ok) onChangeView("shop");
              });
            }}
            onRequestCoSign={(orderId) => {
              void run((care) => care.requestGroceryCoSign(orderId));
              onChangeView("shop");
            }}
          />
        )
      ) : (
        <div className="flex flex-col gap-5">
          {trackerElement}
          <OrderHistoryView
            deliveries={deliveries}
            orderMetaById={groceryUi.orderMetaById}
            onReorder={(id) => {
              void run((care) => care.triggerGroceryReorder(id));
              onChangeView("review");
            }}
            onTogglePlan={(plan, enabled) =>
              void run((care) =>
                care.configureGroceryStandingOrder({
                  planId: plan.planId,
                  kind: plan.kind,
                  storeId: plan.storeId,
                  cadenceDays: plan.cadenceDays,
                  preferredWindowStartMin: plan.preferredWindowStartMin,
                  planEnabled: enabled,
                }),
              )
            }
            onTriggerPlanDraft={(planId) => {
              void run((care) => care.triggerGroceryStandingOrder(planId));
              onChangeView("review");
            }}
          />
        </div>
      )}
    </>
  );
}

export function Delivery({ onClose, ...cover }: Covered & { onClose: () => void }) {
  const { snapshot, run, online } = useCareSurface();
  const [tab, setTab] = useState<DeliveryTab>(() => (snapshot.groceryUi.activeKind === "Meals" ? "meals" : "groceries"));
  const [view, setView] = useState<ShoppingView>("shop");
  const [storeSheetOpen, setStoreSheetOpen] = useState(false);
  const [rankPriority, setRankPriority] = useState<StorePriority>("BestOverall");
  const [customizingProduct, setCustomizingProduct] = useState<GroceryCatalogProduct | null>(null);

  const { deliveries, groceryUi } = snapshot;
  const activeKind: DeliveryKind = tab === "meals" ? "Meals" : "Groceries";
  const isKindSetUp = deliveries.storesSetUp.includes(activeKind);

  const compareItemsMap = (): Readonly<Record<string, number>> => {
    if (groceryUi.cartItems.length > 0) {
      return Object.fromEntries(groceryUi.cartItems.map((item) => [item.name, item.quantity]));
    }
    if (deliveries.staples.length > 0) {
      return Object.fromEntries(deliveries.staples.map((s) => [s.name, 1]));
    }
    return { "2% Milk": 1, "Bananas": 1, "Eggs": 1 };
  };

  const handleTabChange = (next: string) => {
    if (next !== "groceries" && next !== "meals" && next !== "refills") return;
    setTab(next);
    if (next === "groceries") {
      setView("shop");
      void run((care) => care.setGroceryKind("Groceries"));
    } else if (next === "meals") {
      setView("shop");
      void run((care) => care.setGroceryKind("Meals"));
    }
  };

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

        <SegmentedControl
          aria-label="Delivery sections"
          className="w-full max-w-[600px]"
          options={[
            { value: "groceries", label: "Groceries" },
            { value: "meals", label: "Meals" },
            { value: "refills", label: "Medicine refills" },
          ]}
          value={tab}
          onValueChange={handleTabChange}
        />

        {tab === "refills" ? (
          <MedicineRefillsSection online={online} />
        ) : !isKindSetUp ? (
          <EmptyState title={activeKind === "Meals" ? "Meal delivery isn’t set up yet" : "Grocery delivery isn’t set up yet"}>
            <PageText tone="secondary">
              Connect nearby deliverable stores to browse real prices, compare stores, and check out with your own tap.
            </PageText>
            <Button
              variant="prominent"
              size="pill"
              disabled={!online}
              onClick={() =>
                void run((care) => care.setUpGroceryStore(activeKind))
                  .then(() => run((care) => care.loadGroceryStores({ storeType: activeKind === "Meals" ? "restaurant" : "grocery", open: true })))
              }
            >
              Set up {activeKind === "Meals" ? "meal" : "grocery"} delivery
            </Button>
          </EmptyState>
        ) : (
          <>
            <GroceryShoppingBody
              activeKind={activeKind}
              view={view}
              onChangeView={setView}
              onOpenStoreSheet={() => {
                setStoreSheetOpen(true);
                if (groceryUi.stores.length === 0) {
                  void run((care) => care.loadGroceryStores({ storeType: activeKind === "Meals" ? "restaurant" : "grocery", open: true }));
                }
              }}
              onCustomizeProduct={setCustomizingProduct}
            />

            <StorePickerSheet
              open={storeSheetOpen}
              onOpenChange={setStoreSheetOpen}
              stores={groceryUi.stores}
              selectedStoreId={groceryUi.selectedStoreId}
              favoriteStoreIds={groceryUi.favoriteStoreIds}
              recommendation={groceryUi.recommendation}
              priority={rankPriority}
              online={online}
              canCompare={true}
              onChangePriority={setRankPriority}
              onCompareStores={(priority) =>
                void run((care) =>
                  care.recommendGroceryStores({
                    items: compareItemsMap(),
                    storeType: activeKind === "Meals" ? "restaurant" : "grocery",
                    priority,
                  }),
                )
              }
              onSelectStore={(storeId, storeName, menuId) =>
                void run((care) => care.selectGroceryStore(storeId, storeName, menuId))
              }
              onToggleFavorite={(storeId) => void run((care) => care.toggleFavoriteGroceryStore(storeId))}
            />

            <ItemCustomizationSheet
              product={customizingProduct}
              cartItem={customizingProduct ? groceryUi.cartItems.find((i) => i.productId === customizingProduct.productId) : undefined}
              onClose={() => setCustomizingProduct(null)}
              onSave={({ product, selectedOptions, notes, substitutionRule, backupItemName }) => {
                const exists = groceryUi.cartItems.some((i) => i.productId === product.productId);
                void run((care) =>
                  care.updateGroceryCart(
                    exists
                      ? [
                          { op: "setOptions", productId: product.productId, selectedOptions },
                          { op: "setNote", productId: product.productId, notes },
                          { op: "setSubstitution", productId: product.productId, substitutionRule, backupItemName },
                        ]
                      : [
                          {
                            op: "add",
                            productId: product.productId,
                            name: product.name,
                            quantity: 1,
                            unitPriceCents: product.priceCents,
                            isAlcoholic: product.isAlcoholic,
                            isWeighted: product.isWeighted,
                            selectedOptions,
                            notes,
                            substitutionRule,
                            backupItemName,
                          },
                        ],
                  ),
                );
              }}
            />
          </>
        )}
      </div>
    </AppWindow>
  );
}
