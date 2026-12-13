// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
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
  startAllTwinServers(options: { readonly host: string }): Promise<WebsiteCluster>;
}

export async function startWebsiteEmulators() {
  const fixtures = new URL("../apps/app/test/fixtures/twins/src/index.mjs", import.meta.url);
  const twins = await import(fixtures.href) as WebsiteFixtures;
  const cluster = await twins.startAllTwinServers({ host: "127.0.0.1" });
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
