import { createClefDecisionsClient } from "@elizaos/cloud";
import { ManagedRuntime } from "effect";
import { agentPlugin } from "./agentPlugin.ts";
import { application } from "./app.vibe";
import { desktopHost, devicePlugin, passwordClient, wifiPlugin } from "./surfacePlugin.ts";
import type { Runtime } from "./useApp.ts";

export function createAppRuntime(native: boolean): Runtime {
  const desktop = native ? undefined : desktopHost();
  if (desktop !== undefined) {
    const guideDecision = desktop.guideDecision ?? createClefDecisionsClient({
      baseUrl: desktop.cloud.url,
      headers: () => ({ Authorization: `Bearer ${desktop.cloud.key}` }),
    });
    return ManagedRuntime.make(application(desktop.surface, wifiPlugin, {
      native: false,
      cloud: desktop.cloud,
      guideDecision,
      agent: agentPlugin,
      vault: passwordClient,
    }));
  }
  return ManagedRuntime.make(application(devicePlugin, wifiPlugin, { native, agent: agentPlugin, vault: passwordClient }));
}
