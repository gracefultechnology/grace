// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"
import { Capacitor } from "@capacitor/core";
import {
  Alert,
  CompanionTabBar,
  RetryNotice,
  SignalBadge,
  Spinner,
  StopSafeZonePill,
  type CompanionTabBadges,
} from "@repo/ui";
import { ShieldCheck } from "lucide-react";
import { Component, Suspense, lazy, use, useCallback, useMemo, useState, type ReactNode } from "react";
import { canResolveEmergencyResponse, canStopScreenSession } from "../gen/companion__remoteHelp.ts";
import {
  createCompanionRuntime,
  createDemoCompanionStarts,
  resolvedSeniorLabel,
  tabRoute,
  type CompanionRemoteHelp,
  type CompanionRuntime,
  type CompanionTab,
  type CompanionVaultManager,
  type ServicesHub,
  type TodayDigest,
} from "./companion.vibe";
import { careModeLabel } from "./companionTypes.ts";
import { TodayTab } from "./tabs/TodayTab.tsx";
import {
  CompanionRuntimeContext,
  isCompanionRuntimePrimed,
  primeCompanionRuntime,
  shallowEqual,
  useActionFeedback,
  useRemoteHelpSelector,
  useServicesSelector,
  useTodayDigestSelector,
  useVaultManagerSelector,
} from "./useCompanion.ts";

export { createCompanionRuntime, createDemoCompanionStarts, primeCompanionRuntime, type CompanionRuntime };

export interface AppProps {
  readonly runtime?: CompanionRuntime;
  readonly initialTab?: CompanionTab;
}

const CalendarTab = lazy(() =>
  import("./tabs/CalendarTab.tsx").then((mod) => ({ default: mod.CalendarTab })),
);
const ServicesTab = lazy(() =>
  import("./tabs/ServicesTab.tsx").then((mod) => ({ default: mod.ServicesTab })),
);
const HelpScreenTab = lazy(() =>
  import("./tabs/HelpScreenTab.tsx").then((mod) => ({ default: mod.HelpScreenTab })),
);
const VaultCircleTab = lazy(() =>
  import("./tabs/VaultCircleTab.tsx").then((mod) => ({ default: mod.VaultCircleTab })),
);

const selectHeaderInfo = (today: TodayDigest) => ({
  seniorName: today.seniorName,
  careMode: today.careMode,
});
const selectSafeZoneFlags = (help: CompanionRemoteHelp) => ({
  canStopRemote: canStopScreenSession(help, "SeniorTablet"),
  canResolveEmergency: canResolveEmergencyResponse(help, "PrimaryCaregiver"),
});
const selectHasStuckTask = (today: TodayDigest) => today.health.stuckTask !== "NoStuckTask";
const selectHasPendingApproval = (services: ServicesHub) =>
  services.phase === "AwaitingCoSign" || services.phase === "QuoteReady";
const selectHasUrgentHelp = (help: CompanionRemoteHelp) =>
  help.emergencyState !== "SosIdle" || help.remotePhase === "LiveScreenSession";
const selectHasRotationAlert = (vault: CompanionVaultManager) => vault.item.needsRotation;

