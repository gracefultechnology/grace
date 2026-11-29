// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"
import {
  CompanionTabBar,
  SignalBadge,
  Spinner,
  StopSafeZonePill,
  type CompanionTabBadges,
} from "@repo/ui";
import { ShieldCheck } from "lucide-react";
import { Suspense, use, useCallback, useState } from "react";
import {
  createCompanionRuntime,
  createDemoCompanionStarts,
  resolvedSeniorLabel,
  tabRoute,
  type CompanionRuntime,
  type CompanionSnapshot,
  type CompanionTab,
} from "./companion.vibe";
import { CalendarTab } from "./tabs/CalendarTab.tsx";
import { HelpScreenTab } from "./tabs/HelpScreenTab.tsx";
import { ServicesTab } from "./tabs/ServicesTab.tsx";
import { TodayTab } from "./tabs/TodayTab.tsx";
import { VaultCircleTab } from "./tabs/VaultCircleTab.tsx";
import {
  CompanionRuntimeContext,
  isCompanionRuntimePrimed,
  primeCompanionRuntime,
  useCompanionAction,
  useCompanionSelector,
  useRemoteHelp,
  useServicesHub,
  useTodayDigest,
  useVaultManager,
} from "./useCompanion.ts";

export { createCompanionRuntime, createDemoCompanionStarts, primeCompanionRuntime, type CompanionRuntime };

export interface AppProps {
  readonly runtime?: CompanionRuntime;
  readonly initialTab?: CompanionTab;
}

const selectStatusMessage = (snapshot: CompanionSnapshot) => snapshot.statusMessage;

const loadingScreen = (
  <div role="status" className="flex min-h-screen items-center justify-center bg-background font-sans text-foreground">
    <Spinner size="lg" label="Starting Grace Companion" />
  </div>
);

function CompanionShellView({ initialTab = "TodayTab" }: { readonly initialTab?: CompanionTab }) {
  const [activeTab, setActiveTab] = useState<CompanionTab>(initialTab);
  const { state: today } = useTodayDigest();
  const { state: services } = useServicesHub();
  const { state: help, can: canHelp } = useRemoteHelp();
  const { state: vault } = useVaultManager();
  const statusMessage = useCompanionSelector(selectStatusMessage);
  const runAction = useCompanionAction();

  const seniorLabel = resolvedSeniorLabel(today.seniorName);
  const canStopRemote = canHelp({ type: "stopScreenSession" }, "SeniorTablet");
  const canResolveEmergency = canHelp({ type: "resolveEmergencyResponse" }, "PrimaryCaregiver");
  const badges: CompanionTabBadges = {
    TodayTab: today.health.stuckTask !== "NoStuckTask" ? 1 : 0,
    ServicesTab: services.phase === "AwaitingCoSign" || services.phase === "QuoteReady" ? 1 : 0,
    HelpScreenTab: help.emergencyState !== "SosIdle" || help.remotePhase === "LiveScreenSession" ? 1 : 0,
    VaultCircleTab: vault.item.needsRotation ? 1 : 0,
  };

  return (
    <div
      data-companion-route={tabRoute(activeTab)}
      className="h-dvh w-full overflow-y-auto scroll-pb-32 bg-background font-sans text-foreground"
    >
      <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col">
        <header
          data-companion-header
          className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card/95 px-5 py-3.5 shadow-sm backdrop-blur-nav"
        >
          <div className="flex items-center gap-2.5">
            <h1 className="m-0 text-title-sm leading-8 font-bold text-foreground">{seniorLabel}</h1>
            <SignalBadge tone="lavender" size="sm" icon={<ShieldCheck size={14} />}>
              {today.careMode}
            </SignalBadge>
          </div>
          <SignalBadge tone="signal" size="sm" dot>
            {statusMessage}
          </SignalBadge>
        </header>

        <main className="flex-1 scroll-pb-32 px-4 pt-4 pb-36">
          {activeTab === "TodayTab" ? <TodayTab onOpenTab={setActiveTab} /> : null}
          {activeTab === "CalendarTab" ? <CalendarTab /> : null}
          {activeTab === "ServicesTab" ? <ServicesTab /> : null}
          {activeTab === "HelpScreenTab" ? <HelpScreenTab /> : null}
          {activeTab === "VaultCircleTab" ? <VaultCircleTab /> : null}
        </main>
      </div>

      {canStopRemote || canResolveEmergency ? (
        <div
          data-companion-safe-zone-overlay
          className="pointer-events-none fixed right-0 bottom-24 left-0 z-40 mx-auto flex w-full max-w-2xl flex-wrap justify-end gap-2 px-4"
        >
          {canStopRemote ? (
            <StopSafeZonePill
              kind="stop-sharing"
              size="compact"
              className="pointer-events-auto"
              onClick={() => void runAction((shell) => shell.stopRemoteScreen("SeniorTablet"))}
            />
          ) : null}
          {canResolveEmergency ? (
            <StopSafeZonePill
              kind="emergency-cancel"
              size="compact"
              className="pointer-events-auto"
              onClick={() => void runAction((shell) => shell.resolveEmergencySos())}
            />
          ) : null}
        </div>
      ) : null}

      <div className="fixed right-0 bottom-0 left-0 z-30 mx-auto w-full max-w-2xl px-3 pb-3">
        <CompanionTabBar activeTab={activeTab} onSelectTab={setActiveTab} badges={badges} />
      </div>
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
  const ready = isCompanionRuntimePrimed(runtime);
  return (
    <CompanionRuntimeContext value={runtime}>
      {ready ? (
        <CompanionShellView initialTab={initialTab} />
      ) : (
        <Suspense fallback={loadingScreen}>
          <PrimedCompanionShell runtime={runtime} initialTab={initialTab} />
        </Suspense>
      )}
    </CompanionRuntimeContext>
  );
}

function OwnedCompanionApp({ initialTab }: { readonly initialTab: CompanionTab }) {
  const [ownedRuntime, setOwnedRuntime] = useState<CompanionRuntime | null>(null);
  const bindOwnedRuntime = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const created = createCompanionRuntime({ starts: createDemoCompanionStarts() });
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
