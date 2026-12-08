// spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"; spec/concierge/groceryAndErrands.md, "Story: Set up stores, spending limits, staples, and standing order plans"
import { Button, EmptyState, Input, ListRow, PageText, Panel, SignalBadge } from "@repo/ui";
import { Minus, Plus, Search, ShoppingBag, SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";
import {
  type GroceryCartItem,
  type GroceryCatalogCategory,
  type GroceryCatalogProduct,
  formatMoneyCents,
} from "../care/groceryTypes.ts";

export type GroceryCatalogViewProps = {
  readonly categories: readonly GroceryCatalogCategory[];
  readonly searchQuery: string;
  readonly searchResults: readonly GroceryCatalogProduct[];
  readonly stapleNames: readonly string[];
  readonly cartItems: readonly GroceryCartItem[];
  readonly online: boolean;
  readonly onSearch: (query: string) => void;
  readonly onAddProduct: (product: GroceryCatalogProduct) => void;
  readonly onAdjustQty: (productId: string, nextQty: number) => void;
  readonly onCustomizeProduct: (product: GroceryCatalogProduct) => void;
  readonly onReloadStores: () => void;
};

export function GroceryCatalogView({
  categories,
  searchQuery,
  searchResults,
  stapleNames,
  cartItems,
  online,
  onSearch,
  onAddProduct,
  onAdjustQty,
  onCustomizeProduct,
  onReloadStores,
}: GroceryCatalogViewProps) {
  const [draftQuery, setDraftQuery] = useState(searchQuery);
  const [selectedAisle, setSelectedAisle] = useState<string>("all");

  const allProducts = categories.flatMap((c) => c.products);
  const cartByProductId = new Map(cartItems.map((item) => [item.productId, item] as const));
  const stapleNeedles = stapleNames.map((n) => n.toLowerCase());

  const aisles: readonly { readonly id: string; readonly label: string }[] = [
    { id: "all", label: "All aisles" },
    ...(stapleNeedles.length > 0 ? [{ id: "usuals", label: "Usuals" }] : []),
    ...categories.map((cat) => ({ id: cat.subcategoryId, label: cat.name })),
  ];

  const visibleProducts: readonly GroceryCatalogProduct[] = searchQuery !== ""
    ? searchResults
    : selectedAisle === "all"
      ? allProducts
      : selectedAisle === "usuals"
        ? allProducts.filter((p) => stapleNeedles.some((needle) => p.name.toLowerCase().includes(needle)))
        : (categories.find((c) => c.subcategoryId === selectedAisle)?.products ?? []);

  return (
    <section aria-label="Store catalog" className="flex flex-col gap-3">
      <Panel className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-[220px] flex-1 items-center gap-2">
          <Input
            aria-label="Search store items"
            placeholder="Search milk, bananas, chicken soup…"
            value={draftQuery}
            onChange={(event) => setDraftQuery(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") onSearch(draftQuery);
            }}
          />
        </div>
        <Button variant="tinted" size="compact" disabled={!online} onClick={() => onSearch(draftQuery)}>
          <Search size={20} aria-hidden />
          Search
        </Button>
        {searchQuery !== "" ? (
          <Button
            variant="tinted"
            size="compact"
            onClick={() => {
              setDraftQuery("");
              onSearch("");
            }}
          >
            <X size={20} aria-hidden />
            Clear
          </Button>
        ) : null}
      </Panel>

      {searchQuery === "" && aisles.length > 1 ? (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Store aisles">
          {aisles.map((aisle) => {
            const active = selectedAisle === aisle.id;
            return (
              <Button
                key={aisle.id}
                role="tab"
                aria-selected={active}
                variant="tinted"
                size="compact"
                className={active ? "bg-card text-primary shadow-raised" : undefined}
                onClick={() => setSelectedAisle(aisle.id)}
              >
                {aisle.label}
              </Button>
            );
          })}
        </div>
      ) : null}

      {visibleProducts.length === 0 ? (
        <EmptyState title={searchQuery !== "" ? `No items matched “${searchQuery}”` : "No store catalog loaded yet"}>
          <PageText tone="secondary">
            {searchQuery !== "" ? "Try another item name or clear the search." : "Connect or refresh nearby stores to browse live prices."}
          </PageText>
          {searchQuery === "" ? (
            <Button variant="tinted" size="pill" disabled={!online} onClick={onReloadStores}>
              Load nearby stores
            </Button>
          ) : null}
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-2.5">
          {visibleProducts.map((product) => {
            const inCart = cartByProductId.get(product.productId);
            const qty = inCart?.quantity ?? 0;
            const onSale = product.originalPriceCents !== null && product.originalPriceCents > product.priceCents;
            return (
              <ListRow
                key={product.productId}
                leading={<ShoppingBag size={22} strokeWidth={2} className="text-primary" aria-hidden />}
                title={
                  <span className="flex flex-wrap items-center gap-2">
                    <span>{product.name}</span>
                    {!product.isAvailable ? <SignalBadge tone="warn" size="sm">Out of stock</SignalBadge> : null}
                    {product.isAlcoholic ? <SignalBadge tone="warn" size="sm">Caregiver OK</SignalBadge> : null}
                    {product.attributes.slice(0, 2).map((attr) => (
                      <SignalBadge key={attr} tone="info" size="sm">{attr}</SignalBadge>
                    ))}
                  </span>
                }
                subtitle={
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-foreground">{formatMoneyCents(product.priceCents)}</span>
                    {onSale && product.originalPriceCents !== null ? (
                      <span className="line-through text-muted-foreground">{formatMoneyCents(product.originalPriceCents)}</span>
                    ) : null}
                    {product.unitLabel !== "" ? <span>· {product.unitLabel}</span> : null}
                    {inCart && inCart.selectedOptions.length > 0 ? (
                      <span>· {inCart.selectedOptions.map((o) => o.name).join(", ")}</span>
                    ) : null}
                    {inCart && inCart.substitutionRule !== "Default" ? (
                      <span>· Swap: {inCart.substitutionRule}</span>
                    ) : null}
                  </span>
                }
                trailing={
                  <div className="flex items-center gap-2">
                    {product.customizations.length > 0 || qty > 0 ? (
                      <Button
                        variant="tinted"
                        size="compact"
                        aria-label={`Customize ${product.name}`}
                        disabled={!product.isAvailable}
                        onClick={() => onCustomizeProduct(product)}
                      >
                        <SlidersHorizontal size={18} aria-hidden />
                        Options
                      </Button>
                    ) : null}
                    {qty === 0 ? (
                      <Button
                        variant="tinted"
                        size="compact"
                        aria-label={`Add ${product.name}`}
                        disabled={!product.isAvailable}
                        onClick={() => onAddProduct(product)}
                      >
                        <Plus size={18} aria-hidden />
                        Add
                      </Button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="tinted"
                          size="compact-icon"
                          aria-label={`Remove ${product.name}`}
                          onClick={() => onAdjustQty(product.productId, qty - 1)}
                        >
                          <Minus size={18} aria-hidden />
                        </Button>
                        <span className="min-w-7 text-center text-body-lg font-bold tabular-nums">{qty}</span>
                        <Button
                          variant="tinted"
                          size="compact-icon"
                          aria-label={`Add ${product.name}`}
                          disabled={qty >= product.maxQty}
                          onClick={() => onAdjustQty(product.productId, qty + 1)}
                        >
                          <Plus size={18} aria-hidden />
                        </Button>
                      </div>
                    )}
                  </div>
                }
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
