import { ManagedRuntime, Schema } from "effect";
import { Schemas as ConversationSchemas } from "../gen/app__conversation.effect.vibe";
import { agentPlugin } from "./agentPlugin.ts";
import { application } from "./app.vibe";
import { createInferenceDecisionsClient } from "./inference.egress.vibe";
import { desktopHost, devicePlugin, passwordClient, wifiPlugin } from "./surfacePlugin.ts";
import type { Runtime } from "./useApp.ts";

function authorizedFetch(input: Parameters<typeof fetch>[0], init: Parameters<typeof fetch>[1], authorization: string) {
  const headers = new Headers(init?.headers);
  headers.set("Authorization", authorization);
  return fetch(input, { ...init, headers });
}

export function createAppRuntime(native: boolean): Runtime {
  const desktop = native ? undefined : desktopHost();
  if (desktop !== undefined) {
    const inferenceKey = Schema.decodeUnknownSync(ConversationSchemas.SecretInferenceKey)(desktop.cloud.key);
    const guideDecision = desktop.guideDecision ?? createInferenceDecisionsClient(
      desktop.cloud.url,
      inferenceKey,
      authorizedFetch,
    );
    const privateView = desktop.privateView;
    return ManagedRuntime.make(application(desktop.surface, wifiPlugin, {
      native: false,
      cloud: desktop.cloud,
      guideDecision,
      agent: agentPlugin,
      vault: desktop.vault ?? passwordClient,
      files: desktop.files,
      account: desktop.account,
      openPrivateVerificationApp: privateView ? (input) => privateView.openVerificationApp(input) : undefined,
    }));
  }
  return ManagedRuntime.make(application(devicePlugin, wifiPlugin, { native, agent: agentPlugin, vault: passwordClient }));
}
