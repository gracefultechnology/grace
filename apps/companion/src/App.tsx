// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"
import { CompanionTabBar, RetryNotice, Spinner } from "@repo/ui";
import { Component, Suspense, lazy, useState, type ReactNode } from "react";
import { tabRoute, type CompanionTab } from "../gen/companion.ts";
import { CallOverlay } from "./sheets/CallOverlay.tsx";
import { TodayTab } from "./tabs/TodayTab.tsx";
import { CompanionContext, type PrimedCompanion } from "./useCompanion.ts";

export interface AppProps {
  readonly companion: PrimedCompanion;
  readonly initialTab?: CompanionTab;
}

const CalendarTab = lazy(() =>
  import("./tabs/CalendarTab.tsx").then((mod) => ({ default: mod.CalendarTab })),
);
const VaultCircleTab = lazy(() =>
  import("./tabs/VaultCircleTab.tsx").then((mod) => ({ default: mod.VaultCircleTab })),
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

function CompanionTabBarConnected({
  activeTab,
  onSelectTab,
}: {
  readonly activeTab: CompanionTab;
  readonly onSelectTab: (tab: CompanionTab) => void;
}) {
  return (
    <div className="fixed right-0 bottom-0 left-0 z-30 mx-auto w-full max-w-2xl px-3 pb-3">
      <CompanionTabBar activeTab={activeTab} onSelectTab={onSelectTab} />
    </div>
  );
}

function CompanionShellView({ initialTab }: { readonly initialTab: CompanionTab }) {
  const [activeTab, setActiveTab] = useState<CompanionTab>(initialTab);
  const [callMinimized, setCallMinimized] = useState(false);

  const handleSelectTab = (tab: CompanionTab) => {
    setActiveTab(tab);
    setCallMinimized(true);
  };

  return (
    <div
      data-companion-route={tabRoute(activeTab)}
      className="h-dvh w-full overflow-y-auto scroll-pb-32 bg-background font-sans text-foreground"
    >
      <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col">
        <main className="flex flex-1 flex-col gap-4 scroll-pb-32 px-4 pt-6 pb-36">
          <CallOverlay minimized={callMinimized} onMinimizedChange={setCallMinimized} />
          <Suspense fallback={tabLoadingFallback}>
            {activeTab === "HomeTab" ? (
              <TodayTab onOpenCalendar={() => handleSelectTab("CalendarTab")} />
            ) : null}
            {activeTab === "CalendarTab" ? <CalendarTab /> : null}
            {activeTab === "PeopleTab" ? <VaultCircleTab /> : null}
          </Suspense>
        </main>
      </div>

      <CompanionTabBarConnected activeTab={activeTab} onSelectTab={handleSelectTab} />
    </div>
  );
}

export function App({ companion, initialTab = "HomeTab" }: AppProps) {
  return (
    <CompanionContext value={companion}>
      <CompanionErrorBoundary>
        <CompanionShellView initialTab={initialTab} />
      </CompanionErrorBoundary>
    </CompanionContext>
  );
}
