// spec/app/shell.md, "Wi-Fi with no internet offers Get help, every other lost connection offers Connect"
import { Banner, BannerButton, WifiSignal, WifiSlash } from "@repo/ui";
import type { Connectivity } from "../gen/app__shell.ts";
import { networkStepEvent, networkStepWords } from "./noInternet.ts";
import { selectOnline, useWorkspaceActions, useWorkspaceSelector } from "./useApp.ts";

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
      actions={
        <BannerButton
          data-story='spec/app/shell.md, "Story: Reach everyday tasks from Home"'
          data-quint="networkStep"
          onClick={() => void send(networkStepEvent(connectivity))}
        >
          {networkStepWords(connectivity)}
        </BannerButton>
      }
    />
  );
}
