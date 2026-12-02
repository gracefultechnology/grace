// spec/app/shell.md, "Wi-Fi with no internet offers Get help, every other lost connection offers Connect"
import type { Connectivity } from "../gen/app__shell.ts";
import { networkStep } from "../gen/app__shell.ts";
import type { Event as WorkspaceEvent } from "../gen/app__workspace.ts";
import { wifiPlugin } from "./surfacePlugin.ts";

export const networkStepEvent = (connectivity: Connectivity): WorkspaceEvent => ({ type: "chooseSettingsPage", page: networkStep(connectivity) });

export const networkName = (() => {
  let name: string | undefined;
  const listeners = new Set<() => void>();
  const read = () => {
    if (!wifiPlugin) return;
    void wifiPlugin.getConnectivity().then((status) => {
      const next = status.ssid ?? undefined;
      if (next === name) return;
      name = next;
      for (const listener of listeners) listener();
    }, () => undefined);
  };
  return {
    get: () => name,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      if (listeners.size === 1) {
        read();
        window.addEventListener("android-network-changed", read);
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) window.removeEventListener("android-network-changed", read);
      };
    },
  };
})();
