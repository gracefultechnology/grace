// spec/app/setup.md, "Story: Reach my household through my own account"
import { ManagedRuntime, Schema } from "effect";
import { Schemas as ConversationSchemas } from "../gen/app__conversation.effect.vibe";
import { agentPlugin } from "./agentPlugin.ts";
import { application } from "./app.vibe";
import { resolveTabletEnclaveOrigin } from "./enclaveClient.vibe";
import { resolveApiOrigin } from "./graceAccount.vibe";
import { createInferenceDecisionsClient } from "./inference.egress.vibe";
import { activeAccountPlugin, desktopHost, devicePlugin, passwordClient, wifiPlugin } from "./surfacePlugin.ts";
import type { Runtime } from "./useApp.ts";

export function createAppRuntime(native: boolean): Runtime {
  const desktop = native ? undefined : desktopHost();
  if (desktop !== undefined) {
    const inferenceKey = Schema.decodeUnknownSync(ConversationSchemas.SecretInferenceKey)(desktop.cloud.key);
    const guideDecision = desktop.guideDecision ?? createInferenceDecisionsClient(
      desktop.cloud.url,
      inferenceKey,
    );
    const privateView = desktop.privateView;
    const enclaveOrigin = resolveTabletEnclaveOrigin(false, desktop.cloud.apiOrigin ?? desktop.cloud.url);
    return ManagedRuntime.make(application(desktop.surface, wifiPlugin, {
      native: false,
      cloud: desktop.cloud,
      enclaveOrigin,
      guideDecision,
      agent: agentPlugin,
      vault: desktop.vault ?? passwordClient,
      files: desktop.files,
      account: desktop.account,
      privateView,
    }));
  }
  const account = native ? activeAccountPlugin() : undefined;
  const enclaveOrigin = resolveTabletEnclaveOrigin(native, resolveApiOrigin());
  return ManagedRuntime.make(application(devicePlugin, wifiPlugin, {
    native,
    onboarding: native,
    account,
    enclaveOrigin,
    agent: agentPlugin,
    vault: passwordClient,
  }));
}
