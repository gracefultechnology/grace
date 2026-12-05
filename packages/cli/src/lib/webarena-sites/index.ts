import type { WebArenaSiteName, WebArenaSiteOriginMap } from "../webarena-catalog.ts";
import { startMapServer } from "./map-server.ts";
import { REDDIT_USER_ACCOUNT, startRedditServer } from "./reddit-server.ts";
import { createExternalSiteHandle, type RunningWebArenaSite } from "./shared.ts";
import { SHOPPING_ADMIN_ACCOUNT, SHOPPING_CUSTOMER_ACCOUNT } from "./shopping-data.ts";
import { startShoppingServer } from "./shopping-server.ts";
import { startWikipediaServer } from "./wikipedia-server.ts";

export { REDDIT_USER_ACCOUNT, SHOPPING_ADMIN_ACCOUNT, SHOPPING_CUSTOMER_ACCOUNT };
export type { RunningWebArenaSite };

export type StartWebArenaSiteClusterOptions = {
  readonly externalOrigins?: Readonly<Partial<WebArenaSiteOriginMap>>;
  readonly frameAncestorOrigin?: string;
};

export type RunningWebArenaSiteCluster = {
  readonly origins: WebArenaSiteOriginMap;
  readonly sites: Readonly<Record<WebArenaSiteName, RunningWebArenaSite>>;
  readonly resetEpisode: () => void;
  readonly close: () => Promise<void>;
};

export async function startWebArenaSiteCluster(
  options?: StartWebArenaSiteClusterOptions,
): Promise<RunningWebArenaSiteCluster> {
  const ext = options?.externalOrigins;
  const serverOpts = options?.frameAncestorOrigin
    ? { frameAncestorOrigin: options.frameAncestorOrigin }
    : undefined;

  const [shopping, map, wikipedia, reddit] = await Promise.all([
    ext?.shopping ? Promise.resolve(createExternalSiteHandle("shopping", ext.shopping)) : startShoppingServer(serverOpts),
    ext?.map ? Promise.resolve(createExternalSiteHandle("map", ext.map)) : startMapServer(serverOpts),
    ext?.wikipedia ? Promise.resolve(createExternalSiteHandle("wikipedia", ext.wikipedia)) : startWikipediaServer(serverOpts),
    ext?.reddit ? Promise.resolve(createExternalSiteHandle("reddit", ext.reddit)) : startRedditServer(serverOpts),
  ]);

  const sites: Readonly<Record<WebArenaSiteName, RunningWebArenaSite>> = {
    shopping,
    map,
    wikipedia,
    reddit,
  };
  const origins: WebArenaSiteOriginMap = {
    shopping: shopping.origin,
    map: map.origin,
    wikipedia: wikipedia.origin,
    reddit: reddit.origin,
  };

  return {
    origins,
    sites,
    resetEpisode: () => {
      shopping.resetEpisode();
      map.resetEpisode();
      wikipedia.resetEpisode();
      reddit.resetEpisode();
    },
    close: async () => {
      await Promise.all([shopping.close(), map.close(), wikipedia.close(), reddit.close()]);
    },
  };
}
