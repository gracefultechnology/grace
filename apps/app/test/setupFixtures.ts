import { registerPlugin } from "@capacitor/core";
import type { WiFiNetwork, WiFiPlugin } from "@elizaos/os-bridges";
import { ManagedRuntime } from "effect";
import { onTestFinished } from "vitest";
import { page } from "vitest/browser";

export function registerSetupPlugins(options: { readonly speaks: boolean; readonly bssidDigit: string; readonly caseInsensitivePassword?: boolean }) {
  const home: WiFiNetwork = { ssid: "Synthetic Home", bssid: "02:11:22:33:44:66", rssi: -50, frequency: 2412, capabilities: "", secured: true, security: "wpa2" };
  const nearby: WiFiNetwork[] = [home, ...["Cafe", "Library", "Garden", "Studio"].map((place, at) => ({ ...home, ssid: `Synthetic ${place}`, bssid: `02:11:22:33:44:${options.bssidDigit}${String(at)}`, rssi: -60 - at * 5 }))];
  const tablet = { ssid: null as string | null, listening: 0, stopped: 0, hears: true, joins: [] as { password?: string; spoken?: boolean }[], spelled: undefined as ((event: unknown) => void) | undefined, cleared: 0 };
  const wifi: WiFiPlugin = {
    checkPermissions: () => Promise.resolve({ location: "granted" }),
    requestPermissions: () => Promise.resolve({ location: "granted" }),
    getCapabilities: () => Promise.resolve({ sdk: 34, approvedJoin: true, internetPanel: true }),
    openInternetPanel: () => Promise.resolve(),
    getWifiState: () => Promise.resolve({ enabled: true, connected: tablet.ssid !== null, rssi: null }),
    getConnectedNetwork: () => Promise.resolve({ network: tablet.ssid === null ? null : home }),
    listAvailableNetworks: () => Promise.resolve({ networks: nearby }),
    connectToNetwork: () => Promise.resolve({ success: false }),
    disconnectFromNetwork: () => Promise.resolve({ success: true }),
    getConnectivity: () => Promise.resolve({ online: tablet.ssid !== null, validated: tablet.ssid !== null, captivePortal: false, ssid: tablet.ssid }),
    addNetworkWithApproval: () => Promise.reject(new Error("Grace joins networks herself")),
  };
  const device = {
    getDevice: () => Promise.reject(new Error("no display on a browser test")),
    setBrightness: () => Promise.resolve({}),
    setVolume: () => Promise.resolve({}),
    getWifiSignIn: () => Promise.resolve({ required: false, validated: tablet.ssid !== null, access: tablet.ssid === null ? [] : [home] }),
    joinWifi: (join: { ssid: string; password?: string; spoken?: boolean }) => {
      tablet.joins.push({ password: join.password, spoken: join.spoken });
      const given = options.caseInsensitivePassword ? join.password?.toLowerCase() : join.password;
      if (join.spoken !== true && given !== "synthetic24") return Promise.resolve({ status: "wrongPassword" });
      tablet.ssid = join.ssid;
      return Promise.resolve({ status: "connected" });
    },
    turnOnWifi: () => Promise.resolve(),
    forgetWifi: () => Promise.resolve(),
    voiceStatus: () => Promise.resolve({ speaks: options.speaks, hears: tablet.hears }),
    speak: () => Promise.resolve({ done: true }),
    stopSpeaking: () => { tablet.stopped += 1; return Promise.resolve(); },
    listen: () => { tablet.listening += 1; return Promise.resolve(); },
    stopListening: () => { tablet.stopped += 1; return Promise.resolve(); },
    clearSpelled: () => { tablet.cleared += 1; return Promise.resolve(); },
    noteTap: () => Promise.resolve(),
    addListener: (event: string, listener: (value: unknown) => void) => {
      if (event === "spelled") tablet.spelled = listener;
      return Promise.resolve({ remove: () => Promise.resolve() });
    },
  };
  registerPlugin("ElizaWiFi", { web: () => wifi });
  registerPlugin("GraceDevice", { web: () => device });
  return tablet;
}

export async function mountSetupTablet(online: boolean, height = 800, beforeMount?: () => void) {
  localStorage.clear();
  onTestFinished(() => localStorage.clear());
  const { application } = await import("../src/app.vibe");
  const { mockNetworkReach, mount } = await import("./screen.tsx");
  await page.viewport(1280, height);
  await mockNetworkReach()(online);
  beforeMount?.();
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, onboarding: true }));
  await mount(runtime);
  return runtime;
}
