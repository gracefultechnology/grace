// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"
import {
  CompanionTabBar,
  SignalBadge,
  type CompanionTabBadges,
} from "@repo/ui";
import { ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import {
  createCompanionRuntime,
  createDemoCompanionStarts,
  resolvedSeniorLabel,
  tabRoute,
  type CompanionRuntime,
  type CompanionTab,
} from "./companion.vibe";
import { CalendarTab } from "./tabs/CalendarTab.tsx";
import { HelpScreenTab } from "./tabs/HelpScreenTab.tsx";
import { ServicesTab } from "./tabs/ServicesTab.tsx";
import { TodayTab } from "./tabs/TodayTab.tsx";
import { VaultCircleTab } from "./tabs/VaultCircleTab.tsx";
import {
  CompanionRuntimeContext,
  useCompanionSnapshot,
  useRemoteHelp,
  useServicesHub,
  useTodayDigest,
  useVaultManager,
} from "./useCompanion.ts";

export { createCompanionRuntime, createDemoCompanionStarts, type CompanionRuntime };

export interface AppProps {
  readonly runtime?: CompanionRuntime;
  readonly initialTab?: CompanionTab;
}

function CompanionShellView({ initialTab = "TodayTab" }: { readonly initialTab?: CompanionTab }) {
  const [activeTab, setActiveTab] = useState<CompanionTab>(initialTab);
  const { state: today } = useTodayDigest();
  const { state: services } = useServicesHub();
  const { state: help } = useRemoteHelp();
  const { state: vault } = useVaultManager();
  const snapshot = useCompanionSnapshot();

  const seniorLabel = resolvedSeniorLabel(today.seniorName);
  const badges: CompanionTabBadges = {
    TodayTab: today.health.stuckTask !== "NoStuckTask" ? 1 : 0,
    ServicesTab: services.phase === "AwaitingCoSign" || services.phase === "QuoteReady" ? 1 : 0,
    HelpScreenTab: help.emergencyState !== "SosIdle" || help.remotePhase === "LiveScreenSession" ? 1 : 0,
    VaultCircleTab: vault.item.needsRotation ? 1 : 0,
  };

  return (
    <div
      data-companion-route={tabRoute(activeTab)}
      className="mx-auto flex min-h-screen w-full max-w-2xl flex-col bg-background font-sans text-foreground"
    >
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
          {snapshot.statusMessage}
        </SignalBadge>
      </header>

      <main className="flex-1 px-4 pt-4 pb-28">
        {activeTab === "TodayTab" ? <TodayTab onOpenTab={setActiveTab} /> : null}
        {activeTab === "CalendarTab" ? <CalendarTab /> : null}
        {activeTab === "ServicesTab" ? <ServicesTab /> : null}
        {activeTab === "HelpScreenTab" ? <HelpScreenTab /> : null}
        {activeTab === "VaultCircleTab" ? <VaultCircleTab /> : null}
      </main>

      <div className="fixed right-0 bottom-0 left-0 z-30 mx-auto w-full max-w-2xl px-3 pb-3">
        <CompanionTabBar activeTab={activeTab} onSelectTab={setActiveTab} badges={badges} />
      </div>
    </div>
  );
}

export function App({ runtime, initialTab = "TodayTab" }: AppProps) {
  const ownedRuntime = useMemo(
    () => runtime ?? createCompanionRuntime({ starts: createDemoCompanionStarts() }),
    [runtime],
  );
  return (
    <CompanionRuntimeContext value={ownedRuntime}>
      <CompanionShellView initialTab={initialTab} />
    </CompanionRuntimeContext>
  );
}

export default App;