const loadingScreen = (
  <div role="status" className="flex min-h-screen items-center justify-center bg-background font-sans text-foreground">
    <Spinner size="lg" label="Starting Grace Companion" />
  </div>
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

function CompanionHeader() {
  const { seniorName, careMode } = useTodayDigestSelector(selectHeaderInfo, shallowEqual);
  const seniorLabel = resolvedSeniorLabel(seniorName);

  return (
    <header
      data-companion-header
      className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card/95 px-5 py-3.5 shadow-sm backdrop-blur-nav"
    >
      <div className="flex items-center gap-2.5">
        <h1 className="m-0 text-title-sm leading-8 font-bold text-foreground">{seniorLabel}</h1>
        <SignalBadge tone="lavender" size="sm" icon={<ShieldCheck size={14} />}>
          {careModeLabel(careMode)}
        </SignalBadge>
      </div>
    </header>
  );
}

function CompanionSafeZoneOverlay() {
  const { canStopRemote, canResolveEmergency } = useRemoteHelpSelector(selectSafeZoneFlags, shallowEqual);
  const { error, run } = useActionFeedback();

  if (!canStopRemote && !canResolveEmergency && !error) return null;

  return (
    <div
      data-companion-safe-zone-overlay
      className="pointer-events-none fixed right-0 bottom-24 left-0 z-40 mx-auto flex w-full max-w-2xl flex-col items-end gap-2 px-4"
    >
      {error ? (
        <Alert variant="caution" className="pointer-events-auto w-full">
          {error}
        </Alert>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        {canStopRemote ? (
          <StopSafeZonePill
            kind="stop-sharing"
            size="compact"
            className="pointer-events-auto"
            onClick={() => void run((shell) => shell.stopRemoteScreen("SeniorTablet"))}
          />
        ) : null}
        {canResolveEmergency ? (
          <StopSafeZonePill
            kind="emergency-cancel"
            size="compact"
            className="pointer-events-auto"
            onClick={() => void run((shell) => shell.resolveEmergencySos())}
          />
        ) : null}
      </div>
    </div>
  );
}

function CompanionTabBarConnected({
  activeTab,
  onSelectTab,
}: {
  readonly activeTab: CompanionTab;
  readonly onSelectTab: (tab: CompanionTab) => void;
}) {
  const hasStuckTask = useTodayDigestSelector(selectHasStuckTask);
  const hasPendingApproval = useServicesSelector(selectHasPendingApproval);
  const hasUrgentHelp = useRemoteHelpSelector(selectHasUrgentHelp);
  const hasRotationAlert = useVaultManagerSelector(selectHasRotationAlert);

  const badges = useMemo<CompanionTabBadges>(
    () => ({
      TodayTab: hasStuckTask ? 1 : 0,
      ServicesTab: hasPendingApproval ? 1 : 0,
      HelpScreenTab: hasUrgentHelp ? 1 : 0,
      VaultCircleTab: hasRotationAlert ? 1 : 0,
    }),
    [hasStuckTask, hasPendingApproval, hasUrgentHelp, hasRotationAlert],
  );

  return (
    <div className="fixed right-0 bottom-0 left-0 z-30 mx-auto w-full max-w-2xl px-3 pb-3">
      <CompanionTabBar activeTab={activeTab} onSelectTab={onSelectTab} badges={badges} />
    </div>
  );
}

function CompanionShellView({ initialTab = "TodayTab" }: { readonly initialTab?: CompanionTab }) {
  const [activeTab, setActiveTab] = useState<CompanionTab>(initialTab);

  return (
    <div
      data-companion-route={tabRoute(activeTab)}
      className="h-dvh w-full overflow-y-auto scroll-pb-32 bg-background font-sans text-foreground"
    >
      <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col">
        <CompanionHeader />

        <main className="flex-1 scroll-pb-32 px-4 pt-4 pb-36">
          <Suspense fallback={tabLoadingFallback}>
            {activeTab === "TodayTab" ? <TodayTab onOpenTab={setActiveTab} /> : null}
            {activeTab === "CalendarTab" ? <CalendarTab /> : null}
            {activeTab === "ServicesTab" ? <ServicesTab /> : null}
            {activeTab === "HelpScreenTab" ? <HelpScreenTab /> : null}
            {activeTab === "VaultCircleTab" ? <VaultCircleTab /> : null}
          </Suspense>
        </main>
      </div>

      <CompanionSafeZoneOverlay />
      <CompanionTabBarConnected activeTab={activeTab} onSelectTab={setActiveTab} />
    </div>
  );
}

function PrimedCompanionShell({
  runtime,
  initialTab,
}: {
  readonly runtime: CompanionRuntime;
  readonly initialTab: CompanionTab;
}) {
  if (!isCompanionRuntimePrimed(runtime)) {
    use(primeCompanionRuntime(runtime));
  }
  return <CompanionShellView initialTab={initialTab} />;
}

function CompanionAppHost({
  runtime,
  initialTab,
}: {
  readonly runtime: CompanionRuntime;
  readonly initialTab: CompanionTab;
}) {
  return (
    <CompanionRuntimeContext value={runtime}>
      <CompanionErrorBoundary>
        <Suspense fallback={loadingScreen}>
          <PrimedCompanionShell runtime={runtime} initialTab={initialTab} />
        </Suspense>
      </CompanionErrorBoundary>
    </CompanionRuntimeContext>
  );
}

function OwnedCompanionApp({ initialTab }: { readonly initialTab: CompanionTab }) {
  const [ownedRuntime, setOwnedRuntime] = useState<CompanionRuntime | null>(null);
  const bindOwnedRuntime = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const created = createCompanionRuntime({
      native: Capacitor.isNativePlatform(),
      starts: createDemoCompanionStarts(),
    });
    setOwnedRuntime(created);
    return () => {
      void created.dispose();
    };
  }, []);

  return (
    <div ref={bindOwnedRuntime} className="contents">
      {ownedRuntime ? <CompanionAppHost runtime={ownedRuntime} initialTab={initialTab} /> : loadingScreen}
    </div>
  );
}

export function App({ runtime, initialTab = "TodayTab" }: AppProps) {
  if (runtime) {
    return <CompanionAppHost runtime={runtime} initialTab={initialTab} />;
  }
  return <OwnedCompanionApp initialTab={initialTab} />;
}
