// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"
import { CompanionTabBar, RetryNotice, Spinner } from "@repo/ui";
import { Component, Suspense, lazy, useState, type ReactNode } from "react";
import { tabRoute, type CompanionTab } from "../gen/companion.ts";
import type { Call } from "../gen/shared__calling.ts";
import { CallOverlay } from "./sheets/CallOverlay.tsx";
import { TodayTab } from "./tabs/TodayTab.tsx";
import { CompanionContext, useCallingSelector, useVideoCallingEnabled, type PrimedCompanion } from "./useCompanion.ts";

export interface AppProps {
  readonly companion: PrimedCompanion;
  readonly initialTab?: CompanionTab;
  readonly initialPath?: string;
}

const CalendarTab = lazy(() =>
  import("./tabs/CalendarTab.tsx").then((mod) => ({ default: mod.CalendarTab })),
);
const VaultCircleTab = lazy(() =>
  import("./tabs/VaultCircleTab.tsx").then((mod) => ({ default: mod.VaultCircleTab })),
);
const ConciergeConsole = lazy(() =>
  import("./concierge/ConciergeConsole.tsx").then((mod) => ({ default: mod.ConciergeConsole })),
);

const tabLoadingFallback = (
  <div role="status" className="flex min-h-48 items-center justify-center">
    <Spinner size="md" label="Loading view" />
  </div>
);

interface ErrorBoundaryState {
  readonly failed: boolean;
}

class CompanionErrorBoundary extends Component<{ readonly children: ReactNode }, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { failed: true };
  }

  private readonly reset = () => {
    this.setState({ failed: false });
  };

  override render() {
    if (this.state.failed) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-background p-6 font-sans text-foreground">
          <RetryNotice role="alert" onRetry={this.reset}>
            Grace Companion ran into a problem. Try again.
          </RetryNotice>
        </main>
      );
    }
    return this.props.children;
  }
}

function resolveRoutePath(initialPath?: string): string {
  if (initialPath !== undefined) return initialPath.trim().toLowerCase();
  if (typeof window !== "undefined" && window.location !== undefined) {
    return window.location.pathname.trim().toLowerCase();
  }
  return "/";
}

function tabFromPath(path: string, fallback: CompanionTab): CompanionTab {
  if (path === "/calendar" || path.startsWith("/calendar/")) return "CalendarTab";
  if (path === "/people" || path.startsWith("/people/")) return "PeopleTab";
  if (path === "/" || path === "/home" || path.startsWith("/home/")) return "HomeTab";
  return fallback;
}

function pathForTab(tab: CompanionTab): string {
  switch (tab) {
    case "HomeTab":
      return "/";
    case "CalendarTab":
      return "/calendar";
    case "PeopleTab":
      return "/people";
  }
}

function isKnownAppPath(path: string): boolean {
  return path === "/" || path === "/home" || path === "/calendar" || path === "/people";
}

function CompanionTabBarConnected({
  activeTab,
  onSelectTab,
}: {
  readonly activeTab: CompanionTab;
  readonly onSelectTab: (tab: CompanionTab) => void;
}) {
  return (
    <div
      className="fixed right-0 bottom-0 left-0 z-30 mx-auto w-full max-w-2xl px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      data-story='spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"'
      data-quint="tabRoute"
    >
      <CompanionTabBar activeTab={activeTab} onSelectTab={onSelectTab} />
    </div>
  );
}

const selectCallId = (call: Call) => call.callId;
const selectCallIsLive = (call: Call) => call.phase === "Live";

function CompanionShellView({
  initialTab,
  initialPath,
}: {
  readonly initialTab: CompanionTab;
  readonly initialPath?: string;
}) {
  const bootPath = resolveRoutePath(initialPath);
  const isConciergeRoute = bootPath === "/concierge" || bootPath.startsWith("/concierge/");
  const [activeTab, setActiveTab] = useState<CompanionTab>(() => tabFromPath(bootPath, initialTab));
  const [minimizedCallId, setMinimizedCallId] = useState<number>();
  const callId = useCallingSelector(selectCallId);
  const callIsLive = useCallingSelector(selectCallIsLive);
  const videoCallingEnabled = useVideoCallingEnabled();

  if (isConciergeRoute) {
    return (
      <Suspense fallback={tabLoadingFallback}>
        <ConciergeConsole />
      </Suspense>
    );
  }

  const selectTab = (next: CompanionTab) => {
    setActiveTab(next);
    if (callIsLive) setMinimizedCallId(callId);
    if (
      initialPath === undefined &&
      typeof window !== "undefined" &&
      typeof window.history?.replaceState === "function" &&
      isKnownAppPath(window.location.pathname.trim().toLowerCase())
    ) {
      window.history.replaceState(null, "", pathForTab(next));
    }
  };

  return (
    <div
      data-companion-route={tabRoute(activeTab)}
      data-story='spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"'
      className="h-dvh w-full overflow-y-auto scroll-pb-32 bg-background font-sans text-foreground"
    >
      <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col">
        <main className="flex flex-1 flex-col gap-4 scroll-pb-32 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-36">
          {videoCallingEnabled ? (
            <CallOverlay
              minimized={minimizedCallId === callId}
              onMinimizedChange={(minimized) => setMinimizedCallId(minimized ? callId : undefined)}
            />
          ) : null}
          <Suspense fallback={tabLoadingFallback}>
            {activeTab === "HomeTab" ? (
              <TodayTab onOpenCalendar={() => selectTab("CalendarTab")} onOpenPeople={() => selectTab("PeopleTab")} />
            ) : null}
            {activeTab === "CalendarTab" ? <CalendarTab /> : null}
            {activeTab === "PeopleTab" ? <VaultCircleTab /> : null}
          </Suspense>
        </main>
      </div>

      <CompanionTabBarConnected activeTab={activeTab} onSelectTab={selectTab} />
    </div>
  );
}

export function App({ companion, initialTab = "HomeTab", initialPath }: AppProps) {
  return (
    <CompanionContext value={companion}>
      <CompanionErrorBoundary>
        <CompanionShellView initialTab={initialTab} initialPath={initialPath} />
      </CompanionErrorBoundary>
    </CompanionContext>
  );
}
