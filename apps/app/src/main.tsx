import "@repo/ui/fonts.css";
import { Capacitor } from "@capacitor/core";
import { RetryNotice } from "@repo/ui";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { cacheOnboardingClips } from "./onboardingClipCache.ts";
import { createAppRuntime } from "./runtime.ts";
import { primeRuntime } from "./useApp.ts";
import "./main.css";

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("Missing #root mount element");
const root = createRoot(rootEl);
const native = Capacitor.isNativePlatform();
const mayBeApproval = !native && (
  window.location.pathname === "/android/passwords/approve" ||
  (window.location.pathname === "/" && window.location.hash === "#account")
);

function renderBootError(retry: () => void) {
  root.render(
    <StrictMode>
      <main className="flex min-h-screen items-center justify-center bg-background p-6 font-sans text-foreground">
        <RetryNotice role="alert" onRetry={retry}>Grace couldn’t start. Try again.</RetryNotice>
      </main>
    </StrictMode>,
  );
}

function renderApp() {
  if (!native) {
    window.addEventListener("online", cacheOnboardingClips);
    void cacheOnboardingClips();
  }
  const runtime = createAppRuntime(native);
  void primeRuntime(runtime).then(
    () => {
      root.render(<StrictMode><App runtime={runtime} /></StrictMode>);
    },
    () => {
      void runtime.dispose();
      renderBootError(renderApp);
    },
  );
}

function start() {
  if (!mayBeApproval) {
    renderApp();
    return;
  }
  void Promise.all([import("./PasswordBackupConsent.tsx"), import("./passwordBackupConsent.vibe")]).then(async ([{ PasswordBackupConsent }, { loadPendingPasswordBackupConsent }]) => {
    const pending = await loadPendingPasswordBackupConsent();
    if (!pending) {
      renderApp();
      return;
    }
    root.render(<StrictMode><PasswordBackupConsent approval={pending.approval} account={pending.account} providers={pending.providers} /></StrictMode>);
  }).catch(() => renderBootError(start));
}

start();
