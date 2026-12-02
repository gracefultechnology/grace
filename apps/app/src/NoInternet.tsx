// spec/app/shell.md, "Wi-Fi with no internet offers Get help, every other lost connection offers Connect"
import { WifiSignal, WifiSlash } from "@repo/ui";
import { Wifi } from "lucide-react";
import type { Connectivity } from "../gen/app__shell.ts";
import { networkStep } from "../gen/app__shell.ts";
import type { Event as WorkspaceEvent } from "../gen/app__workspace.ts";
import { wifiPlugin } from "./surfacePlugin.ts";

export const networkStepEvent = (connectivity: Connectivity): WorkspaceEvent => ({ type: "chooseSettingsPage", page: networkStep(connectivity) });

export function NetworkMark({ connectivity, size = 30 }: { connectivity: Connectivity; size?: number }) {
  return connectivity === "WifiOnly" ? <WifiSignal size={size} strength={3} noInternet /> : <WifiSlash size={size} />;
}

export function NetworkStepWords({ connectivity }: { connectivity: Connectivity }) {
  return connectivity === "WifiOnly" ? <>Get help</> : <><Wifi aria-hidden size={22} strokeWidth={2.2} />Connect</>;
}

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
