// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"
import { Capacitor } from "@capacitor/core";
import { RetryNotice } from "@repo/ui";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App, createCompanionRuntime, createDemoCompanionStarts, primeCompanionRuntime } from "./App.tsx";
import "./main.css";

const container = document.getElementById("root");
if (container) {
  const root = createRoot(container);
  const native = Capacitor.isNativePlatform();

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
    const runtime = createCompanionRuntime({
      native,
      starts: createDemoCompanionStarts(),
    });
    void primeCompanionRuntime(runtime).then(
      () => {
        root.render(
          <StrictMode>
            <App runtime={runtime} />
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
