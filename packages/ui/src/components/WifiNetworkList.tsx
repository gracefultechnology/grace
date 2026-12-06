import type { ComponentProps, ReactNode } from "react";
import { cn } from "../lib/cn.ts";
import { Button } from "./Button.tsx";
import { EmptyState } from "./EmptyState.tsx";
import { ListRow } from "./ListRow.tsx";
import { PageHeading, PageText } from "./PageHeading.tsx";
import { WifiSlash } from "./Rail.tsx";
import { Spinner } from "./Spinner.tsx";
import { WifiNetworkRow, type WifiNetworkState } from "./WifiNetworkRow.tsx";

export interface WifiNetwork {
  /** Tells apart networks that share a name, such as an open look-alike of a locked one; the name when absent. */
  id?: string;
  name: string;
  signal?: number;
  locked?: boolean;
  /** The tablet is on this network while the top card shows another being joined. */
  connected?: boolean;
}

/** The one network the tablet is on or joining, and where it stands. */
export type WifiCurrent = WifiNetwork & {
  state: WifiNetworkState;
  /** The line under its name, in place of the card's own words for its state, such as why the join failed. */
  line?: string;
};

export type WifiStatus = "off" | "scanning" | "none" | "ready";

export type WifiNetworkListProps = Omit<ComponentProps<"section">, "onSelect"> & {
  /** Whether Wi-Fi is on and what the last look for networks found. */
  status?: WifiStatus;
  /** The top card: the network the tablet is on or joining. Without it the tablet is offline and the card says to choose a network below. */
  current?: WifiCurrent;
  /** The other networks nearby, in the order to show them, a `connected` one first; never the `current` one. */
  networks: WifiNetwork[];
  /** How many networks show before "Show more". */
  limit?: number;
  /** Every network shows. */
  expanded?: boolean;
  /** Called by "Show more" and "Show fewer". */
  onExpandedChange?: (expanded: boolean) => void;
  /** Called by Try again on a `failed` top card. */
  onRetry?: () => void;
  /** Called by Sign in on a `signIn` top card. */
  onSignIn?: () => void;
  /** Called by Get help on a `noInternet` top card. */
  onGetHelp?: () => void;
  /** Called by a tap on a `connected` top card: the network's own page. */
  onOpenCurrent?: () => void;
  /** Called by Turn on while Wi-Fi is off. */
  onTurnOn?: () => void;
  /** Called with the id of the network a person taps. */
  onSelect?: (id: string) => void;
  /** The one control under an empty list, such as Look again. */
  action?: ReactNode;
  /** The page's name, for assistive technology; the header shows it. */
  title?: string;
  /** The label over the other networks. */
  othersLabel?: string;
  /** The top card's title while offline. */
  offlineLabel?: string;
  /** The line under it. */
  offlineHint?: string;
  /** The words of "Show more"; `{count}` becomes how many are hidden. */
  showMoreLabel?: string;
  /** The words of "Show fewer". */
  showFewerLabel?: string;
  /** The row's title while Wi-Fi is off. */
  offLabel?: string;
  /** The words of Turn on. */
  turnOnLabel?: string;
  /** What shows while the tablet looks for networks. */
  scanningLabel?: string;
  /** What shows when it finds none. */
  noneLabel?: string;
};

/**
 * Settings' Wi-Fi page: the top card, the one network the tablet is on or joining (or "Not connected · Choose your
 * network below"), then the others nearby, the strongest first (prototype `wifiPage()`); or Turn on while Wi-Fi is
 * off, and the look for networks while it runs or finds none.
 * @model spec/app/network.md
 * @design packages/design-system/design.md#windows
 */
export function WifiNetworkList({
  status = "ready",
  current,
  networks,
  limit = 4,
  expanded = false,
  onExpandedChange,
  onRetry,
  onSignIn,
  onGetHelp,
  onOpenCurrent,
  onTurnOn,
  onSelect,
  action,
  title = "Wi-Fi",
  othersLabel = "Other networks nearby",
  offlineLabel = "Not connected",
  offlineHint = "Choose your network below",
  showMoreLabel = "Show {count} more networks",
  showFewerLabel = "Show fewer networks",
  offLabel = "Wi-Fi is off",
  turnOnLabel = "Turn on",
  scanningLabel = "Looking for networks…",
  noneLabel = "No networks nearby.",
  className,
  ...props
}: WifiNetworkListProps) {
  const shown = expanded ? networks : networks.slice(0, limit);
  if (status === "off")
    return (
      <section aria-label={title} className={cn("font-sans", className)} {...props}>
        <ListRow className="mt-[18px]" title={offLabel} leading={<WifiSlash size={30} />}
          trailing={<Button variant="prominent" size="pill" onClick={onTurnOn}>{turnOnLabel}</Button>} />
      </section>
    );
  return (
    <section aria-label={title} className={cn("font-sans", className)} {...props}>
      {current ? (
        <WifiNetworkRow className="mt-[18px]" name={current.name} signal={current.signal} state={current.state}
          connectedLabel={current.state === "connected" ? current.line : undefined} failedLabel={current.state === "failed" ? current.line : undefined} noInternetLabel={current.state === "noInternet" ? current.line : undefined}
          onRetry={onRetry} onSignIn={onSignIn} onGetHelp={onGetHelp} onClick={current.state === "connected" ? onOpenCurrent : undefined} />
      ) : (
        <ListRow className="mt-[18px] bg-card shadow-raised" title={offlineLabel} subtitle={offlineHint} leading={<WifiSlash size={30} className="flex-none text-destructive" />} />
      )}
      <PageHeading level="section" className="mt-6 mb-2.5">{othersLabel}</PageHeading>
      {status === "scanning" && (
        <div role="status" className="flex items-center gap-3.5 px-1 py-2">
          <Spinner size="lg" aria-hidden />
          <PageText tone="secondary">{scanningLabel}</PageText>
        </div>
      )}
      {status === "none" && <EmptyState title={noneLabel} className="py-2">{action}</EmptyState>}
      {status === "ready" && (
        <>
          <div className="flex flex-col gap-2.5">
            {shown.map(({ id, name, signal, locked, connected }) => (
              <WifiNetworkRow key={id ?? name} name={name} signal={signal} locked={locked} state={connected ? "connected" : undefined} onClick={connected ? undefined : () => onSelect?.(id ?? name)} />
            ))}
          </div>
          {networks.length > limit && (
            <Button variant="tinted" size="pill" className="mt-3.5" onClick={() => onExpandedChange?.(!expanded)}>
              {expanded ? showFewerLabel : showMoreLabel.replace("{count}", String(networks.length - limit))}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
