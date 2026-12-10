// spec/app/network.md, "Story: Join the network I choose"; spec/app/network.md, "Story: See why no networks are listed"; spec/app/network.md, "The password goes from Grace's field to Android only, and Show never shares it with Grace"; spec/app/network.md, "Wi-Fi sign-in opens in Grace's browser"; spec/app/network.md, "Forgetting the network takes the person's confirmation"
import type { WifiNetwork } from "@repo/ui";
import { Effect } from "effect";
import { type Offer, WifiPage } from "./wifi.vibe";
import type { WifiRuntime } from "./wifiStore.ts";

type WifiOfferSnapshot = ReturnType<WifiPage["Service"]["offers"]["current"]>;
const emptyOffers: WifiOfferSnapshot = { nearby: [], connected: undefined, signInRequired: false, wifiValidated: false };

type WifiPageStore = {
  readonly subscribe: (listener: () => void) => () => void;
  readonly getPage: () => WifiPage["Service"] | undefined;
  readonly getOffers: () => WifiOfferSnapshot;
};

const wifiPageStores = new WeakMap<WifiRuntime, WifiPageStore>();

export function wifiPageStoreFor(runtime: WifiRuntime): WifiPageStore {
  const known = wifiPageStores.get(runtime);
  if (known) return known;
  let page: WifiPage["Service"] | undefined;
  let offers: WifiOfferSnapshot = emptyOffers;
  let loading = false;
  let unsubscribeOffers: (() => void) | undefined;
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const listener of listeners) listener();
  };
  const subscribeOffers = (resolved: WifiPage["Service"]) => {
    offers = resolved.offers.current();
    if (listeners.size > 0 && !unsubscribeOffers) {
      unsubscribeOffers = resolved.offers.subscribe(() => {
        const next = resolved.offers.current();
        if (Object.is(offers, next)) return;
        offers = next;
        emit();
      });
    }
  };
  const store: WifiPageStore = {
    getPage: () => page,
    getOffers: () => offers,
    subscribe: (listener) => {
      listeners.add(listener);
      if (page) {
        subscribeOffers(page);
      } else if (!loading) {
        loading = true;
        void runtime.runPromise(Effect.service(WifiPage)).then(
          (resolved) => {
            loading = false;
            page = resolved;
            subscribeOffers(resolved);
            emit();
          },
          () => { loading = false; },
        );
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          unsubscribeOffers?.();
          unsubscribeOffers = undefined;
        }
      };
    },
  };
  wifiPageStores.set(runtime, store);
  return store;
}

export const row = (offer: Offer): WifiNetwork => ({ id: offer.network.id, name: offer.name, signal: offer.signal, locked: offer.network.authentication !== "OpenNetwork" });
