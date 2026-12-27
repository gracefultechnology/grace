// spec/app/network.md, "Story: Join the network I choose"
import { Effect, ManagedRuntime, Schema, Stream } from "effect";
import { Machine, Schemas as NetworkSchemas } from "../gen/app__network.effect.vibe";
import type { Event, NetworkJoin } from "../gen/app__network.ts";
import { sentBy } from "./actors.auth.vibe";
import { graceWifi } from "./preferencesPlugin.ts";
import { wifiPlugin } from "./surfacePlugin.ts";
import { WifiPage, wifiPage } from "./wifi.vibe";

export type WifiRuntime = ManagedRuntime.ManagedRuntime<WifiPage | Machine, never>;

export const deviceWifiStore = (() => {
  let active: WifiRuntime | undefined;
  let subscribers = 0;
  let wanted: "list" | "joined" | undefined;
  let network: NetworkJoin | undefined;
  const listeners = new Set<() => void>();
  const watchers = new Set<() => void>();
  const tell = (next: NetworkJoin | undefined) => {
    network = next;
    for (const watcher of watchers) watcher();
  };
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
    network: () => network,
    watch: (watcher: () => void) => {
      watchers.add(watcher);
      return () => { watchers.delete(watcher); };
    },
    turnOn: async () => {
      const runtime = active;
      if (runtime) await runtime.runPromise(Effect.flatMap(Effect.service(WifiPage), (page) => page.turnOn()));
    },
    join: async (password: string) => {
      const runtime = active;
      if (runtime) await runtime.runPromise(Effect.flatMap(Effect.service(WifiPage), (page) => page.join(Schema.decodeUnknownSync(NetworkSchemas.SecretWifiPassword)(password))));
    },
    joinSpoken: async () => {
      const runtime = active;
      if (runtime) await runtime.runPromise(Effect.flatMap(Effect.service(WifiPage), (page) => page.joinSpoken()));
    },
    lookAgain: async () => {
      const runtime = active;
      if (runtime) await runtime.runPromise(Effect.flatMap(Effect.service(Machine), (machine) => Effect.ignore(machine.send({ type: "rescan" }, sentBy("Person")))));
    },
    networks: () => {
      const runtime = active;
      return runtime ? runtime.runSync(Effect.map(Effect.service(WifiPage), (page) => page.offers.current().nearby.filter((offer) => offer.name.trim() !== "").map((offer) => ({ name: offer.name, signal: offer.signal, locked: offer.network.authentication !== "OpenNetwork" })))) : [];
    },
    chooseSaid: async (said: string) => {
      const runtime = active;
      if (!runtime) return false;
      return runtime.runPromise(Effect.flatMap(Effect.service(WifiPage), (page) => {
        const heard = said.trim().toLowerCase();
        const named = page.offers.current().nearby.filter((o) => o.name.trim() !== "");
        const offer = named.find((o) => o.name.trim().toLowerCase() === heard)
          ?? named.find((o) => heard.includes(o.name.toLowerCase()));
        return offer === undefined ? Effect.succeed(false) : Effect.as(page.choose(offer), true);
      }));
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      subscribers += 1;
      if (!active && wifiPlugin && graceWifi) {
        active = ManagedRuntime.make(wifiPage(wifiPlugin, graceWifi));
        active.runFork(Effect.flatMap(Effect.service(Machine), (machine) => Stream.runForEach(machine.changes, (next) => Effect.sync(() => tell(next)))));
        turnTo();
        emit();
      }
      return () => {
        listeners.delete(listener);
        subscribers -= 1;
        if (subscribers === 0 && active) {
          const closing = active;
          active = undefined;
          tell(undefined);
          void closing.dispose();
        }
      };
    },
  };
})();

export const showNetworkList = () => deviceWifiStore.show("list");
export const showJoinedNetwork = () => deviceWifiStore.show("joined");
