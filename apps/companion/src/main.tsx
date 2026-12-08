// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"
import { RetryNotice } from "@repo/ui";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { createCompanionRuntime } from "./companion.vibe";
import { primeCompanion } from "./useCompanion.ts";
import "./main.css";

const container = document.getElementById("root");
if (container) {
  const root = createRoot(container);

  const renderBootError = (retry: () => void) => {
    root.render(
      <StrictMode>
        <main className="flex min-h-screen items-center justify-center bg-background p-6 font-sans text-foreground">
          <RetryNotice role="alert" onRetry={retry}>
            Grace Companion couldn&rsquo;t start. Try again.
          </RetryNotice>
        </main>
      </StrictMode>,
    );
  };

  const start = () => {
    const runtime = createCompanionRuntime({ loadPersisted: true, enablePolling: true, requireIdentityForInvite: true });
    void primeCompanion(runtime, { bootstrapIdentity: true, hydrate: true }).then(
      (companion) => {
        root.render(
          <StrictMode>
            <App companion={companion} />
          </StrictMode>,
        );
      },
      () => {
        void runtime.dispose();
        renderBootError(start);
      },
    );
  };

  start();
}
