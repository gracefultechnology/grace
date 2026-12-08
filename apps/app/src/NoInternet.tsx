// spec/app/shell.md, "Wi-Fi with no internet offers Get help, every other lost connection offers Connect"; spec/app/setup.md, "Story: Reach my household through my own account"
import { AppWindow, Banner, BannerButton, EmptyState, WifiSignal, WifiSlash } from "@repo/ui";
import type { ReactNode } from "react";
import type { Connectivity } from "../gen/app__shell.ts";
import type { CarePlatformSnapshot } from "./carePlatform.vibe";
import { householdUnavailableTitle } from "./homeCards.ts";
import { networkStepEvent, networkStepWords } from "./noInternet.ts";
import { type Covered, selectOnline, useWorkspaceActions, useWorkspaceSelector } from "./useApp.ts";

const selectConnectivity = (w: { device: { connectivity: Connectivity } } | undefined): Connectivity => w?.device.connectivity ?? "Offline";

export function NetworkMark({ connectivity, size = 30 }: { connectivity: Connectivity; size?: number }) {
  return connectivity === "WifiOnly" ? <WifiSignal size={size} strength={3} noInternet /> : <WifiSlash size={size} />;
}

export function OfflineSurfaceBanner({ line }: { line: string }) {
  const online = useWorkspaceSelector(selectOnline);
  const connectivity = useWorkspaceSelector(selectConnectivity);
  const { send } = useWorkspaceActions();
  if (online) return null;
  return (
    <Banner
      tone="system"
      icon={<NetworkMark connectivity={connectivity} />}
      title={connectivity === "WifiOnly" ? "Connected, but no internet" : "Not connected to the internet"}
      line={line}
      actions={<BannerButton onClick={() => void send(networkStepEvent(connectivity))}>{networkStepWords(connectivity)}</BannerButton>}
    />
  );
}

export function HouseholdUnavailableWindow({
  snapshot,
  title,
  featureLabel,
  icon,
  onClose,
  ...cover
}: Covered & {
  snapshot: CarePlatformSnapshot;
  title: string;
  featureLabel: string;
  icon: ReactNode;
  onClose: () => void;
}) {
  return (
    <AppWindow {...cover} title={title} icon={icon} closeLabel={`Close ${title}`} onClose={onClose}>
      <EmptyState title={householdUnavailableTitle(snapshot, featureLabel)} />
    </AppWindow>
  );
}
