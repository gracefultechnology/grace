// spec/concierge/groceryAndErrands.md, "Story: Set up stores, spending limits, staples, and standing order plans"; spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"
import type { StorePriority } from "@repo/concierge";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, PageText, Panel, SegmentedControl, SignalBadge } from "@repo/ui";
import { Check, Clock, Heart, Sparkles, Store } from "lucide-react";
import {
  type GroceryStoreRecommendation,
  type GroceryStoreSummary,
  formatMoneyCents,
} from "../care/groceryTypes.ts";

export type StorePickerSheetProps = {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly stores: readonly GroceryStoreSummary[];
  readonly selectedStoreId: string;
  readonly favoriteStoreIds: readonly string[];
  readonly recommendation: GroceryStoreRecommendation | null;
  readonly priority: StorePriority;
  readonly online: boolean;
  readonly canCompare: boolean;
  readonly onChangePriority: (priority: StorePriority) => void;
  readonly onCompareStores: (priority: StorePriority) => void;
  readonly onSelectStore: (storeId: string, storeName: string, menuId: string) => void;
  readonly onToggleFavorite: (storeId: string) => void;
};

export function StorePickerSheet({
  open,
  onOpenChange,
  stores,
  selectedStoreId,
  favoriteStoreIds,
  recommendation,
  priority,
  online,
  canCompare,
  onChangePriority,
  onCompareStores,
  onSelectStore,
  onToggleFavorite,
}: StorePickerSheetProps) {
  const rankedList = recommendation
    ? [
        ...(recommendation.recommended ? [recommendation.recommended] : []),
        ...recommendation.alternatives,
      ]
    : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-[720px] gap-4 overflow-y-auto">
        <DialogTitle>Choose a store</DialogTitle>

        {canCompare ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SegmentedControl
              aria-label="Store ranking priority"
              options={[
                { value: "BestOverall", label: "Best overall" },
                { value: "LowestCost", label: "Lowest cost" },
                { value: "Fastest", label: "Fastest" },
                { value: "BestMatch", label: "Best match" },
              ]}
              value={priority}
              onValueChange={(next) => {
                if (next === "BestOverall" || next === "LowestCost" || next === "Fastest" || next === "BestMatch") {
                  onChangePriority(next);
                  onCompareStores(next);
                }
              }}
            />
            <Button
              variant="tinted"
              size="compact"
              disabled={!online}
              onClick={() => onCompareStores(priority)}
            >
              <Sparkles size={20} aria-hidden />
              Compare my list
            </Button>
          </div>
        ) : null}

        {recommendation?.unavailableStore ? (
          <Alert variant="caution">
            {recommendation.unavailableStore.reason}
          </Alert>
        ) : null}

        {recommendation?.explanation ? (
          <Panel variant="white" className="flex flex-col gap-1.5 border border-border bg-lavender-soft p-4">
            <div className="flex items-center gap-2 text-body font-bold text-primary">
              <Sparkles size={20} aria-hidden />
              {recommendation.recommended ? `Why ${recommendation.recommended.storeName}?` : "Store comparison"}
            </div>
            <PageText tone="body">{recommendation.explanation}</PageText>
          </Panel>
        ) : null}

        {rankedList.length > 0 ? (
          <div className="flex flex-col gap-3">
            {rankedList.map((ranked, index) => {
              const isSelected = ranked.storeId === selectedStoreId;
              const isFavorite = favoriteStoreIds.includes(ranked.storeId);
              return (
                <Panel key={ranked.storeId} variant="white" className="flex flex-col gap-3 p-4 shadow-tile">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-body-lg font-bold text-foreground">{ranked.storeName}</span>
                        {index === 0 ? <SignalBadge tone="lavender" size="sm">Recommended</SignalBadge> : null}
                        {isSelected ? <SignalBadge tone="ok" size="sm">Selected</SignalBadge> : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-body text-muted-foreground">
                        <span>{ranked.matchedItems}/{ranked.requestedItems} items matched</span>
                        <span>Est. {formatMoneyCents(ranked.landedCostCents)} total</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock size={16} aria-hidden />
                          {ranked.etaMin}–{ranked.etaMax} min
                        </span>
                      </div>
                      {!ranked.minimumMet && ranked.shortfallCents > 0 ? (
                        <div className="text-detail font-medium text-warn">
                          Add {formatMoneyCents(ranked.shortfallCents)} more to meet the {formatMoneyCents(ranked.orderMinimumCents)} minimum.
                        </div>
                      ) : null}
                      {ranked.missingItems.length > 0 ? (
                        <div className="text-detail text-muted-foreground">
                          Not in stock: {ranked.missingItems.join(", ")}
                        </div>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="tinted"
                        size="compact-icon"
                        aria-label={isFavorite ? `Remove ${ranked.storeName} from favorites` : `Favorite ${ranked.storeName}`}
                        onClick={() => onToggleFavorite(ranked.storeId)}
                      >
                        <Heart size={20} aria-hidden className={isFavorite ? "fill-current text-primary" : undefined} />
                      </Button>
                      <Button
                        variant={isSelected ? "tinted" : "prominent"}
                        size="compact"
                        onClick={() => {
                          onSelectStore(ranked.storeId, ranked.storeName, ranked.menuId);
                          onOpenChange(false);
                        }}
                      >
                        {isSelected ? <Check size={20} aria-hidden /> : <Store size={20} aria-hidden />}
                        {isSelected ? "Selected" : `Shop ${ranked.storeName}`}
                      </Button>
                    </div>
                  </div>
                </Panel>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {stores.map((store) => {
              const isSelected = store.storeId === selectedStoreId;
              const isFavorite = favoriteStoreIds.includes(store.storeId);
              const deliverable = store.isOpen && (store.deliveryEnabled || store.pickupEnabled);
              return (
                <Panel key={store.storeId} variant="white" className="flex flex-wrap items-center justify-between gap-3 p-4 shadow-tile">
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-body-lg font-bold text-foreground">{store.name}</span>
                      {isSelected ? <SignalBadge tone="ok" size="sm">Selected</SignalBadge> : null}
                      {!store.deliveryEnabled ? <SignalBadge tone="warn" size="sm">No delivery</SignalBadge> : null}
                      {!store.isOpen ? <SignalBadge tone="neutral" size="sm">Closed</SignalBadge> : null}
                    </div>
                    <div className="text-body text-muted-foreground">
                      {deliverable
                        ? `${String(store.etaMin)}–${String(store.etaMax)} min · ${formatMoneyCents(store.deliveryFeeCents)} delivery · ${store.miles.toFixed(1)} mi`
                        : "Not available for delivery at your address right now."}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="tinted"
                      size="compact-icon"
                      aria-label={isFavorite ? `Remove ${store.name} from favorites` : `Favorite ${store.name}`}
                      onClick={() => onToggleFavorite(store.storeId)}
                    >
                      <Heart size={20} aria-hidden className={isFavorite ? "fill-current text-primary" : undefined} />
                    </Button>
                    <Button
                      variant="tinted"
                      size="compact"
                      disabled={!deliverable}
                      onClick={() => {
                        onSelectStore(store.storeId, store.name, store.menuId);
                        onOpenChange(false);
                      }}
                    >
                      {isSelected ? "Using" : "Select"}
                    </Button>
                  </div>
                </Panel>
              );
            })}
          </div>
        )}

        <DialogActions>
          <Button variant="tinted" size="pill" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}
