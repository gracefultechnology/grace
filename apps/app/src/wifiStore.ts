// spec/app/network.md, "Story: Join the network I choose"
import { Effect, ManagedRuntime } from "effect";
import { Machine } from "../gen/app__network.effect.vibe";
import type { Event } from "../gen/app__network.ts";
import { sentBy } from "./actors.auth.vibe";
import { graceWifi } from "./preferencesPlugin.ts";
import { wifiPlugin } from "./surfacePlugin.ts";
import { type WifiPage, wifiPage } from "./wifi.vibe";

export type WifiRuntime = ManagedRuntime.ManagedRuntime<WifiPage | Machine, never>;

export const deviceWifiStore = (() => {
  let active: WifiRuntime | undefined;
  let subscribers = 0;
  let wanted: "list" | "joined" | undefined;
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const listener of listeners) listener();
  };
  const turnTo = () => {
    const page = wanted;
    if (!active || page === undefined) return;
    wanted = undefined;
    const events: readonly Event[] = page === "joined" ? [{ type: "cancel" }, { type: "openDetail" }] : [{ type: "cancel" }, { type: "closeDetail" }];
    void active.runPromise(Effect.flatMap(Effect.service(Machine), (machine) => Effect.forEach(events, (event) => Effect.ignore(machine.send(event, sentBy("Person"))))));
  };
  return {
    show: (page: "list" | "joined") => {
      wanted = page;
      turnTo();
    },
    get: () => active,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      subscribers += 1;
      if (!active && wifiPlugin && graceWifi) {
        active = ManagedRuntime.make(wifiPage(wifiPlugin, graceWifi));
        turnTo();
        emit();
      }
      return () => {
        listeners.delete(listener);
        subscribers -= 1;
        if (subscribers === 0 && active) {
          const closing = active;
          active = undefined;
          void closing.dispose();
        }
      };
    },
  };
})();

export const showNetworkList = () => deviceWifiStore.show("list");
export const showJoinedNetwork = () => deviceWifiStore.show("joined");
