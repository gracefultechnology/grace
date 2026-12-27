// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
import type { IncomingHttpHeaders } from "node:http";
import { NAMESPACE_HEADER, type RunningEmulator } from "vibestack/emulate";
import type { GroceryEmulatorState } from "./grocery.ts";

interface Website {
  readonly SITE_ID: string;
}

interface WebsiteCluster {
  readonly sites: Readonly<Record<string, {
    readonly origin: string;
    readonly site: { readonly HOSTNAMES: readonly string[] };
    reset(seed?: number): unknown;
  }>>;
  readonly origins: Readonly<Record<string, string>>;
  closeAll(): Promise<void>;
}

interface WebsiteFixtures {
  readonly TWIN_SITE_IDS: readonly string[];
  discoverSiteModules(): Promise<readonly Website[]>;
  startAllTwinServers(options: { readonly host: string; readonly sites: readonly Website[] }): Promise<WebsiteCluster>;
}

export async function startWebsiteEmulators(grocery?: RunningEmulator<GroceryEmulatorState>) {
  const fixtures = new URL("../apps/app/test/fixtures/twins/src/index.mjs", import.meta.url);
  const twins = await import(fixtures.href) as WebsiteFixtures;
  const resolveShoppingList = (id: string, headers: IncomingHttpHeaders) => {
    const namespace = headers[NAMESPACE_HEADER];
    if (!grocery || Array.isArray(namespace)) return undefined;
    const state = grocery.getState(namespace);
    const link = id.startsWith("ic-link-") ? state.instacartLinks[id] : state.shoppingListLinks[id];
    const items = state.listItems[id];
    if (!link || !items) return undefined;
    const expiry = "expiresAt" in link ? link.expiresAt : link.expires_at;
    return Date.parse(expiry) > Date.now() ? { title: link.title, items } : undefined;
  };
  const sites = (await twins.discoverSiteModules()).map((site) =>
    site.SITE_ID === "instacart" ? { ...site, resolveShoppingList } : site,
  );
  const cluster = await twins.startAllTwinServers({ host: "127.0.0.1", sites });
  try {
    if (Object.keys(cluster.sites).length !== twins.TWIN_SITE_IDS.length) throw new Error("Unexpected website emulator count");
    const hosts: Record<string, string> = {};
    const env: Record<string, string> = {};
    for (const id of twins.TWIN_SITE_IDS) {
      const handle = cluster.sites[id];
      if (!handle || !/^http:\/\/127\.0\.0\.1:\d+$/.test(handle.origin) || handle.origin !== cluster.origins[id]) {
        throw new Error(`Missing loopback website emulator for ${id}`);
      }
      for (const host of handle.site.HOSTNAMES) {
        if (Object.hasOwn(hosts, host)) throw new Error(`Duplicate website emulator host ${host}`);
        hosts[host] = handle.origin;
      }
      env[`GRACE_SITE_${id.toUpperCase()}_ORIGIN`] = handle.origin;
    }
    return {
      hosts,
      origins: cluster.origins,
      env,
      resetAll: () => {
        for (const handle of Object.values(cluster.sites)) handle.reset(1);
      },
      stopAll: () => cluster.closeAll(),
    };
  } catch (error) {
    await cluster.closeAll();
    throw error;
  }
}
