// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
import { Layer, ManagedRuntime } from "effect";
import * as KeyValueStore from "effect/persistence/KeyValueStore";
import { expect, it } from "vitest";
import { Machine as Workspaces, machine as workspace } from "../gen/app__workspace.effect.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import { HomeShortcuts, homeShortcuts } from "../src/shortcuts.vibe";
import { openWebsiteEmulators } from "./websiteEmulators.ts";
import "./fixtures/twins/sites/facebook/facebook.cases.mjs";
import "./fixtures/twins/sites/instacart/instacart.cases.mjs";
import "./fixtures/twins/sites/instagram/instagram.cases.mjs";
import "./fixtures/twins/sites/spotify/spotify.cases.mjs";
import "./fixtures/twins/sites/taskrabbit/taskrabbit.cases.mjs";
import "./fixtures/twins/sites/uber/uber.cases.mjs";
import "./fixtures/twins/sites/wikipedia/wikipedia.cases.mjs";
import "./fixtures/twins/sites/youtube/youtube.cases.mjs";
import "./fixtures/twins/test/harness.cases.mjs";

async function openFromHome(id: string) {
  const runtime = ManagedRuntime.make(Layer.provideMerge(homeShortcuts, Layer.merge(workspace(), KeyValueStore.layerMemory)));
  try {
    const desk = await runtime.runPromise(Workspaces);
    const shortcuts = await runtime.runPromise(HomeShortcuts);
    await runtime.runPromise(desk.send({ type: "setAvailability", availability: { connection: "Online", reasoning: true, microphone: false, observation: false } }, sentBy("Host")));
    await runtime.runPromise(desk.send({ type: "changeLifecycle", lifecycle: "StartupSucceeded" }, sentBy("Host")));
    const before = await runtime.runPromise(shortcuts.get());
    expect(before.items).toHaveLength(8);
    expect(await runtime.runPromise(shortcuts.openShortcut("unknown-site"))).toBe(false);
    expect(await runtime.runPromise(shortcuts.get())).toEqual(before);
    expect((await runtime.runPromise(desk.get())).device.surface).toBe("Home");
    expect(await runtime.runPromise(shortcuts.openShortcut(id)), id).toBe(true);
    const { browser, device } = await runtime.runPromise(desk.get());
    expect(device.surface).toBe("Browser");
    const tab = browser.tabs.find((item) => item.id === browser.selected);
    if (!tab) throw new Error(`No active tab for ${id}`);
    expect(tab.load).toBe("Loading");
    const url = tab.history[tab.cursor];
    expect(await runtime.runPromise(shortcuts.get())).toMatchObject({ items: before.items, homePage: before.homePage, lastOpenedUrl: url });
    return new URL(url);
  } finally {
    await runtime.dispose();
  }
}

// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
it("opens each Home shortcut at its own website without signing in or changing the other tiles", async () => {
  const twins = await openWebsiteEmulators();
  try {
    const sites = Object.values(twins.sites);
    expect(sites).toHaveLength(8);
    for (const twin of sites) {
      const destination = await openFromHome(twin.siteId);
      expect(destination.origin).toBe(new URL(twin.site.CANONICAL_URL).origin);
      expect(destination.href).toBe(twin.site.CANONICAL_URL);
      expect(twin.site.HOSTNAMES).toContain(destination.hostname);
      const local = new URL(twin.origin);
      expect(local.hostname).toBe("127.0.0.1");
      local.pathname = destination.pathname;
      local.search = destination.search;
      const response = await fetch(local, { redirect: "error" });
      expect(response.status, twin.siteId).toBe(200);
      expect(response.headers.get("content-type")).toContain("text/html");
      const title = /<title>([^<]+)<\/title>/iu.exec(await response.text())?.[1];
      expect(title?.toLowerCase()).toContain(twin.siteId);
      const state = await fetch(new URL("/__control/state", local), { redirect: "error" });
      expect(state.status).toBe(200);
      expect(await state.json()).toMatchObject({ siteId: twin.siteId, state: { signedIn: false, wrongTurns: [] } });
    }
  } finally {
    await twins.closeAll();
  }
}, 30_000);
