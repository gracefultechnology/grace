// spec/app/setup.md, "Story: Reach my household through my own account"
import { Alert, Button, EmptyState, Input, ListRow, PageHeading, PageText, Panel } from "@repo/ui";
import { Minus, Plus, Search, ShoppingBag } from "lucide-react";
import { useState } from "react";
import type { GroceryPilotItem, GroceryPilotQuote, GroceryPilotStore } from "./enclaveClient.vibe";
import { OfflineSurfaceBanner } from "./NoInternet.tsx";
import { useCarePlatformActions } from "./useApp.ts";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const easternDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York" });
const maxBasketLines = 30;
const maxItemQuantity = 20;
const menuResultLimit = 75;

function GroceryQuote({ quote }: { quote: GroceryPilotQuote }) {
  const lines = [
    { label: "Subtotal", cents: quote.subtotalCents },
    { label: "Tax", cents: quote.taxCents },
    { label: "Delivery fee", cents: quote.deliveryFeeCents },
    { label: "Service fee", cents: quote.serviceFeeCents },
    { label: "Tip", cents: quote.tipCents },
  ];
  return (
    <Panel className="flex flex-col gap-2" role="status">
      <PageHeading level="title">Delivery quote</PageHeading>
      <dl className="flex flex-col gap-1 text-body tabular-nums">
        {lines.map(({ label, cents }) => (
          <div key={label} className="flex justify-between gap-3">
            <dt>{label}</dt><dd>{usd.format(cents / 100)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t border-border pt-2 text-body-lg font-bold">
          <dt>Total</dt><dd>{usd.format(quote.totalCents / 100)}</dd>
        </div>
      </dl>
      <PageText tone="secondary">Expires <time dateTime={quote.expiresAt}>{easternDate.format(new Date(quote.expiresAt))} ET</time></PageText>
    </Panel>
  );
}

export function GroceryPilot({ online }: { online: boolean }) {
  const { run } = useCarePlatformActions();
  const [stores, setStores] = useState<readonly GroceryPilotStore[]>();
  const [store, setStore] = useState<GroceryPilotStore>();
  const [items, setItems] = useState<readonly GroceryPilotItem[]>();
  const [filter, setFilter] = useState("");
  const [basket, setBasket] = useState<ReadonlyMap<string, number>>(() => new Map());
  const [quote, setQuote] = useState<GroceryPilotQuote>();
  const [pending, setPending] = useState<string>();
  const [error, setError] = useState<string>();

  const busy = pending !== undefined;
  const networkReady = online && !busy;
  const filtered = items?.filter((item) => item.name.toLowerCase().includes(filter.trim().toLowerCase()));
  const itemCount = [...basket.values()].reduce((total, quantity) => total + quantity, 0);

  async function request<T>(label: string, failed: string, action: () => Promise<T | undefined>) {
    setPending(label);
    setError(undefined);
    const result = await action().catch(() => undefined);
    setPending(undefined);
    if (result === undefined) setError(failed);
    return result;
  }

  function resetMenu() {
    setFilter("");
    setItems(undefined);
    setQuote(undefined);
    setBasket(new Map());
  }

  async function searchStores() {
    setStores(undefined);
    setStore(undefined);
    resetMenu();
    setStores(await request("Searching for stores…", "Couldn’t find stores right now. Try Search again.", () => run((care) => care.searchGroceryPilotStores())));
  }

  async function openStore(next: GroceryPilotStore) {
    setStore(next);
    resetMenu();
    setItems(await request("Loading grocery items…", "Couldn’t load grocery items. Open the store again to retry.", () => run((care) => care.loadGroceryPilotMenu(next.id))));
  }

  async function getQuote(storeId: string) {
    setQuote(undefined);
    const lines = [...basket].map(([id, quantity]) => ({ id, quantity }));
    setQuote(await request("Getting a delivery quote…", "Couldn’t get a delivery quote. Try again.", () => run((care) => care.quoteGroceryPilot(storeId, lines))));
  }

  function adjust(id: string, delta: number) {
    setQuote(undefined);
    setError(undefined);
    setBasket((previous) => {
      const next = new Map(previous);
      const quantity = (next.get(id) ?? 0) + delta;
      if (quantity === 0) next.delete(id);
      else next.set(id, quantity);
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-5 pb-6">
      <OfflineSurfaceBanner line="Searching for groceries and getting a delivery quote need the internet." />
      <section aria-label="Find a grocery store" className="flex flex-col gap-3">
        <Panel className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <PageHeading level="title">Grocery quote pilot</PageHeading>
            <PageText tone="secondary">Test delivery address · New York Public Library, 476 5th Ave, New York, NY 10018</PageText>
          </div>
          <Button variant="prominent" size="pill" disabled={!networkReady} onClick={() => void searchStores()}>
            <Search size={20} aria-hidden /> Search
          </Button>
        </Panel>
        {pending ? <PageText role="status">{pending}</PageText> : null}
        {error ? <Alert role="alert" variant="caution">{error}</Alert> : null}
        {stores?.length === 0 ? <EmptyState title="No stores deliver to the test address" /> : null}
        {stores?.map((result) => (
          <ListRow key={result.id} title={result.name} subtitle={result.address} trailing={
            <Button variant="tinted" size="pill" disabled={!networkReady} aria-label={`View items at ${result.name}`} onClick={() => void openStore(result)}>
              View items
            </Button>
          } />
        ))}
      </section>

      {store && items ? (
        <section aria-label="Store menu and basket" className="flex flex-col gap-3">
          <PageHeading level="title">{store.name} groceries</PageHeading>
          <Panel className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <PageText className="font-bold">Basket · {itemCount} {itemCount === 1 ? "item" : "items"}</PageText>
              {itemCount > 0 ? <PageText tone="secondary">{items.filter((item) => basket.has(item.id)).map((item) => `${basket.get(item.id)} × ${item.name}`).join(", ")}</PageText> : null}
            </div>
            <Button variant="prominent" size="pill" disabled={!networkReady || itemCount === 0} onClick={() => void getQuote(store.id)}>Get delivery quote</Button>
          </Panel>
          {quote ? <GroceryQuote quote={quote} /> : null}
          <label className="flex flex-col gap-1.5 text-body font-bold text-foreground">
            Find items
            <Input type="search" placeholder="Search this store's groceries" value={filter} onChange={(event) => setFilter(event.currentTarget.value)} />
          </label>
          {filtered?.length === 0 ? <EmptyState title={items.length === 0 ? "No groceries listed for this store" : "No matching items"} /> : null}
          {filtered && filtered.length > menuResultLimit ? (
            <PageText tone="secondary">Showing {menuResultLimit} of {filtered.length} items. Use Find items to narrow the list.</PageText>
          ) : null}
          {filtered?.slice(0, menuResultLimit).map((item) => {
            const quantity = basket.get(item.id) ?? 0;
            return (
              <ListRow
                key={item.id}
                title={item.name}
                subtitle={usd.format(item.priceCents / 100)}
                leading={<ShoppingBag size={22} strokeWidth={2} className="text-primary" aria-hidden />}
                trailing={
                  <div className="flex items-center gap-2">
                    <Button variant="tinted" size="compact-icon" aria-label={`Remove ${item.name}`} disabled={busy || quantity === 0} onClick={() => adjust(item.id, -1)}>
                      <Minus size={18} aria-hidden />
                    </Button>
                    <span className="min-w-7 text-center text-body-lg font-bold tabular-nums">{quantity}</span>
                    <Button variant="tinted" size="compact-icon" aria-label={`Add ${item.name}`} disabled={busy || quantity >= maxItemQuantity || (quantity === 0 && basket.size >= maxBasketLines)} onClick={() => adjust(item.id, 1)}>
                      <Plus size={18} aria-hidden />
                    </Button>
                  </div>
                }
              />
            );
          })}
        </section>
      ) : null}
    </div>
  );
}
